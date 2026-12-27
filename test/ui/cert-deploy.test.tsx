// @vitest-environment jsdom
// The "Deploy certificate" dialog (change `deploy-host-selection`).
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import CertPage from '../../src/tools/cert/ui/Page'
import type { CertificateView } from '../../src/tools/cert/workflow'
import { target, validConfig } from '../helpers/cert-kit'
import { fail, installHangar } from '../helpers/fake-hangar'
import { fullHost } from '../helpers/hosts'

afterEach(cleanup)

const VERSION = '20260102T030405Z'
const hosts = [fullHost('h1', 'web-1'), fullHost('h2', 'web-2'), fullHost('h3', 'db-1', { address: '192.0.2.30', port: 2222 }), fullHost('h4', 'other')]

const certificate = (over: Partial<CertificateView> = {}): CertificateView => ({
  version: VERSION,
  certificateId: '2002',
  names: ['*.example.com'],
  notBefore: '2025-12-31T00:00:00.000Z',
  issuedAt: '2026-01-02T03:04:05.000Z',
  notAfter: '2027-02-03T00:00:00.000Z',
  targets: ['h1', 'h2', 'h3'],
  hosts: {},
  executing: false,
  current: false,
  ...over
})

const view = ({ ids = ['h1', 'h2', 'h3'], unconfirmed = [] as string[], warnings = {} as Record<string, string> } = {}) => ({
  config: validConfig({ targets: Object.fromEntries(ids.map((id) => [id, target()])) }),
  targets: Object.fromEntries(ids.map((id) => [id, { text: 't', digest: id, confirmed: !unconfirmed.includes(id) }])),
  warnings
})

async function setup(extra: Record<string, (p: unknown) => unknown> = {}) {
  const h = installHangar([{ id: 'cert', title: 'Certificates', status: 'ok' }], {
    'tool:cert:getRun': () => null,
    'core:hosts:list': () => hosts,
    'tool:cert:getCertificate': () => certificate(),
    'tool:cert:getConfig': () => view(),
    'tool:cert:deploy': () => certificate({ executing: true }),
    ...extra
  })
  render(<CertPage />)
  await screen.findByRole('region', { name: 'Stored certificate' })
  return h
}

const cardDeploy = () => within(screen.getByRole('region', { name: 'Stored certificate' })).getByRole('button', { name: 'Deploy' }) as HTMLButtonElement
const open = async () => {
  fireEvent.click(cardDeploy())
  return within(await screen.findByRole('dialog', { name: 'Deploy certificate' }))
}
type Box = Awaited<ReturnType<typeof open>>
const button = (d: Box, name: string) => d.getByRole('button', { name }) as HTMLButtonElement
const boxes = (d: Box) => d.getAllByRole('checkbox') as HTMLInputElement[]
const checked = (d: Box) => boxes(d).map((b) => b.checked)
const disabled = (d: Box) => boxes(d).map((b) => b.disabled)

