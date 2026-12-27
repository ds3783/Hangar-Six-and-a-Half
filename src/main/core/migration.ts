import { randomBytes } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { chmod, mkdir, open, readdir, readFile, rename, rm, stat } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { createInterface } from 'node:readline'
import type { DataCipher } from './data-cipher'
import { TEMP_FILE } from './json-store'
import { indexLineAad, opLineAad } from './logs'

/**
 * One-time conversion of plain data files of an earlier version to sealed ones (data-encryption design 6.3).
 * It works on bytes and never parses JSON: a damaged plain file is sealed as it is, and its store reports the damage
 * afterwards. A file that already carries the sealed header is left untouched. Every step is repeatable: a crash leaves,
 * for each file, either the old or the new form.
 */

export type MigrationPoint =
  | 'temp-cleanup:after'
  | 'file:sealed-written'
  | 'file:verified'
  | 'file:before-plain-removed'
  | 'file:after-plain-removed'
  | 'index:before-write'
  | 'index:after-write'
  | 'folder:before-rename'
  | 'folder:after-rename'
  | 'log:sealed-written'
  | 'log:verified'
  | 'log:before-replace'
  | 'log:after-replace'
  | 'format:before-write'
  | 'format:after-write'
  | 'upgrade:key:new-written'
  | 'upgrade:key:verified'
  | 'upgrade:key:before-old-removed'
  | 'upgrade:key:after-old-removed'
  | 'upgrade:config:before-write'
  | 'upgrade:config:after-write'
  | 'upgrade:layout:before-write'
  | 'upgrade:layout:written'
  | 'upgrade:layout:state-written'
  | 'upgrade:layout:key-moved'
  | 'upgrade:layout:meta-deleted'
  | 'upgrade:layout:before-remove'

/** Thrown by a test hook to simulate a crash: the whole run stops at once, without cleanup. */
export class MigrationAbort extends Error {
  constructor(message = 'simulated crash') {
    super(message)
    this.name = 'MigrationAbort'
  }
}

/**
 * What a tool's conversion of its own data to a newer shape (not an encryption migration) receives from the core.
 * Same meaning as in `MigrationEnv`; `attempt` answers whether the item worked.
 */
export interface UpgradeEnv {
  at(point: MigrationPoint, role: string): Promise<void>
  attempt(role: string, work: () => Promise<void>): Promise<boolean>
}

/** What the core calls inside the unlock (design `tool-secrets` 3.5). Both run inside the key scope of the migration. */
export interface UpgradeHooks {
  /** Reads only. True when at least one tool has something to convert. */
  needed(): Promise<boolean>
  /** True when the last `needed` could not ask every tool: a check threw, or a tool failed to load. */
  unanswered?(): boolean
  /** Converts; the failed items are recorded through `env.attempt`. */
  run(env: UpgradeEnv): Promise<void>
}

export interface MigrationHooks {
  /** `path` is the role of the file or folder concerned. */
  at?: (point: MigrationPoint, path: string) => void | Promise<void>
}

export interface MigrationResult {
  /** Roles (paths in the data folder) of the files that could not be converted. Never content. */
  failed: string[]
}

export interface MigrationEnv {
  /** The app's data folder. */
  root: string
  /** The folder of the tool whose `migrateData` is running (`<root>/<tool id>`). */
  toolDir: string
  cipher: DataCipher
  at(point: MigrationPoint, role: string): Promise<void>
  /** Runs one file's work: a failure is recorded under `role` and the others continue; a `MigrationAbort` passes through. */
  attempt(role: string, work: () => Promise<void>): Promise<void>
  /** Seals a plain file where it is (temporary file, read back, rename over the plain one). */
  replaceInPlace(path: string, role?: string): Promise<void>
  /** Seals a plain file into another name and then deletes the plain one. */
  sealIntoNewName(plainPath: string, sealedPath: string, role: string): Promise<void>
}

const MONTH = /^\d{4}-\d{2}$/

async function exists(path: string): Promise<boolean> {
  return stat(path).then(() => true, () => false)
}

async function syncDir(dir: string): Promise<void> {
  try {
    const h = await open(dir, 'r')
    try {
      await h.sync()
    } finally {
      await h.close()
    }
  } catch {
    // some platforms cannot sync a folder; the rename itself is atomic
  }
}

async function writeTemp(dir: string, bytes: Buffer): Promise<string> {
  await mkdir(dir, { recursive: true, mode: 0o700 })
  const tmp = join(dir, `.${randomBytes(6).toString('hex')}.tmp`)
  const h = await open(tmp, 'w', 0o600)
  try {
    await h.writeFile(bytes)
    await h.sync()
  } finally {
    await h.close()
  }
  return tmp
}

