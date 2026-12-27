import { AsyncLocalStorage } from 'node:async_hooks'
import { createCipheriv, createDecipheriv, randomBytes, scrypt } from 'node:crypto'
import { rm } from 'node:fs/promises'
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from '../../shared/api-types'
import { deriveNameKey, type DataKeyring } from './data-cipher'
import { JsonStore } from './json-store'
import { MigrationAbort, type MigrationHooks, type MigrationResult, type UpgradeEnv, type UpgradeHooks } from './migration'
import type { Redactor } from './redactor'
import type { SecretCipher, SecretsService } from './secrets'

export type AuthState = 'NO_PASSWORD' | 'LOCKED' | 'UNLOCKED'

export const DEFAULT_IDLE_MINUTES = 10
export const MIN_IDLE_MINUTES = 1
export const MAX_IDLE_MINUTES = 60
export const HOLD_LIMIT_MS = 2 * 60 * 60 * 1000
export const RESET_PHRASE = 'RESET'
export const THROTTLE_CAP_SECONDS = 300
const MAX_INPUT_LENGTH = 4096

export interface KdfParams {
  N: number
  r: number
  p: number
}

/** Production parameters (design.md section 2). Tests pass small values. */
export const DEFAULT_KDF: KdfParams = { N: 2 ** 17, r: 8, p: 1 }

export type AuthErrorCode =
  | 'BAD_STATE'
  | 'VALIDATION'
  | 'WRONG_PASSWORD'
  | 'THROTTLED'
  | 'CORRUPT_AUTH'
  | 'LOCKED'
  | 'BAD_PHRASE'
  | 'MIGRATING'

/**
 * The associated data of the name-based cipher. A name that starts with a prefix of the sealed-file or log-line formats is
 * refused, so a ciphertext of this interface can never be mistaken for, or built to pass as, one of those formats.
 */
function nameAad(name: string): Buffer {
  if (name.startsWith('H6ENC') || name.startsWith('H6LOG')) throw new Error('This name is reserved')
  return Buffer.from(name, 'utf8')
}

export const MIGRATING_TEXT = 'Data migration in progress. Try again in a moment.'

export class AuthError extends Error {
  constructor(
    public readonly code: AuthErrorCode,
    message: string,
    public readonly retryAfterSeconds?: number
  ) {
    super(message)
    this.name = 'AuthError'
  }
}

interface Wrapped {
  nonce: string
  ciphertext: string
  tag: string
}

interface AuthFile {
  version: 1
  kdf: { name: 'scrypt'; N: number; r: number; p: number; salt: string }
  wrappedDek: Wrapped
  throttle: { failedCount: number; nextAllowedAt: number }
  /**
   * Data format. Absent or 1: plain data files may still exist and the key is wrapped without associated data. 2: sealed
   * files only, and the number is part of the data key's wrapping, so editing it makes the unwrap fail.
   */
  dataFormat?: number
  /**
   * Which upgrade steps the data folder has passed. Not secret. Absent or not a positive integer: earlier. It decides
   * steps added from now on; the existing conversions keep looking at the data.
   */
  dataVersion?: unknown
  /** Not part of the credential; kept here so it needs no second file. */
  settings?: { idleTimeoutMinutes: number }
}

export interface AuthStatus {
  state: AuthState
  /** Set when auth.json exists but cannot be used. */
  error?: string
  retryAfterSeconds?: number
  idleTimeoutMinutes: number
  /** True while existing data is being encrypted (unlock and setup wait for it). */
  migrating: boolean
  /** Number of files that could not be converted by the last run. */
  migrationFailed: number
  /** Their roles (paths in the data folder), for the status bar. Never content. */
  migrationFailedFiles: string[]
  /** Items a tool could not convert to a newer shape; separate from the encryption failures above. */
  upgradeFailed: number
  upgradeFailedItems: string[]
}

