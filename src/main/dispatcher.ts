import { fail, hasValidChannelShape, ok } from '../shared/ipc'
import type { IpcAccess, IpcResult } from '../shared/ipc'

export interface ChannelMeta {
  access: IpcAccess
}

export type Handler = (payload: unknown) => unknown | Promise<unknown>

/** A guard runs before every handler. It returns normally to allow the call, or throws to reject it. */
export type Guard = (channel: string, meta: ChannelMeta) => void | Promise<void>

/** Throw from a handler or guard to return a specific error code to the caller. */
export class IpcFailure extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly fields?: Record<string, string>
  ) {
    super(message)
    this.name = 'IpcFailure'
  }
}

export class DuplicateChannelError extends Error {
  constructor(public readonly channel: string) {
    super(`IPC channel registered twice: ${channel}`)
    this.name = 'DuplicateChannelError'
  }
}

export class InvalidChannelError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'InvalidChannelError'
  }
}

/** What a tool sees: short action names only; the dispatcher adds the `tool:<id>:` prefix. */
export interface ScopedIpc {
  handle(action: string, handler: Handler, meta?: Partial<ChannelMeta>): void
  /** Sends an event to the renderer on `tool:<id>:<action>`. */
  emit(action: string, payload: unknown): void
}

const ACTION = /^[a-z][A-Za-z0-9]*$/
const TOOL_ID = /^[a-z][a-z0-9-]*$/

interface Entry {
  handler: Handler
  meta: ChannelMeta
}

/**
 * The only place IPC handlers are registered. Pure logic: it knows nothing about Electron.
 * The Electron glue calls `dispatch` for every renderer call.
 */
export class Dispatcher {
  private readonly entries = new Map<string, Entry>()
  private readonly guards: Guard[] = []

  constructor(
    private readonly redact: (text: string) => string = (t) => t,
    private readonly sendEvent: (channel: string, payload: unknown) => void = () => {}
  ) {}

  addGuard(guard: Guard): void {
    this.guards.push(guard)
  }

  /** Registers a shell-service channel, `core:<service>:<action>`. */
  registerCore(channel: string, handler: Handler, meta: Partial<ChannelMeta> = {}): void {
    if (!channel.startsWith('core:') || !hasValidChannelShape(channel)) {
      throw new InvalidChannelError(`not a core channel name: ${channel}`)
    }
    this.add(channel, handler, meta)
  }

  /** Returns the registration handle for one tool. */
  scoped(toolId: string): ScopedIpc {
    if (!TOOL_ID.test(toolId)) throw new InvalidChannelError(`invalid tool id: ${toolId}`)
    return {
      handle: (action, handler, meta = {}) => {
        if (!ACTION.test(action)) throw new InvalidChannelError(`invalid action name: ${action}`)
        this.add(`tool:${toolId}:${action}`, handler, meta)
      },
      emit: (action, payload) => {
        if (!ACTION.test(action)) throw new InvalidChannelError(`invalid action name: ${action}`)
        this.sendEvent(`tool:${toolId}:${action}`, payload)
      }
    }
  }

  /** Removes every channel of one tool (used when a tool fails part-way through registration). */
  unregisterTool(toolId: string): void {
    const prefix = `tool:${toolId}:`
    for (const channel of [...this.entries.keys()]) {
      if (channel.startsWith(prefix)) this.entries.delete(channel)
    }
  }

  /** Main-to-renderer event on a core channel. */
  emitCore(channel: string, payload: unknown): void {
    this.sendEvent(channel, payload)
  }

  /** Every registered channel with its metadata. The IPC whitelist is exactly this list. */
  list(): { channel: string; meta: ChannelMeta }[] {
    return [...this.entries].map(([channel, e]) => ({ channel, meta: { ...e.meta } }))
  }

  async dispatch(channel: unknown, payload: unknown): Promise<IpcResult> {
    if (typeof channel !== 'string') return fail('UNKNOWN_CHANNEL', 'unknown channel')
    const entry = this.entries.get(channel)
    if (!entry) return fail('UNKNOWN_CHANNEL', 'unknown channel')
    try {
      for (const guard of this.guards) await guard(channel, entry.meta)
      return ok(await entry.handler(payload))
    } catch (e) {
      if (e instanceof IpcFailure) return fail(e.code, this.redact(e.message), e.fields && this.redactFields(e.fields))
      const message = e instanceof Error ? e.message : String(e)
      // the key is not available, or a migration is running: the same answer wherever the gate refused
      const code = (e as { code?: unknown } | null)?.code
      if (code === 'LOCKED' || code === 'MIGRATING') return fail(code, this.redact(message))
      return fail('INTERNAL', this.redact(message))
    }
  }

  /** A field value can quote an error text, so it is redacted like the message. `hostId` is an id the page needs as it is. */
  private redactFields(fields: Record<string, string>): Record<string, string> {
    return Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, key === 'hostId' ? value : this.redact(value)]))
  }

  private add(channel: string, handler: Handler, meta: Partial<ChannelMeta>): void {
    if (this.entries.has(channel)) throw new DuplicateChannelError(channel)
    this.entries.set(channel, { handler, meta: { access: meta.access ?? 'requires-unlock' } })
  }
}
