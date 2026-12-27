import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes } from 'node:crypto'
import { relative, sep } from 'node:path'

/**
 * The one entry point through which every app data file and log line is sealed and opened (data-encryption design 3 and 4).
 * The key never leaves the keyring behind it. In production the keyring is `AuthService`; until it is installed,
 * every call is refused as locked.
 */

/** Sealed file header: the ASCII text `H6ENC` and the format version byte. */
export const MAGIC = Buffer.from('H6ENC', 'ascii')
export const FORMAT_VERSION = 1
export const HEADER = Buffer.concat([MAGIC, Buffer.from([FORMAT_VERSION])])
const NONCE = 12
const TAG = 16
const LINE_PREFIX = '1.'
const NAME_KEY_INFO = 'hangar6/name-id/v1'

export type GateCode = 'LOCKED' | 'MIGRATING'

/** The key is not available (locked) or the data is being migrated. Carries the same `code` as `AuthError`. */
export class GateError extends Error {
  constructor(
    public readonly code: GateCode,
    message?: string
  ) {
    super(message ?? (code === 'LOCKED' ? 'The app is locked' : 'Data migration in progress. Try again in a moment.'))
    this.name = 'GateError'
  }
}

export function isGateError(e: unknown): boolean {
  const code = (e as { code?: unknown } | null)?.code
  return code === 'LOCKED' || code === 'MIGRATING'
}

/** A sealed value that cannot be opened. `kind` tells why. */
export class SealError extends Error {
  constructor(
    public readonly kind: 'AUTH' | 'UNKNOWN_FORMAT' | 'MALFORMED',
    message: string
  ) {
    super(message)
    this.name = 'SealError'
  }
}

/** What stands behind the cipher: the gate and the keys. Every method throws a gate error when no key may be used. */
export interface DataKeyring {
  /** The data key. */
  key(): Buffer
  /** The 32-byte key for folder identifiers, derived from the data key. */
  nameKey(): Buffer
  /** True while plain data files may still exist (data format 1). */
  plainAccepted(): boolean
}

const refusing: DataKeyring = {
  key: () => {
    throw new GateError('LOCKED')
  },
  nameKey: () => {
    throw new GateError('LOCKED')
  },
  plainAccepted: () => false
}

export function deriveNameKey(dek: Buffer): Buffer {
  return Buffer.from(hkdfSync('sha256', dek, Buffer.alloc(0), NAME_KEY_INFO, 32))
}

function aesSeal(key: Buffer, plain: Buffer, aad: Buffer): { nonce: Buffer; ciphertext: Buffer; tag: Buffer } {
  const nonce = randomBytes(NONCE)
  const c = createCipheriv('aes-256-gcm', key, nonce)
  c.setAAD(aad)
  const ciphertext = Buffer.concat([c.update(plain), c.final()])
  return { nonce, ciphertext, tag: c.getAuthTag() }
}

function aesOpen(key: Buffer, nonce: Buffer, ciphertext: Buffer, tag: Buffer, aad: Buffer): Buffer {
  try {
    const d = createDecipheriv('aes-256-gcm', key, nonce)
    d.setAAD(aad)
    d.setAuthTag(tag)
    return Buffer.concat([d.update(ciphertext), d.final()])
  } catch {
    throw new SealError('AUTH', 'authentication failed')
  }
}

export class DataCipher {
  private inflight = 0
  private waiters: (() => void)[] = []

  /** `root` is the app's data folder: roles are paths relative to it. Without a root, the whole path is the role. */
  constructor(
    private readonly root: string | undefined,
    private ring: DataKeyring = refusing
  ) {}

  /** Puts the real keyring behind this object. */
  install(ring: DataKeyring): void {
    this.ring = ring
  }

  /** The role of a file: its path relative to the data folder, with `/` as the separator. */
  roleOf(path: string): string {
    const rel = this.root === undefined ? path : relative(this.root, path)
    return sep === '/' ? rel : rel.split(sep).join('/')
  }

  /** Throws a gate error unless the key may be used now. Reads nothing. */
  check(): void {
    this.ring.key()
  }

  plainAccepted(): boolean {
    return this.ring.plainAccepted()
  }

  /** True when the bytes start with the sealed header's magic. A plain JSON file starts with `{`. */
  isSealed(bytes: Buffer): boolean {
    return bytes.length >= MAGIC.length && bytes.subarray(0, MAGIC.length).equals(MAGIC)
  }