export interface AuthOptions {
  path: string
  secrets: SecretsService
  redactor: Redactor
  kdf?: KdfParams
  now?: () => number
  /** Seconds since the last user input on the whole system. */
  getIdleSeconds?: () => number
  onStateChange?: (state: AuthState) => void
  /** Test hook: called right before every key derivation. */
  beforeKdf?: () => void
  /** Test hook: awaited before auth.json is read. */
  beforeRead?: () => Promise<void> | void
  /**
   * Converts plain data files of an earlier version (runs inside the migration scope: the key may be used, everybody else
   * is refused as MIGRATING). Without it nothing is migrated and the data format stays 1.
   */
  migrate?: () => Promise<MigrationResult>
  migrationHooks?: MigrationHooks
  /** The tools' own conversions, called inside the unlock when the data format is 2 (design `tool-secrets` 3.5). */
  upgrade?: UpgradeHooks
  /** Deletes the app's data files and folders (reset). Defaults to deleting the secrets file only. */
  erase?: () => Promise<void>
  /** Resolves when no data write is in flight (reset waits for it after the key is gone). */
  waitForWrites?: () => Promise<void>
  /** The migration flag changed (the interface asks for the status again). */
  onMigrationChange?: () => void
  /** After every successful unlock and setup, once the migration of that call has ended; never while locked. */
  onUnlocked?: () => void
}

const WRAP_AAD = 'hangar6/dek-wrap/data-format/'
/** Associated data of the key wrapping: none before format 2, then the text with the format number. */
function wrapAad(format: number | undefined): Buffer | undefined {
  return format === undefined || format === 1 ? undefined : Buffer.from(WRAP_AAD + String(format), 'utf8')
}

/** Delay in seconds that follows the nth consecutive failure. */
export function throttleDelaySeconds(n: number): number {
  return n <= 3 ? 0 : Math.min(2 ** (n - 4), 300)
}

const isB64 = (v: unknown, bytes?: number): v is string => {
  if (typeof v !== 'string' || v === '' || !/^[A-Za-z0-9+/]+={0,2}$/.test(v)) return false
  return bytes === undefined || Buffer.from(v, 'base64').length === bytes
}
const isPosInt = (v: unknown, max: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= max

/** 1: every conversion that exists today is done. */
export const CURRENT_DATA_VERSION = 1

function isAuthFile(f: AuthFile): boolean {
  const k = f.kdf as AuthFile['kdf'] | undefined
  const w = f.wrappedDek as Wrapped | undefined
  const t = f.throttle as AuthFile['throttle'] | undefined
  if (!k || !w || !t) return false
  if (k.name !== 'scrypt' || !isPosInt(k.N, 2 ** 22) || (k.N & (k.N - 1)) !== 0 || k.N < 2) return false
  if (!isPosInt(k.r, 32) || !isPosInt(k.p, 8) || !isB64(k.salt)) return false
  if (!isB64(w.nonce, 12) || !isB64(w.tag, 16) || !isB64(w.ciphertext, 32)) return false
  if (typeof t.failedCount !== 'number' || !Number.isInteger(t.failedCount) || t.failedCount < 0) return false
  if (typeof t.nextAllowedAt !== 'number' || !Number.isFinite(t.nextAllowedAt)) return false
  const s = f.settings
  if (s !== undefined && (typeof s !== 'object' || s === null || !isPosInt(s.idleTimeoutMinutes, MAX_IDLE_MINUTES))) return false
  if (f.dataFormat !== undefined && (typeof f.dataFormat !== 'number' || !Number.isInteger(f.dataFormat) || f.dataFormat < 1)) return false
  return true
}

function deriveKey(password: string, salt: Buffer, p: KdfParams): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    // memory is about 128 * N * r bytes; maxmem must be above that
    scrypt(password, salt, 32, { N: p.N, r: p.r, p: p.p, maxmem: 256 * p.N * p.r + 1024 * 1024 }, (err, key) =>
      err ? reject(err) : resolve(key)
    )
  })
}

function aesEncrypt(key: Buffer, plain: Buffer, aad?: Buffer): Buffer {
  const nonce = randomBytes(12)
  const c = createCipheriv('aes-256-gcm', key, nonce)
  if (aad) c.setAAD(aad)
  const ct = Buffer.concat([c.update(plain), c.final()])
  return Buffer.concat([nonce, ct, c.getAuthTag()])
}

