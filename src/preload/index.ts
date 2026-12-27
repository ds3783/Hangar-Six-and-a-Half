import { contextBridge, ipcRenderer } from 'electron'
import { hasValidChannelShape, hasValidEventShape } from '../shared/ipc'
import type { HangarApi, IpcResult, ToolInfo } from '../shared/ipc'

const INVOKE_CHANNEL = 'hangar:invoke'
const EVENT_CHANNEL = 'hangar:event'

/** The whole surface the renderer gets. Main is the authority; these checks only narrow it. */
const api: HangarApi = {
  invoke(channel: string, payload?: unknown): Promise<IpcResult> {
    if (!hasValidChannelShape(channel)) {
      return Promise.resolve({ ok: false, error: { code: 'UNKNOWN_CHANNEL', message: 'unknown channel' } })
    }
    return ipcRenderer.invoke(INVOKE_CHANNEL, channel, payload)
  },
  on(channel: string, listener: (payload: unknown) => void): () => void {
    if (!hasValidEventShape(channel)) throw new Error('unknown event channel')
    const handler = (_event: unknown, ch: string, payload: unknown) => {
      if (ch === channel) listener(payload)
    }
    ipcRenderer.on(EVENT_CHANNEL, handler)
    return () => {
      ipcRenderer.removeListener(EVENT_CHANNEL, handler)
    }
  },
  async listTools(): Promise<ToolInfo[]> {
    const result = (await ipcRenderer.invoke(INVOKE_CHANNEL, 'core:tools:list')) as IpcResult<ToolInfo[]>
    if (!result.ok) throw new Error(result.error.message)
    return result.data
  }
}

contextBridge.exposeInMainWorld('hangar', api)
