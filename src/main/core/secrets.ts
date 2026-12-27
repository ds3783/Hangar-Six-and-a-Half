import type { SecretKind, SecretStatus } from '../../shared/ipc'
import { readFile, rm } from 'node:fs/promises'
import type { CryptoBackend } from './crypto-backend'
import { createMemoryDataCipher, type DataCipher } from './data-cipher'
import { JsonStore } from './json-store'
import type { Redactor } from './redactor'

export const MIN_SECRET_LENGTH = 6
export const MAX_SECRET_LENGTH = 4096
const LAST4_MIN_LENGTH = 12

/** Optional extra encryption layer. `password-protection` supplies a password-bound one. */
export interface SecretCipher {
  encrypt(name: string, data: Buffer): Buffer
  decrypt(name: string, data: Buffer): Buffer
}

export const identityCipher: SecretCipher = {
  encrypt: (_name, data) => data,
  decrypt: (_name, data) => data
}

interface SecretsFile {
  /** 2: entries are encrypted with the password-bound data key first (password-protection). */
  version: 2
  entries: Record<string, string>
}

export class SecretsError extends Error {
  constructor(
    public readonly code: 'ENCRYPTION_UNAVAILABLE' | 'TOO_SHORT' | 'TOO_LONG' | 'NOT_FOUND' | 'BAD_NAME',
    message: string
  ) {
    super(message)
    this.name = 'SecretsError'
  }
}

const NAME = /^[A-Za-z0-9][A-Za-z0-9._-]*$/

export class SecretsService {
  private readonly store: JsonStore<SecretsFile>
  private saveQueue: Promise<unknown> = Promise.resolve()
  /** Saves asked for and not yet finished. */
  private readonly pendingSaves = new Set<{ name: string; cancelled: boolean }>()

  constructor(
    path: string,
    private readonly backend: CryptoBackend,
    private readonly redactor: Redactor,
    private cipher: SecretCipher = identityCipher,
    /** Seals the file with the data key on top of the keychain layer. Production passes the shared object. */
    private readonly data: DataCipher = createMemoryDataCipher()
  ) {
    this.store = new JsonStore<SecretsFile>(
      path,
      2,
      () => ({ version: 2, entries: {} }),
      {},
      (f) =>
        typeof f.entries === 'object' &&
        f.entries !== null &&
        !Array.isArray(f.entries) &&
        Object.values(f.entries).every((v) => typeof v === 'string'),
      { cipher: data, label: 'Secrets' }
    )
  }

  /** Used by `password-protection` to plug in the password-bound cipher. */
  setCipher(cipher: SecretCipher): void {
    this.cipher = cipher
  }

  async set(name: string, value: string): Promise<void> {
    if (!NAME.test(name)) throw new SecretsError('BAD_NAME', `invalid secret name`)
    if (value.length < MIN_SECRET_LENGTH || value.length > MAX_SECRET_LENGTH) {
      // an unavailable key store is reported first; nothing is written on this path, so waiting here is safe
      await this.requireKeyStore()
      if (value.length < MIN_SECRET_LENGTH) throw new SecretsError('TOO_SHORT', `a secret needs at least ${MIN_SECRET_LENGTH} characters`)
      throw new SecretsError('TOO_LONG', `a secret can have at most ${MAX_SECRET_LENGTH} characters`)
    }
    // registered before the write, so a failure whose message quotes the value is still cleaned by the dispatcher
    this.redactor.register(value)
    // Recorded before anything is awaited, so that a delete asked for later can cancel this save. Tracked, so that a
    // reset waits for a save that is still waiting for the key store.
    const save = { name, cancelled: false }
    this.pendingSaves.add(save)
    await this.data.track(() =>
      this.enqueueSave(async () => {
        try {
          // the key store is called outside the file queue: a delete never waits for it
          await this.requireKeyStore()
          const inner = this.cipher.encrypt(name, Buffer.from(value, 'utf8'))
          const encrypted = (await this.backend.encrypt(inner)).toString('base64')
          await this.store.modify((file) => {
            if (save.cancelled) return { result: undefined, write: false }
            file.entries[name] = encrypted
            return { result: undefined, write: true }
          })
        } finally {
          this.pendingSaves.delete(save)
        }
      })
    )
  }