function aesDecrypt(key: Buffer, blob: Buffer, aad?: Buffer): Buffer {
  if (blob.length < 12 + 16) throw new Error('ciphertext too short')
  const d = createDecipheriv('aes-256-gcm', key, blob.subarray(0, 12))
  if (aad) d.setAAD(aad)
  d.setAuthTag(blob.subarray(blob.length - 16))
  return Buffer.concat([d.update(blob.subarray(12, blob.length - 16)), d.final()])
}

function wrap(kek: Buffer, dek: Buffer, aad?: Buffer): Wrapped {
  const blob = aesEncrypt(kek, dek, aad)
  return {
    nonce: blob.subarray(0, 12).toString('base64'),
    ciphertext: blob.subarray(12, blob.length - 16).toString('base64'),
    tag: blob.subarray(blob.length - 16).toString('base64')
  }
}

function unwrap(kek: Buffer, w: Wrapped, aad?: Buffer): Buffer {
  return aesDecrypt(
    kek,
    Buffer.concat([Buffer.from(w.nonce, 'base64'), Buffer.from(w.ciphertext, 'base64'), Buffer.from(w.tag, 'base64')]),
    aad
  )
}

/** Normalizes to NFC. Only bounds the input size: unlock and the current password of a change use this, so a password set under an earlier length rule still works. */
export function normalizePassword(raw: unknown): string {
  if (typeof raw !== 'string' || raw.length > MAX_INPUT_LENGTH) throw new AuthError('VALIDATION', 'invalid password input')
  return raw.normalize('NFC')
}

/** For a new password (setup, change): NFC, then the length in code points must be in range. */
export function checkNewPassword(raw: unknown): string {
  const p = normalizePassword(raw)
  const length = [...p].length
  if (length < MIN_PASSWORD_LENGTH || length > MAX_PASSWORD_LENGTH) {
    throw new AuthError('VALIDATION', `The password must have ${MIN_PASSWORD_LENGTH} to ${MAX_PASSWORD_LENGTH} characters`)
  }
  return p
}

/**
 * Password-bound lock. Holds the data key (DEK) in memory only while unlocked (or while a hold keeps it
 * alive after a lock) and offers it to the secrets service as its cipher. Pure logic: Electron specifics
 * (idle time, lock-screen events) are injected or wired by the caller.
 */
export class AuthService {
  private store: JsonStore<AuthFile>
  private readonly kdf: KdfParams
  private readonly now: () => number
  private state: AuthState = 'NO_PASSWORD'
  private corrupt: string | undefined
  /** The data key. Present while unlocked, and while locked only as long as holds keep it. */
  private dek: Buffer | undefined
  /** Key for folder identifiers, derived from the data key; kept and wiped with it. */
  private nameKeyBuf: Buffer | undefined
  private gateOpen = false
  /** 1: plain data files may still exist; 2: sealed only. Read from auth.json. */
  private dataFormat = 1
  private migrating = false
  private failedFiles: string[] = []
  private upgradeFailedItems: string[] = []
  /** A lock request that arrived during a migration: the app locks when it ends. */
  private pendingLock = false
  /** Inside this scope the caller is the migration: the key may be used while everybody else is refused. */
  private readonly migrationScope = new AsyncLocalStorage<true>()
  private readonly holds = new Map<number, { start: number; reason: string }>()
  private nextHoldId = 1
  private readonly holder = new AsyncLocalStorage<number[]>()
  private queue: Promise<unknown> = Promise.resolve()
  private idleMinutes = DEFAULT_IDLE_MINUTES
  private initialized = false

  constructor(private readonly o: AuthOptions) {
    this.kdf = o.kdf ?? DEFAULT_KDF
    this.now = o.now ?? Date.now
    this.store = this.newStore()
  }

  private newStore(): JsonStore<AuthFile> {
    return new JsonStore<AuthFile>(this.o.path, 1, () => ({ version: 1 }) as AuthFile, {}, isAuthFile)
  }

  // ---- state ----------------------------------------------------------------------------------

  /** Reads auth.json and sets the start state: `NO_PASSWORD` or `LOCKED`, never `UNLOCKED`. */
  async init(): Promise<void> {
    await this.detect()
    this.initialized = true
  }

