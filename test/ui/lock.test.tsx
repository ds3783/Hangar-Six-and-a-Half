// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { Root } from '../../src/renderer/Root'
import type { AuthStatusView } from '../../src/shared/api-types'
import { validConfig } from '../helpers/cert-kit'
import { fail, installHangar } from '../helpers/fake-hangar'

afterEach(cleanup)

const PW = 'correct-horse-staple'
const status = (over: Partial<AuthStatusView> = {}): AuthStatusView => ({ state: 'LOCKED', idleTimeoutMinutes: 10, secretsExist: false, migrating: false, migrationFailed: 0, migrationFailedFiles: [], upgradeFailed: 0, upgradeFailedItems: [], ...over })
const tool = { id: 'cert', title: 'Certificates', status: 'ok' as const }

/** A tiny stand-in for the main process lock state, driving core:auth:* answers and events. */
function world(initial: AuthStatusView, extra: Record<string, (p: unknown) => unknown> = {}) {
  const w = { current: initial, emit: (() => {}) as (c: string, p: unknown) => void }
  const set = (s: Partial<AuthStatusView>) => {
    w.current = { ...w.current, ...s }
    w.emit('core:auth:state', { state: w.current.state })
  }
  const h = installHangar([tool], {
    'core:auth:status': () => w.current,
    'core:hosts:list': () => [],
    'tool:cert:getRun': () => null,
    ...extra
  })
  w.emit = h.emit
  return { h, w, set }
}

const type = (label: string | RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })

