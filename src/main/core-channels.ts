import type { Host } from '../shared/ipc'
import { LOG_PAGE_SIZE } from '../shared/api-types'
import type { HostFormInput, HostView } from '../shared/api-types'
import { HostNotFoundError, HostRemovalError, HostValidationError, type HostsService } from './core/hosts'
import { LogsError, type LogsService } from './core/logs'
import { MAX_SECRET_LENGTH, MIN_SECRET_LENGTH, SecretsError, type SecretsService } from './core/secrets'
import type { SshService } from './core/ssh'
import { SshError } from './core/ssh'
import { Dispatcher, IpcFailure } from './dispatcher'

export interface CoreChannelDeps {
  dispatcher: Dispatcher
  hosts: HostsService
  secrets: SecretsService
  ssh: Pick<SshService, 'probeHostKey'>
  logs: LogsService
}

const FINGERPRINT = /^SHA256:[A-Za-z0-9+/]{43}$/

function asRecord(payload: unknown): Record<string, unknown> {
  return typeof payload === 'object' && payload !== null ? (payload as Record<string, unknown>) : {}
}

function str(payload: unknown, key: string): string {
  const v = asRecord(payload)[key]
  if (typeof v !== 'string') throw new IpcFailure('BAD_REQUEST', `${key} is required`)
  return v
}

function num(payload: unknown, key: string): number | undefined {
  const v = asRecord(payload)[key]
  return typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : undefined
}

/** Maps service errors to IPC failures the renderer can display. */
function mapError(e: unknown): never {
  if (e instanceof IpcFailure) throw e
  if (e instanceof HostValidationError) throw new IpcFailure('VALIDATION', e.message, e.fields)
  if (e instanceof HostRemovalError) throw new IpcFailure('REFUSED', e.message)
  if (e instanceof HostNotFoundError) throw new IpcFailure('NOT_FOUND', e.message)
  if (e instanceof SecretsError) throw new IpcFailure(e.code, e.message)
  if (e instanceof SshError) throw new IpcFailure(e.code, e.message)
  if (e instanceof LogsError) throw new IpcFailure('LOGS', e.message)
  const code = (e as { code?: unknown })?.code
  if (code === 'CORRUPT' || code === 'UNKNOWN_VERSION' || code === 'READ_ONLY') {
    throw new IpcFailure('UNREADABLE_FILE', e instanceof Error ? e.message : 'file is not readable')
  }
  throw e
}

function wrap<T>(fn: (payload: unknown) => Promise<T> | T): (payload: unknown) => Promise<T> {
  return async (payload) => {
    try {
      return await fn(payload)
    } catch (e) {
      return mapError(e)
    }
  }
}

function toInput(payload: unknown): HostFormInput {
  const p = asRecord(payload)
  return {
    name: p.name as string,
    address: p.address as string,
    port: p.port as number | '',
    user: p.user as string,
    auth: p.auth as HostFormInput['auth'],
    jumpHostId: typeof p.jumpHostId === 'string' && p.jumpHostId !== '' ? p.jumpHostId : undefined,
    tags: Array.isArray(p.tags) ? (p.tags as string[]) : [],
    useSudo: p.useSudo as boolean | undefined,
    // absent keeps the stored secret, the empty string removes it
    secret: typeof p.secret === 'string' ? p.secret : undefined
  }
}

/**
 * Registers the `core:hosts:*` and `core:logs:*` channels as thin handlers over the
 * scaffold services. No handler returns a secret value.
 */
