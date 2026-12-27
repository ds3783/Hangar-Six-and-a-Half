import { useState, type FormEvent } from 'react'
import { MAX_PASSWORD_LENGTH, MIGRATING_NOTE, MIN_PASSWORD_LENGTH, type AuthStatusView } from '../shared/api-types'
import { Banner } from '../shared/ui/Banner'
import { HiddenUsername, PasswordField } from '../shared/ui/PasswordField'
import appIcon from './assets/app-icon.png'
import { ApiError, call } from '../shared/ui/api'

export function SetPasswordScreen({ status, onDone }: { status: AuthStatusView; onDone: () => Promise<void> | void }) {
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | undefined>()
  const [busy, setBusy] = useState(false)
  const migrating = status.migrating

  async function submit(e: FormEvent) {
    e.preventDefault()
    const length = [...password.normalize('NFC')].length
    if (length < MIN_PASSWORD_LENGTH || length > MAX_PASSWORD_LENGTH) {
      setError(`The password must have ${MIN_PASSWORD_LENGTH} to ${MAX_PASSWORD_LENGTH} characters`)
      return
    }
    if (password !== confirm) {
      setError('The two passwords are not the same')
      return
    }
    setBusy(true)
    setError(undefined)
    try {
      await call('core:auth:setup', { password })
      setPassword('')
      setConfirm('')
      await onDone()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="h6 gate">
      <img className="mascot" alt="" src={appIcon} />
      <div className="col">
      <h1>Set a password</h1>
      <p>The password protects the app and all data stored by it. Choose {MIN_PASSWORD_LENGTH} to {MAX_PASSWORD_LENGTH} characters.</p>
      <Banner tone="neutral" role="note">
        A forgotten password cannot be recovered. The only way back in is a reset, which erases all stored data.
      </Banner>
      {status.secretsExist && (
        <Banner tone="warning" role="alert">
          Warning: secrets are already stored. Setting a password erases all existing stored secrets. Hosts and other data are kept and encrypted with the new password.
        </Banner>
      )}
      <form onSubmit={submit} aria-label="Set password">
        <HiddenUsername />
        <PasswordField label="Password" autoComplete="new-password" value={password} onChange={setPassword} disabled={migrating} />
        <PasswordField label="Repeat password" autoComplete="new-password" value={confirm} onChange={setConfirm} disabled={migrating} />
        {migrating && <Banner tone="neutral" role="status">{MIGRATING_NOTE}</Banner>}
        {error && <Banner tone="error" role="alert">{error}</Banner>}
        <button type="submit" className="btn primary wide" disabled={busy || migrating} aria-busy={busy || migrating || undefined}>Set password</button>
      </form>
      </div>
    </main>
  )
}