describe('set-password screen', () => {
  it('is shown instead of the app when no password exists; no tool is visible', async () => {
    world(status({ state: 'NO_PASSWORD' }))
    render(<Root />)
    expect(await screen.findByRole('heading', { name: 'Set a password' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Certificates' })).toBeNull()
    expect(screen.getByText(/forgotten password cannot be recovered/)).toBeTruthy()
  })

  it('shows the erase warning only when secrets exist', async () => {
    world(status({ state: 'NO_PASSWORD', secretsExist: true }))
    render(<Root />)
    expect((await screen.findByText(/erases all existing stored secrets/)).textContent).toContain('Warning')
    cleanup()
    world(status({ state: 'NO_PASSWORD', secretsExist: false }))
    render(<Root />)
    await screen.findByRole('heading', { name: 'Set a password' })
    expect(screen.queryByText(/erases all existing stored secrets/)).toBeNull()
  })

  it('rejects wrong lengths and a mismatch locally without calling setup', async () => {
    const { h } = world(status({ state: 'NO_PASSWORD' }))
    render(<Root />)
    await screen.findByRole('heading', { name: 'Set a password' })
    type('Password', 'a'.repeat(5)); type('Repeat password', 'a'.repeat(5))
    fireEvent.click(screen.getByRole('button', { name: 'Set password' }))
    expect((await screen.findByRole('alert')).textContent).toContain('6 to 20')
    type('Password', 'a'.repeat(21)); type('Repeat password', 'a'.repeat(21))
    fireEvent.click(screen.getByRole('button', { name: 'Set password' }))
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('6 to 20'))
    type('Password', PW); type('Repeat password', PW + 'x')
    fireEvent.click(screen.getByRole('button', { name: 'Set password' }))
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('not the same'))
    expect(h.count('core:auth:setup')).toBe(0)
  })

  it('a valid password calls setup and then shows the app; the typed password is gone from the page', async () => {
    const { h, w } = world(status({ state: 'NO_PASSWORD' }), {
      'core:auth:setup': () => { w.current = status({ state: 'UNLOCKED' }) }
    })
    render(<Root />)
    await screen.findByRole('heading', { name: 'Set a password' })
    type('Password', PW); type('Repeat password', PW)
    fireEvent.click(screen.getByRole('button', { name: 'Set password' }))
    expect(await screen.findByRole('button', { name: 'Certificates' })).toBeTruthy()
    expect(h.calls.find((c) => c.channel === 'core:auth:setup')?.payload).toEqual({ password: PW })
    expect(document.body.innerHTML).not.toContain(PW)
  })

  it('shows the error of the main process (for example a rejected setup)', async () => {
    world(status({ state: 'NO_PASSWORD' }), { 'core:auth:setup': () => fail('BAD_STATE', 'A password is already set') })
    render(<Root />)
    await screen.findByRole('heading', { name: 'Set a password' })
    type('Password', PW); type('Repeat password', PW)
    fireEvent.click(screen.getByRole('button', { name: 'Set password' }))
    expect(await screen.findByText('A password is already set')).toBeTruthy()
  })
})

describe('lock screen', () => {
  it('replaces the whole shell: no sidebar, no tool, no settings', async () => {
    world(status())
    render(<Root />)
    expect(await screen.findByRole('heading', { name: 'Locked' })).toBeTruthy()
    expect(screen.queryByRole('navigation')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Certificates' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Settings' })).toBeNull()
  })

  it('a wrong password shows the error and clears the input; the correct one unlocks', async () => {
    const { w } = world(status(), {
      'core:auth:unlock': (p) => {
        if ((p as { password: string }).password !== PW) fail('WRONG_PASSWORD', 'Wrong password')
        w.current = status({ state: 'UNLOCKED' })
      }
    })
    render(<Root />)
    await screen.findByRole('heading', { name: 'Locked' })
    type('Password', 'not the password')
    fireEvent.click(screen.getByRole('button', { name: 'Unlock' }))
    expect(await screen.findByText('Wrong password')).toBeTruthy()
    expect((screen.getByLabelText('Password') as HTMLInputElement).value).toBe('')
    type('Password', PW)
    fireEvent.click(screen.getByRole('button', { name: 'Unlock' }))
    expect(await screen.findByRole('button', { name: 'Certificates' })).toBeTruthy()
  })

  it('shows the lockout, disables Unlock and counts down', async () => {
    const { h } = world(status(), { 'core:auth:unlock': () => fail('THROTTLED', 'Too many failed attempts. Try again in 3 s', { retryAfterSeconds: '3' }) })
    render(<Root />)
    await screen.findByRole('heading', { name: 'Locked' })
    type('Password', 'whatever password')
    fireEvent.click(screen.getByRole('button', { name: 'Unlock' }))
    expect((await screen.findByRole('status')).textContent).toContain('3 s')
    expect((screen.getByRole('button', { name: 'Unlock' }) as HTMLButtonElement).disabled).toBe(true)
    await waitFor(() => expect(screen.getByRole('status').textContent).toContain('2 s'), { timeout: 2500 })
    expect(h.count('core:auth:unlock')).toBe(1)
  })

  it('a lockout that survived a restart is shown from the status', async () => {
    world(status({ retryAfterSeconds: 42 }))
    render(<Root />)
    expect((await screen.findByRole('status')).textContent).toContain('42 s')
  })

  it('a damaged credential file shows the error, offers no unlock, and still offers reset', async () => {
    world(status({ error: 'The credential file is damaged.' }))
    render(<Root />)
    expect((await screen.findByRole('alert')).textContent).toContain('damaged')
    expect(screen.queryByRole('button', { name: 'Unlock' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Forgot the password?' }))
    expect(screen.getByRole('button', { name: 'Erase all data and reset' })).toBeTruthy()
  })

  // ui-redesign (decision 2): the button is disabled until the text is exactly RESET, so the wrong-phrase
  // rejection is no longer reachable from this screen; it stays covered at the channel level (auth-channels).
  it('reset warns what is erased; the button is disabled until exactly RESET, then sends it', async () => {
    const { h, w } = world(status(), {
      'core:auth:reset': (p) => {
        if ((p as { phrase: string }).phrase !== 'RESET') fail('BAD_PHRASE', 'Type RESET to confirm')
        w.current = status({ state: 'NO_PASSWORD' })
      }
    })
    render(<Root />)
    fireEvent.click(await screen.findByRole('button', { name: 'Forgot the password?' }))
    const text = screen.getByRole('form', { name: 'Reset' }).textContent ?? ''
    expect(text).toContain(
      'Reset erases ALL data stored by this app: hosts, certificate configuration, certificates and their private keys, run records, logs, API keys, passphrases and passwords. It also removes the password. This cannot be undone.'
    )
    expect(text).not.toContain('Hosts and certificate records are kept')
    const button = screen.getByRole('button', { name: 'Erase all data and reset' }) as HTMLButtonElement
    expect(button.disabled).toBe(true)
    for (const wrong of ['reset', 'RESET ', ' RESET', 'RESE']) {
      type('Type RESET to confirm', wrong)
      expect(button.disabled).toBe(true)
    }
    fireEvent.submit(screen.getByRole('form', { name: 'Reset' }))
    expect(h.calls.find((c) => c.channel === 'core:auth:reset')).toBeUndefined()
    type('Type RESET to confirm', 'RESET')
    expect(button.disabled).toBe(false)
    fireEvent.click(button)
    expect(await screen.findByRole('heading', { name: 'Set a password' })).toBeTruthy()
    expect(h.calls.find((c) => c.channel === 'core:auth:reset')?.payload).toEqual({ phrase: 'RESET' })
  })
})

describe('locking discards all session state', () => {
  it('a lock event replaces the shell by the lock screen; after unlock the shell starts fresh and typed values are gone', async () => {
    const { w, set } = world(status({ state: 'UNLOCKED' }), {
      'core:auth:unlock': () => { w.current = status({ state: 'UNLOCKED' }) },
      'tool:cert:getConfig': () => ({ config: validConfig(), targets: {}, warnings: {}, credentials: { namecheap: { main: { isSet: false } }, cloudflare: { main: { isSet: false } } } })
    })
    render(<Root />)
    fireEvent.click(await screen.findByRole('tab', { name: 'Configuration' }))
    const input = await screen.findByLabelText('Namecheap API key')
    fireEvent.change(input, { target: { value: 'typed-secret-value-1' } })
    expect((input as HTMLInputElement).value).toBe('typed-secret-value-1')

    act(() => set({ state: 'LOCKED' }))
    expect(await screen.findByRole('heading', { name: 'Locked' })).toBeTruthy()
    // nothing of the old shell may be left in the document, visible or hidden
    expect(document.querySelector('.shell, nav, [role="tablist"]')).toBeNull()
    expect(Array.from(document.querySelectorAll('input')).some((i) => i.value === 'typed-secret-value-1')).toBe(false)
    expect(screen.queryByRole('tab', { name: 'Configuration', hidden: true })).toBeNull()

    type('Password', PW)
    fireEvent.click(screen.getByRole('button', { name: 'Unlock' }))
    // the shell is new: first tool page, not the Configuration tab, no typed value
    expect(await screen.findByRole('tablist', { name: 'Certificate views' })).toBeTruthy()
    expect(screen.queryByLabelText('Namecheap API key')).toBeNull()
    fireEvent.click(await screen.findByRole('tab', { name: 'Configuration' }))
    expect(((await screen.findByLabelText('Namecheap API key')) as HTMLInputElement).value).toBe('')
  })

  it('"Lock now" calls core:auth:lock', async () => {
    const { h } = world(status({ state: 'UNLOCKED' }), { 'core:auth:lock': () => undefined })
    render(<Root />)
    fireEvent.click(await screen.findByRole('button', { name: 'Lock now' }))
    await waitFor(() => expect(h.count('core:auth:lock')).toBe(1))
  })

  it('an open host dialog does not survive a lock', async () => {
    const { set } = world(status({ state: 'UNLOCKED' }), {
      'tool:cert:getConfig': () => ({ config: validConfig(), targets: {}, warnings: {}, credentials: { namecheap: { main: { isSet: false } }, cloudflare: { main: { isSet: false } } } })
    })
    render(<Root />)
    fireEvent.click(await screen.findByRole('tab', { name: 'Deployment targets' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Add host' }))
    expect(screen.getByRole('form', { name: 'Add host' })).toBeTruthy()
    act(() => set({ state: 'LOCKED' }))
    await screen.findByRole('heading', { name: 'Locked' })
    expect(screen.queryByRole('form', { name: 'Add host', hidden: true })).toBeNull()
    expect(document.querySelector('.shell')).toBeNull()
  })
})

describe('security settings', () => {
  it('saves the idle timeout and shows the server error for an out-of-range value', async () => {
    const { h } = world(status({ state: 'UNLOCKED', idleTimeoutMinutes: 10 }), {
      'core:auth:setIdleTimeout': (p) => {
        const m = (p as { minutes: number }).minutes
        if (!(m >= 1 && m <= 60)) fail('VALIDATION', 'The timeout must be a whole number from 1 to 60 minutes')
        return m
      }
    })
    render(<Root />)
    fireEvent.click(await screen.findByRole('button', { name: 'Settings' }))
    fireEvent.click(await screen.findByRole('tab', { name: 'Security' }))
    await waitFor(() => expect((screen.getByLabelText(/Lock after/) as HTMLInputElement).value).toBe('10'))
    type(/Lock after/, '61')
    fireEvent.click(screen.getByRole('button', { name: 'Save timeout' }))
    expect(await screen.findByText(/whole number from 1 to 60/)).toBeTruthy()
    type(/Lock after/, '30')
    fireEvent.click(screen.getByRole('button', { name: 'Save timeout' }))
    await waitFor(() => expect(h.calls.filter((c) => c.channel === 'core:auth:setIdleTimeout').map((c) => c.payload)).toEqual([{ minutes: 61 }, { minutes: 30 }]))
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Auto-lock timeout saved'))
  })

  it('change password: sends old and new, clears the fields, and shows a wrong-old-password error', async () => {
    let wrong = true
    const { h } = world(status({ state: 'UNLOCKED' }), {
      'core:auth:changePassword': () => {
        if (wrong) fail('WRONG_PASSWORD', 'Wrong password')
      }
    })
    render(<Root />)
    fireEvent.click(await screen.findByRole('button', { name: 'Settings' }))
    fireEvent.click(await screen.findByRole('tab', { name: 'Security' }))
    type('Current password', 'old password value'); type('New password', 'a brand new password'); type('Repeat new password', 'a brand new password')
    fireEvent.click(screen.getByRole('button', { name: 'Change password' }))
    expect(await screen.findByText('Wrong password')).toBeTruthy()
    wrong = false
    type('Current password', 'old password value')
    fireEvent.click(screen.getByRole('button', { name: 'Change password' }))
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Password changed'))
    expect((screen.getByLabelText('New password') as HTMLInputElement).value).toBe('')
    expect(h.calls.filter((c) => c.channel === 'core:auth:changePassword')).toHaveLength(2)
  })

  it('change password rejects a short new password and a mismatch locally', async () => {
    const { h } = world(status({ state: 'UNLOCKED' }))
    render(<Root />)
    fireEvent.click(await screen.findByRole('button', { name: 'Settings' }))
    fireEvent.click(await screen.findByRole('tab', { name: 'Security' }))
    type('Current password', 'old password value'); type('New password', 'short'); type('Repeat new password', 'short')
    fireEvent.click(screen.getByRole('button', { name: 'Change password' }))
    expect((await screen.findByRole('alert')).textContent).toContain('6 to 20')
    type('New password', 'a brand new password'); type('Repeat new password', 'different one here')
    fireEvent.click(screen.getByRole('button', { name: 'Change password' }))
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('not the same'))
    expect(h.count('core:auth:changePassword')).toBe(0)
  })
})

describe('data encryption texts and the migration', () => {
  it('set-password screen: the exact note and warning texts of the spec; the intro names all data', async () => {
    world(status({ state: 'NO_PASSWORD', secretsExist: true }))
    render(<Root />)
    await screen.findByRole('heading', { name: 'Set a password' })
    const page = document.body.textContent ?? ''
    expect(page).toContain('A forgotten password cannot be recovered. The only way back in is a reset, which erases all stored data.')
    expect(page).toContain('Warning: secrets are already stored. Setting a password erases all existing stored secrets. Hosts and other data are kept and encrypted with the new password.')
    expect(page).toContain('The password protects the app and all data stored by it.')
    expect(page).not.toContain('erases all stored secrets.')
  })

  it('while migrating, the set-password form is disabled and says "Encrypting existing data. Keep the app open."', async () => {
    const { set } = world(status({ state: 'NO_PASSWORD' }))
    render(<Root />)
    await screen.findByRole('heading', { name: 'Set a password' })
    expect(screen.queryByText('Encrypting existing data. Keep the app open.')).toBeNull()
    set({ migrating: true })
    expect((await screen.findByText('Encrypting existing data. Keep the app open.')).textContent).toBeTruthy()
    expect((screen.getByLabelText('Password') as HTMLInputElement).disabled).toBe(true)
    expect((screen.getByLabelText('Repeat password') as HTMLInputElement).disabled).toBe(true)
    const toggles = screen.getAllByRole('button', { name: 'Show password' }) as HTMLButtonElement[]
    expect(toggles.map((b) => b.disabled)).toEqual([true, true])
    expect((screen.getByRole('button', { name: 'Set password' }) as HTMLButtonElement).disabled).toBe(true)
    set({ migrating: false })
    await waitFor(() => expect(screen.queryByText('Encrypting existing data. Keep the app open.')).toBeNull())
    expect((screen.getByLabelText('Password') as HTMLInputElement).disabled).toBe(false)
  })

  it('while migrating, the lock screen is disabled and says so; the form comes back when it ends', async () => {
    const { set } = world(status())
    render(<Root />)
    await screen.findByRole('heading', { name: 'Locked' })
    set({ migrating: true })
    await screen.findByText('Encrypting existing data. Keep the app open.')
    expect((screen.getByLabelText('Password') as HTMLInputElement).disabled).toBe(true)
    expect((screen.getByRole('button', { name: 'Show password' }) as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByRole('button', { name: 'Unlock' }) as HTMLButtonElement).disabled).toBe(true)
    set({ migrating: false })
    await waitFor(() => expect((screen.getByRole('button', { name: 'Unlock' }) as HTMLButtonElement).disabled).toBe(false))
  })

  it('after a migration with failures the status bar says so and names the files; without failures it says Ready', async () => {
    world(status({ state: 'UNLOCKED', migrationFailed: 2, migrationFailedFiles: ['hosts.json', 'cert/config.json'] }))
    render(<Root />)
    const bar = await screen.findByRole('status')
    await waitFor(() => expect(bar.textContent).toContain('Some existing data could not be encrypted. It will be retried at the next unlock.'))
    expect(bar.textContent).toContain('hosts.json, cert/config.json')
    cleanup()
    world(status({ state: 'UNLOCKED' }))
    render(<Root />)
    await waitFor(() => expect(document.querySelector('footer.statusbar')?.textContent).toContain('Ready'))
  })

  it('the old reset wording is gone from the screen', async () => {
    world(status())
    render(<Root />)
    fireEvent.click(await screen.findByRole('button', { name: 'Forgot the password?' }))
    const page = document.body.textContent ?? ''
    expect(page).not.toContain('Erase secrets and reset')
    expect(page).not.toContain('Hosts and certificate records are kept')
  })
})
