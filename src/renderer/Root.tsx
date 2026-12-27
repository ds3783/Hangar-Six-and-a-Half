import { useCallback, useEffect, useRef, useState } from 'react'
import { MIGRATION_FAILED_NOTE, UPGRADE_FAILED_NOTE, type AuthStatusView, type StatusEvent } from '../shared/api-types'
import { App } from './App'
import { call } from '../shared/ui/api'
import { LockScreen } from './LockScreen'
import { SetPasswordScreen } from './SetPasswordScreen'

/**
 * Chooses between the set-password screen, the lock screen and the app shell. The shell is rendered only
 * while unlocked and under a new key after every unlock, so locking unmounts it and discards all of its
 * state (typed values, open dialogs, loaded lists); nothing of the old session is kept here.
 */
export function Root() {
  const [status, setStatus] = useState<AuthStatusView | undefined>()
  const [loadError, setLoadError] = useState<string | undefined>()
  const session = useRef(0)
  const last = useRef<string | undefined>(undefined)

  const refresh = useCallback(async () => {
    try {
      const s = await call<AuthStatusView>('core:auth:status')
      if (s.state === 'UNLOCKED' && last.current !== 'UNLOCKED') session.current += 1
      last.current = s.state
      setStatus(s)
      setLoadError(undefined)
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : String(e))
    }
  }, [])

  useEffect(() => {
    void refresh()
    return window.hangar.on('core:auth:state', () => void refresh())
  }, [refresh])

  if (loadError) return <main className="h6 fatal">Cannot read the lock state: {loadError}</main>
  if (!status) return <main className="h6 fatal">Loading…</main>
  if (status.state === 'NO_PASSWORD') return <SetPasswordScreen status={status} onDone={refresh} />
  if (status.state === 'LOCKED') return <LockScreen status={status} onChange={refresh} />
  // the failed items that are files and folders (paths relative to the data folder): all but the names of stored
  // credentials and the fallback for a conversion that ended unexpectedly
  const failedPaths = status.upgradeFailedItems.filter((i) => !i.startsWith('cert.') && i !== 'upgrade')
  // after a migration with failures the status bar says so (and which files), until the next message replaces it
  const migrationNote: StatusEvent | undefined =
    status.migrationFailed > 0
      ? { level: 'warn', text: `${MIGRATION_FAILED_NOTE}${status.migrationFailedFiles.length > 0 ? ` Affected: ${status.migrationFailedFiles.slice(0, 5).join(', ')}.` : ''}` }
      : status.upgradeFailed > 0
        ? { level: 'warn', text: `${UPGRADE_FAILED_NOTE}${failedPaths.length > 0 ? ` Affected: ${failedPaths.slice(0, 5).join(', ')}.` : ''}` }
        : undefined
  return <App key={session.current} initialStatus={migrationNote} />
}
