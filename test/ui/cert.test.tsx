// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import CertPage from '../../src/tools/cert/ui/Page'
import type { CertificateView, RunView } from '../../src/tools/cert/workflow'
import { validConfig } from '../helpers/cert-kit'
import { fullHost } from '../helpers/hosts'
import { fail, installHangar } from '../helpers/fake-hangar'

afterEach(cleanup)

const run = (over: Partial<RunView> = {}): RunView => ({
  id: 'abcdef0123456789',
  state: 'DCV_WRITTEN',
  startedAt: 'x',
  updatedAt: 'x',
  oldCertificateId: '1001',
  reissueSource: 'current',
  csr: 'owner',
  warnings: [],
  notices: [],
  executing: false,
  steps: [
    { name: 'csr', status: 'ok' },
    { name: 'reissue', status: 'ok' },
    { name: 'cname', status: 'ok' },
    { name: 'poll', status: 'waiting' },
    { name: 'download', status: 'pending' },
    { name: 'cleanup', status: 'pending' }
  ],
  ...over
})

const hostsList = [fullHost('h1', 'edge-1')]
const oneTarget = () => ({ config: validConfig(), targets: { h1: { text: 't', digest: 'd', confirmed: true } }, warnings: {} })

const certificate = (over: Partial<CertificateView> = {}): CertificateView => ({
  version: '20260102T030405Z',
  certificateId: '2002',
  names: ['*.example.com', 'example.com'],
  notBefore: '2025-12-31T00:00:00.000Z',
  issuedAt: '2026-01-02T03:04:05.000Z',
  notAfter: '2027-02-03T00:00:00.000Z',
  targets: [],
  hosts: {},
  executing: false,
  current: false,
  ...over
})

function setup(current: RunView | null, extra: Record<string, (p: unknown) => unknown> = {}) {
  const h = installHangar([{ id: 'cert', title: 'Certificates', status: 'ok' }], {
    'tool:cert:getRun': () => current,
    'core:hosts:list': () => hostsList,
    ...extra
  })
  render(<CertPage />)
  return h
}

