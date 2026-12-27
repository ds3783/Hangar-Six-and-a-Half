import { useEffect, useState, type FormEvent } from 'react'
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH, type AuthStatusView, type StatusEvent } from '../shared/api-types'
import { Banner } from '../shared/ui/Banner'
import { HiddenUsername, PasswordField } from '../shared/ui/PasswordField'
import { ApiError, call } from '../shared/ui/api'

export function SecurityTab({ onStatus }: { onStatus: (s: StatusEvent) => void }) {
  const [minutes, setMinutes] = useState('')
  const [timeoutError, setTimeoutError] = useState<string | undefined>()
  const [oldPassword, setOldPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [repeat, setRepeat] = useState('')
  const [passwordError, setPasswordError] = useState<string | undefined>()

  useEffect(() => {
    call<AuthStatusView>('core:auth:status').then(
      (s) => setMinutes(String(s.idleTimeoutMinutes)),
      (e) => setTimeoutError(e instanceof Error ? e.message : String(e))
    )
  }, [])

  async function saveTimeout(e: FormEvent) {
    e.preventDefault()
    setTimeoutError(undefined)
    try {
      await call('core:auth:setIdleTimeout', { minutes: minutes.trim() === '' ? NaN : Number(minutes) })
      onStatus({ level: 'info', text: 'Auto-lock timeout saved' })
    } catch (err) {
      setTimeoutError(err instanceof ApiError ? err.message : String(err))
    }
  }

  async function changePassword(e: FormEvent) {
    e.preventDefault()
    setPasswordError(undefined)
    if (newPassword !== repeat) {
      setPasswordError('The two new passwords are not the same')
      return
    }
    const length = [...newPassword.normalize('NFC')].length
    if (length < MIN_PASSWORD_LENGTH || length > MAX_PASSWORD_LENGTH) {
      setPasswordError(`The password must have ${MIN_PASSWORD_LENGTH} to ${MAX_PASSWORD_LENGTH} characters`)
      return
    }
    try {
      await call('core:auth:changePassword', { oldPassword, newPassword })
      setOldPassword('')
      setNewPassword('')
      setRepeat('')
      onStatus({ level: 'info', text: 'Password changed' })
    } catch (err) {
      setOldPassword('')
      setPasswordError(err instanceof ApiError ? err.message : String(err))
    }
  }

  return (
    <div>
      <form onSubmit={saveTimeout} aria-label="Auto-lock" className="card">
        <h2>Auto-lock</h2>
        <label className="field">
          <span>Lock after this many idle minutes (1-60)</span>
          <input value={minutes} onChange={(e) => setMinutes(e.target.value)} inputMode="numeric" />
        </label>
        {timeoutError && <Banner tone="error" role="alert">{timeoutError}</Banner>}
        <button type="submit" className="btn primary">Save timeout</button>
      </form>
      <form onSubmit={changePassword} aria-label="Change password" className="card">
        <h2>Change password</h2>
        <HiddenUsername />
        <PasswordField label="Current password" autoComplete="current-password" value={oldPassword} onChange={setOldPassword} />
        <PasswordField label="New password" autoComplete="new-password" value={newPassword} onChange={setNewPassword} />
        <PasswordField label="Repeat new password" autoComplete="new-password" value={repeat} onChange={setRepeat} />
        {passwordError && <Banner tone="error" role="alert">{passwordError}</Banner>}
        <button type="submit" className="btn primary">Change password</button>
      </form>
    </div>
  )
}