  /** True while the IPC gate is open. */
  get unlocked(): boolean {
    return this.state === 'UNLOCKED'
  }

  /** Whether the data key is in memory (true while unlocked, and while locked only because of a hold). */
  get keyLoaded(): boolean {
    return this.dek !== undefined
  }

  get currentState(): AuthState {
    return this.state
  }

  private async detect(): Promise<AuthFile | undefined> {
    if (this.state === 'UNLOCKED') return undefined
    const file = await this.readFile()
    // a state change that completed while the file was being read is newer than what was read
    if ((this.state as AuthState) === 'UNLOCKED') return undefined
    if (this.corrupt) {
      this.setState('LOCKED')
      return undefined
    }
    if (!file) {
      this.setState('NO_PASSWORD')
      return undefined
    }
    this.setState('LOCKED')
    this.idleMinutes = file.settings?.idleTimeoutMinutes ?? DEFAULT_IDLE_MINUTES
    this.dataFormat = file.dataFormat ?? 1
    return file
  }

  /** The parsed file, or undefined when absent. Sets `corrupt` when it exists but is unusable. */
  private async readFile(): Promise<AuthFile | undefined> {
    this.corrupt = undefined
    try {
      await this.o.beforeRead?.()
      const f = await this.store.read()
      return f.kdf === undefined ? undefined : f
    } catch (e) {
      this.corrupt = e instanceof Error ? e.message : 'auth file is unreadable'
      return undefined
    }
  }

  private setState(next: AuthState): void {
    if (this.state === next) return
    this.state = next
    this.o.onStateChange?.(next)
  }

  /** Runs behind the same queue as every state change, so a slow file read cannot overwrite a newer state. */
  status(): Promise<AuthStatus> {
    // a migration holds the queue (unlock and setup wait for it); the status must still answer
    if (this.migrating) return Promise.resolve({ state: this.state, idleTimeoutMinutes: this.idleMinutes, ...this.migrationView() })
    return this.exclusive(async () => {
      if (!this.initialized) await this.init()
      const file = await this.detect()
      const s: AuthStatus = { state: this.state, idleTimeoutMinutes: this.idleMinutes, ...this.migrationView() }
      if (this.corrupt) s.error = 'The credential file is damaged. Unlock is not possible; you can reset (this erases all stored data).'
      const wait = file ? Math.min(THROTTLE_CAP_SECONDS, Math.ceil((file.throttle.nextAllowedAt - this.now()) / 1000)) : 0
      if (wait > 0) s.retryAfterSeconds = wait
      return s
    })
  }

  private migrationView(): Pick<AuthStatus, 'migrating' | 'migrationFailed' | 'migrationFailedFiles' | 'upgradeFailed' | 'upgradeFailedItems'> {
    return {
      migrating: this.migrating,
      migrationFailed: this.failedFiles.length,
      migrationFailedFiles: [...this.failedFiles],
      upgradeFailed: this.upgradeFailedItems.length,
      upgradeFailedItems: [...this.upgradeFailedItems]
    }
  }

  /** Refuses at once, before the queue, while a migration runs. */
  private refuseWhileMigrating(): void {
    if (this.migrating) throw new AuthError('MIGRATING', MIGRATING_TEXT)
  }

  get isMigrating(): boolean {
    return this.migrating
  }

  // ---- serialization --------------------------------------------------------------------------

  private exclusive<T>(task: () => Promise<T>): Promise<T> {
    const run = this.queue.then(task, task)
    this.queue = run.catch(() => undefined)
    return run
  }

  // ---- setup / unlock / reset -----------------------------------------------------------------

  /**
   * Masks the given password values for the duration of one call, in every outcome. An error thrown while the
   * call runs is redacted before the values are released, so the message that leaves is already clean.
   */
  private async withPasswords<T>(values: string[], run: () => Promise<T>): Promise<T> {
    for (const v of values) this.o.redactor.register(v)
    try {
      return await run()
    } catch (e) {
      if (e instanceof Error) {
        e.message = this.o.redactor.redact(e.message)
        if (e.stack) e.stack = this.o.redactor.redact(e.stack)
      }
      throw e
    } finally {
      for (const v of values) this.o.redactor.unregister(v)
    }
  }

