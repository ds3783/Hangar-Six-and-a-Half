// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import CertPage from '../../src/tools/cert/ui/Page'
import { validConfig } from '../helpers/cert-kit'
import { fail, installHangar } from '../helpers/fake-hangar'
import { fullHost } from '../helpers/hosts'

afterEach(cleanup)

const view = () => ({
  config: validConfig(),
  targets: { h1: { text: 'reload: systemctl reload nginx', digest: 'd1', confirmed: false } },
  warnings: {},
  credentials: { namecheap: { main: { isSet: true } }, cloudflare: { main: { isSet: false } } }
})

function setup(extra: Record<string, (p: unknown) => unknown> = {}) {
  return installHangar([], {
    'tool:cert:getRun': () => null,
    'tool:cert:getConfig': view,
    'tool:cert:setConfig': view,
    'core:hosts:list': () => [fullHost('h1', 'edge-1')],
    ...extra
  })
}

const tab = (name: string) => screen.getByRole('tab', { name })
const certField = () => screen.getByLabelText('Wildcard name (for example *.example.com)') as HTMLInputElement

describe('certificate page tabs', () => {
  it('shows Run, Configuration and Deployment targets in that order; Run is selected first', async () => {
    setup()
    render(<CertPage />)
    const list = await screen.findByRole('tablist', { name: 'Certificate views' })
    const tabs = within(list).getAllByRole('tab')
    expect(tabs.map((t) => t.textContent)).toEqual(['Run', 'Configuration', 'Deployment targets'])
    expect(tabs.map((t) => t.getAttribute('aria-selected'))).toEqual(['true', 'false', 'false'])
  })

  it('each configuration tab shows only its own sections', async () => {
    setup()
    render(<CertPage />)
    fireEvent.click(await screen.findByRole('tab', { name: 'Configuration' }))
    await screen.findByRole('heading', { name: 'Certificate' })
    for (const h of ['Namecheap', 'Cloudflare']) expect(screen.getByRole('heading', { name: h })).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'Namecheap and Cloudflare' })).toBeNull()
    expect((screen.getByLabelText('Namecheap API key') as HTMLInputElement).value).toBe('******')
    expect((screen.getByLabelText('Cloudflare token') as HTMLInputElement).value).toBe('')
    expect(screen.queryByRole('heading', { name: 'Hosts' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Add host' })).toBeNull()

    fireEvent.click(tab('Deployment targets'))
    await screen.findByRole('button', { name: 'Add host' })
    for (const h of ['Certificate', 'Namecheap', 'Cloudflare']) expect(screen.queryByRole('heading', { name: h })).toBeNull()
    expect(screen.queryByLabelText('Wildcard name (for example *.example.com)')).toBeNull()
    expect(screen.queryByLabelText('Namecheap API key')).toBeNull()
    expect(screen.queryByLabelText('Cloudflare token')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Save configuration' })).toBeNull()
  })

  it('the deployment group has no private key path or mode field, also for a configuration that still holds them', async () => {
    const stored = view()
    stored.config.targets.h1 = { ...stored.config.targets.h1!, keyPath: '/etc/ssl/site/privkey.pem', mode: '0400' } as never
    setup({ 'tool:cert:getConfig': () => stored })
    render(<CertPage />)
    fireEvent.click(await screen.findByRole('tab', { name: 'Deployment targets' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Edit edge-1' }))
    expect(screen.getByLabelText('Certificate path (receives the full chain)')).toBeTruthy()
    expect(document.body.textContent).not.toMatch(/private key|key path|key mode|file mode/i)
    expect([...document.querySelectorAll('input')].map((i) => i.value).filter((v) => /privkey|0400/.test(v))).toEqual([])
  })

  it('unsaved edits survive switching between the two configuration tabs', async () => {
    setup()
    render(<CertPage />)
    fireEvent.click(await screen.findByRole('tab', { name: 'Configuration' }))
    await screen.findByRole('heading', { name: 'Certificate' })
    fireEvent.change(certField(), { target: { value: '*.edit.example.com' } })
    fireEvent.click(tab('Deployment targets'))
    await screen.findByRole('button', { name: 'Add host' })
    fireEvent.click(tab('Configuration'))
    expect(certField().value).toBe('*.edit.example.com')
  })

  it('the saved notice, the error banner and the stale reload button stay over a visit to the targets; reloading replaces the form', async () => {
    let n = 0
    const h = setup({ 'tool:cert:setConfig': () => (n++ === 0 ? fail('STALE_CONFIG', 'The certificate id changed since this page was loaded.') : view()) })
    render(<CertPage />)
    fireEvent.click(await screen.findByRole('tab', { name: 'Configuration' }))
    await screen.findByRole('heading', { name: 'Certificate' })
    fireEvent.change(certField(), { target: { value: '*.edit.example.com' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save configuration' }))
    expect(await screen.findByText(/changed since this page was loaded/)).toBeTruthy()
    fireEvent.click(tab('Deployment targets'))
    fireEvent.click(tab('Configuration'))
    expect(screen.getByText(/changed since this page was loaded/)).toBeTruthy()
    const before = h.count('tool:cert:getConfig')
    fireEvent.click(screen.getByRole('button', { name: 'Reload configuration' }))
    await waitFor(() => expect(h.count('tool:cert:getConfig')).toBeGreaterThan(before))
    await waitFor(() => expect(certField().value).not.toBe('*.edit.example.com'))
    fireEvent.click(screen.getByRole('button', { name: 'Save configuration' }))
    expect(await screen.findByText(/Configuration saved/)).toBeTruthy()
    fireEvent.click(tab('Deployment targets'))
    fireEvent.click(tab('Configuration'))
    expect(screen.getByText(/Configuration saved/)).toBeTruthy()
  })

  it('leaving for Run discards unsaved edits; coming back loads the stored configuration', async () => {
    setup()
    render(<CertPage />)
    fireEvent.click(await screen.findByRole('tab', { name: 'Configuration' }))
    await screen.findByRole('heading', { name: 'Certificate' })
    const stored = certField().value
    fireEvent.change(certField(), { target: { value: '*.edit.example.com' } })
    fireEvent.click(tab('Run'))
    fireEvent.click(tab('Configuration'))
    await waitFor(() => expect(certField().value).toBe(stored))
  })

  it('a configuration that cannot be loaded shows its message on both tabs', async () => {
    setup({ 'tool:cert:getConfig': () => fail('CORRUPT', 'The configuration file is unreadable') })
    render(<CertPage />)
    fireEvent.click(await screen.findByRole('tab', { name: 'Configuration' }))
    expect(await screen.findByText('The configuration file is unreadable')).toBeTruthy()
    fireEvent.click(tab('Deployment targets'))
    expect(await screen.findByText('Cannot read the hosts: The configuration file is unreadable')).toBeTruthy()
  })
})