describe('Deploy certificate: opening', () => {
  it('lists every target with address, port and last result, and sends nothing', async () => {
    const h = await setup({
      'tool:cert:getCertificate': () => certificate({ hosts: { h1: { status: 'ok', at: 'x' }, h2: { status: 'failed', at: 'x' } } })
    })
    const d = await open()
    const rows = d.getAllByRole('listitem').map((li) => li.textContent)
    expect(rows).toEqual(['web-1192.0.2.10:22verified', 'web-2192.0.2.10:22failed', 'db-1192.0.2.30:2222not deployed'])
    expect(d.getByText('2002')).toBeTruthy()
    expect(d.queryByText('other')).toBeNull()
    expect(h.count('tool:cert:deploy')).toBe(0)
  })

  it('"Cancel" and Escape close it; nothing runs', async () => {
    const h = await setup()
    fireEvent.click(button(await open(), 'Cancel'))
    expect(screen.queryByRole('dialog')).toBeNull()
    await open()
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(h.count('tool:cert:deploy')).toBe(0)
  })

  it('a second press while reading opens one dialog', async () => {
    const h = await setup()
    const read = h.count('tool:cert:getConfig')
    fireEvent.click(cardDeploy())
    expect(cardDeploy().getAttribute('aria-busy')).toBe('true')
    expect(cardDeploy().disabled).toBe(false)
    fireEvent.click(cardDeploy())
    await screen.findByRole('dialog')
    expect(h.count('tool:cert:getConfig')).toBe(read + 1)
  })

  it('without a target no dialog opens and the answer of the main process is shown', async () => {
    const h = await setup({ 'tool:cert:getConfig': () => view({ ids: [] }), 'tool:cert:deploy': () => fail('CONFIG', 'Add a deployment target first') })
    fireEvent.click(cardDeploy())
    expect((await screen.findByRole('alert')).textContent).toBe('Add a deployment target first')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(h.calls.find((c) => c.channel === 'tool:cert:deploy')?.payload).toEqual({ version: VERSION, hostIds: [] })
  })

  it.each(['core:hosts:list', 'tool:cert:getConfig'])('a failed read of %s shows the error and opens nothing', async (channel) => {
    let broken = false
    const good = { 'core:hosts:list': hosts, 'tool:cert:getConfig': view() }[channel]
    const h = await setup({ [channel]: () => (broken ? fail('INTERNAL', 'cannot be read') : good) })
    broken = true
    fireEvent.click(cardDeploy())
    expect((await screen.findByRole('alert')).textContent).toBe('cannot be read')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(h.count('tool:cert:deploy')).toBe(0)
  })
})

describe('Deploy certificate: selection', () => {
  it('selects every ready host, also a verified one', async () => {
    await setup({ 'tool:cert:getCertificate': () => certificate({ hosts: { h1: { status: 'ok', at: 'x' } } }) })
    const d = await open()
    expect(checked(d)).toEqual([true, true, true])
    expect(d.getByText('3 of 3 hosts selected')).toBeTruthy()
    expect(button(d, 'Deselect all')).toBeTruthy()
  })

  it('a host that is not ready is disabled, not selected, and says why', async () => {
    await setup({ 'tool:cert:getConfig': () => view({ unconfirmed: ['h2', 'h3'], warnings: { 'targets.h3.certPath': 'The path must be absolute' } }) })
    const d = await open()
    expect(checked(d)).toEqual([true, false, false])
    expect(disabled(d)).toEqual([false, true, true])
    const why = (b: HTMLInputElement) => document.getElementById(b.getAttribute('aria-describedby') ?? '')?.textContent
    expect(why(boxes(d)[1]!)).toBe('Needs confirmation: confirm its commands in the Deployment targets tab first.')
    expect(why(boxes(d)[2]!)).toBe('Needs correction: correct its settings in the Deployment targets tab first.')
    expect(d.getByText('1 of 3 hosts selected')).toBeTruthy()
  })

  it('selects every ready host again when opened again', async () => {
    await setup()
    let d = await open()
    fireEvent.click(boxes(d)[0]!)
    fireEvent.click(button(d, 'Cancel'))
    d = await open()
    expect(checked(d)).toEqual([true, true, true])
  })

  it('"Select all" and "Deselect all" never select a host that is not ready', async () => {
    await setup({ 'tool:cert:getConfig': () => view({ unconfirmed: ['h3'] }) })
    const d = await open()
    fireEvent.click(boxes(d)[0]!)
    fireEvent.click(button(d, 'Select all'))
    expect(checked(d)).toEqual([true, true, false])
    fireEvent.click(button(d, 'Deselect all'))
    expect(checked(d)).toEqual([false, false, false])
    expect(button(d, 'Select all').disabled).toBe(false)
    expect(button(d, 'Deploy').disabled).toBe(true)
    expect(d.getByText('Select at least one host.')).toBeTruthy()
  })

  it('with no ready host "Select all" and "Deploy" are disabled', async () => {
    await setup({ 'tool:cert:getConfig': () => view({ unconfirmed: ['h1', 'h2', 'h3'] }) })
    const d = await open()
    expect(button(d, 'Select all').disabled).toBe(true)
    expect(button(d, 'Deploy').disabled).toBe(true)
    expect(d.getByText('No host is ready to deploy to.')).toBeTruthy()
  })
})