export function createMigrationEnv(root: string, cipher: DataCipher, hooks: MigrationHooks, failed: string[]): MigrationEnv {
  const at = async (point: MigrationPoint, role: string) => {
    await hooks.at?.(point, role)
  }
  const attempt = async (role: string, work: () => Promise<void>) => {
    try {
      await work()
    } catch (e) {
      if (e instanceof MigrationAbort) throw e
      failed.push(role)
    }
  }
  const env: MigrationEnv = {
    root,
    toolDir: root,
    cipher,
    at,
    attempt,
    async replaceInPlace(path, role) {
      const r = role ?? cipher.roleOf(path)
      await attempt(r, async () => {
        let plain: Buffer
        try {
          plain = await readFile(path)
        } catch (e) {
          if ((e as NodeJS.ErrnoException).code === 'ENOENT') return
          throw e
        }
        if (cipher.isSealed(plain)) return
        const tmp = await writeTemp(dirname(path), cipher.seal(r, plain))
        try {
          await at('file:sealed-written', r)
          const back = cipher.open(r, await readFile(tmp))
          if (!back.equals(plain)) throw new Error('verification failed')
          await at('file:verified', r)
          await at('file:before-plain-removed', r)
          await rename(tmp, path)
        } catch (e) {
          // a simulated crash leaves the temporary file behind, as a real one would
          if (!(e instanceof MigrationAbort)) await rm(tmp, { force: true })
          throw e
        }
        await syncDir(dirname(path))
        await at('file:after-plain-removed', r)
      })
    },
    async sealIntoNewName(plainPath, sealedPath, role) {
      await attempt(role, async () => {
        let plain: Buffer
        try {
          plain = await readFile(plainPath)
        } catch (e) {
          if ((e as NodeJS.ErrnoException).code === 'ENOENT') return
          throw e
        }
        // both exist (a re-run): a sealed file that opens and equals the plain one wins
        if (await exists(sealedPath)) {
          // a sealed file that cannot be read or does not authenticate (damaged) is not the winner: it is rewritten
          const same = await readFile(sealedPath).then(
            (b) => {
              try {
                return cipher.open(role, b).equals(plain)
              } catch {
                return false
              }
            },
            () => false
          )
          if (same) {
            await at('file:before-plain-removed', role)
            await rm(plainPath, { force: true })
            await at('file:after-plain-removed', role)
            return
          }
        }
        const tmp = await writeTemp(dirname(sealedPath), cipher.seal(role, plain))
        try {
          await at('file:sealed-written', role)
          await rename(tmp, sealedPath)
        } catch (e) {
          if (!(e instanceof MigrationAbort)) await rm(tmp, { force: true })
          throw e
        }
        const back = cipher.open(role, await readFile(sealedPath))
        if (!back.equals(plain)) throw new Error('verification failed')
        await at('file:verified', role)
        await at('file:before-plain-removed', role)
        await rm(plainPath, { force: true })
        await syncDir(dirname(sealedPath))
        await at('file:after-plain-removed', role)
      })
    }
  }
  return env
}

/**
 * Deletes leftover temporary files of earlier versions, recursively. A file that cannot be removed counts as a failed file
 * (reported by its path) and does not stop the conversion of the others.
 */
async function removeTemps(dir: string, recursive: boolean, onFail: (path: string) => void): Promise<void> {
  const entries = await readdir(dir, { withFileTypes: true }).catch(() => [])
  for (const e of entries) {
    const p = join(dir, e.name)
    if (e.isFile() && TEMP_FILE.test(e.name)) {
      try {
        await rm(p, { force: true })
      } catch {
        onFail(p)
      }
    } else if (e.isDirectory() && recursive) await removeTemps(p, true, onFail)
  }
}

async function chmodTree(path: string): Promise<void> {
  const s = await stat(path).catch(() => undefined)
  if (!s) return
  if (s.isDirectory()) {
    await chmod(path, 0o700).catch(() => undefined)
    for (const n of await readdir(path)) await chmodTree(join(path, n))
  } else await chmod(path, 0o600).catch(() => undefined)
}

/** True when a file below `dir` is plain JSON (starts with `{`). */
async function hasPlainJson(dir: string): Promise<boolean> {
  for (const e of await readdir(dir, { withFileTypes: true }).catch(() => [])) {
    const p = join(dir, e.name)
    if (e.isDirectory()) {
      if (await hasPlainJson(p)) return true
    } else if (e.isFile() && !TEMP_FILE.test(e.name)) {
      const h = await open(p, 'r').catch(() => undefined)
      if (!h) continue
      try {
        const buf = Buffer.alloc(1)
        const { bytesRead } = await h.read(buf, 0, 1, 0)
        if (bytesRead === 1 && buf[0] === 0x7b) return true
      } finally {
        await h.close()
      }
    }
  }
  return false
}

async function* lines(path: string): AsyncGenerator<string> {
  const rl = createInterface({ input: createReadStream(path, { encoding: 'utf8' }), crlfDelay: Infinity })
  for await (const line of rl) if (line.trim() !== '') yield line
}

/**
 * Seals the plain lines of one log file (an operation file or a month index), streamed, into a temporary file, reads it
 * back and compares it line by line, then renames it over the original. Already sealed lines are copied.
 */
