// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { App } from '../../src/renderer/App'
import { HostsPanel } from '../../src/shared/ui/HostsPanel'
import { LockScreen } from '../../src/renderer/LockScreen'
import { SecurityTab } from '../../src/renderer/SecurityTab'
import { SetPasswordScreen } from '../../src/renderer/SetPasswordScreen'
import { StatusBar } from '../../src/renderer/StatusBar'
import type { AuthStatusView, HostView } from '../../src/shared/api-types'
import { Badge } from '../../src/shared/ui/Badge'
import { Banner } from '../../src/shared/ui/Banner'
import { CopyButton } from '../../src/shared/ui/CodeBlock'
import { Icon, STEP_ICON, type IconName, type StepStatus } from '../../src/shared/ui/Icon'
import CertPage from '../../src/tools/cert/ui/Page'
import type { RunView } from '../../src/tools/cert/workflow'
import { validConfig } from '../helpers/cert-kit'
import { installHangar } from '../helpers/fake-hangar'
import { fullHost } from '../helpers/hosts'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const host = (over: Partial<HostView> = {}): HostView => ({
  id: 'h1', name: 'web-1', address: '192.0.2.10', port: 22, user: 'ops', auth: { type: 'password' },
  hostKeyFingerprint: '', tags: [], secretIsSet: false, ...over
})
const FP = 'SHA256:AbCdEfGhIjKlMnOpQrStUvWxYz0123456789abcdefg'
const copyButtons = () => screen.queryAllByRole('button', { name: /^Copy/ })

function setupHosts(initial: HostView[], extra: Record<string, (p: unknown) => unknown> = {}) {
  let hosts = initial
  const h = installHangar([], {
    'core:hosts:list': () => hosts,
    'core:hosts:remove': (p) => {
      hosts = hosts.filter((x) => x.id !== (p as { id: string }).id)
    },
    'core:hosts:probeHostKey': () => ({ fingerprint: FP }),
    'core:hosts:confirmHostKey': () => undefined,
    ...extra
  })
  return h
}

