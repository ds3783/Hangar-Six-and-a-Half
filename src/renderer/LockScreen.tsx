import { useEffect, useState, type FormEvent } from 'react'
import { MIGRATING_NOTE, type AuthStatusView } from '../shared/api-types'
import { Banner } from '../shared/ui/Banner'
import { HiddenUsername, PasswordField } from '../shared/ui/PasswordField'
import appIcon from './assets/app-icon.png'
import { ApiError, call } from '../shared/ui/api'

export function LockScreen({ status, onChange }: { status: AuthStatusView; onChange: () => Promise<void> | void }) {
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | undefined>()
  const [wait, setWait] = useState(status.retryAfterSeconds ?? 0)
  const [busy, setBusy] = useState(false)
  const [resetting, setResetting] = useState(false)
  const [phrase, setPhrase] = useState('')
  const damaged = status.error !== undefined
  const migrating = status.migrating

  useEffect(() => {
    setWait(status.retryAfterSeconds ?? 0)
  }, [status.retryAfterSeconds])

  useEffect(() => {
    if (wait <= 0) return
    const timer = setTimeout(() => setWait((w) => Math.max(0, w - 1)), 1000)
    return () => clearTimeout(timer)
  }, [wait])

  async function unlock(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(undefined)
    try {
      await call('core:auth:unlock', { password })
      setPassword('')
      await onChange()
    } catch (err) {
      setPassword('')
      if (err instanceof ApiError) {
        setError(err.message)
        const retry = Number(err.fields?.retryAfterSeconds)
        if (Number.isFinite(retry) && retry > 0) setWait(retry)
      } else setError(String(err))
    } finally {
      setBusy(false)
    }
  }

  async function reset(e: FormEvent) {
    e.preventDefault()
    if (busy || phrase !== 'RESET') return
    setBusy(true)
    setError(undefined)
    try {
      await call('core:auth:reset', { phrase })
      setPhrase('')
      setResetting(false)
      await onChange()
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
      <h1>Locked</h1>
      {damaged && (
        <Banner tone="error" role="alert">
          {status.error}
        </Banner>
      )}
      {!damaged && (
        <form onSubmit={unlock} aria-label="Unlock">
          <HiddenUsername />
          <PasswordField label="Password" autoComplete="current-password" value={password} onChange={setPassword} disabled={migrating} />
          {migrating && <Banner tone="neutral" role="status">{MIGRATING_NOTE}</Banner>}
          {wait > 0 && <Banner tone="warning" role="status">Too many failed attempts. Try again in {wait} s.</Banner>}
          {error && <Banner tone="error" role="alert">{error}</Banner>}
          <button type="submit" className="btn primary wide" disabled={busy || wait > 0 || migrating} aria-busy={busy || migrating || undefined}>Unlock</button>
        </form>
      )}
      {damaged && error && <Banner tone="error" role="alert">{error}</Banner>}
      <p className="centered">
        <button type="button" className="btn text" onClick={() => setResetting((r) => !r)}>Forgot the password?</button>
      </p>
      {resetting && (
        <form onSubmit={reset} aria-label="Reset" className="dialog inline danger">
          <p>
            Reset erases ALL data stored by this app: hosts, certificate configuration, certificates and their private keys, run records, logs,
            API keys, passphrases and passwords. It also removes the password. This cannot be undone.
          </p>
          <label className="field">
            <span>Type RESET to confirm</span>
            <input value={phrase} onChange={(e) => setPhrase(e.target.value)} autoComplete="off" />
          </label>
          <button type="submit" className="btn danger" disabled={busy || phrase !== 'RESET'}>Erase all data and reset</button>
        </form>
      )}
      </div>
    </main>
  )
}
