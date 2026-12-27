import type { IpcError } from '../ipc'

/** A failed IPC call: carries the code and, for validation errors, the message per field. */
export class ApiError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly fields?: Record<string, string>
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

function toError(error: IpcError): ApiError {
  return new ApiError(error.code, error.message, error.fields)
}

/** Calls a channel through the preload bridge and returns its data, or throws ApiError. */
export async function call<T>(channel: string, payload?: unknown): Promise<T> {
  const result = await window.hangar.invoke(channel, payload)
  if (!result.ok) throw toError(result.error)
  return result.data as T
}