export function registerCoreChannels(deps: CoreChannelDeps): void {
  const { dispatcher: d, hosts, secrets, ssh, logs } = deps
  /** Fingerprints returned by the last probe per host; only these can be confirmed. */
  const probed = new Map<string, string>()
  /** Counts updates per host; a probe that started before an update must not be recorded after it. */
  const generation = new Map<string, number>()
  const generationOf = (id: string) => generation.get(id) ?? 0
  const bump = (id: string) => generation.set(id, generationOf(id) + 1)

  const secretNameOf = (host: Host) => `host.${host.id}.${host.auth.type === 'key' ? 'passphrase' : 'password'}`

  async function hostView(host: Host): Promise<HostView> {
    return { ...host, secretIsSet: await secrets.has(secretNameOf(host)) }
  }

  /** Checks a new host secret before anything is changed (host record, other secrets). */
  function checkHostSecret(secret: string | undefined): void {
    if (secret === undefined || secret === '') return
    const message =
      secret.length < MIN_SECRET_LENGTH
        ? `A secret needs at least ${MIN_SECRET_LENGTH} characters`
        : secret.length > MAX_SECRET_LENGTH
          ? `A secret can have at most ${MAX_SECRET_LENGTH} characters`
          : undefined
    if (message) throw new IpcFailure('VALIDATION', message, { secret: message })
  }

  async function saveHostSecret(host: Host, secret: string | undefined): Promise<void> {
    // The secret of the other auth type is stale after an auth type change.
    const other = `host.${host.id}.${host.auth.type === 'key' ? 'password' : 'passphrase'}`
    // both are asked for before either is waited for, so that removing or changing the host meanwhile comes after them
    const removed = secrets.delete(other)
    const changed = secret === undefined ? undefined : secret === '' ? secrets.delete(secretNameOf(host)) : secrets.set(secretNameOf(host), secret)
    await Promise.all([removed, changed])
  }

  /**
   * Rethrows with the fields the page decides from: `hostId` when the host record is stored, `secret` when the secret
   * was not. Code and message are kept.
   */
  function failWith(e: unknown, extra: { hostId?: string; secret?: boolean }): never {
    let mapped: unknown = e
    try {
      mapError(e)
    } catch (thrown) {
      mapped = thrown
    }
    const message = mapped instanceof Error ? mapped.message : String(mapped)
    const own = (mapped as { code?: unknown } | null)?.code
    // the same codes the dispatcher would answer for an error without fields
    const code = mapped instanceof IpcFailure ? mapped.code : own === 'LOCKED' || own === 'MIGRATING' ? own : 'INTERNAL'
    const fields = { ...(mapped instanceof IpcFailure ? mapped.fields : undefined) }
    if (extra.hostId) fields.hostId = extra.hostId
    if (extra.secret) fields.secret = message
    throw new IpcFailure(code, message, fields)
  }

  d.registerCore('core:hosts:list', wrap(async () => Promise.all((await hosts.list()).map(hostView))))

  d.registerCore(
    'core:hosts:create',
    wrap(async (payload) => {
      const input = toInput(payload)
      checkHostSecret(input.secret)
      const host = await hosts.create(input)
      try {
        await saveHostSecret(host, input.secret)
      } catch (e) {
        // do not leave a host behind whose secret could not be stored
        let stayed: string | undefined
        try {
          await hosts.remove(host.id)
        } catch {
          // a removal that throws may still have taken the host out of the list (the secrets are deleted afterwards)
          if ((await hosts.knownIds())?.includes(host.id)) stayed = host.id
        }
        failWith(e, { hostId: stayed, secret: true })
      }
      return hostView(host).catch((e: unknown) => failWith(e, { hostId: host.id }))
    })
  )

  d.registerCore(
    'core:hosts:update',
    wrap(async (payload) => {
      const id = str(payload, 'id')
      const input = toInput(payload)
      checkHostSecret(input.secret)
      await hosts.get(id) // unknown host: fail before anything else
      const host = await hosts.update(id, input)
      probed.delete(id) // every update discards what the last probe returned
      bump(id) // and makes any probe still in flight stale
      await saveHostSecret(host, input.secret).catch((e: unknown) => failWith(e, { hostId: id, secret: true }))
      return hostView(host).catch((e: unknown) => failWith(e, { hostId: id }))
    })
  )

  d.registerCore(
    'core:hosts:remove',
    wrap(async (payload) => {
      const id = str(payload, 'id')
      await hosts.remove(id)
      probed.delete(id)
      bump(id)
    })
  )

  d.registerCore(
    'core:hosts:probeHostKey',
    wrap(async (payload) => {
      const id = str(payload, 'id')
      const started = generationOf(id)
      const fingerprint = await ssh.probeHostKey(id)
      if (generationOf(id) !== started) throw new IpcFailure('STALE_PROBE', 'The host was changed while probing; probe it again')
      probed.set(id, fingerprint)
      return { fingerprint }
    })
  )

  d.registerCore(
    'core:hosts:confirmHostKey',
    wrap(async (payload) => {
      const id = str(payload, 'id')
      const fingerprint = str(payload, 'fingerprint')
      if (!FINGERPRINT.test(fingerprint)) throw new IpcFailure('BAD_REQUEST', 'not a SHA-256 fingerprint')
      // only the value the server really presented in the last probe can be stored
      if (probed.get(id) !== fingerprint) throw new IpcFailure('NOT_PROBED', 'probe the host key again before confirming')
      const host = await hosts.setHostKeyFingerprint(id, fingerprint)
      probed.delete(id)
      return hostView(host)
    })
  )

  d.registerCore('core:logs:listMonths', wrap(() => logs.listMonths()))

  d.registerCore(
    'core:logs:listOperations',
    wrap((payload) =>
      logs.listOperations({ month: str(payload, 'month'), cursor: num(payload, 'cursor'), limit: num(payload, 'limit') ?? LOG_PAGE_SIZE })
    )
  )

  d.registerCore(
    'core:logs:read',
    wrap((payload) => logs.read(str(payload, 'operationId'), { offset: num(payload, 'offset'), limit: num(payload, 'limit') ?? LOG_PAGE_SIZE }))
  )
}
