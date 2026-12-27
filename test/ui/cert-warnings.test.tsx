// @vitest-environment jsdom
// Warnings of the configuration page (ui-adjustments-6): shown beside their fields in a tone other than an error, after a
// save and when a saved configuration is loaded; never shown for a configuration that was never saved; they never stop a save.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import CertPage from '../../src/tools/cert/ui/Page'
import { validConfig } from '../helpers/cert-kit'
import { installHangar } from '../helpers/fake-hangar'
import { fullHost } from '../helpers/hosts'

afterEach(cleanup)

const IPV4 = 'Enter the allowlisted public IPv4 address'
const PATH = 'The path must be absolute'

function setup(opts: { warnings: Record<string, string>; afterSave?: Record<string, string> }) {
  const state = { saved: false }
  const config = () => {
    const c = validConfig({ targets: { h1: { certPath: 'rel', services: [] } } })
    // one user name for both: the checkbox for a different command user is off
    return { ...c, namecheapAccounts: c.namecheapAccounts.map((a) => ({ ...a, userName: a.apiUser })) }
  }
  const view = () => ({
    config: config(),
    targets: {},
    credentials: { namecheap: { main: { isSet: false } }, cloudflare: { main: { isSet: false } } },
    warnings: state.saved ? (opts.afterSave ?? opts.warnings) : opts.warnings
  })
  const h = installHangar([], {
    'tool:cert:getRun': () => null,
    'tool:cert:getConfig': view,
    'tool:cert:setConfig': () => {
      state.saved = true
      return { ...view(), result: { kept: [], credentials: {} } }
    },
    'core:hosts:list': () => [fullHost('h1', 'edge-1')]
  })
  return { h, state }
}

async function open(tab: 'Configuration' | 'Deployment targets' = 'Configuration') {
  render(<CertPage />)
  fireEvent.click(await screen.findByRole('tab', { name: tab }))
  await screen.findByRole('button', { name: 'Save configuration' })
}
const group = (label: string) => screen.getByLabelText(label).closest('.fieldgroup') as HTMLElement

describe('warnings on the configuration page', () => {
  it('a configuration that was never saved shows no warning and no warning banner', async () => {
    setup({ warnings: {} })
    await open()
    expect(document.querySelector('.fwarn')).toBeNull()
    expect(screen.queryByText(/need correction/)).toBeNull()
  })

  it('warnings of a saved configuration are shown beside their fields when the page is loaded, in a warning tone and not as an alert', async () => {
    setup({ warnings: { 'namecheap.main.clientIp': IPV4 } })
    await open()
    const w = within(group('Allowlisted public IPv4 of this computer')).getByText(IPV4)
    expect(w.className).toContain('fwarn')
    expect(w.getAttribute('role')).toBeNull()
    expect(within(group('Allowlisted public IPv4 of this computer')).queryByRole('alert')).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
    expect((screen.getByLabelText('Allowlisted public IPv4 of this computer') as HTMLInputElement).getAttribute('aria-invalid')).toBeNull()
  })

  it('saving with warnings is never blocked; the success text stays and the warnings are listed after it', async () => {
    const { h } = setup({ warnings: {}, afterSave: { 'namecheap.main.clientIp': IPV4 } })
    await open()
    fireEvent.click(screen.getByRole('button', { name: 'Save configuration' }))
    await waitFor(() => expect(h.count('tool:cert:setConfig')).toBe(1))
    const ok = await screen.findByText('Configuration saved. Hosts whose paths or commands changed need a new confirmation.')
    const list = await screen.findByText(/Saved with values that need correction before a run/)
    expect(ok.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(within(group('Allowlisted public IPv4 of this computer')).getByText(IPV4)).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('a warning on the tab that is not shown adds one sentence naming that tab, and the field shows it there', async () => {
    const { h } = setup({ warnings: {}, afterSave: { 'targets.h1.certPath': PATH } })
    await open()
    fireEvent.click(screen.getByRole('button', { name: 'Save configuration' }))
    await waitFor(() => expect(h.count('tool:cert:setConfig')).toBe(1))
    expect((await screen.findByText(/Saved with values that need correction/)).textContent).toContain('Some fields on the Deployment targets tab show warnings.')
    fireEvent.click(screen.getByRole('tab', { name: 'Deployment targets' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Edit edge-1' }))
    const certPath = screen.getByLabelText('Certificate path (receives the full chain)')
    expect(within(certPath.closest('.fieldgroup') as HTMLElement).getByText(PATH).className).toContain('fwarn')
  })

  it('list entries show the field label, and the host name for deployment target values, never the internal key', async () => {
    const { h } = setup({
      warnings: {},
      afterSave: {
        wildcardName: 'Enter a wildcard name',
        'namecheap.main.clientIp': IPV4,
        'cloudflare.main.baseUrl': 'Enter an https URL',
        'targets.h1.certPath': PATH,
        'targets.h1.services.0.reload': 'Required'
      }
    })
    await open()
    fireEvent.click(screen.getByRole('button', { name: 'Save configuration' }))
    await waitFor(() => expect(h.count('tool:cert:setConfig')).toBe(1))
    const banner = (await screen.findByText(/Saved with values that need correction/)).closest('.banner') as HTMLElement
    const items = within(banner).getAllByRole('listitem').map((li) => li.textContent)
    expect(items).toEqual([
      'Wildcard name: Enter a wildcard name',
      'Allowlisted public IPv4 of this computer: ' + IPV4,
      'Cloudflare API URL: Enter an https URL',
      'Certificate path (host edge-1): ' + PATH,
      'Reload or restart command, service 1 (host edge-1): Required'
    ])
    expect(banner.textContent).not.toMatch(/namecheap\.main|targets\.h1|wildcardName/)
  })

  it('the warning of the hidden command user name is not listed while the checkbox is off', async () => {
    const { h } = setup({ warnings: {}, afterSave: { 'namecheap.main.userName': 'Required' } })
    await open()
    fireEvent.click(screen.getByRole('button', { name: 'Save configuration' }))
    await waitFor(() => expect(h.count('tool:cert:setConfig')).toBe(1))
    await screen.findByText('Configuration saved. Hosts whose paths or commands changed need a new confirmation.')
    expect(screen.queryByText(/need correction/)).toBeNull()
  })
})
