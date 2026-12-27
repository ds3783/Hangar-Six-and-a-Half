import type { AuthService } from './core/auth'
import { AuthError, MIGRATING_TEXT } from './core/auth'
import type { SecretsService } from './core/secrets'
import { Dispatcher, IpcFailure } from './dispatcher'

/** The only channels that work while locked. The lock guard test asserts the set equals exactly these. */
export const ALWAYS_CHANNELS = ['core:auth:status', 'core:auth:setup', 'core:auth:unlock', 'core:auth:reset'] as const

/** Rejects every `requires-unlock` channel while the app is not unlocked. Handlers do not run. */
export function installLockGuard(dispatcher: Dispatcher, auth: Pick<AuthService, 'unlocked'> & { isMigrating?: boolean }): void {
  dispatcher.addGuard((_channel, meta) => {
    if (meta.access !== 'requires-unlock' || auth.unlocked) return
    // during a migration the state is still locked or "no password"; the answer is MIGRATING
    if (auth.isMigrating) throw new IpcFailure('MIGRATING', MIGRATING_TEXT)
    throw new IpcFailure('LOCKED', 'The app is locked')
  })
}

/** Wraps the main-to-renderer event sender: nothing but `core:auth:*` events leaves while locked. */
export function gateEvents(send: (channel: string, payload: unknown) => void, auth: Pick<AuthService, 'unlocked'>) {
  return (channel: string, payload: unknown): void => {
    if (channel.startsWith('core:auth:') || auth.unlocked) send(channel, payload)
  }
}

function record(payload: unknown): Record<string, unknown> {
  return typeof payload === 'object' && payload !== null ? (payload as Record<string, unknown>) : {}
}

async function guarded<T>(fn: () => Promise<T> | T): Promise<T> {
  try {
    return await fn()
  } catch (e) {
    if (e instanceof AuthError) {
      throw new IpcFailure(e.code, e.message, e.retryAfterSeconds !== undefined ? { retryAfterSeconds: String(e.retryAfterSeconds) } : undefined)
    }
    throw e
  }
}

export function registerAuthChannels(dispatcher: Dispatcher, auth: AuthService, secrets: Pick<SecretsService, 'mayHaveEntries'>): void {
  dispatcher.registerCore(
    'core:auth:status',
    () =>
      guarded(async () => {
        const status = await auth.status()
        // for the erase warning on the set-password screen; an unreadable file counts as "may exist"
        let secretsExist = false
        if (status.state === 'NO_PASSWORD') secretsExist = await secrets.mayHaveEntries().catch(() => true)
        return { ...status, secretsExist }
      }),
    { access: 'always' }
  )
  dispatcher.registerCore('core:auth:setup', (p) => guarded(() => auth.setup(record(p).password)), { access: 'always' })
  dispatcher.registerCore('core:auth:unlock', (p) => guarded(() => auth.unlock(record(p).password)), { access: 'always' })
  dispatcher.registerCore('core:auth:reset', (p) => guarded(() => auth.reset(record(p).phrase)), { access: 'always' })
  dispatcher.registerCore('core:auth:lock', () => guarded(() => auth.lock()))
  dispatcher.registerCore('core:auth:changePassword', (p) =>
    guarded(() => auth.changePassword(record(p).oldPassword, record(p).newPassword))
  )
  dispatcher.registerCore('core:auth:setIdleTimeout', (p) => guarded(() => auth.setIdleTimeout(record(p).minutes)))
}
