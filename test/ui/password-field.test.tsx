// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { HostsPanel } from '../../src/shared/ui/HostsPanel'
import { Root } from '../../src/renderer/Root'
import CertPage from '../../src/tools/cert/ui/Page'
import type { AuthStatusView } from '../../src/shared/api-types'
import { validConfig } from '../helpers/cert-kit'
import { fail, installHangar } from '../helpers/fake-hangar'

afterEach(cleanup)

const status = (over: Partial<AuthStatusView> = {}): AuthStatusView => ({ state: 'LOCKED', idleTimeoutMinutes: 10, secretsExist: false, migrating: false, migrationFailed: 0, migrationFailedFiles: [], upgradeFailed: 0, upgradeFailedItems: [], ...over })
const tool = { id: 'cert', title: 'Certificates', status: 'ok' as const }

function world(initial: AuthStatusView, extra: Record<string, (p: unknown) => unknown> = {}) {
  const w = { current: initial, emit: (() => {}) as (c: string, p: unknown) => void }
  const h = installHangar([tool], {
    'core:auth:status': () => w.current,
    'core:hosts:list': () => [],
    'tool:cert:getRun': () => null,
    'tool:cert:getConfig': () => null,
    ...extra
  })
  w.emit = h.emit
  return { h, w }
}

const input = (label: string) => screen.getByLabelText(label) as HTMLInputElement
const type = (label: string, value: string) => fireEvent.change(input(label), { target: { value } })
const toggles = () => screen.queryAllByRole('button', { name: /^(Show|Hide) password$/ })
const hiddenUser = (root: ParentNode = document) => root.querySelector<HTMLInputElement>('input[name="username"]')

