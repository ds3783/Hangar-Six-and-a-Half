// @vitest-environment jsdom
// The credential fields of the Namecheap and Cloudflare sections (ui-adjustments-6: mask, touch rule, three request states,
// per-credential result) and the conversion texts.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { Root } from '../../src/renderer/Root'
import { NOT_CONVERTED_TEXT, UPGRADE_FAILED_NOTE, type AuthStatusView } from '../../src/shared/api-types'
import CertPage from '../../src/tools/cert/ui/Page'
import { validConfig } from '../helpers/cert-kit'
import { fail, installHangar } from '../helpers/fake-hangar'

afterEach(cleanup)

type Provider = 'namecheap' | 'cloudflare'
type Change = { accountId: string; action: 'set'; value: string } | { accountId: string; action: 'remove' }
type Outcome = { outcome: 'stored' | 'removed' | 'failed'; message?: string }
const MASK = '******'

/** A fake main process: credential state per provider, the real length rule, and every save request recorded. */
function setup(initial: { namecheap?: boolean; cloudflare?: boolean } = {}, over: Record<string, (p: unknown) => unknown> = {}) {
  const state = { namecheap: initial.namecheap ?? false, cloudflare: initial.cloudflare ?? false, sent: [] as Record<string, unknown>[], failNext: false, staleNext: false }
  const view = () => ({ config: validConfig(), targets: {}, warnings: {}, credentials: { namecheap: { main: { isSet: state.namecheap } }, cloudflare: { main: { isSet: state.cloudflare } } } })
  const h = installHangar([], {
    'tool:cert:getRun': () => null,
    'tool:cert:getConfig': view,
    'tool:cert:setConfig': (p) => {
      const request = p as { credentials?: Partial<Record<Provider, Change>> }
      state.sent.push(request as Record<string, unknown>)
      if (state.failNext) {
        state.failNext = false
        throw Object.assign(new Error('The configuration is not valid: targets'), { code: 'VALIDATION' })
      }
      if (state.staleNext) {
        state.staleNext = false
        throw Object.assign(new Error('The certificate id changed'), { code: 'STALE_CONFIG' })
      }
      const out: Partial<Record<Provider, Outcome>> = {}
      for (const provider of ['namecheap', 'cloudflare'] as Provider[]) {
        const c = request.credentials?.[provider]
        if (!c) continue
        if (c.action === 'remove') {
          state[provider] = false
          out[provider] = { outcome: 'removed' }
        } else if (c.value.length < 6) out[provider] = { outcome: 'failed', message: 'a secret needs at least 6 characters' }
        else {
          state[provider] = true
          out[provider] = { outcome: 'stored' }
        }
      }
      return { ...view(), result: { kept: [], credentials: out } }
    },
    'core:hosts:list': () => [],
    ...over
  })
  return { h, state }
}

async function open() {
  render(<CertPage />)
  fireEvent.click(await screen.findByRole('tab', { name: 'Configuration' }))
  await screen.findByLabelText('Namecheap API key')
}

const field = (label: string) => screen.getByLabelText(label) as HTMLInputElement
const type = (label: string, value: string) => fireEvent.change(field(label), { target: { value } })
const save = async (h: ReturnType<typeof setup>['h'], n: number) => {
  fireEvent.click(screen.getByRole('button', { name: 'Save configuration' }))
  await waitFor(() => expect(h.count('tool:cert:setConfig')).toBe(n))
}