  /** Saves run one after another in the order they were asked for, so the later of two wins. A failure does not stop the queue. */
  private enqueueSave(task: () => Promise<void>): Promise<void> {
    const run = this.saveQueue.then(task, task)
    this.saveQueue = run.catch(() => undefined)
    return run
  }

  private async requireKeyStore(): Promise<void> {
    if (!(await this.backend.isAvailable())) throw new SecretsError('ENCRYPTION_UNAVAILABLE', 'secret encryption is not available')
  }

  /** Stores a value and answers the status only (never the value). Every channel that writes a secret goes through here. */
  async write(name: string, value: string, kind: SecretKind): Promise<SecretStatus> {
    await this.set(name, value)
    return this.describe(name, kind)
  }

  /** Deletes a value and answers the status only. Clearing an unset secret is a no-op success. */
  async clear(name: string, kind: SecretKind): Promise<SecretStatus> {
    await this.delete(name)
    return this.describe(name, kind)
  }

  /** Main process only. Never register this on an IPC channel. */
  async get(name: string): Promise<string> {
    await this.requireKeyStore()
    const file = await this.store.read()
    const stored = file.entries[name]
    if (stored === undefined) throw new SecretsError('NOT_FOUND', `secret is not set`)
    const inner = await this.backend.decrypt(Buffer.from(stored, 'base64'))
    const value = this.cipher.decrypt(name, inner).toString('utf8')
    this.redactor.register(value)
    return value
  }

  async has(name: string): Promise<boolean> {
    const file = await this.store.read()
    return Object.prototype.hasOwnProperty.call(file.entries, name)
  }

  async delete(name: string): Promise<void> {
    await this.remove((n) => n === name)
  }

  /** Deletes every entry whose name starts with `prefix` (for example `host.<id>.`). */
  async deleteByPrefix(prefix: string): Promise<void> {
    await this.remove((n) => n.startsWith(prefix))
  }

  /** Also cancels the matching saves that were asked for before this call and have not written yet. */
  private async remove(matches: (name: string) => boolean): Promise<void> {
    // taken now: a save asked for after this call is not affected
    const earlier = [...this.pendingSaves].filter((s) => matches(s.name))
    await this.store.modify((file) => {
      for (const s of earlier) s.cancelled = true
      const names = Object.keys(file.entries).filter(matches)
      for (const n of names) delete file.entries[n]
      return { result: undefined, write: names.length > 0 }
    })
  }

  /**
   * Removes all entries (password setup and reset) by deleting the file. Deleting works exactly when the file is
   * damaged, and needs no key (an empty sealed file could not be written while locked).
   */
  async clearAll(): Promise<void> {
    await rm(this.store.filePath, { force: true })
  }

  /**
   * Whether the file may hold entries, for the warning on the set-password screen. Needs no key: a sealed file counts
   * as "may hold", a plain one is counted, an unreadable one counts as "may hold".
   */
  async mayHaveEntries(): Promise<boolean> {
    let bytes: Buffer
    try {
      bytes = await readFile(this.store.filePath)
    } catch (e) {
      return (e as NodeJS.ErrnoException).code !== 'ENOENT'
    }
    if (this.data.isSealed(bytes)) return true
    try {
      const entries = (JSON.parse(bytes.toString('utf8')) as { entries?: Record<string, unknown> }).entries
      return typeof entries === 'object' && entries !== null && Object.keys(entries).length > 0
    } catch {
      return true
    }
  }

  async names(): Promise<string[]> {
    return Object.keys((await this.store.read()).entries)
  }

  /**
   * Status for display. `last4` only for API-key secrets of 12 or more characters;
   * passphrases and passwords report `isSet` only.
   */
  async describe(name: string, kind: SecretKind): Promise<SecretStatus> {
    if (!(await this.has(name))) return { isSet: false }
    if (kind !== 'apiKey') return { isSet: true }
    let value: string
    try {
      value = await this.get(name)
    } catch (e) {
      // deleted while the key store was answering
      if (e instanceof SecretsError && e.code === 'NOT_FOUND') return { isSet: false }
      throw e
    }
    if (value.length < LAST4_MIN_LENGTH) return { isSet: true }
    // whole characters (code points), never starting in the middle of a surrogate pair
    return { isSet: true, last4: Array.from(value).slice(-4).join('') }
  }
}