  async setup(passwordRaw: unknown): Promise<void> {
    this.refuseWhileMigrating()
    const password = checkNewPassword(passwordRaw)
    return this.withPasswords([password], () => this.setupNow(password))
  }

  private setupNow(password: string): Promise<void> {
    return this.exclusive(async () => {
      if (!this.initialized) await this.init()
      await this.detect()
      if (this.state !== 'NO_PASSWORD' || this.corrupt) throw new AuthError('BAD_STATE', 'A password is already set')
      // Whatever is stored cannot belong to this password: erase it before the new key is used.
      await this.o.secrets.clearAll()
      const salt = randomBytes(32)
      const kek = await deriveKey(password, salt, this.kdf)
      const dek = randomBytes(32)
      const file: AuthFile = {
        version: 1,
        kdf: { name: 'scrypt', ...this.kdf, salt: salt.toString('base64') },
        wrappedDek: wrap(kek, dek),
        throttle: { failedCount: 0, nextAllowedAt: 0 },
        settings: { idleTimeoutMinutes: this.idleMinutes }
      }
      await this.store.forceWrite(file)
      this.dataFormat = 1
      this.idleMinutes = file.settings?.idleTimeoutMinutes ?? DEFAULT_IDLE_MINUTES
      // the state stays "no password" until the migration of plain data files has ended
      await this.finishUnlock(file, dek, kek)
    })
  }

  async unlock(passwordRaw: unknown): Promise<void> {
    this.refuseWhileMigrating()
    const password = normalizePassword(passwordRaw)
    return this.withPasswords([password], () => this.unlockNow(password))
  }

  private unlockNow(password: string): Promise<void> {
    return this.exclusive(async () => {
      if (!this.initialized) await this.init()
      const file = await this.detect()
      if (this.state === 'UNLOCKED') throw new AuthError('BAD_STATE', 'The app is already unlocked')
      if (this.corrupt) throw new AuthError('CORRUPT_AUTH', 'The credential file is damaged; unlock is not possible')
      if (!file) throw new AuthError('BAD_STATE', 'No password is set')
      const { dek, kek } = await this.verify(file, password)
      await this.finishUnlock(file, dek, kek)
    })
  }

  /**
   * Last part of unlock and setup: the migration (format 1 only, never while a hold is active), then the state becomes
   * unlocked, or locked when a lock request arrived meanwhile. Takes over `kek` and wipes it.
   */
  private async finishUnlock(file: AuthFile, dek: Buffer, kek: Buffer): Promise<void> {
    try {
      if (this.dataFormat < 2 && this.holds.size === 0 && this.o.migrate) await this.migrate(file, dek, kek)
      // the tools' own conversions: only on data format 2 (also right after a migration that just reached it)
      if (this.dataFormat >= 2 && this.o.upgrade && (await this.upgrade(dek))) await this.recordDataVersion()
    } finally {
      kek.fill(0)
    }
    if (this.pendingLock) {
      this.pendingLock = false
      dek.fill(0)
      this.wipe()
      this.setState('LOCKED')
      return
    }
    this.openWith(dek)
    this.o.onUnlocked?.()
  }

  private async migrate(file: AuthFile, dek: Buffer, kek: Buffer): Promise<void> {
    this.setDek(dek)
    this.migrating = true
    this.failedFiles = []
    this.o.onMigrationChange?.()
    let failed: string[] = []
    let aborted = false
    try {
      const result = await this.migrationScope.run(true, () => (this.o.migrate as () => Promise<MigrationResult>)())
      failed = result.failed
      if (failed.length === 0 && !(await this.writeFormat2(file, dek, kek))) failed = ['auth.json']
    } catch (e) {
      if (e instanceof MigrationAbort) {
        aborted = true
        throw e
      }
      failed = ['migration']
    } finally {
      this.migrating = false
      this.failedFiles = failed
      if (aborted) this.wipe()
      this.o.onMigrationChange?.()
    }
  }