describe('credential fields', () => {
  it('a stored credential shows the mask with the description "Stored. Type to replace."; a missing one is empty and has no description', async () => {
    setup({ namecheap: true })
    await open()
    expect(field('Namecheap API key').value).toBe(MASK)
    expect(field('Namecheap API key').type).toBe('password')
    const description = document.getElementById(field('Namecheap API key').getAttribute('aria-describedby') as string) as HTMLElement
    expect(description.textContent).toBe('Stored. Type to replace.')
    // outside the box of the input and the show control, so the control sits inside the input box
    expect(description.closest('.pwfield')).toBeNull()
    expect(field('Namecheap API key').closest('.pwfield')?.querySelector('.pwtoggle')).toBeTruthy()
    expect(field('Cloudflare token').value).toBe('')
    expect(field('Cloudflare token').getAttribute('aria-describedby')).toBeNull()
    // no Save or Clear button and no status line: the one Save configuration saves them
    expect(screen.queryByRole('button', { name: /^(Save|Clear) (Namecheap|Cloudflare)/ })).toBeNull()
    expect(document.body.textContent).not.toMatch(/API key: |token: /)
  })

  it('the show control of a stored credential shows the mask text and nothing else', async () => {
    setup({ namecheap: true })
    await open()
    const group = field('Namecheap API key').closest('.pwfield') as HTMLElement
    fireEvent.click(within(group).getByRole('button', { name: 'Show password' }))
    expect(field('Namecheap API key').type).toBe('text')
    expect(field('Namecheap API key').value).toBe(MASK)
  })

  it('focusing and leaving a stored field without an edit is no touch: the mask returns and the save has no credentials part', async () => {
    const { h } = setup({ namecheap: true })
    await open()
    fireEvent.focus(field('Namecheap API key'))
    expect(field('Namecheap API key').value).toBe('')
    fireEvent.blur(field('Namecheap API key'))
    expect(field('Namecheap API key').value).toBe(MASK)
    await save(h, 1)
    expect(h.calls.find((c) => c.channel === 'tool:cert:setConfig')?.payload).not.toHaveProperty('credentials')
    expect(field('Namecheap API key').value).toBe(MASK)
  })

  it('typed text replaces the stored credential: the request carries one set change, the other provider is absent, the mask returns', async () => {
    const { h, state } = setup({ namecheap: true })
    await open()
    type('Namecheap API key', 'new-value-123')
    expect(field('Namecheap API key').value).toBe('new-value-123')
    await save(h, 1)
    const payload = h.calls.find((c) => c.channel === 'tool:cert:setConfig')?.payload as { credentials: Record<string, unknown> }
    expect(payload.credentials).toEqual({ namecheap: { accountId: 'main', action: 'set', value: 'new-value-123' } })
    expect(Object.keys(payload.credentials)).toEqual(['namecheap'])
    await waitFor(() => expect(field('Namecheap API key').value).toBe(MASK))
    expect(state.namecheap).toBe(true)
    expect(await screen.findByText(/^Configuration saved\./)).toBeTruthy()
  })

  it('a touched field emptied by editing removes the credential; an untouched empty field of a missing credential sends nothing', async () => {
    const { h } = setup({ namecheap: true })
    await open()
    type('Namecheap API key', 'x')
    type('Namecheap API key', '')
    await save(h, 1)
    expect((h.calls.find((c) => c.channel === 'tool:cert:setConfig')?.payload as { credentials: unknown }).credentials).toEqual({ namecheap: { accountId: 'main', action: 'remove' } })
    await waitFor(() => expect(field('Namecheap API key').value).toBe(''))
    expect(field('Namecheap API key').getAttribute('aria-describedby')).toBeNull()
    await save(h, 2)
    expect(h.calls.filter((c) => c.channel === 'tool:cert:setConfig')[1]?.payload).not.toHaveProperty('credentials')
  })

  it('touched and empty on a credential that is not stored sends a remove and shows no error', async () => {
    const { h } = setup()
    await open()
    type('Cloudflare token', 'a')
    type('Cloudflare token', '')
    await save(h, 1)
    expect((h.calls[h.calls.length - 1]?.payload as { credentials: unknown }).credentials).toEqual({ cloudflare: { accountId: 'main', action: 'remove' } })
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('the mask text and six spaces typed by the owner are sent as values, not trimmed and not treated as removal', async () => {
    const { h } = setup()
    await open()
    type('Namecheap API key', MASK)
    type('Cloudflare token', '      ')
    await save(h, 1)
    expect((h.calls[h.calls.length - 1]?.payload as { credentials: unknown }).credentials).toEqual({
      namecheap: { accountId: 'main', action: 'set', value: MASK },
      cloudflare: { accountId: 'main', action: 'set', value: '      ' }
    })
  })

  it('one value too short: its field keeps the typed text and shows the length message, the other credential shows the mask', async () => {
    const { h } = setup({ namecheap: true })
    await open()
    type('Namecheap API key', 'abc')
    type('Cloudflare token', 'cloudflare-value-1')
    await save(h, 1)
    const group = field('Namecheap API key').closest('.fieldgroup') as HTMLElement
    expect(await within(group).findByText('a secret needs at least 6 characters')).toBeTruthy()
    expect(field('Namecheap API key').value).toBe('abc')
    await waitFor(() => expect(field('Cloudflare token').value).toBe(MASK))
    expect(await screen.findByText(/^Configuration saved\./)).toBeTruthy()
    // the next save sends only the credential that is still touched
    await save(h, 2)
    expect((h.calls.filter((c) => c.channel === 'tool:cert:setConfig')[1]?.payload as { credentials: unknown }).credentials).toEqual({ namecheap: { accountId: 'main', action: 'set', value: 'abc' } })
  })

  it('a refused save keeps every typed credential text and stores nothing', async () => {
    const { h, state } = setup()
    await open()
    type('Namecheap API key', 'typed-but-not-saved-1')
    state.failNext = true
    await save(h, 1)
    expect(await screen.findByText('The configuration is not valid: targets')).toBeTruthy()
    expect(field('Namecheap API key').value).toBe('typed-but-not-saved-1')
    expect(state.namecheap).toBe(false)
  })

  it('"Reload configuration" after a stale save discards typed credential texts and shows the masks again', async () => {
    const { h, state } = setup({ namecheap: true })
    await open()
    type('Namecheap API key', 'typed-but-not-saved-1')
    type('Cloudflare token', 'cloudflare-typed-1')
    state.staleNext = true
    await save(h, 1)
    fireEvent.click(await screen.findByRole('button', { name: 'Reload configuration' }))
    await waitFor(() => expect(field('Namecheap API key').value).toBe(MASK))
    expect(field('Cloudflare token').value).toBe('')
  })
})

describe('conversion texts', () => {
  it('a damaged configuration shows the damaged text on the page, not the not-converted sentence', async () => {
    const damaged = 'Certificate configuration data cannot be read (damaged or altered). A reset erases all data and is the only way to start again.'
    installHangar([], {
      'tool:cert:getRun': () => null,
      'tool:cert:getConfig': () => fail('INTERNAL', damaged),
      'core:hosts:list': () => []
    })
    render(<CertPage />)
    fireEvent.click(await screen.findByRole('tab', { name: 'Configuration' }))
    await waitFor(() => expect(document.body.textContent).toContain(damaged))
    expect(document.body.textContent).not.toContain(NOT_CONVERTED_TEXT)
  })

  it('a page whose channels answer NOT_CONVERTED shows the exact text and no reset note', async () => {
    installHangar([], {
      'tool:cert:getRun': () => fail('NOT_CONVERTED', NOT_CONVERTED_TEXT),
      'tool:cert:getConfig': () => fail('NOT_CONVERTED', NOT_CONVERTED_TEXT),
      'core:hosts:list': () => []
    })
    render(<CertPage />)
    fireEvent.click(await screen.findByRole('tab', { name: 'Configuration' }))
    await waitFor(() => expect(document.body.textContent).toContain(NOT_CONVERTED_TEXT))
    expect(document.body.textContent?.toLowerCase()).not.toContain('reset')
  })

  const status = (over: Partial<AuthStatusView>): AuthStatusView => ({ state: 'UNLOCKED', idleTimeoutMinutes: 10, secretsExist: true, migrating: false, migrationFailed: 0, migrationFailedFiles: [], upgradeFailed: 0, upgradeFailedItems: [], ...over })
  const bar = () => (document.querySelector('footer.statusbar')?.textContent ?? '').trim()

  it('the status bar says that some data could not be converted once the app is unlocked, and not before', async () => {
    let current = status({ state: 'LOCKED', upgradeFailed: 1, upgradeFailedItems: ['cert.namecheap.main.apiKey'] })
    installHangar([{ id: 'cert', title: 'Certificates', status: 'ok' }], {
      'core:auth:status': () => current,
      'core:auth:unlock': () => { current = status({ upgradeFailed: 1, upgradeFailedItems: ['cert.namecheap.main.apiKey'] }) },
      'core:hosts:list': () => [],
      'tool:cert:getRun': () => null
    })
    render(<Root />)
    await screen.findByRole('heading', { name: 'Locked' })
    expect(document.body.textContent).not.toContain(UPGRADE_FAILED_NOTE)
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'correct-horse-staple' } })
    fireEvent.click(screen.getByRole('button', { name: 'Unlock' }))
    await waitFor(() => expect(bar()).toContain(UPGRADE_FAILED_NOTE))
    expect(bar()).not.toContain('cert.namecheap')
  })

  it('the note names the files that could not be converted, at most five, and no credential name', async () => {
    const files = ['cert/config.json', 'cert/reminder.json', 'cert/runs/a1.json', 'cert/runs/a2.json', 'cert/runs/a3.json', 'cert/runs/a4.json']
    installHangar([{ id: 'cert', title: 'Certificates', status: 'ok' }], {
      'core:auth:status': () => status({ upgradeFailed: 7, upgradeFailedItems: ['cert.namecheap.main.apiKey', ...files] }),
      'core:hosts:list': () => [],
      'tool:cert:getRun': () => null
    })
    render(<Root />)
    await waitFor(() => expect(bar()).toContain(`Affected: ${files.slice(0, 5).join(', ')}.`))
    expect(bar()).not.toContain('a4')
    expect(bar()).not.toContain('cert.namecheap')
  })

  it('after an unlock that converts, the page loads the fields with the stored mask and the note is gone', async () => {
    let converted = false
    let current = status({ upgradeFailed: 1, upgradeFailedItems: ['cert.namecheap.main.apiKey'] })
    const h = installHangar([{ id: 'cert', title: 'Certificates', status: 'ok' }], {
      'core:auth:status': () => current,
      'core:auth:unlock': () => {
        converted = true
        current = status({})
      },
      'core:hosts:list': () => [],
      'tool:cert:getRun': () => (converted ? null : fail('NOT_CONVERTED', NOT_CONVERTED_TEXT)),
      'tool:cert:getConfig': () =>
        converted ? { config: validConfig(), targets: {}, warnings: {}, credentials: { namecheap: { main: { isSet: true } }, cloudflare: { main: { isSet: true } } } } : fail('NOT_CONVERTED', NOT_CONVERTED_TEXT)
    })
    render(<Root />)
    fireEvent.click(await screen.findByRole('tab', { name: 'Configuration' }))
    await waitFor(() => expect(document.body.textContent).toContain(NOT_CONVERTED_TEXT))
    expect(bar()).toContain(UPGRADE_FAILED_NOTE)
    current = status({ state: 'LOCKED' })
    h.emit('core:auth:state', {})
    fireEvent.change(await screen.findByLabelText('Password'), { target: { value: 'correct-horse-staple' } })
    fireEvent.click(screen.getByRole('button', { name: 'Unlock' }))
    fireEvent.click(await screen.findByRole('tab', { name: 'Configuration' }))
    expect(((await screen.findByLabelText('Namecheap API key')) as HTMLInputElement).value).toBe(MASK)
    expect(field('Cloudflare token').value).toBe(MASK)
    expect(document.body.textContent).not.toContain(NOT_CONVERTED_TEXT)
    expect(bar()).not.toContain(UPGRADE_FAILED_NOTE)
  })
})
