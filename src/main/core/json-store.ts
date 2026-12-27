import { randomBytes } from 'node:crypto'
import { chmod, mkdir, open, readFile, rename, rm } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { isGateError, SealError, type DataCipher } from './data-cipher'

/** The name of a store's temporary file: a dot, 12 hex digits, `.tmp`. Migration and reset clean up files that match. */
export const TEMP_FILE = /^\.[0-9a-f]{12}\.tmp$/

/** Sealed mode: the file holds only data-key encrypted bytes, bound to the role (the file's path in the data folder). */
export interface Sealing {
  cipher: DataCipher
  /** Shown in the damaged-file message, for example `Hosts`. */
  label: string
  /** The role, when it is not the file's own path (the migration seals a file for the place it will have). */
  role?: string
}

/** Failure injection point used only by tests. */
export interface JsonStoreHooks {
  beforeRename?: () => void | Promise<void>
}

export class JsonStoreError extends Error {
  constructor(
    public readonly code: 'CORRUPT' | 'UNKNOWN_VERSION' | 'READ_ONLY',
    message: string
  ) {
    super(message)
    this.name = 'JsonStoreError'
  }
}

export interface Versioned {
  version: number
}

/**
 * Atomic JSON file with a schema version.
 * - missing file: reads as the empty value
 * - invalid JSON, unknown version or a shape the `validate` check rejects: store enters an error
 *   state, writes are refused, the file is never touched (`forceWrite` is the one explicit way out)
 * - write: temp file in the same directory (mode 0600), flush, rename over the target
 * - sealed mode (`sealing` given): the bytes are a sealed file (data-encryption design 4); plain JSON is read only
 *   while plain files are still accepted, and a damaged, altered or moved file puts the store into the error state
 * - `modify` is a serialized read-modify-write: calls on one store run one after the other, so two
 *   concurrent changes cannot overwrite each other
 */
export class JsonStore<T extends Versioned> {
  private error: JsonStoreError | undefined
  private queue: Promise<unknown> = Promise.resolve()

  constructor(
    private readonly path: string,
    private readonly version: number,
    private readonly empty: () => T,
    private readonly hooks: JsonStoreHooks = {},
    /** Returns true when the parsed value has the shape the service expects. */
    private readonly validate: (value: T) => boolean = () => true,
    /** Without it the file is plain: only `auth.json` is, because it must be readable to check the password. */
    private readonly sealing?: Sealing
  ) {}

  private role(): string {
    return this.sealing?.role ?? (this.sealing as Sealing).cipher.roleOf(this.path)
  }

  private damaged(why: string, code: JsonStoreError['code'] = 'CORRUPT'): JsonStoreError {
    const label = this.sealing?.label
    const text = label
      ? `${label} data cannot be read (damaged or altered). A reset erases all data and is the only way to start again.`
      : `${this.path} ${why}`
    return new JsonStoreError(code, text)
  }

  get filePath(): string {
    return this.path
  }

  /** The error state, if the last read found an unusable file. */
  get errorState(): JsonStoreError | undefined {
    return this.error
  }

  /** Reads the file. Not queued: the rename in `write` makes every read see a whole file. */
  async read(): Promise<T> {
    // a sealed store asks the gate first, so a locked app reads nothing
    this.sealing?.cipher.check()
    let bytes: Buffer
    try {
      bytes = await readFile(this.path)
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') {
        this.error = undefined
        return this.empty()
      }
      throw e
    }
    let raw: string
    if (!this.sealing) {
      raw = bytes.toString('utf8')
    } else if (this.sealing.cipher.isSealed(bytes)) {
      try {
        raw = this.sealing.cipher.open(this.role(), bytes).toString('utf8')
      } catch (e) {
        // a gate error is not damage: the file may be fine
        if (isGateError(e)) throw e
        this.error = this.damaged('', e instanceof SealError && e.kind === 'UNKNOWN_FORMAT' ? 'UNKNOWN_VERSION' : 'CORRUPT')
        throw this.error
      }
    } else if (this.sealing.cipher.plainAccepted()) {
      raw = bytes.toString('utf8')
    } else {
      // after the migration a plain file at a data location is tampering: never read, never migrated
      this.error = this.damaged('')
      throw this.error
    }
    let parsed: unknown
    try {
      parsed = JSON.parse(raw)
    } catch {
      this.error = this.damaged('is not valid JSON')
      throw this.error
    }
    if (typeof parsed !== 'object' || parsed === null || (parsed as Versioned).version !== this.version) {
      this.error = this.damaged('has an unknown version', 'UNKNOWN_VERSION')
      throw this.error
    }
    if (!this.validate(parsed as T)) {
      this.error = this.damaged('does not have the expected shape')
      throw this.error
    }
    this.error = undefined
    return parsed as T
  }

  /** Replaces the file. Refused while the store is in an error state. */
  write(value: T): Promise<void> {
    return this.enqueue(() => this.writeNow(value, false))
  }

  /**
   * Overwrites the file even if it is unreadable and clears the error state.
   * Only for an explicit reset the owner asked for.
   */
  forceWrite(value: T): Promise<void> {
    return this.enqueue(() => this.writeNow(value, true))
  }

  /**
   * Reads the file, lets `fn` change it and writes it back, all while holding the store's queue.
   * `fn` returns what to give back and whether the file must be written. If `fn` throws, nothing is written.
   */
  modify<R>(fn: (file: T) => { result: R; write: boolean } | Promise<{ result: R; write: boolean }>): Promise<R> {
    return this.enqueue(async () => {
      const file = await this.read()
      const outcome = await fn(file)
      if (outcome.write) await this.writeNow(file, false)
      return outcome.result
    })
  }

  private enqueue<R>(task: () => Promise<R>): Promise<R> {
    const run = this.queue.then(task, task)
    this.queue = run.catch(() => undefined)
    return run
  }

  private async writeNow(value: T, force: boolean): Promise<void> {
    if (this.error && !force) {
      throw new JsonStoreError('READ_ONLY', `${this.path} is in an error state; refusing to write`)
    }
    const text = JSON.stringify(value, null, 2)
    // sealing happens first: when the gate refuses, nothing is written. A reset waits for the writes counted here.
    const end = this.sealing?.cipher.begin()
    try {
      const bytes = this.sealing ? this.sealing.cipher.seal(this.role(), Buffer.from(text, 'utf8')) : Buffer.from(text, 'utf8')
      const dir = dirname(this.path)
      await mkdir(dir, { recursive: true, mode: 0o700 })
      const tmp = join(dir, `.${randomBytes(6).toString('hex')}.tmp`)
      const handle = await open(tmp, 'w', 0o600)
      try {
        await handle.writeFile(bytes)
        await handle.sync()
      } finally {
        await handle.close()
      }
      try {
        await chmod(tmp, 0o600)
        await this.hooks.beforeRename?.()
        await rename(tmp, this.path)
        this.error = undefined
      } catch (e) {
        await rm(tmp, { force: true })
        throw e
      }
    } finally {
      end?.()
    }
  }
}