  /** Header, nonce, ciphertext, tag. The header and the role are the authenticated data. */
  seal(role: string, plain: Buffer): Buffer {
    const key = this.ring.key()
    const { nonce, ciphertext, tag } = aesSeal(key, plain, Buffer.concat([HEADER, Buffer.from(role, 'utf8')]))
    return Buffer.concat([HEADER, nonce, ciphertext, tag])
  }

  open(role: string, sealed: Buffer): Buffer {
    const key = this.ring.key()
    if (!this.isSealed(sealed) || sealed.length < HEADER.length + NONCE + TAG) throw new SealError('MALFORMED', 'not a sealed file')
    const version = sealed[MAGIC.length] as number
    if (version !== FORMAT_VERSION) throw new SealError('UNKNOWN_FORMAT', `unknown format version ${version}`)
    const nonce = sealed.subarray(HEADER.length, HEADER.length + NONCE)
    const ciphertext = sealed.subarray(HEADER.length + NONCE, sealed.length - TAG)
    const tag = sealed.subarray(sealed.length - TAG)
    return aesOpen(key, nonce, ciphertext, tag, Buffer.concat([sealed.subarray(0, HEADER.length), Buffer.from(role, 'utf8')]))
  }

  /** One log line without the line feed: `1.` and the base64 of nonce, ciphertext and tag. */
  sealLine(aad: string, text: string): string {
    const key = this.ring.key()
    const { nonce, ciphertext, tag } = aesSeal(key, Buffer.from(text, 'utf8'), Buffer.from(aad, 'utf8'))
    return LINE_PREFIX + Buffer.concat([nonce, ciphertext, tag]).toString('base64')
  }

  isSealedLine(line: string): boolean {
    return line.startsWith(LINE_PREFIX)
  }

  openLine(aad: string, line: string): string {
    const key = this.ring.key()
    if (!this.isSealedLine(line)) throw new SealError('MALFORMED', 'not a sealed line')
    const blob = Buffer.from(line.slice(LINE_PREFIX.length), 'base64')
    if (blob.length < NONCE + TAG) throw new SealError('MALFORMED', 'sealed line too short')
    return aesOpen(key, blob.subarray(0, NONCE), blob.subarray(NONCE, blob.length - TAG), blob.subarray(blob.length - TAG), Buffer.from(aad, 'utf8')).toString('utf8')
  }

  /** The folder identifier of a normalized name: the first 16 bytes of HMAC-SHA-256 with the name key, as hex. */
  nameId(text: string): string {
    return createHmac('sha256', this.ring.nameKey()).update(text, 'utf8').digest().subarray(0, 16).toString('hex')
  }

  // ---- writes in flight (reset waits for them) ----

  /** Registers a write from the moment it is sealed. Call the returned function when the write has finished or failed. */
  begin(): () => void {
    this.inflight++
    let done = false
    return () => {
      if (done) return
      done = true
      this.inflight--
      if (this.inflight === 0) for (const w of this.waiters.splice(0)) w()
    }
  }

  /** Runs a write and counts it. */
  async track<T>(write: () => Promise<T>): Promise<T> {
    const end = this.begin()
    try {
      return await write()
    } finally {
      end()
    }
  }

  /** Resolves when no registered write is in flight. */
  idle(): Promise<void> {
    return this.inflight === 0 ? Promise.resolve() : new Promise((resolve) => this.waiters.push(resolve))
  }
}

/** Production object: refuses everything until `install` is called with the real keyring. */
export function createDataCipher(root: string): DataCipher {
  return new DataCipher(root)
}

/** The key of memory ciphers made without one: every default-built store in a process reads the others' files. */
const TEST_KEY = Buffer.alloc(32, 0x42)

/**
 * A cipher with a fixed in-memory key and no gate. For tests and for stores built without `AuthService`;
 * `plainAccepted` defaults to true so hand-written plain files still read. Production code never constructs it
 * (`test/data-wiring.test.ts` checks this).
 */
export function createMemoryDataCipher(opts: { root?: string; plainAccepted?: boolean; key?: Buffer } = {}): DataCipher {
  const key = opts.key ?? TEST_KEY
  const nameKey = deriveNameKey(key)
  return new DataCipher(opts.root, { key: () => key, nameKey: () => nameKey, plainAccepted: () => opts.plainAccepted ?? true })
}