describe('Deploy certificate: deploying', () => {
  it('sends the selected hosts and closes when accepted; the card shows the progress', async () => {
    const h = await setup()
    const d = await open()
    fireEvent.click(boxes(d)[0]!)
    fireEvent.click(boxes(d)[2]!)
    fireEvent.click(button(d, 'Deploy'))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(h.calls.find((c) => c.channel === 'tool:cert:deploy')?.payload).toEqual({ version: VERSION, hostIds: ['h2'] })
    expect(screen.getByText('Deploying…')).toBeTruthy()
    // the button that opened the dialog is disabled while the deployment runs
    expect(cardDeploy().disabled).toBe(true)
    act(() => h.emit('tool:cert:deployProgress', certificate({ hosts: { h2: { status: 'ok', at: 'x', steps: [] } } })))
    expect(await screen.findByText('verified')).toBeTruthy()
  })

  it('while waiting every control is disabled, Escape does nothing and a second press sends nothing', async () => {
    let answer!: (v: CertificateView) => void
    const h = await setup({ 'tool:cert:deploy': () => new Promise<CertificateView>((r) => (answer = r)) })
    const d = await open()
    const deploy = button(d, 'Deploy')
    fireEvent.click(deploy)
    fireEvent.click(deploy)
    expect(disabled(d)).toEqual([true, true, true])
    expect(['Deselect all', 'Cancel', 'Deploy'].map((n) => button(d, n).disabled)).toEqual([true, true, true])
    expect(document.activeElement).toBe(screen.getByRole('dialog'))
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    expect(screen.getByRole('dialog')).toBeTruthy()
    expect(h.count('tool:cert:deploy')).toBe(1)
    await act(async () => answer(certificate({ executing: true })))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('a refusal stays in the dialog with its selection; the card shows the newer certificate', async () => {
    let newer = false
    await setup({
      'tool:cert:getCertificate': () => (newer ? certificate({ certificateId: '3003' }) : certificate()),
      'tool:cert:deploy': () => {
        newer = true
        return fail('STALE_CERTIFICATE', 'A newer certificate is stored. Deploy that one.')
      }
    })
    const d = await open()
    fireEvent.click(boxes(d)[0]!)
    fireEvent.click(button(d, 'Deploy'))
    expect((await d.findByRole('alert')).textContent).toBe('A newer certificate is stored. Deploy that one.')
    expect(screen.getAllByRole('alert')).toHaveLength(1)
    expect(checked(d)).toEqual([false, true, true])
    expect(button(d, 'Deploy').disabled).toBe(false)
    // the dialog keeps the certificate it was opened for
    expect(d.getByText('2002')).toBeTruthy()
    expect(await screen.findByText('3003')).toBeTruthy()
    fireEvent.click(button(d, 'Cancel'))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.getByText('3003')).toBeTruthy()
  })

  it('"Retry host" and "Force redeploy" open no dialog', async () => {
    const results = () => certificate({ hosts: { h1: { status: 'ok', at: 'x', steps: [] }, h2: { status: 'failed', at: 'x', steps: [] } } })
    const h = await setup({ 'tool:cert:getCertificate': results, 'tool:cert:retryHost': results })
    fireEvent.click(screen.getByRole('button', { name: 'Retry host' }))
    await waitFor(() => expect(h.count('tool:cert:retryHost')).toBe(1))
    await waitFor(() => expect((screen.getByRole('button', { name: 'Force redeploy' }) as HTMLButtonElement).disabled).toBe(false))
    fireEvent.click(screen.getByRole('button', { name: 'Force redeploy' }))
    await waitFor(() => expect(h.count('tool:cert:retryHost')).toBe(2))
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})
