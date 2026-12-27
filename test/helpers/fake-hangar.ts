import { vi } from 'vitest'
import type { IpcResult, ToolInfo } from '../../src/shared/ipc'

type Handler = (payload: unknown) => unknown | Promise<unknown>

/** Installs a fake preload bridge on `window`. Handlers return data, or throw {code, message, fields?} for failures. */
export function installHangar(tools: ToolInfo[], handlers: Record<string, Handler> = {}) {
  const calls: Array<{ channel: string; payload: unknown }> = []
  const listeners = new Map<string, Set<(p: unknown) => void>>()
  const invoke = vi.fn(async (channel: string, payload?: unknown): Promise<IpcResult<unknown>> => {
    calls.push({ channel, payload })
    const h = handlers[channel]
    if (!h) return { ok: false, error: { code: 'UNKNOWN_CHANNEL', message: `no handler for ${channel}` } }
    try {
      return { ok: true, data: await h(payload) } as IpcResult<unknown>
    } catch (e) {
      const err = e as { code?: string; message?: string; fields?: Record<string, string> }
      return { ok: false, error: { code: err.code ?? 'INTERNAL', message: err.message ?? String(e), fields: err.fields } }
    }
  })
  ;(window as unknown as { hangar: unknown }).hangar = {
    invoke,
    listTools: async () => tools,
    on: (channel: string, cb: (p: unknown) => void) => {
      if (!listeners.has(channel)) listeners.set(channel, new Set())
      listeners.get(channel)?.add(cb)
      return () => listeners.get(channel)?.delete(cb)
    }
  }
  return {
    calls,
    invoke,
    emit: (channel: string, payload: unknown) => listeners.get(channel)?.forEach((cb) => cb(payload)),
    count: (channel: string) => calls.filter((c) => c.channel === channel).length
  }
}

export function fail(code: string, message: string, fields?: Record<string, string>): never {
  throw Object.assign(new Error(message), { code, fields })
}