describe('run page', () => {
  it('with no run: offers to start one, and starting shows the steps', async () => {
    const started = run({ state: 'CSR_GENERATED', executing: true })
    const h = setup(null, { 'tool:cert:startRun': () => started })
    fireEvent.click(await screen.findByRole('button', { name: 'Start reissue' }))
    expect(await screen.findByText(/Request reissue at Namecheap/)).toBeTruthy()
    expect(h.count('tool:cert:startRun')).toBe(1)
    expect(screen.getByText('Running…')).toBeTruthy()
  })

  it('sends the pasted CSR and empties the field, also after a refusal', async () => {
    let refuse = true
    const h = setup(null, { 'tool:cert:startRun': () => (refuse ? fail('VERIFY', 'Enter one certificate signing request') : run({ state: 'CSR_GENERATED' })) })
    const field = () => screen.getByRole('textbox', { name: /Certificate signing request/ }) as HTMLTextAreaElement
    await screen.findByRole('button', { name: 'Start reissue' })
    fireEvent.change(field(), { target: { value: 'pasted by mistake' } })
    fireEvent.click(screen.getByRole('button', { name: 'Start reissue' }))
    expect(await screen.findByText(/Enter one certificate signing request/)).toBeTruthy()
    expect(field().value).toBe('')
    expect(h.calls.find((c) => c.channel === 'tool:cert:startRun')?.payload).toEqual({ csrPem: 'pasted by mistake' })
    refuse = false
    fireEvent.change(field(), { target: { value: 'a request' } })
    fireEvent.click(screen.getByRole('button', { name: 'Start reissue' }))
    await waitFor(() => expect(h.count('tool:cert:startRun')).toBe(2))
  })

  it('loads a CSR file into the field; a file over 64 KB is not read', async () => {
    setup(null)
    const input = (await screen.findByLabelText('Load CSR from a file')) as HTMLInputElement
    const field = screen.getByRole('textbox', { name: /Certificate signing request/ }) as HTMLTextAreaElement
    const choose = (content: string) => fireEvent.change(input, { target: { files: [new File([content], 'site.csr')] } })
    choose('from the file')
    await waitFor(() => expect(field.value).toBe('from the file'))
    choose('x'.repeat(64 * 1024 + 1))
    expect(await screen.findByText(/too large/)).toBeTruthy()
    expect(field.value).toBe('from the file')
  })

  it('a run of an earlier version: nothing that sends is offered before acceptance, only "Check again" for an unknown result', async () => {
    setup(run({ state: 'CSR_GENERATED', csr: undefined, failure: { step: 'reissue', message: 'refused' } }))
    expect(await screen.findByRole('button', { name: 'Abandon run' })).toBeTruthy()
    for (const name of ['Retry step', 'Resume', 'Send reissue', 'Check again']) expect(screen.queryByRole('button', { name })).toBeNull()
    cleanup()
    setup(run({ state: 'REISSUE_SENDING', csr: undefined, waiting: 'ambiguous' }))
    expect(await screen.findByRole('button', { name: 'Check again' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Send reissue' })).toBeNull()
  })

  it('a poll timeout offers keep waiting and re-trigger, shows the CNAME and the failure text', async () => {
    const r = run({ waiting: 'timeout', failure: { step: 'poll', message: 'The certificate was not issued within 60 minutes.' }, dcv: { hostName: 'h', target: 'dcv.example.net.', fullName: '_abc.example.com', createdByRun: true } })
    const h = setup(r, { 'tool:cert:keepWaiting': () => run({ executing: true }), 'tool:cert:retriggerValidation': () => run({ executing: true }) })
    expect(await screen.findByText(/not issued within 60 minutes/)).toBeTruthy()
    expect(screen.getByText('_abc.example.com')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Re-trigger validation' }))
    await waitFor(() => expect(h.count('tool:cert:retriggerValidation')).toBe(1))
    expect(h.calls.find((c) => c.channel === 'tool:cert:retriggerValidation')?.payload).toEqual({ id: 'abcdef0123456789' })
  })

  it('an undetermined reissue offers "Send reissue" and "Abandon run" (after a second click), nothing else that sends', async () => {
    const r = run({ state: 'REISSUE_SENDING', waiting: 'ambiguous', failure: { step: 'reissue', message: 'It is not known whether Namecheap accepted the request.' } })
    const h = setup(r, { 'tool:cert:abandonRun': () => run({ state: 'ABANDONED' }) })
    expect(await screen.findByRole('button', { name: 'Send reissue' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Keep waiting' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Abandon run' }))
    expect(h.count('tool:cert:abandonRun')).toBe(0) // asks first
    fireEvent.click(screen.getByRole('button', { name: 'Yes, abandon' }))
    await waitFor(() => expect(h.count('tool:cert:abandonRun')).toBe(1))
    expect(await screen.findByText(/abandoned/)).toBeTruthy()
  })

  it('after a password reset only abandon is offered', async () => {
    setup(run({ state: 'DCV_WRITTEN', waiting: 'key-unreadable', failure: { step: 'poll', message: 'The stored private key cannot be read.' } }))
    expect(await screen.findByText(/password reset/)).toBeTruthy()
    for (const name of ['Send reissue', 'Keep waiting', 'Re-trigger validation', 'Retry step', 'Resume', 'Check again']) expect(screen.queryByRole('button', { name })).toBeNull()
    expect(screen.getByRole('button', { name: 'Abandon run' })).toBeTruthy()
  })

  it('the stored certificate shows its id and dates with Deploy, which sends the version', async () => {
    const h = setup(null, { 'tool:cert:getCertificate': () => certificate(), 'tool:cert:getConfig': oneTarget, 'tool:cert:deploy': () => certificate({ executing: true }) })
    const card = await screen.findByRole('region', { name: 'Stored certificate' })
    const values = [...card.querySelectorAll('dl > *')].map((e) => e.textContent)
    expect(values).toEqual(['Domain names', '*.example.com, example.com', 'Issued', '2025-12-31', 'Expires', '2027-02-03', 'Stored', '2026-01-02', 'Certificate id', '2002'])
    fireEvent.click(screen.getByRole('button', { name: 'Deploy' }))
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Deploy' }))
    await waitFor(() => expect(h.count('tool:cert:deploy')).toBe(1))
    expect(h.calls.find((c) => c.channel === 'tool:cert:deploy')?.payload).toEqual({ version: '20260102T030405Z', hostIds: ['h1'] })
    expect(await screen.findByText('Deploying…')).toBeTruthy()
    expect((screen.getByRole('button', { name: 'Deploy' }) as HTMLButtonElement).disabled).toBe(true)
    act(() => h.emit('tool:cert:deployProgress', certificate({ hosts: { h1: { status: 'ok', at: 'x', steps: [] } } })))
    expect(await screen.findByText('verified')).toBeTruthy()
    expect((screen.getByRole('button', { name: 'Deploy' }) as HTMLButtonElement).disabled).toBe(false)
  })

  it('nothing stored: no certificate card and no Deploy', async () => {
    const h = setup(null, { 'tool:cert:getCertificate': () => null })
    await screen.findByRole('button', { name: 'Start reissue' })
    await waitFor(() => expect(h.count('tool:cert:getCertificate')).toBeGreaterThan(0))
    expect(screen.queryByRole('region', { name: 'Stored certificate' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Deploy' })).toBeNull()
  })

  it('deployment shows each host with its steps; a failed host has "Retry host", a verified one "Force redeploy"', async () => {
    const cert = certificate({
      hosts: {
        h1: { status: 'failed', at: 'x', steps: [{ name: 'nginx pre-check', status: 'failed', detail: 'nginx pre-check failed (exit 1)' }], error: 'nginx pre-check failed (exit 1)' },
        h2: { status: 'ok', at: 'x', tls: 'not checked', steps: [] }
      }
    })
    const h = setup(null, { 'tool:cert:getCertificate': () => cert, 'tool:cert:retryHost': () => ({ ...cert, executing: true }) })
    const retry = await screen.findByRole('button', { name: 'Retry host' })
    expect(screen.getByRole('button', { name: 'Force redeploy' })).toBeTruthy()
    expect(screen.getByText(/TLS not checked/)).toBeTruthy()
    fireEvent.click(retry)
    await waitFor(() => expect(h.count('tool:cert:retryHost')).toBe(1))
    expect(h.calls.find((c) => c.channel === 'tool:cert:retryHost')?.payload).toEqual({ version: '20260102T030405Z', hostId: 'h1', force: false })
  })

  it('a configured target without a result is shown as not deployed, with no button of its own', async () => {
    setup(null, { 'tool:cert:getCertificate': () => certificate({ targets: ['h1'] }) })
    const cards = await screen.findByRole('list', { name: 'Hosts' })
    expect(cards.textContent).toContain('not deployed')
    expect(screen.queryByRole('button', { name: /Retry host|Force redeploy/ })).toBeNull()
  })

  it('a refused Deploy shows the message and reads the certificate again', async () => {
    const noTarget = () => ({ config: validConfig({ targets: {} }), targets: {}, warnings: {} })
    const h = setup(null, { 'tool:cert:getCertificate': () => certificate(), 'tool:cert:getConfig': noTarget, 'tool:cert:deploy': () => fail('CONFIG', 'Add a deployment target first') })
    fireEvent.click(await screen.findByRole('button', { name: 'Deploy' }))
    expect((await screen.findByRole('alert')).textContent).toBe('Add a deployment target first')
    await waitFor(() => expect(h.count('tool:cert:getCertificate')).toBeGreaterThan(1))
  })

  it('a failed CNAME cleanup is shown as a warning with a retry', async () => {
    const h = setup(run({ state: 'DEPLOYING', dcv: { hostName: 'h', target: 't', fullName: 'f', cleanupError: 'The validation CNAME could not be deleted: offline.' } }), { 'tool:cert:retryCleanup': () => run() })
    fireEvent.click(await screen.findByRole('button', { name: 'Retry cleanup' }))
    await waitFor(() => expect(h.count('tool:cert:retryCleanup')).toBe(1))
  })

  it('progress events replace the shown run', async () => {
    const h = setup(run({ executing: true }))
    expect(await screen.findByText('Running…')).toBeTruthy()
    act(() => h.emit('tool:cert:runProgress', run({ state: 'DONE', executing: false })))
    expect(await screen.findByText(/certificate stored/)).toBeTruthy()
  })

  it('an error answer is displayed', async () => {
    setup(null, { 'tool:cert:startRun': () => fail('CONFIG', 'The Cloudflare token is not set') })
    fireEvent.click(await screen.findByRole('button', { name: 'Start reissue' }))
    expect((await screen.findByRole('alert')).textContent).toMatch(/Cloudflare token/)
  })
})

describe('run page: what is offered', () => {
  const button = (name: string | RegExp) => screen.queryByRole('button', { name })
  const region = () => screen.findByRole('region', { name: 'Stored certificate' })

  it('"Retry step" only for a stopped run with a failure, "Resume" only for one without, neither while running', async () => {
    setup(run({ failure: { step: 'download', message: 'no certificate' } }))
    expect(await screen.findByRole('button', { name: 'Retry step' })).toBeTruthy()
    expect(button('Resume')).toBeNull()
    cleanup()
    setup(run())
    expect(await screen.findByRole('button', { name: 'Resume' })).toBeTruthy()
    expect(button('Retry step')).toBeNull()
    cleanup()
    setup(run({ executing: true, failure: { step: 'download', message: 'x' } }))
    await screen.findByText('Running…')
    expect([button('Retry step'), button('Resume')]).toEqual([null, null])
  })

  it('asks for a CSR only: nothing offers to generate or enter a private key', async () => {
    setup(null)
    await screen.findByRole('button', { name: 'Start reissue' })
    expect(button(/generate|private key/i)).toBeNull()
    expect(screen.queryAllByRole('textbox')).toHaveLength(1)
  })

  it('the notices of a run are shown, also on the finished run', async () => {
    const notices = ['The private key of this certificate is not saved.', 'The validation CNAME _abc.example.com may remain in zone zone12345678 and must be deleted there.']
    for (const state of ['DCV_WRITTEN', 'DONE'] as const) {
      setup(run({ state, notices }))
      for (const n of notices) expect(await screen.findByText(n)).toBeTruthy()
      cleanup()
    }
  })

  it('while a deployment executes no host can be retried or redeployed, and a reissue can still be started', async () => {
    const hosts = { h1: { status: 'failed' as const, at: 'x', steps: [] }, h2: { status: 'ok' as const, at: 'x', steps: [] } }
    setup(null, { 'tool:cert:getCertificate': () => certificate({ executing: true, hosts }) })
    await region()
    expect(screen.getByText('Deploying…')).toBeTruthy()
    expect((button('Deploy') as HTMLButtonElement).disabled).toBe(true)
    expect(button(/Retry host|Force redeploy/)).toBeNull()
    expect((button('Start reissue') as HTMLButtonElement).disabled).toBe(false)
  })

  it('an expired stored certificate shows its date and can be deployed', async () => {
    setup(null, { 'tool:cert:getCertificate': () => certificate({ notAfter: '2020-02-03T00:00:00.000Z' }) })
    expect((await region()).textContent).toContain('Expires2020-02-03')
    expect((button('Deploy') as HTMLButtonElement).disabled).toBe(false)
  })

  it('a certificate that cannot be read shows the error and no card', async () => {
    setup(null, { 'tool:cert:getCertificate': () => fail('DAMAGED', 'Certificate data cannot be read') })
    expect(await screen.findByText(/Certificate data cannot be read/)).toBeTruthy()
    expect(screen.queryByRole('region', { name: 'Stored certificate' })).toBeNull()
  })

  it('when a run finishes, the newer certificate replaces the card and the old results are gone', async () => {
    let stored = certificate({ targets: ['h1'], hosts: { h1: { status: 'failed', at: 'x', steps: [] } } })
    const h = setup(run({ executing: true }), { 'tool:cert:getCertificate': () => stored })
    expect(await screen.findByRole('button', { name: 'Retry host' })).toBeTruthy()
    stored = certificate({ certificateId: '3003', targets: ['h1'] })
    act(() => h.emit('tool:cert:runProgress', run({ state: 'DONE' })))
    await waitFor(async () => expect((await region()).textContent).toContain('3003'))
    expect((await region()).textContent).toContain('not deployed')
    expect(button('Retry host')).toBeNull()
  })
})

describe('configuration page', () => {
  const cfgView = (confirmed: boolean) => ({
    config: validConfig(),
    targets: { h1: { text: 'certificate (full chain): /etc/ssl/site/fullchain.pem\nservice nginx:\n  reload or restart: systemctl reload nginx', digest: 'd1', confirmed } },
    warnings: {},
    credentials: { namecheap: { main: { isSet: true } }, cloudflare: { main: { isSet: false } } }
  })

  it('shows masked secret status only, and the exact command text to confirm; confirming sends the digest', async () => {
    let confirmed = false
    const h = setup(null, {
      'tool:cert:getConfig': () => cfgView(confirmed),
      'tool:cert:confirmHostCommands': () => {
        confirmed = true
        return cfgView(true)
      }
    })
    fireEvent.click(await screen.findByRole('tab', { name: 'Configuration' }))
    expect(((await screen.findByLabelText('Namecheap API key')) as HTMLInputElement).value).toBe('******')
    expect((screen.getByLabelText('Cloudflare token') as HTMLInputElement).value).toBe('')
    expect(document.body.textContent).not.toContain('wxyz')
    fireEvent.click(screen.getByRole('tab', { name: 'Deployment targets' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Review commands of edge-1' }))
    expect(screen.getByLabelText('Commands for edge-1').textContent).toContain('systemctl reload nginx')
    fireEvent.click(screen.getByRole('button', { name: 'Confirm these commands' }))
    await waitFor(() => expect(h.count('tool:cert:confirmHostCommands')).toBe(1))
    expect(h.calls.find((c) => c.channel === 'tool:cert:confirmHostCommands')?.payload).toEqual({ hostId: 'h1', digest: 'd1' })
    expect(await screen.findByText('Commands confirmed')).toBeTruthy()
  })

  it('a confirmation that fails stays in the popup with its error', async () => {
    setup(null, { 'tool:cert:getConfig': () => cfgView(false), 'tool:cert:confirmHostCommands': () => fail('CONFIRMATION', 'The commands changed since they were shown.') })
    fireEvent.click(await screen.findByRole('tab', { name: 'Deployment targets' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Review commands of edge-1' }))
    fireEvent.click(screen.getByRole('button', { name: 'Confirm these commands' }))
    expect((await screen.findByRole('alert')).textContent).toBe('The commands changed since they were shown.')
    expect(screen.getByRole('dialog', { name: 'Confirm commands' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(screen.getByText('Needs confirmation')).toBeTruthy()
  })

  it('save shows the field errors of a rejected configuration and keeps the typed values', async () => {
    setup(null, {
      'tool:cert:getConfig': () => cfgView(true),
      'tool:cert:setConfig': () => fail('VALIDATION', 'The configuration is not valid', { wildcardName: 'Enter a wildcard name' })
    })
    fireEvent.click(await screen.findByRole('tab', { name: 'Configuration' }))
    const input = (await screen.findByLabelText('Wildcard name (for example *.example.com)')) as HTMLInputElement
    fireEvent.change(input, { target: { value: 'not a wildcard' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save configuration' }))
    expect(await screen.findByText('Enter a wildcard name')).toBeTruthy()
    expect((screen.getByLabelText('Wildcard name (for example *.example.com)') as HTMLInputElement).value).toBe('not a wildcard')
  })

  it('adding a service offers the default commands, which are then part of the saved host', async () => {
    const h = setup(null, {
      'tool:cert:getConfig': () => cfgView(true),
      'core:hosts:update': () => hostsList[0],
      'tool:cert:setHostTarget': () => cfgView(false)
    })
    fireEvent.click(await screen.findByRole('tab', { name: 'Deployment targets' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Edit edge-1' }))
    fireEvent.click(screen.getByRole('button', { name: 'Add trojan' }))
    const group = screen.getByRole('group', { name: 'Service: trojan' })
    expect((within(group).getByLabelText('Reload or restart command') as HTMLInputElement).value).toBe('systemctl restart trojan')
    fireEvent.click(screen.getByRole('button', { name: 'Save host' }))
    await waitFor(() => expect(h.count('tool:cert:setHostTarget')).toBe(1))
    const sent = h.calls.find((c) => c.channel === 'tool:cert:setHostTarget')?.payload as { target: { services: { kind: string }[] } }
    expect(sent.target.services.map((s) => s.kind)).toEqual(['trojan'])
  })

  it('R2: save sends the id the form was loaded with; a stale answer offers a reload', async () => {
    let calls = 0
    const h = setup(null, {
      'tool:cert:getConfig': () => cfgView(true),
      'tool:cert:setConfig': () => (calls++ === 0 ? fail('STALE_CONFIG', 'The certificate id changed since this page was loaded.') : cfgView(true))
    })
    fireEvent.click(await screen.findByRole('tab', { name: 'Configuration' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Save configuration' }))
    expect(await screen.findByText(/changed since this page was loaded/)).toBeTruthy()
    expect(h.calls.find((c) => c.channel === 'tool:cert:setConfig')?.payload).toMatchObject({ loadedCertificateId: '1001' })
    const before = h.count('tool:cert:getConfig')
    fireEvent.click(screen.getByRole('button', { name: 'Reload configuration' }))
    await waitFor(() => expect(h.count('tool:cert:getConfig')).toBeGreaterThan(before))
  })
})