  /**
   * The check and, when a tool has something to convert and no hold is active, the conversion. The check sets no flag and
   * sends no event: with nothing to convert the unlock is the one it was before. The conversion runs like the data
   * migration: `migrating` is set, so every other caller is answered MIGRATING and a lock request is remembered.
   */
  private async upgrade(dek: Buffer): Promise<boolean> {
    const hooks = this.o.upgrade as UpgradeHooks
    this.upgradeFailedItems = []
    this.setDek(dek)
    let needed = false
    let answered = true
    try {
      needed = await this.migrationScope.run(true, () => hooks.needed())
      answered = !hooks.unanswered?.()
    } catch (e) {
      if (e instanceof MigrationAbort) throw e
      answered = false
    }
    if (!needed || this.holds.size > 0) return answered && !needed
    this.migrating = true
    this.o.onMigrationChange?.()
    const failed: string[] = []
    const env: UpgradeEnv = {
      at: async (point, role) => {
        await this.o.migrationHooks?.at?.(point, role)
      },
      attempt: async (role, work) => {
        try {
          await work()
          return true
        } catch (e) {
          if (e instanceof MigrationAbort) throw e
          failed.push(role)
          return false
        }
      }
    }
    let aborted = false
    try {
      await this.migrationScope.run(true, () => hooks.run(env))
    } catch (e) {
      if (e instanceof MigrationAbort) {
        aborted = true
        throw e
      }
      failed.push('upgrade')
    } finally {
      this.migrating = false
      this.upgradeFailedItems = failed
      if (aborted) this.wipe()
      this.o.onMigrationChange?.()
    }
    return answered && failed.length === 0
  }

  /** Records that the folder has passed every upgrade step. A failed write does not fail the unlock: the next one tries again. */
  private async recordDataVersion(): Promise<void> {
    try {
      const current = await this.store.read()
      const recorded = current.dataVersion
      // a higher value (written by a newer app) stays
      if (Number.isInteger(recorded) && (recorded as number) >= CURRENT_DATA_VERSION) return
      await this.store.write({ ...current, dataVersion: CURRENT_DATA_VERSION })
    } catch {
      // not recorded
    }
  }

  /** Writes data format 2 with the key re-wrapped for it, unless auth.json changed since this call read it. */
  private async writeFormat2(file: AuthFile, dek: Buffer, kek: Buffer): Promise<boolean> {
    const at = async (p: 'format:before-write' | 'format:after-write') => {
      await this.o.migrationHooks?.at?.(p, 'auth.json')
    }
    await at('format:before-write')
    const current = await this.store.read()
    const same = (a: Wrapped, b: Wrapped) => a.nonce === b.nonce && a.ciphertext === b.ciphertext && a.tag === b.tag
    if (current.kdf.salt !== file.kdf.salt || !same(current.wrappedDek, file.wrappedDek)) return false
    await this.store.write({ ...current, dataFormat: 2, wrappedDek: wrap(kek, dek, wrapAad(2)) })
    this.dataFormat = 2
    await at('format:after-write')
    return true
  }

  private setDek(dek: Buffer): void {
    if (this.dek && this.dek !== dek) this.dek.fill(0)
    if (this.dek !== dek) {
      this.nameKeyBuf?.fill(0)
      this.nameKeyBuf = undefined
    }
    this.dek = dek
  }