describe('status is never color alone', () => {
  const run = (statuses: StepStatus[]): RunView =>
    ({
      id: 'abcdef0123456789', state: 'DCV_WRITTEN', startedAt: 'x', updatedAt: 'x', oldCertificateId: '1001', reissueSource: 'current',
      warnings: [], notices: [], executing: false,
      steps: ['csr', 'reissue', 'cname', 'poll', 'download'].map((name, i) => ({ name, status: statuses[i] as StepStatus }))
    }) as unknown as RunView

  it('every step status shows its word and its own icon shape', async () => {
    const order: StepStatus[] = ['pending', 'running', 'ok', 'waiting', 'failed']
    installHangar([], { 'tool:cert:getRun': () => run(order), 'tool:cert:getConfig': () => ({ config: validConfig(), targets: {}, warnings: {}, credentials: { namecheap: { main: { isSet: false } }, cloudflare: { main: { isSet: false } } } }), 'core:hosts:list': () => [] })
    render(<CertPage />)
    const list = await screen.findByRole('list', { name: 'Steps' })
    const items = within(list).getAllByRole('listitem')
    const shapes = items.map((li) => li.querySelector('svg')?.getAttribute('data-icon'))
    expect(shapes).toEqual(order.map((s) => STEP_ICON[s]))
    expect(new Set(shapes).size).toBe(5)
    items.forEach((li, i) => {
      expect(li.querySelector('strong')?.textContent).toBe(order[i])
      expect(li.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true')
    })
  })

  it('the status bar levels show a word and an icon shape', () => {
    const levels = [
      ['info', 'neutral', 'info'],
      ['warn', 'warning', 'warn'],
      ['error', 'error', 'err']
    ] as const
    for (const [level, tone, shape] of levels) {
      const { unmount } = render(<StatusBar status={{ level, text: `message ${level}` }} />)
      const bar = screen.getByRole('status')
      expect(bar.textContent).toBe(`message ${level}`)
      expect(bar.className).toContain(tone)
      expect(bar.querySelector('svg')?.getAttribute('data-icon')).toBe(shape)
      unmount()
    }
  })

  it('host key state badges carry a word and an icon', async () => {
    setupHosts([host(), host({ id: 'h2', name: 'web-2', hostKeyFingerprint: FP })])
    render(<HostsPanel onStatus={() => undefined} />)
    const verified = await screen.findByText('verified')
    const unverified = screen.getByText('not verified')
    expect(verified.querySelector('svg')?.getAttribute('data-icon')).toBe('ok')
    expect(unverified.querySelector('svg')?.getAttribute('data-icon')).toBe('warn')
  })
})

describe('host row actions', () => {
  it('visible text is short, the accessible name carries the host name', async () => {
    setupHosts([host()])
    render(<HostsPanel onStatus={() => undefined} />)
    for (const verb of ['Edit', 'Verify', 'Remove']) {
      const b = await screen.findByRole('button', { name: `${verb} web-1` })
      expect(b.textContent).toBe(verb)
      expect(b.getAttribute('aria-label')).toBe(`${verb} web-1`)
    }
    expect(screen.getByRole('columnheader', { name: 'actions' })).toBeTruthy()
  })
})

describe('modal dialogs', () => {
  it('the host-key dialog is modal, has a visible title, and focus is inside it', async () => {
    setupHosts([host()])
    render(<HostsPanel onStatus={() => undefined} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Verify web-1' }))
    const dialog = await screen.findByRole('dialog', { name: 'Host key' })
    expect(dialog.getAttribute('aria-modal')).toBe('true')
    expect(within(dialog).getByRole('heading', { name: 'Host key' })).toBeTruthy()
    await within(dialog).findByTestId('fingerprint')
    await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true))
    // the default focus is never the confirming action
    expect((document.activeElement as HTMLElement).textContent).not.toBe('Confirm fingerprint')
    expect((document.activeElement as HTMLElement).tagName).toBe('BUTTON')
  })

  it('Tab and Shift+Tab stay inside the dialog', async () => {
    setupHosts([host()])
    render(<HostsPanel onStatus={() => undefined} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Verify web-1' }))
    const dialog = await screen.findByRole('dialog', { name: 'Host key' })
    await within(dialog).findByTestId('fingerprint')
    const buttons = within(dialog).getAllByRole('button')
    const first = buttons[0] as HTMLElement
    const last = buttons[buttons.length - 1] as HTMLElement
    last.focus()
    fireEvent.keyDown(last, { key: 'Tab' })
    expect(document.activeElement).toBe(first)
    fireEvent.keyDown(first, { key: 'Tab', shiftKey: true })
    expect(document.activeElement).toBe(last)
  })

  it('Escape closes the dialog, never confirms, and focus returns to the opener', async () => {
    const h = setupHosts([host()])
    render(<HostsPanel onStatus={() => undefined} />)
    const opener = await screen.findByRole('button', { name: 'Verify web-1' })
    opener.focus()
    fireEvent.click(opener)
    const dialog = await screen.findByRole('dialog', { name: 'Host key' })
    await within(dialog).findByTestId('fingerprint')
    fireEvent.keyDown(document.activeElement as HTMLElement, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(h.count('core:hosts:confirmHostKey')).toBe(0)
    expect(document.activeElement).toBe(opener)
  })

  it('Escape in the probing state closes it, and in the removal dialog it cancels without removing', async () => {
    let release: (v: unknown) => void = () => undefined
    const h = setupHosts([host()], { 'core:hosts:probeHostKey': () => new Promise((r) => (release = r)) })
    render(<HostsPanel onStatus={() => undefined} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Verify web-1' }))
    const probing = await screen.findByRole('dialog', { name: 'Host key' })
    expect(document.activeElement).toBe(probing)
    fireEvent.keyDown(probing, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    release({ fingerprint: FP })

    fireEvent.click(screen.getByRole('button', { name: 'Remove web-1' }))
    const dialog = await screen.findByRole('dialog', { name: 'Confirm removal' })
    fireEvent.keyDown(dialog, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(h.count('core:hosts:remove')).toBe(0)
  })

  it('when the opening control is gone, focus moves to the main content area', async () => {
    setupHosts([host()])
    render(
      <main className="content" tabIndex={-1}>
        <HostsPanel onStatus={() => undefined} />
      </main>
    )
    const opener = await screen.findByRole('button', { name: 'Remove web-1' })
    opener.focus()
    fireEvent.click(opener)
    fireEvent.click(await screen.findByRole('button', { name: 'Confirm remove' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(opener.isConnected).toBe(false)
    expect(document.activeElement).toBe(screen.getByRole('main'))
  })

  it('a failed confirmation keeps focus inside the dialog and Escape still closes it (D1)', async () => {
    const h = setupHosts([host({ hostKeyFingerprint: 'SHA256:old-value' })], {
      'core:hosts:confirmHostKey': () => {
        throw new Error('write failed')
      }
    })
    render(<HostsPanel onStatus={() => undefined} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Verify web-1' }))
    const dialog = await screen.findByRole('dialog', { name: 'Host key' })
    const confirm = await within(dialog).findByRole('button', { name: 'Replace stored fingerprint' })
    confirm.focus()
    fireEvent.click(confirm)
    await within(dialog).findByText(/Could not read the host key: write failed/)
    expect(confirm.isConnected).toBe(false)
    await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true))
    expect(document.activeElement).not.toBe(document.body)
    // Tab cannot leave: the only control is Close
    const close = within(dialog).getByRole('button', { name: 'Close' })
    expect(document.activeElement).toBe(close)
    fireEvent.keyDown(close, { key: 'Tab' })
    expect(document.activeElement).toBe(close)
    fireEvent.keyDown(document.activeElement as HTMLElement, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(h.count('core:hosts:confirmHostKey')).toBe(1)
  })

  it('the key-change warning uses the error tone and keeps its text and role (D2)', async () => {
    setupHosts([host({ hostKeyFingerprint: 'SHA256:old-value' })])
    render(<HostsPanel onStatus={() => undefined} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Verify web-1' }))
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toBe('Warning: the server key has changed since the stored fingerprint was confirmed.')
    expect(alert.className).toContain('error')
    expect(alert.className).not.toContain('warning')
    expect(alert.querySelector('svg')?.getAttribute('data-icon')).toBe('err')
  })

  it('a click on the scrim does nothing', async () => {
    setupHosts([host()])
    render(<HostsPanel onStatus={() => undefined} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Remove web-1' }))
    const dialog = await screen.findByRole('dialog', { name: 'Confirm removal' })
    fireEvent.click(dialog.parentElement as HTMLElement)
    expect(screen.getByRole('dialog', { name: 'Confirm removal' })).toBeTruthy()
  })
})

describe('copy buttons', () => {
  const clipboard = () => {
    const writeText = vi.fn(async () => undefined)
    vi.stubGlobal('navigator', { clipboard: { writeText } })
    return writeText
  }

  it('copies exactly the displayed fingerprint; the block text is only the fingerprint', async () => {
    const writeText = clipboard()
    setupHosts([host()])
    render(<HostsPanel onStatus={() => undefined} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Verify web-1' }))
    const block = await screen.findByTestId('fingerprint')
    expect(block.textContent).toBe(FP)
    fireEvent.click(screen.getByRole('button', { name: 'Copy fingerprint' }))
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(FP))
    expect(writeText).toHaveBeenCalledTimes(1)
    expect((await screen.findByRole('button', { name: 'Copy fingerprint' })).textContent).toBe('Copied')
  })

  it('both fingerprints of a changed key have their own button', async () => {
    const writeText = clipboard()
    setupHosts([host({ hostKeyFingerprint: 'SHA256:old-value' })])
    render(<HostsPanel onStatus={() => undefined} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Verify web-1' }))
    await screen.findByTestId('stored-fingerprint')
    fireEvent.click(screen.getByRole('button', { name: 'Copy stored fingerprint' }))
    await waitFor(() => expect(writeText).toHaveBeenLastCalledWith('SHA256:old-value'))
    fireEvent.click(screen.getByRole('button', { name: 'Copy fingerprint' }))
    await waitFor(() => expect(writeText).toHaveBeenLastCalledWith(FP))
  })

  it('a failed or missing clipboard shows "Copy failed"', async () => {
    vi.stubGlobal('navigator', { clipboard: { writeText: vi.fn(async () => { throw new Error('denied') }) } })
    setupHosts([host()])
    render(<HostsPanel onStatus={() => undefined} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Verify web-1' }))
    await screen.findByTestId('fingerprint')
    fireEvent.click(screen.getByRole('button', { name: 'Copy fingerprint' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Copy fingerprint' }).textContent).toBe('Copy failed'))
    cleanup()
    vi.stubGlobal('navigator', {})
    setupHosts([host()])
    render(<HostsPanel onStatus={() => undefined} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Verify web-1' }))
    await screen.findByTestId('fingerprint')
    fireEvent.click(screen.getByRole('button', { name: 'Copy fingerprint' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Copy fingerprint' }).textContent).toBe('Copy failed'))
  })

  it('the Deployment targets tab copies the command text and the Run tab copies the CNAME name and target', async () => {
    const writeText = clipboard()
    const cfg = validConfig()
    const run = {
      id: 'abcdef0123456789', state: 'DCV_WRITTEN', startedAt: 'x', updatedAt: 'x', oldCertificateId: '1001', reissueSource: 'current',
      warnings: [], notices: [], executing: false, steps: [{ name: 'csr', status: 'ok' }],
      dcv: { hostName: 'h', target: 'dcv.example.net.', fullName: '_abc.example.com', createdByRun: true }
    }
    installHangar([], {
      'tool:cert:getRun': () => run,
      'tool:cert:getConfig': () => ({ config: cfg, targets: { h1: { text: 'line one\nline two', digest: 'd', confirmed: false } }, warnings: {}, credentials: { namecheap: { main: { isSet: false } }, cloudflare: { main: { isSet: false } } } }),
      'core:hosts:list': () => [fullHost('h1', 'edge-1')]
    })
    render(<CertPage />)
    await screen.findByText('_abc.example.com')
    fireEvent.click(screen.getByRole('button', { name: 'Copy CNAME name' }))
    await waitFor(() => expect(writeText).toHaveBeenLastCalledWith('_abc.example.com'))
    fireEvent.click(screen.getByRole('button', { name: 'Copy CNAME target' }))
    await waitFor(() => expect(writeText).toHaveBeenLastCalledWith('dcv.example.net.'))
    fireEvent.click(screen.getByRole('tab', { name: 'Deployment targets' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Review commands of edge-1' }))
    const block = screen.getByLabelText('Commands for edge-1')
    expect(block.textContent).toBe('line one\nline two')
    fireEvent.click(screen.getByRole('button', { name: 'Copy commands for edge-1' }))
    await waitFor(() => expect(writeText).toHaveBeenLastCalledWith('line one\nline two'))
  })

  it('no secret screen has a copy button, and no secret control reveals a value', async () => {
    const status: AuthStatusView = { state: 'NO_PASSWORD', idleTimeoutMinutes: 10, secretsExist: false, migrating: false, migrationFailed: 0, migrationFailedFiles: [], upgradeFailed: 0, upgradeFailedItems: [] }
    installHangar([], {
      'tool:cert:getRun': () => null,
      'tool:cert:getConfig': () => ({ config: validConfig(), targets: {}, warnings: {}, credentials: { namecheap: { main: { isSet: true } }, cloudflare: { main: { isSet: false } } } }),
      'core:auth:status': () => ({ ...status, state: 'UNLOCKED' }),
      'core:hosts:list': () => []
    })
    render(<CertPage />)
    fireEvent.click(await screen.findByRole('tab', { name: 'Configuration' }))
    await screen.findByLabelText('Namecheap API key')
    expect(copyButtons()).toHaveLength(0)
    // a stored credential is never put into an input: the field holds the fixed mask, and only typed text can be shown
    expect((screen.getByLabelText('Namecheap API key') as HTMLInputElement).value).toBe('******')
    expect(document.body.textContent).not.toContain('wxyz')
    expect(screen.queryByRole('button', { name: /reveal/i })).toBeNull()
    cleanup()
    render(<SecurityTab onStatus={() => undefined} />)
    expect(copyButtons()).toHaveLength(0)
    cleanup()
    render(<SetPasswordScreen status={status} onDone={() => undefined} />)
    expect(copyButtons()).toHaveLength(0)
    cleanup()
    render(<LockScreen status={{ ...status, state: 'LOCKED' }} onChange={() => undefined} />)
    expect(copyButtons()).toHaveLength(0)
    cleanup()
    setupHosts([host()])
    render(<HostsPanel onStatus={() => undefined} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Edit web-1' }))
    expect(copyButtons()).toHaveLength(0)
    expect(document.querySelectorAll('input[type="password"]').length).toBeGreaterThan(0)
  })
})

describe('app icon', () => {
  it('is decorative (empty alt) on the set-password screen, the lock screen and the sidebar', async () => {
    const status: AuthStatusView = { state: 'NO_PASSWORD', idleTimeoutMinutes: 10, secretsExist: false, migrating: false, migrationFailed: 0, migrationFailedFiles: [], upgradeFailed: 0, upgradeFailedItems: [] }
    const check = (img: HTMLImageElement | null) => {
      expect(img).toBeTruthy()
      expect(img?.getAttribute('alt')).toBe('')
      expect(img?.getAttribute('src')).toMatch(/app-icon/)
    }
    render(<SetPasswordScreen status={status} onDone={() => undefined} />)
    check(document.querySelector('img.mascot'))
    cleanup()
    render(<LockScreen status={{ ...status, state: 'LOCKED' }} onChange={() => undefined} />)
    check(document.querySelector('img.mascot'))
    cleanup()
    installHangar([{ id: 'cert', title: 'Certificates', status: 'ok' }], { 'tool:cert:getRun': () => null, 'tool:cert:getConfig': () => ({ config: validConfig() }), 'core:hosts:list': () => [] })
    render(<App />)
    await screen.findByRole('navigation', { name: 'Tools' })
    check(document.querySelector('.sidebar .brand img'))
    expect(document.querySelector('.sidebar .brand')?.textContent).toBe('Hangar 6½')
  })
})

describe('certificates page', () => {
  const baseRun = (): RunView =>
    ({
      id: 'abcdef0123456789', state: 'DEPLOYING', startedAt: 'x', updatedAt: 'x', oldCertificateId: '1001', reissueSource: 'current',
      warnings: [], notices: [], executing: false,
      steps: [{ name: 'deploy', status: 'failed' }]
    }) as unknown as RunView
  const okHost = { status: 'ok', at: 'x', steps: [] }

  const stored = (hosts: Record<string, unknown>) => ({ version: 'v', certificateId: '2002', names: ['*.example.com'], notBefore: '2026-01-01T00:00:00.000Z', issuedAt: '2026-01-02T00:00:00.000Z', notAfter: '2027-01-02T00:00:00.000Z', targets: [], hosts, executing: false, current: false })

  it('host cards show the host name; the id is the fallback; equal names both show', async () => {
    installHangar([], {
      'tool:cert:getRun': () => null,
      'tool:cert:getCertificate': () => stored({ h1: okHost, h2: okHost, h3: okHost, gone: okHost }),
      'core:hosts:list': () => [fullHost('h1', 'web-1'), fullHost('h2', 'web-1'), fullHost('h3', 'db-1')]
    })
    render(<CertPage />)
    const cards = await screen.findByRole('list', { name: 'Hosts' })
    await waitFor(() => expect(within(cards).getAllByRole('listitem').map((li) => li.querySelector('strong')?.textContent)).toEqual(['web-1', 'web-1', 'db-1', 'gone']))
  })

  it('without a readable hosts list the ids are shown', async () => {
    installHangar([], { 'tool:cert:getRun': () => null, 'tool:cert:getCertificate': () => stored({ h1: okHost }) })
    render(<CertPage />)
    const cards = await screen.findByRole('list', { name: 'Hosts' })
    expect(within(cards).getByText('h1')).toBeTruthy()
  })

  it('the abandon confirmation is an in-page box: Escape and "Keep run" cancel it and focus returns to "Abandon run"', async () => {
    const h = installHangar([], { 'tool:cert:getRun': () => baseRun(), 'tool:cert:abandonRun': () => baseRun(), 'core:hosts:list': () => [] })
    render(<CertPage />)
    for (const how of ['escape', 'keep'] as const) {
      fireEvent.click(await screen.findByRole('button', { name: 'Abandon run' }))
      expect(screen.queryByRole('dialog')).toBeNull()
      const keep = await screen.findByRole('button', { name: 'Keep run' })
      expect(document.activeElement).toBe(keep)
      if (how === 'escape') fireEvent.keyDown(keep, { key: 'Escape' })
      else fireEvent.click(keep)
      const again = await screen.findByRole('button', { name: 'Abandon run' })
      await waitFor(() => expect(document.activeElement).toBe(again))
    }
    expect(h.count('tool:cert:abandonRun')).toBe(0)
    await act(async () => undefined)
  })
})

describe('shared status, reset and copy behaviour', () => {
  it('each banner and badge tone has its own hidden icon next to its text (B-ui 133)', () => {
    const shapes = (['success', 'error', 'warning', 'neutral'] as const).map((tone) => {
      const { container, unmount } = render(<><Banner tone={tone}>banner</Banner><Badge tone={tone}>badge</Badge></>)
      const icons = [...container.querySelectorAll('svg')]
      expect(icons.map((s) => s.getAttribute('aria-hidden'))).toEqual(['true', 'true'])
      expect(container.textContent).toBe('bannerbadge')
      const shape = icons[0]!.innerHTML
      unmount()
      return shape
    })
    expect(new Set(shapes).size).toBe(4)
  })

  it('every icon name draws its own geometry (B-ui 173)', () => {
    const names: IconName[] = ['check', 'x', 'warn', 'err', 'info', 'ok', 'dash', 'spin', 'hour', 'lock', 'down', 'copy', 'eye', 'eyeoff']
    const shapes = names.map((name) => {
      const { container, unmount } = render(<Icon name={name} />)
      const shape = container.querySelector('svg')!.innerHTML
      unmount()
      return shape
    })
    expect(shapes.every((s) => s !== '')).toBe(true)
    expect(new Set(shapes).size).toBe(names.length)
  })

  it('while the reset runs its button is disabled and a second submit sends nothing (B-ui 212)', async () => {
    let release = () => {}
    const h = installHangar([], {
      'core:auth:reset': () => new Promise<void>((r) => (release = r)),
      'core:auth:status': () => ({ state: 'NO_PASSWORD' })
    })
    render(<LockScreen status={{ state: 'LOCKED' } as AuthStatusView} onChange={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: 'Forgot the password?' }))
    fireEvent.change(screen.getByLabelText('Type RESET to confirm'), { target: { value: 'RESET' } })
    const button = screen.getByRole('button', { name: 'Erase all data and reset' }) as HTMLButtonElement
    fireEvent.click(button)
    await waitFor(() => expect(button.disabled).toBe(true))
    fireEvent.submit(screen.getByRole('form', { name: 'Reset' }))
    expect(h.count('core:auth:reset')).toBe(1)
    await act(async () => release())
  })

  it('"Copied" turns back into "Copy" after about two seconds (B-ui 294)', async () => {
    vi.stubGlobal('navigator', { clipboard: { writeText: async () => {} } })
    vi.useFakeTimers()
    try {
      render(<CopyButton text="abc" what="thing" />)
      const button = screen.getByRole('button', { name: 'Copy thing' })
      await act(async () => void fireEvent.click(button))
      expect(button.textContent).toBe('Copied')
      await act(async () => void (await vi.advanceTimersByTimeAsync(2500)))
      expect(button.textContent).toBe('Copy')
    } finally {
      vi.useRealTimers()
    }
  })
})