describe('show and hide password', () => {
  it('the unlock field: hidden by default, the button toggles text and name and exposes the pressed state', async () => {
    world(status())
    render(<Root />)
    await screen.findByRole('heading', { name: 'Locked' })
    const field = input('Password')
    expect(field.type).toBe('password')
    const show = screen.getByRole('button', { name: 'Show password' })
    expect(show.getAttribute('type')).toBe('button')
    expect(show.getAttribute('aria-pressed')).toBe('false')
    type('Password', 'typed-secret-1')
    fireEvent.click(show)
    expect(input('Password').type).toBe('text')
    expect(input('Password').value).toBe('typed-secret-1')
    const hide = screen.getByRole('button', { name: 'Hide password' })
    expect(hide.getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(hide)
    expect(input('Password').type).toBe('password')
    expect(screen.getByRole('button', { name: 'Show password' }).getAttribute('aria-pressed')).toBe('false')
  })

  it('the accessible name of the field stays the label text; the button is outside the label, after the input, before submit', async () => {
    world(status())
    render(<Root />)
    await screen.findByRole('heading', { name: 'Locked' })
    const field = input('Password')
    const label = field.closest('label')!
    expect(label.textContent).toBe('Password')
    expect(label.querySelector('button')).toBeNull()
    const toggle = screen.getByRole('button', { name: 'Show password' })
    const submit = screen.getByRole('button', { name: 'Unlock' })
    expect(field.compareDocumentPosition(toggle) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(toggle.compareDocumentPosition(submit) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(toggle.hasAttribute('tabindex')).toBe(false)
  })

  it('spell checking and automatic correction are off while text is shown', async () => {
    world(status())
    render(<Root />)
    await screen.findByRole('heading', { name: 'Locked' })
    // type first: a click in the same moment the screen appears can come before the field's first effect, which hides an
    // empty field again and so undoes the click
    type('Password', 'typed-secret-1')
    fireEvent.click(screen.getByRole('button', { name: 'Show password' }))
    const f = input('Password')
    expect(f.type).toBe('text')
    expect(f.getAttribute('spellcheck')).toBe('false')
    expect(f.getAttribute('autocapitalize')).toBe('off')
    expect(f.getAttribute('autocorrect')).toBe('off')
  })

  it('returns to hidden when the value becomes empty, including after a wrong unlock clears it', async () => {
    world(status(), { 'core:auth:unlock': () => fail('WRONG_PASSWORD', 'Wrong password') })
    render(<Root />)
    await screen.findByRole('heading', { name: 'Locked' })
    type('Password', 'wrong-one-123')
    fireEvent.click(screen.getByRole('button', { name: 'Show password' }))
    expect(input('Password').type).toBe('text')
    fireEvent.click(screen.getByRole('button', { name: 'Unlock' }))
    await screen.findByText('Wrong password')
    expect(input('Password').value).toBe('')
    await waitFor(() => expect(input('Password').type).toBe('password'))
    expect(screen.getByRole('button', { name: 'Show password' })).toBeTruthy()
    // deleting all text by hand does the same
    type('Password', 'abc')
    fireEvent.click(screen.getByRole('button', { name: 'Show password' }))
    type('Password', '')
    await waitFor(() => expect(input('Password').type).toBe('password'))
  })

  it('a failed submit that keeps the typed text keeps the shown state', async () => {
    const { h } = world(status({ state: 'NO_PASSWORD' }))
    render(<Root />)
    await screen.findByRole('heading', { name: 'Set a password' })
    type('Password', 'abc'); type('Repeat password', 'abc')
    fireEvent.click(screen.getAllByRole('button', { name: 'Show password' })[0]!)
    fireEvent.click(screen.getByRole('button', { name: 'Set password' }))
    await screen.findByRole('alert')
    expect(h.count('core:auth:setup')).toBe(0)
    expect(input('Password').type).toBe('text')
    expect(input('Password').value).toBe('abc')
  })

  it('a successful setup unmounts the screen: the next lock screen shows the field hidden and empty', async () => {
    const { w } = world(status({ state: 'NO_PASSWORD' }), { 'core:auth:setup': () => { w.current = status({ state: 'UNLOCKED' }) } })
    render(<Root />)
    await screen.findByRole('heading', { name: 'Set a password' })
    type('Password', 'valid-pass-1'); type('Repeat password', 'valid-pass-1')
    for (const b of screen.getAllByRole('button', { name: 'Show password' })) fireEvent.click(b)
    fireEvent.click(screen.getByRole('button', { name: 'Set password' }))
    await screen.findByRole('button', { name: 'Certificates' })
    expect(toggles()).toHaveLength(0)
    w.current = status({ state: 'LOCKED' })
    w.emit('core:auth:state', { state: 'LOCKED' })
    await screen.findByRole('heading', { name: 'Locked' })
    expect(input('Password').type).toBe('password')
    expect(input('Password').value).toBe('')
  })

  it('locking while a password is shown in the change form leaves nothing shown on the next screens', async () => {
    const { w } = world(status({ state: 'UNLOCKED' }))
    render(<Root />)
    fireEvent.click(await screen.findByRole('button', { name: 'Settings' }))
    fireEvent.click(await screen.findByRole('tab', { name: 'Security' }))
    type('New password', 'typed-new-1')
    fireEvent.click(screen.getAllByRole('button', { name: 'Show password' })[1]!)
    expect(input('New password').type).toBe('text')
    w.current = status({ state: 'LOCKED' })
    w.emit('core:auth:state', { state: 'LOCKED' })
    await screen.findByRole('heading', { name: 'Locked' })
    expect(screen.queryByLabelText('New password')).toBeNull()
    expect(input('Password').type).toBe('password')
    expect(document.body.innerHTML).not.toContain('typed-new-1')
  })

  it('after a successful password change the shown fields are hidden and empty again', async () => {
    world(status({ state: 'UNLOCKED' }), { 'core:auth:changePassword': () => undefined })
    render(<Root />)
    fireEvent.click(await screen.findByRole('button', { name: 'Settings' }))
    fireEvent.click(await screen.findByRole('tab', { name: 'Security' }))
    type('Current password', 'old-pass-123'); type('New password', 'new-pass-123'); type('Repeat new password', 'new-pass-123')
    for (const b of screen.getAllByRole('button', { name: 'Show password' })) fireEvent.click(b)
    expect(input('New password').type).toBe('text')
    fireEvent.click(screen.getByRole('button', { name: 'Change password' }))
    await waitFor(() => expect(input('New password').value).toBe(''))
    for (const l of ['Current password', 'New password', 'Repeat new password']) expect(input(l).type).toBe('password')
    expect(toggles()).toHaveLength(3)
  })
})

describe('password manager support', () => {
  it('set-password form: autocomplete new-password, a hidden username field, no length cap, paste is not blocked', async () => {
    world(status({ state: 'NO_PASSWORD' }))
    render(<Root />)
    await screen.findByRole('heading', { name: 'Set a password' })
    for (const l of ['Password', 'Repeat password']) {
      const f = input(l)
      expect(f.getAttribute('autocomplete')).toBe('new-password')
      expect(f.hasAttribute('maxlength')).toBe(false)
      expect(f.readOnly).toBe(false)
      expect(f.disabled).toBe(false)
      expect(fireEvent.paste(f, { clipboardData: { getData: () => 'pasted-1234' } })).toBe(true)
    }
    const form = screen.getByRole('form', { name: 'Set password' })
    const u = hiddenUser(form)!
    expect(u.getAttribute('autocomplete')).toBe('username')
    expect(u.value).toBe('hangar')
    expect(u.getAttribute('tabindex')).toBe('-1')
    expect(u.getAttribute('aria-hidden')).toBe('true')
    expect(u.readOnly).toBe(true)
    expect(u.classList.contains('sr-only')).toBe(true)
    expect(u.hidden).toBe(false)
    expect(form.querySelectorAll('input[name="username"]')).toHaveLength(1)
    // the field is not part of the accessible tree and its value is in no visible text
    expect(screen.queryByRole('textbox')).toBeNull()
    expect(document.body.textContent).not.toContain('hangar')
  })

  it('unlock form: current-password, hidden username, no length rule and no cap: a 40-character password is sent as typed', async () => {
    const { h } = world(status(), { 'core:auth:unlock': () => fail('WRONG_PASSWORD', 'Wrong password') })
    render(<Root />)
    await screen.findByRole('heading', { name: 'Locked' })
    expect(input('Password').getAttribute('autocomplete')).toBe('current-password')
    expect(input('Password').hasAttribute('maxlength')).toBe(false)
    expect(hiddenUser(screen.getByRole('form', { name: 'Unlock' }))?.value).toBe('hangar')
    const long = 'x'.repeat(40)
    type('Password', long)
    fireEvent.click(screen.getByRole('button', { name: 'Unlock' }))
    await screen.findByText('Wrong password')
    expect(h.calls.find((c) => c.channel === 'core:auth:unlock')?.payload).toEqual({ password: long })
  })

  it('change-password form: current-password for the current one, new-password for the others, hidden username, no length cap or check on the current one', async () => {
    const { h } = world(status({ state: 'UNLOCKED' }), { 'core:auth:changePassword': () => undefined })
    render(<Root />)
    fireEvent.click(await screen.findByRole('button', { name: 'Settings' }))
    fireEvent.click(await screen.findByRole('tab', { name: 'Security' }))
    expect(input('Current password').getAttribute('autocomplete')).toBe('current-password')
    expect(input('New password').getAttribute('autocomplete')).toBe('new-password')
    expect(input('Repeat new password').getAttribute('autocomplete')).toBe('new-password')
    for (const l of ['Current password', 'New password', 'Repeat new password']) expect(input(l).hasAttribute('maxlength')).toBe(false)
    expect(hiddenUser(screen.getByRole('form', { name: 'Change password' }))?.value).toBe('hangar')
    const old = 'o'.repeat(40)
    type('Current password', old); type('New password', 'new-pass-123'); type('Repeat new password', 'new-pass-123')
    fireEvent.click(screen.getByRole('button', { name: 'Change password' }))
    await waitFor(() => expect(h.count('core:auth:changePassword')).toBe(1))
    expect(h.calls.find((c) => c.channel === 'core:auth:changePassword')?.payload).toEqual({ oldPassword: old, newPassword: 'new-pass-123' })
  })
})

describe('stored secrets are never revealed', () => {
  it('the credential inputs of the certificate tool show only the mask when a value is stored; the host-secret input of a new host is a hidden password input that is never autofilled', async () => {
    installHangar([], {
      'tool:cert:getRun': () => null,
      'tool:cert:getConfig': () => ({ config: validConfig(), targets: {}, warnings: {}, credentials: { namecheap: { main: { isSet: true } }, cloudflare: { main: { isSet: true } } } }),
      'core:hosts:list': () => []
    })
    render(<CertPage />)
    fireEvent.click(await screen.findByRole('tab', { name: 'Configuration' }))
    for (const label of ['Namecheap API key', 'Cloudflare token']) {
      const field = (await screen.findByLabelText(label)) as HTMLInputElement
      expect(field.type).toBe('password')
      expect(field.value).toBe('******')
    }
    // the show and hide control only reveals the mask or what was typed in this visit: one per input
    expect(toggles()).toHaveLength(2)
    expect(document.querySelector('input[name="username"]')).toBeNull()
    cleanup()
    installHangar([], { 'core:hosts:list': () => [], 'core:hosts:probeHostKey': () => ({ fingerprint: 'SHA256:z' }) })
    render(<HostsPanel onStatus={() => undefined} />)
    await screen.findByText('No hosts yet.')
    fireEvent.click(screen.getByRole('button', { name: 'Add host' }))
    const secret = screen.getByLabelText(/Password \(optional\)|Key passphrase/) as HTMLInputElement
    expect(secret.type).toBe('password')
    expect(secret.getAttribute('autocomplete')).toBe('new-password')
    expect(secret.value).toBe('')
    // the host secret has no show and hide control, before and after typing
    fireEvent.change(secret, { target: { value: 'typed-9' } })
    expect(secret.type).toBe('password')
    expect(screen.queryByRole('button', { name: /(Show|Hide) password/ })).toBeNull()
  })
})

describe('what a password screen shows', () => {
  it('a typed password exists only as the value of its field, hidden or shown (UA2-B-003)', async () => {
    const typed = ['zq', 'typed', 'value', '9'].join('-')
    world(status())
    render(<Root />)
    await screen.findByRole('heading', { name: 'Locked' })
    type('Password', typed)
    const leaks = () =>
      [...document.querySelectorAll('*')].flatMap((el) => [...el.attributes].filter((a) => !(el === input('Password') && a.name === 'value') && a.value.includes(typed)))
    for (const shown of [false, true]) {
      if (shown) fireEvent.click(toggles()[0]!)
      expect(document.body.textContent).not.toContain(typed)
      expect(leaks()).toEqual([])
    }
  })

  it('the RESET phrase is a plain text field without autocomplete and without a show control (UA2-B-042)', async () => {
    world(status())
    render(<Root />)
    fireEvent.click(await screen.findByRole('button', { name: 'Forgot the password?' }))
    const phrase = input('Type RESET to confirm')
    expect([phrase.type, phrase.getAttribute('autocomplete')]).toEqual(['text', 'off'])
    expect(toggles()).toHaveLength(1) // the one of the unlock field
  })

  it('the set-password screen states the length rule before anything is typed (UA2-B-050)', async () => {
    world(status({ state: 'NO_PASSWORD' }))
    render(<Root />)
    await screen.findByRole('heading', { name: 'Set a password' })
    expect(document.body.textContent).toContain('Choose 6 to 20 characters')
  })
})
