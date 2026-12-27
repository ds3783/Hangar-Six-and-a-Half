// Types and pure helpers shared by main, preload and renderer. No side effects.

export type IpcAccess = 'requires-unlock' | 'always'

export interface IpcError {
  code: string
  message: string
  /** Per-field messages for validation errors. */
  fields?: Record<string, string>
}

export type IpcResult<T = unknown> = { ok: true; data: T } | { ok: false; error: IpcError }

export interface ToolInfo {
  id: string
  title: string
  status: 'ok' | 'failed'
  error?: string
}

export type SecretKind = 'apiKey' | 'passphrase' | 'password'

export interface SecretStatus {
  isSet: boolean
  last4?: string
}

export type HostAuth = { type: 'key'; keyPath: string } | { type: 'password' }

export interface Host {
  id: string
  name: string
  address: string
  port: number
  user: string
  auth: HostAuth
  hostKeyFingerprint: string
  jumpHostId?: string
  tags: string[]
  /** Deployment runs on this host as root through `sudo`. Absent means off. */
  useSudo?: boolean
}

const CORE_CHANNEL = /^core:[a-z][A-Za-z0-9]*:[a-z][A-Za-z0-9]*$/
const TOOL_CHANNEL = /^tool:[a-z][a-z0-9-]*:[a-z][A-Za-z0-9]*$/

/** True when `channel` has the shape of a shell-service or tool channel. Narrowing only; main decides. */
export function hasValidChannelShape(channel: unknown): channel is string {
  return typeof channel === 'string' && (CORE_CHANNEL.test(channel) || TOOL_CHANNEL.test(channel))
}

const CORE_EVENT = /^core:[a-z][A-Za-z0-9]*(:[A-Za-z0-9]+)?$/
const TOOL_EVENT = /^tool:[a-z][a-z0-9-]*:[a-z][A-Za-z0-9]*$/

/** Main-to-renderer events: `core:<name>[:<detail>]` or `tool:<toolId>:<action>`. */
export function hasValidEventShape(channel: unknown): channel is string {
  return typeof channel === 'string' && (CORE_EVENT.test(channel) || TOOL_EVENT.test(channel))
}

export function ok<T>(data: T): IpcResult<T> {
  return { ok: true, data }
}

export function fail(code: string, message: string, fields?: Record<string, string>): IpcResult<never> {
  return { ok: false, error: fields ? { code, message, fields } : { code, message } }
}

/** The surface preload exposes to the renderer as `window.hangar`. */
export interface HangarApi {
  invoke(channel: string, payload?: unknown): Promise<IpcResult>
  on(channel: string, listener: (payload: unknown) => void): () => void
  listTools(): Promise<ToolInfo[]>
}
