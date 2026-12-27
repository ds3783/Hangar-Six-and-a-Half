import type { SecretKind, SecretStatus } from '../../shared/ipc'
import { SecretsError, type SecretsService } from './secrets'

/** One segment of a local name: 1 to 64 characters of letters, digits, `_` and `-`, starting with a letter or digit. */
const SEGMENT = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/
/** Longest stored name, owner prefix included. */
export const MAX_STORED_NAME_LENGTH = 160
/** Owners the core keeps for itself: `host` is the family of the host secrets. */
export const RESERVED_OWNERS: readonly string[] = ['host', 'core']

/**
 * The secrets of one tool. It takes local names and adds the owner prefix itself, so a tool cannot express a name of
 * another owner (design `tool-secrets` 3.1). Nothing here returns a value to a channel: `write` and `clear` answer the status only.
 */
export interface ToolSecrets {
  has(local: string): Promise<boolean>
  /** The value, for the main process of the tool only. Never put it into a channel answer. */
  get(local: string): Promise<string>
  describe(local: string, kind: SecretKind): Promise<SecretStatus>
  write(local: string, value: string, kind: SecretKind): Promise<SecretStatus>
  clear(local: string, kind: SecretKind): Promise<SecretStatus>
  /** Removes every name that starts with `localPrefix`, which must end with a dot (so `a.main.` never touches `a.main2.`). */
  deleteByPrefix(localPrefix: string): Promise<void>
}

function bad(): never {
  throw new SecretsError('BAD_NAME', 'invalid secret name')
}

function segmentsOk(text: string): boolean {
  return text.split('.').every((s) => SEGMENT.test(s))
}

export function createToolSecrets(owner: string, secrets: SecretsService): ToolSecrets {
  const stored = (local: string): string => {
    if (typeof local !== 'string' || !segmentsOk(local)) return bad()
    const name = `${owner}.${local}`
    if (name.length > MAX_STORED_NAME_LENGTH) return bad()
    return name
  }
  // every method is async: a bad name is a rejected promise, never a synchronous throw
  return {
    has: async (local) => secrets.has(stored(local)),
    get: async (local) => secrets.get(stored(local)),
    describe: async (local, kind) => secrets.describe(stored(local), kind),
    write: async (local, value, kind) => secrets.write(stored(local), value, kind),
    clear: async (local, kind) => secrets.clear(stored(local), kind),
    deleteByPrefix: async (localPrefix) => {
      if (typeof localPrefix !== 'string' || !localPrefix.endsWith('.')) return bad()
      const prefix = `${owner}.${localPrefix}`
      if (!segmentsOk(localPrefix.slice(0, -1)) || prefix.length > MAX_STORED_NAME_LENGTH) return bad()
      await secrets.deleteByPrefix(prefix)
    }
  }
}