  /** Throttle check, key derivation and unwrap. Counts a failure. Returns the data key and the key that wrapped it. */
  private async verify(file: AuthFile, password: string): Promise<{ dek: Buffer; kek: Buffer }> {
    // no wait can legitimately be longer than the cap; a larger stored value (clock change, edited file) is cut to it
    if (file.throttle.nextAllowedAt - this.now() > THROTTLE_CAP_SECONDS * 1000) {
      file.throttle.nextAllowedAt = this.now() + THROTTLE_CAP_SECONDS * 1000
      await this.store.write(file)
    }
    const wait = Math.ceil((file.throttle.nextAllowedAt - this.now()) / 1000)
    if (wait > 0) throw new AuthError('THROTTLED', `Too many failed attempts. Try again in ${wait} s`, wait)
    let dek: Buffer | undefined
    let kek: Buffer | undefined
    try {
      this.o.beforeKdf?.()
      kek = await deriveKey(password, Buffer.from(file.kdf.salt, 'base64'), file.kdf)
      dek = unwrap(kek, file.wrappedDek, wrapAad(file.dataFormat))
    } catch {
      dek = undefined
      kek?.fill(0)
      kek = undefined
    }
    if (!dek || !kek) {
      const n = file.throttle.failedCount + 1
      file.throttle = { failedCount: n, nextAllowedAt: this.now() + throttleDelaySeconds(n) * 1000 }
      await this.store.write(file)
      const delay = throttleDelaySeconds(n)
      throw new AuthError('WRONG_PASSWORD', delay > 0 ? `Wrong password. Next attempt allowed in ${delay} s` : 'Wrong password', delay || undefined)
    }
    if (file.throttle.failedCount !== 0 || file.throttle.nextAllowedAt !== 0) {
      file.throttle = { failedCount: 0, nextAllowedAt: 0 }
      await this.store.write(file)
    }
    return { dek, kek }
  }

  private openWith(dek: Buffer): void {
    this.setDek(dek)
    this.gateOpen = true
    this.setState('UNLOCKED')
  }

  async reset(phrase: unknown): Promise<void> {
    this.refuseWhileMigrating()
    return this.exclusive(async () => {
      if (!this.initialized) await this.init()
      await this.detect()
      if (this.state === 'UNLOCKED') throw new AuthError('BAD_STATE', 'Reset is only available while locked')
      if (phrase !== RESET_PHRASE) throw new AuthError('BAD_PHRASE', `Type ${RESET_PHRASE} to confirm`)
      // 1. end every hold and drop the keys, so nothing can write any more; 2. wait for writes already under way
      this.holds.clear()
      this.wipe()
      await this.o.waitForWrites?.()
      // 3. delete the data; if a deletion fails, auth.json stays and the reset can be repeated
      await (this.o.erase ? this.o.erase() : this.o.secrets.clearAll())
      // 4. auth.json last
      await rm(this.o.path, { force: true })
      this.store = this.newStore()
      this.corrupt = undefined
      this.idleMinutes = DEFAULT_IDLE_MINUTES
      this.dataFormat = 1
      this.failedFiles = []
      this.upgradeFailedItems = []
      this.setState('NO_PASSWORD')
    })
  }

  // ---- change password / settings -------------------------------------------------------------

  async changePassword(oldRaw: unknown, newRaw: unknown): Promise<void> {
    this.refuseWhileMigrating()
    const oldPassword = normalizePassword(oldRaw)
    const next = checkNewPassword(newRaw)
    return this.withPasswords([oldPassword, next], () => this.changePasswordNow(oldPassword, next))
  }

  private changePasswordNow(oldPassword: string, next: string): Promise<void> {
    return this.exclusive(async () => {
      if (this.state !== 'UNLOCKED') throw new AuthError('LOCKED', 'The app is locked')
      const file = await this.store.read()
      const verified = await this.verify(file, oldPassword)
      verified.kek.fill(0)
      const dek = verified.dek
      const salt = randomBytes(32)
      const kek = await deriveKey(next, salt, { N: file.kdf.N, r: file.kdf.r, p: file.kdf.p })
      file.kdf = { ...file.kdf, salt: salt.toString('base64') }
      // re-wrapped with the current format; no data file is read or written
      file.wrappedDek = wrap(kek, dek, wrapAad(file.dataFormat))
      file.throttle = { failedCount: 0, nextAllowedAt: 0 }
      kek.fill(0)
      dek.fill(0) // the copy returned by verify; the live key stays in memory
      await this.store.write(file)
    })
  }

  async setIdleTimeout(minutes: unknown): Promise<number> {
    if (typeof minutes !== 'number' || !Number.isInteger(minutes) || minutes < MIN_IDLE_MINUTES || minutes > MAX_IDLE_MINUTES) {
      throw new AuthError('VALIDATION', `The timeout must be a whole number from ${MIN_IDLE_MINUTES} to ${MAX_IDLE_MINUTES} minutes`)
    }
    return this.exclusive(async () => {
      if (this.state !== 'UNLOCKED') throw new AuthError('LOCKED', 'The app is locked')
      await this.store.modify((f) => {
        f.settings = { idleTimeoutMinutes: minutes }
        return { result: undefined, write: true }
      })
      this.idleMinutes = minutes
      return minutes
    })
  }

