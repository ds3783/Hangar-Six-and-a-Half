// @vitest-environment jsdom
// The host entries of the Stored certificate card (change `collapse-host-steps`).
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import CertPage from '../../src/tools/cert/ui/Page'
import type { CertificateView } from '../../src/tools/cert/workflow'
import { installHangar } from '../helpers/fake-hangar'
import { fullHost } from '../helpers/hosts'

afterEach(cleanup)

type Hosts = CertificateView['hosts']
const step = (name: string) => ({ name, status: 'ok' as const })
const OK = { status: 'ok' as const, at: 'x', steps: [step('upload'), step('swap')] }
const FAILED = { status: 'failed' as const, at: 'x', error: 'reload failed', steps: [step('backup')] }

const certificate = (hosts: Hosts, over: Partial<CertificateView> = {}): CertificateView => ({
  version: '20260102T030405Z',
  certificateId: '2002',
  names: ['*.example.com'],
  notBefore: '2025-12-31T00:00:00.000Z',
  issuedAt: '2026-01-02T03:04:05.000Z',
  notAfter: '2027-02-03T00:00:00.000Z',
  targets: ['h1', 'h2', 'h3'],
  hosts,
  executing: false,
  current: false,
  ...over
})

async function setup(hosts: Hosts) {
  const h = installHangar([{ id: 'cert', title: 'Certificates', status: 'ok' }], {
    'tool:cert:getRun': () => null,
    'core:hosts:list': () => [fullHost('h1', 'web-1'), fullHost('h2', 'web-2'), fullHost('h3', 'db-1')],
    'tool:cert:getCertificate': () => certificate(hosts),
    'tool:cert:retryHost': () => certificate(hosts)
  })
  render(<CertPage />)
  await screen.findByRole('button', { name: /web-1/ })
  return h
}

const summary = (name: RegExp) => screen.getByRole('button', { name })
const shown = () => screen.queryAllByText(/^(upload|swap|backup): ok$/).map((e) => e.textContent)
const entry = (name: string) => within(screen.getByText(name).closest('li')!)

describe('host steps', () => {
  it('are collapsed by default; a press opens and closes one host only', async () => {
    await setup({ h1: OK, h2: FAILED })
    expect(shown()).toEqual([])
    fireEvent.click(summary(/web-1/))
    expect(shown()).toEqual(['upload: ok', 'swap: ok'])
    expect(summary(/web-1/).getAttribute('aria-expanded')).toBe('true')
    expect(summary(/web-2/).getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(summary(/web-1/))
    expect(shown()).toEqual([])
  })

  it('stay open through progress and a new result of the same host; a host that gets its result is collapsed', async () => {
    const h = await setup({ h1: OK })
    fireEvent.click(summary(/web-1/))
    act(() => h.emit('tool:cert:deployProgress', certificate({}, { executing: true })))
    expect(shown()).toEqual([])
    act(() => h.emit('tool:cert:deployProgress', certificate({ h1: FAILED, h2: OK }, { executing: true })))
    expect(shown()).toEqual(['backup: ok'])
    expect(summary(/web-2/).getAttribute('aria-expanded')).toBe('false')
  })

  it('are collapsed again after leaving the Run tab', async () => {
    await setup({ h1: OK })
    fireEvent.click(summary(/web-1/))
    fireEvent.click(screen.getByRole('tab', { name: 'Configuration' }))
    fireEvent.click(screen.getByRole('tab', { name: 'Run' }))
    expect((await screen.findByRole('button', { name: /web-1/ })).getAttribute('aria-expanded')).toBe('false')
    expect(shown()).toEqual([])
  })

  it('leave the error and the button visible; the button opens nothing', async () => {
    const h = await setup({ h1: OK, h2: FAILED })
    expect(entry('web-2').getByText('reload failed')).toBeTruthy()
    expect(entry('web-2').getByRole('button', { name: 'Retry host' })).toBeTruthy()
    fireEvent.click(entry('web-1').getByRole('button', { name: 'Force redeploy' }))
    await waitFor(() => expect(h.count('tool:cert:retryHost')).toBe(1))
    expect(shown()).toEqual([])
    expect(summary(/web-1/).getAttribute('aria-expanded')).toBe('false')
  })

  it('cannot be opened without a result or without steps', async () => {
    await setup({ h1: OK, h2: { status: 'failed', at: 'x', error: 'The commands are not confirmed', steps: [] } })
    for (const name of ['web-2', 'db-1']) expect(entry(name).queryByRole('button', { expanded: false })).toBeNull()
    expect(entry('web-2').getByText('The commands are not confirmed')).toBeTruthy()
    expect(entry('db-1').getByText('not deployed')).toBeTruthy()
    expect(entry('db-1').queryByRole('button')).toBeNull()
  })

  it('has a summary button named by host and result', async () => {
    await setup({ h1: { ...OK, tls: 'not checked' }, h2: FAILED })
    expect(screen.getByRole('button', { name: 'web-1: verified (TLS not checked)' }).tagName).toBe('BUTTON')
    expect(screen.getByRole('button', { name: 'web-2: failed' })).toBeTruthy()
  })
})
