import { readdir, readFile, rm, rmdir, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import type { DataCipher } from '../../main/core/data-cipher'
import { TEMP_FILE } from '../../main/core/json-store'
import type { UpgradeEnv } from '../../main/core/migration'
import { readSealedFile, writeBytesAtomically, writeSealedFile } from '../../main/core/sealed-file'
import { normalizeDomain } from './domain'
import { certFileName, CERTIFICATES_DIR, CONFIG_FILE, OLD_KEYS_DIR, REMINDER_FILE, RUNS_DIR, runKeyName, VERSION_NAME, versionKeyName } from './paths'
import { stateStore, type CertRecord, type HostDeployMeta } from './store'

/**
 * Converts the old layout (everything under `cert/`) to the names of `paths.ts` (design `cert-storage-layout` 5). Every
 * item is written, read back and only then deleted at its source, so a run that stops anywhere is finished by the next
 * one. A sealed file is bound to its path, so it is opened under the old one and sealed again under the new one; key
 * files are bound to a name and move byte for byte. Files the app does not know are left where they are.
 */

const RUN_FILE = /^([a-f0-9]+)\.json$/
const RUN_KEY = /^([A-Za-z0-9-]+)\.key\.enc$/
const VERSION_FILES = ['meta.json', 'cert.pem.enc', 'fullchain.pem.enc', 'privkey.enc', 'cert.pem', 'fullchain.pem']

const isJunk = (name: string): boolean => name === '.DS_Store' || TEMP_FILE.test(name)

const entries = (dir: string) =>
  readdir(dir, { withFileTypes: true }).catch((e: NodeJS.ErrnoException) => {
    if (e.code === 'ENOENT' || e.code === 'ENOTDIR') return []
    throw e
  })

const exists = (path: string): Promise<boolean> =>
  stat(path).then(
    () => true,
    (e: NodeJS.ErrnoException) => {
      if (e.code === 'ENOENT') return false
      throw e
    }
  )

const bytesOf = (path: string): Promise<Buffer | undefined> =>
  readFile(path).catch((e: NodeJS.ErrnoException) => {
    if (e.code === 'ENOENT') return undefined
    throw e
  })

type Kind = 'source' | 'index' | 'junk' | 'unknown'

/** What a file under `cert/` is, from its path relative to that folder. */
function kindOf(parts: string[]): Kind {
  const [a, b, c, d] = parts
  const name = parts[parts.length - 1] as string
  if (isJunk(name)) return 'junk'
  if (parts.length === 1) return a === 'config.json' || a === 'reminder.json' ? 'source' : 'unknown'
  if (parts.length === 2 && a === 'runs') return RUN_FILE.test(b as string) || RUN_KEY.test(b as string) ? 'source' : 'unknown'
  if (a !== 'certs') return 'unknown'
  if (parts.length === 2) return b === 'index.json' ? 'index' : 'unknown'
  if (parts.length === 3) return c === 'current.json' ? 'source' : 'unknown'
  return parts.length === 4 && VERSION_NAME.test(c as string) && VERSION_FILES.includes(d as string) ? 'source' : 'unknown'
}

/** A folder of the old layout (also `cert/` itself), from its path relative to `cert/`. */
function isLayoutFolder(parts: string[]): boolean {
  const [a, , c] = parts
  if (parts.length === 0) return true
  if (parts.length === 1) return a === 'runs' || a === 'certs'
  return a === 'certs' && (parts.length === 2 || (parts.length === 3 && VERSION_NAME.test(c as string)))
}

async function kinds(dir: string, parts: string[] = []): Promise<Kind[]> {
  const out: Kind[] = []
  // a folder of the layout that cannot be listed may hold sources: the conversion reports it
  const found = await entries(dir).catch((): Kind => (isLayoutFolder(parts) ? 'source' : 'unknown'))
  if (typeof found === 'string') return [found]
  for (const e of found) {
    if (e.isDirectory()) out.push(...(await kinds(join(dir, e.name), [...parts, e.name])))
    else out.push(kindOf([...parts, e.name]))
  }
  return out
}

// only a missing folder is "no old folder"; any other failure is left to the listing, which reports it
const isFolder = (path: string): Promise<boolean> =>
  stat(path).then(
    (s) => s.isDirectory(),
    (e: NodeJS.ErrnoException) => e.code !== 'ENOENT' && e.code !== 'ENOTDIR'
  )

/**
 * True when something of the old layout is left: data to convert (also from a restored backup), or a folder that holds
 * nothing of anybody else and was not removed yet. Never throws for what is under the old folder.
 */
export async function layoutConversionNeeded(oldDir: string): Promise<boolean> {
  if (!(await isFolder(oldDir))) return false
  const found = await kinds(oldDir)
  return found.some((k) => k === 'source' || k === 'index') || !found.includes('unknown')
}

/** True while a source of the old layout is left, so that data may be at neither place completely. */
export async function oldSourcesLeft(oldDir: string): Promise<boolean> {
  return (await isFolder(oldDir)) && (await kinds(oldDir)).includes('source')
}

/** A younger temporary file may belong to a write that is still going on: a run keeps working while the app is locked. */
const LEFTOVER_AGE_MS = 60_000

/** Temporary files a crash left in the new folders. Best effort: what is not removed now is tried at the next unlock. */
export async function removeLeftoverTemp(root: string): Promise<void> {
  for (const dir of [CERTIFICATES_DIR, RUNS_DIR, OLD_KEYS_DIR]) {
    for (const e of await entries(join(root, dir)).catch(() => [])) {
      if (!TEMP_FILE.test(e.name)) continue
      const path = join(root, dir, e.name)
      const age = await stat(path).then((s) => Date.now() - s.mtimeMs, () => 0)
      if (age > LEFTOVER_AGE_MS) await rm(path, { force: true }).catch(() => undefined)
    }
  }
}

/** Removes the folder if only `.DS_Store` and temporary files are left in it. */
async function removeIfEmpty(dir: string): Promise<void> {
  const left = await entries(dir)
  if (!left.every((e) => !e.isDirectory() && isJunk(e.name))) return
  for (const e of left) await rm(join(dir, e.name), { force: true })
  if (await exists(dir)) await rmdir(dir)
}

interface Context {
  data: DataCipher
  root: string
  dataDir: string
  /** False when the configuration must stay where it is (its version 1 conversion did not work). */
  moveConfig: boolean
}

/** Converts what is there. True when no item failed. */
export async function convertLayout(ctx: Context, env: UpgradeEnv): Promise<boolean> {
  const { data, root, dataDir: old } = ctx
  if (!(await isFolder(old))) return true
  let ok = true
  /** One item, recorded under the path of its source file. */
  const item = async (source: string, work: () => Promise<void>): Promise<boolean> => {
    const worked = await env.attempt(data.roleOf(source), work)
    ok &&= worked
    return worked
  }
  const at = (point: Parameters<UpgradeEnv['at']>[0], source: string) => env.at(point, data.roleOf(source))
  /** A folder of the old layout; one that cannot be listed is a failed item and gives nothing. */
  const list = async (dir: string) => {
    let found: Awaited<ReturnType<typeof entries>> | undefined
    await item(dir, async () => void (found = await entries(dir)))
    return found
  }
  const tidy = (dir: string) => item(dir, () => removeIfEmpty(dir))

  const open = async (path: string): Promise<Buffer> => readSealedFile(data, path)
  const openJson = async <T>(path: string): Promise<T & { version: number }> => {
    const value = JSON.parse((await open(path)).toString('utf8')) as T & { version: number }
    if (typeof value !== 'object' || value === null || typeof value.version !== 'number') throw new Error('not a data file of the app')
    return value
  }
  /** Seals `plain` for its new place and reads it back. */
  const put = async (target: string, plain: Buffer): Promise<void> => {
    await writeSealedFile(data, target, plain)
    if (!(await open(target)).equals(plain)) throw new Error('the new file does not read back equal')
  }
  const putBytes = async (target: string, bytes: Buffer): Promise<void> => {
    await writeBytesAtomically(target, bytes)
    if (!(await readFile(target)).equals(bytes)) throw new Error('the new file does not read back equal')
  }

  /** The first name that is free or already holds these bytes; `x` is appended to the stem. */
  const keyTarget = async (stem: string, name: (stem: string) => string, bytes: Buffer, skip: (stem: string) => Promise<boolean> = async () => false): Promise<{ path: string; present: boolean }> => {
    for (let s = stem; ; s += 'x') {
      if (await skip(s)) continue
      const path = join(root, OLD_KEYS_DIR, name(s))
      const there = await bytesOf(path)
      if (!there || there.equals(bytes)) return { path, present: !!there }
    }
  }
  const moveKey = async (source: string, target: { path: string; present: boolean }, bytes: Buffer): Promise<void> => {
    if (!target.present) await putBytes(target.path, bytes)
    await rm(source, { force: true })
  }

  const top = await list(old)
  if (!top) return false
  const inTop = new Set(top.map((e) => e.name))

  // ---- configuration ----

  const oldConfig = join(old, 'config.json')
  if (ctx.moveConfig && inTop.has('config.json')) {
    await item(oldConfig, async () => {
      const plain = await open(oldConfig)
      const value = JSON.parse(plain.toString('utf8')) as object
      const target = join(root, CONFIG_FILE)
      if (await exists(target)) {
        if (!isDeepStrictEqual(await openJson(target), value)) throw new Error('another configuration is stored already; remove one of the two files')
      } else {
        await at('upgrade:layout:before-write', oldConfig)
        await put(target, plain)
      }
      await at('upgrade:layout:written', oldConfig)
      await rm(oldConfig, { force: true })
    })
  }

  // ---- runs ----

  const runsDir = join(old, 'runs')
  const runs = await list(runsDir)
  for (const n of (runs ?? []).filter((e) => !e.isDirectory()).map((e) => e.name).sort()) {
    const source = join(runsDir, n)
    const record = RUN_FILE.exec(n)
    const key = RUN_KEY.exec(n)
    if (record) {
      await item(source, async () => {
        type RunFile = { run: { updatedAt: string } }
        const plain = await open(source)
        const value = await openJson<RunFile>(source)
        const target = join(root, RUNS_DIR, n)
        const there = (await exists(target)) ? await openJson<RunFile>(target) : undefined
        if (!there || value.run.updatedAt > there.run.updatedAt) {
          await at('upgrade:layout:before-write', source)
          await put(target, plain)
        }
        await at('upgrade:layout:written', source)
        await rm(source, { force: true })
      })
    } else if (key) {
      await item(source, async () => {
        const bytes = await readFile(source)
        await moveKey(source, await keyTarget(key[1] as string, runKeyName, bytes), bytes)
      })
    }
  }
  if (runs) await tidy(runsDir)

  // ---- certificate versions ----

  const state = stateStore(data, root)
  const certPath = (version: string) => join(root, CERTIFICATES_DIR, certFileName(version))

  const unfinished = async (folder: string, name: string, files: string[]): Promise<void> => {
    const app = files.filter((f) => VERSION_FILES.includes(f))
    if (app.length > 0) {
      await item(join(folder, app.includes('privkey.enc') ? 'privkey.enc' : (app[0] as string)), async () => {
        const key = join(folder, 'privkey.enc')
        const bytes = await bytesOf(key)
        // never under the name of a certificate: the key is not known to belong to it
        if (bytes) await moveKey(key, await keyTarget(name, versionKeyName, bytes, (s) => exists(certPath(s))), bytes)
        for (const f of app) await rm(join(folder, f), { force: true })
      })
    }
    await tidy(folder)
  }

  const version = async (folder: string, name: string, pointers: { current?: string }): Promise<void> => {
    const metaPath = join(folder, 'meta.json')
    const keyPath = join(folder, 'privkey.enc')
    let key: Buffer | undefined
    type Meta = Omit<CertRecord, 'certificatePem' | 'fullchainPem'> & { hosts?: Record<string, HostDeployMeta> }
    let meta: Meta | undefined
    let certificatePem = ''
    let fullchainPem = ''
    const read = [
      await item(metaPath, async () => void (meta = await openJson<Omit<Meta, 'version'>>(metaPath) as Meta)),
      await item(join(folder, 'cert.pem.enc'), async () => void (certificatePem = (await open(join(folder, 'cert.pem.enc'))).toString('utf8'))),
      await item(join(folder, 'fullchain.pem.enc'), async () => void (fullchainPem = (await open(join(folder, 'fullchain.pem.enc'))).toString('utf8'))),
      await item(keyPath, async () => void (key = await bytesOf(keyPath)))
    ]
    if (!read.every(Boolean) || !meta) return
    const { hosts, ...rest } = meta
    await item(metaPath, async () => {
      // parsed again so that it compares equal to a file read back
      const record = JSON.parse(JSON.stringify({ ...rest, version: 1, certificatePem, fullchainPem })) as CertRecord
      // the name: the folder's, or with `x` appended until certificate and key of that name are free or this version's
      let chosen = name
      let present = false
      for (;; chosen += 'x') {
        const there = (await exists(certPath(chosen))) ? await openJson(certPath(chosen)).catch(() => null) : undefined
        const same = there !== undefined && there !== null && isDeepStrictEqual(there, record)
        const thereKey = await bytesOf(join(root, OLD_KEYS_DIR, versionKeyName(chosen)))
        const free = there === undefined
        // without a key file in the folder, a key of that name beside the same certificate was moved by an earlier, interrupted run
        const usable = key ? (free || same) && (!thereKey || thereKey.equals(key)) : same || (free && !thereKey)
        if (usable) {
          present = same
          break
        }
      }

      if (!present) {
        await at('upgrade:layout:before-write', metaPath)
        await put(certPath(chosen), Buffer.from(JSON.stringify(record, null, 2), 'utf8'))
      }
      await at('upgrade:layout:written', metaPath)

      const domain = normalizeDomain(record.domain)
      await state.modify(async (s) => {
        // an entry already there wins
        s.hosts[chosen] ??= hosts ?? {}
        const markers = { ...s.domains[domain] }
        // a restored older version must not become the one the reminder follows after its successor was removed
        if (!markers.removedCurrent && pointers.current === name && !(markers.current && (await exists(certPath(markers.current))))) markers.current = chosen
        if (markers.current) s.domains[domain] = markers
        return { result: undefined, write: true }
      })
      await at('upgrade:layout:state-written', metaPath)

      const bytes = key
      if (bytes) {
        const moved = await item(keyPath, async () => {
          // the name was chosen so that a key file already there holds these bytes
          const path = join(root, OLD_KEYS_DIR, versionKeyName(chosen))
          await moveKey(keyPath, { path, present: await exists(path) }, bytes)
        })
        if (!moved) return
      }
      await at('upgrade:layout:key-moved', metaPath)

      // meta.json first: what a stop leaves behind is then treated as an unfinished folder
      await rm(metaPath, { force: true })
      await at('upgrade:layout:meta-deleted', metaPath)
      for (const f of VERSION_FILES) await rm(join(folder, f), { force: true })
      await tidy(folder)
    })
  }

  const certsDir = join(old, 'certs')
  for (const d of ((await list(certsDir)) ?? []).filter((e) => e.isDirectory()).map((e) => e.name).sort()) {
    const domainDir = join(certsDir, d)
    const inDomain = await list(domainDir)
    if (!inDomain) continue
    const currentPath = join(domainDir, 'current.json')
    let pointers: { current?: string } = {}
    // without the markers the versions are not moved: their folders are what the markers name
    if (inDomain.some((e) => e.name === 'current.json')) {
      if (!(await item(currentPath, async () => void (pointers = await openJson<{ current?: string }>(currentPath))))) continue
    }
    let left = false
    for (const name of inDomain.filter((e) => e.isDirectory() && VERSION_NAME.test(e.name)).map((e) => e.name).sort()) {
      const folder = join(domainDir, name)
      const files = (await list(folder))?.filter((e) => !e.isDirectory()).map((e) => e.name)
      if (!files) {
        left = true
        continue
      }
      if (files.includes('meta.json')) await version(folder, name, pointers)
      else await unfinished(folder, name, files)
      left ||= await exists(join(folder, 'meta.json')).catch(() => true)
    }
    if (!left && (await item(currentPath, () => rm(currentPath, { force: true })))) await tidy(domainDir)
  }

  // ---- reminder state ----

  const oldReminder = join(old, 'reminder.json')
  if (inTop.has('reminder.json')) {
    await item(oldReminder, async () => {
      const target = join(root, REMINDER_FILE)
      if (!(await exists(target))) await put(target, await open(oldReminder))
      await rm(oldReminder, { force: true })
    })
  }

  // ---- the old folder ----

  // after a failed item the folder stays as it is
  if (ok) await item(old, async () => {
    const found = await kinds(old)
    if (found.includes('source')) return
    await at('upgrade:layout:before-remove', old)
    if (!found.includes('unknown')) return void (await rm(old, { recursive: true, force: true }))
    // files of somebody else keep the folder; the index of the old layout has no use left
    await rm(join(certsDir, 'index.json'), { force: true })
    await removeIfEmpty(certsDir)
  })
  return ok
}