  // ---- locking --------------------------------------------------------------------------------

  /** Closes the gate at once; the key is zeroed now, or when the last hold ends. */
  lock(): void {
    // during a migration the state is not unlocked yet: remember the request, the app locks when the migration ends
    if (this.migrating) {
      this.pendingLock = true
      return
    }
    if (this.state !== 'UNLOCKED') return
    this.gateOpen = false
    this.setState('LOCKED')
    this.expireHolds()
    if (this.holds.size === 0) this.wipe()
  }

  /** Called periodically: idle check and expiry of holds. */
  tick(): void {
    this.expireHolds()
    if (this.state !== 'UNLOCKED' || !this.o.getIdleSeconds) return
    if (this.o.getIdleSeconds() > this.idleMinutes * 60) this.lock()
  }

  private wipe(): void {
    if (this.dek) this.dek.fill(0)
    this.dek = undefined
    this.nameKeyBuf?.fill(0)
    this.nameKeyBuf = undefined
    this.gateOpen = false
  }

  /**
   * Holds that are 2 hours old are dropped in every state. While locked, the earliest hold reaching the limit
   * also wipes the key (and drops the others); while unlocked only the expired holds are dropped.
   */
  private expireHolds(): void {
    if (this.holds.size === 0) return
    const now = this.now()
    if (this.state === 'UNLOCKED') {
      for (const [id, h] of this.holds) if (now - h.start >= HOLD_LIMIT_MS) this.holds.delete(id)
      return
    }
    const earliest = Math.min(...[...this.holds.values()].map((h) => h.start))
    if (now - earliest >= HOLD_LIMIT_MS) {
      this.holds.clear()
      this.wipe()
    }
  }

  /**
   * Keeps the key alive while the app is locked. The calling async context (and everything it starts
   * afterwards) becomes the holder: only it may still read secrets while locked.
   */
  hold(reason: string): () => void {
    if (this.state !== 'UNLOCKED') throw new AuthError('LOCKED', 'The app is locked')
    const id = this.nextHoldId++
    this.holds.set(id, { start: this.now(), reason })
    this.holder.enterWith([...(this.holder.getStore() ?? []), id])
    let released = false
    return () => {
      if (released) return
      released = true
      this.holds.delete(id)
      if (this.holds.size === 0 && this.state !== 'UNLOCKED') this.wipe()
    }
  }

  // ---- cipher for the secrets service ----------------------------------------------------------

  private key(): Buffer {
    this.expireHolds()
    const dek = this.dek
    // the migration itself may use the key; everybody else is refused for its whole duration
    if (this.migrationScope.getStore()) {
      if (dek) return dek
      throw new AuthError('LOCKED', 'The app is locked')
    }
    if (this.migrating) throw new AuthError('MIGRATING', MIGRATING_TEXT)
    if (!dek) throw new AuthError('LOCKED', 'The app is locked')
    if (this.gateOpen) return dek
    const mine = this.holder.getStore()
    if (mine?.some((id) => this.holds.has(id))) return dek
    throw new AuthError('LOCKED', 'The app is locked')
  }

  /** Encrypts with the DEK; the secret's name is authenticated, so ciphertexts cannot be moved between names. */
  readonly cipher: SecretCipher = {
    encrypt: (name, data) => aesEncrypt(this.key(), data, nameAad(name)),
    decrypt: (name, data) => aesDecrypt(this.key(), data, nameAad(name))
  }

  /** What the shared data cipher stands on: the same gate as the secrets cipher. */
  readonly keyring: DataKeyring = {
    key: () => this.key(),
    nameKey: () => {
      const dek = this.key()
      return (this.nameKeyBuf ??= deriveNameKey(dek))
    },
    plainAccepted: () => this.dataFormat < 2
  }

  /** Reasons of the holds that are still active (for tests and diagnostics). */
  activeHolds(): string[] {
    return [...this.holds.values()].map((h) => h.reason)
  }
}