async function migrateLogFile(env: MigrationEnv, path: string, aad: (position: number) => string, role: string): Promise<void> {
  await env.attempt(role, async () => {
    const { cipher } = env
    const dir = dirname(path)
    const tmp = join(dir, `.${randomBytes(6).toString('hex')}.tmp`)
    let changed = false
    let n = 0
    const out = await open(tmp, 'w', 0o600)
    try {
      for await (const line of lines(path)) {
        const sealed = cipher.isSealedLine(line) ? line : (changed = true, cipher.sealLine(aad(n), line))
        await out.write(sealed + '\n')
        n++
      }
      await out.sync()
    } finally {
      await out.close()
    }
    try {
      if (!changed) {
        await rm(tmp, { force: true })
        return
      }
      await env.at('log:sealed-written', role)
      // read back: every line opens and equals the source line (or is the copied sealed line)
      const src = lines(path)
      const back = lines(tmp)
      let i = 0
      for (;;) {
        const [a, b] = await Promise.all([src.next(), back.next()])
        if (a.done || b.done) {
          if (a.done !== b.done) throw new Error('line count differs')
          break
        }
        const original = cipher.isSealedLine(a.value) ? cipher.openLine(aad(i), a.value) : a.value
        if (cipher.openLine(aad(i), b.value) !== original) throw new Error('line differs')
        i++
      }
      await env.at('log:verified', role)
      await env.at('log:before-replace', role)
      await rename(tmp, path)
      await syncDir(dir)
      await env.at('log:after-replace', role)
    } catch (e) {
      if (!(e instanceof MigrationAbort)) await rm(tmp, { force: true })
      throw e
    }
  })
}

async function migrateLogs(env: MigrationEnv, logsDir: string): Promise<void> {
  const months = (await readdir(logsDir).catch(() => [] as string[])).filter((n) => MONTH.test(n)).sort()
  for (const month of months) {
    const monthDir = join(logsDir, month)
    const files = (await readdir(monthDir).catch(() => [] as string[])).filter((n) => n.endsWith('.jsonl')).sort()
    // operation files first, then the index
    for (const name of files.filter((n) => n !== 'index.jsonl')) {
      const id = name.slice(0, -'.jsonl'.length)
      await migrateLogFile(env, join(monthDir, name), (pos) => opLineAad(id, pos), env.cipher.roleOf(join(monthDir, name)))
    }
    if (files.includes('index.jsonl')) {
      await migrateLogFile(env, join(monthDir, 'index.jsonl'), () => indexLineAad(month), env.cipher.roleOf(join(monthDir, 'index.jsonl')))
    }
  }
}

export interface MigrationOptions {
  root: string
  cipher: DataCipher
  /** Tools that are loaded, with their conversion. */
  tools: { id: string; migrateData?: (env: MigrationEnv) => Promise<void> }[]
  /** Tool ids that failed to load: their files cannot be converted, so the run counts as failed. */
  failedToolIds?: string[]
  hooks?: MigrationHooks
}

/** Runs steps 1, 2, 4 and 5 of the design; the tools run step 2 and 3 for their own folders. */
export async function runDataMigration(o: MigrationOptions): Promise<MigrationResult> {
  const failed: string[] = []
  const env = createMigrationEnv(o.root, o.cipher, o.hooks ?? {}, failed)
  const toolIds = [...o.tools.map((t) => t.id), ...(o.failedToolIds ?? [])]
  const logsDir = join(o.root, 'logs')

  // 1. leftovers of earlier versions
  const tempFailed = (path: string) => void failed.push(env.cipher.roleOf(path))
  await removeTemps(o.root, false, tempFailed)
  for (const id of toolIds) await removeTemps(join(o.root, id), true, tempFailed)
  await removeTemps(logsDir, true, tempFailed)
  await env.at('temp-cleanup:after', '')

  // 2. fixed files, then each tool's files
  await env.replaceInPlace(join(o.root, 'hosts.json'))
  await env.replaceInPlace(join(o.root, 'secrets.json'))
  for (const t of o.tools) {
    if (!t.migrateData) continue
    const toolDir = join(o.root, t.id)
    try {
      await t.migrateData({ ...env, toolDir })
    } catch (e) {
      if (e instanceof MigrationAbort) throw e
      failed.push(env.cipher.roleOf(toolDir))
    }
  }
  for (const id of o.failedToolIds ?? []) {
    // a tool that cannot load cannot convert its files; if plain ones are left, the run is incomplete
    if (await hasPlainJson(join(o.root, id))) failed.push(id)
  }

  // 4. logs
  await migrateLogs(env, logsDir)

  // 5. modes
  await chmodTree(join(o.root, 'hosts.json'))
  await chmodTree(join(o.root, 'secrets.json'))
  for (const id of toolIds) await chmodTree(join(o.root, id))
  await chmodTree(logsDir)

  return { failed }
}
