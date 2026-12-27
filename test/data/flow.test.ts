import { AsyncResource } from 'node:async_hooks'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { chmod, readdir, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { AuthError } from '../../src/main/core/auth'
import { MigrationAbort, runDataMigration, type MigrationPoint } from '../../src/main/core/migration'
import { emptyConfig } from '../../src/tools/cert/config'
import { DOMAIN_ID } from '../../src/tools/cert/store'
import type { VerifiedCertificate } from '../../src/tools/cert/csr'
import { CANARY, LEGACY_HOST, PW, entropy, exists, findCanaries, makeApp, putPlain, readLegacyConfig, readVersionKey, walk, writeLegacyData, writeVersionKey, type App } from '../helpers/data-app'
import { validConfig } from '../helpers/cert-kit'
import { tmpDir } from '../helpers/tmp'

const code = (p: Promise<unknown>) => p.then(() => 'ok', (e) => (e as { code?: string }).code ?? (e as Error).message)
const ALL_CANARIES = [CANARY.host, CANARY.address, CANARY.domain, CANARY.keyPath, CANARY.certPath, CANARY.log, CANARY.pem, CANARY.chain, CANARY.secret, 'canary-tag', 'canary-op']

const fakeCert = { certificatePem: CANARY.pem, fullchainPem: CANARY.chain, notBefore: '2030-01-01T00:00:00.000Z', notAfter: '2030-04-01T00:00:00.000Z', fingerprintSha256: 'AA:BB', names: [`*.${CANARY.domain}`], warnings: [] } as unknown as VerifiedCertificate

/** Takes a hold in a fresh async chain and returns a function that runs code inside the holder's context. */
async function startHolder(app: App) {
  await new Promise((r) => setTimeout(r, 0))
  const release = app.auth.hold('test run')
  return { release, run: AsyncResource.bind(<T>(fn: () => T): T => fn()) }
}

async function fillEverything(app: App) {
  await app.hosts.create({ name: CANARY.host, address: CANARY.address, user: 'deploy', auth: { type: 'key', keyPath: CANARY.keyPath }, tags: ['canary-tag'] })
  await app.config.save(validConfig({ wildcardName: `*.${CANARY.domain}`, zoneName: CANARY.domain, targets: { h1: { certPath: CANARY.certPath, services: [] } } }))
  await app.secrets.set('cert.canary', CANARY.secret)
  const op = await app.logs.startOperation('canary-op')
  await op.log('step', 'info', CANARY.log, { path: CANARY.keyPath })
  await op.finish(CANARY.log)
  await app.cert.saveVersion(CANARY.domain, '1001', fakeCert)
  const v = (await app.cert.versions(CANARY.domain))[0] as string
  await writeVersionKey(app, CANARY.domain, v, 'KEY-PEM-BODY')
  await app.cert.setCurrent(CANARY.domain, v)
  return { op, version: v }
}

async function snapshot(root: string, except = 'auth.json'): Promise<Record<string, string>> {
  const out: Record<string, string> = {}
  for (const f of (await walk(root)).files) if (f !== except) out[f] = createHash('sha256').update(await readFile(join(root, f))).digest('hex')
  return out
}

describe('all data is sealed', () => {
  it('after a full flow nothing readable is in any file or name of the data folder', async () => {
    const app = await makeApp()
    await app.auth.setup(PW)
    const { op } = await fillEverything(app)
    app.auth.lock()
    expect(await findCanaries(app.root, ALL_CANARIES)).toEqual([])
    // names: no host or domain text, the domain folder is an identifier
    const { files, dirs } = await walk(app.root)
    expect(dirs.filter((d) => d.startsWith('cert/certs/') && d.split('/').length === 3).every((d) => DOMAIN_ID.test(d.split('/')[2] as string))).toBe(true)
    expect([...files, ...dirs].join(' ')).not.toMatch(/canary|example/)
    // entropy: sealed JSON files and log files look random
    for (const f of files.filter((n) => n.endsWith('.json') && n !== 'auth.json')) {
      const bytes = await readFile(join(app.root, f))
      if (bytes.length >= 600) expect(entropy(bytes.subarray(6)), f).toBeGreaterThan(6.5)
    }
    for (const f of files.filter((n) => n.endsWith('.jsonl'))) {
      const bytes = await readFile(join(app.root, f))
      if (bytes.length >= 400) expect(entropy(bytes), f).toBeGreaterThan(5.3)
    }
    // after unlock everything works as before
    await app.auth.unlock(PW)
    expect((await app.hosts.list())[0]?.name).toBe(CANARY.host)
    expect((await app.config.read()).zoneName).toBe(CANARY.domain)
    expect((await app.logs.read(op.id)).items[0]?.message).toBe(CANARY.log)
    expect((await app.cert.currentMeta())?.domain).toBe(CANARY.domain)
    expect(await app.cert.readFullchain(CANARY.domain, (await app.cert.versions(CANARY.domain))[0] as string)).toBe(CANARY.chain)
    expect(await readVersionKey(app, CANARY.domain, (await app.cert.versions(CANARY.domain))[0] as string)).toBe('KEY-PEM-BODY')
    expect(await app.secrets.get('cert.canary')).toBe(CANARY.secret)
  })

  it('every file and folder name is a fixed name, a time stamp or a random id', async () => {
    const app = await makeApp()
    await app.auth.setup(PW)
    await fillEverything(app)
    const FILES = [/^(auth|hosts|secrets|certificate-config|certificate-state)\.json$/, /^certificates\/\d{8}T\d{6}Zx*\.cert\.enc$/, /^old-private-keys\/\d{8}T\d{6}Zx*\.key\.enc$/, /^logs\/\d{4}-\d{2}\/(index|\d{4}-\d{2}-[0-9a-f]{12})\.jsonl$/]
    const DIRS = [/^(certificates|old-private-keys|logs)$/, /^logs\/\d{4}-\d{2}$/]
    const { files, dirs } = await walk(app.root)
    expect([...files.filter((f) => !FILES.some((r) => r.test(f))), ...dirs.filter((d) => !DIRS.some((r) => r.test(d)))]).toEqual([])
  })

  it('a hold lets only its holder use every store while locked, and ends for all of them after 2 hours', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    try {
      const app = await makeApp()
      await app.auth.setup(PW)
      await fillEverything(app)
      const outside = AsyncResource.bind(<T>(fn: () => T): T => fn())
      const holder = await startHolder(app)
      app.auth.lock()
      const uses = [() => app.hosts.list(), () => app.config.read(), () => app.logs.startOperation('held'), () => app.cert.currentMeta()]
      for (const use of uses) {
        expect(await code(holder.run<Promise<unknown>>(use))).toBe('ok')
        expect(await code(outside<Promise<unknown>>(use))).toBe('LOCKED')
      }
      vi.setSystemTime(Date.now() + 2 * 3600_000)
      for (const use of uses) expect(await code(holder.run<Promise<unknown>>(use))).toBe('LOCKED')
      expect(app.auth.keyLoaded).toBe(false)
    } finally {
      vi.useRealTimers()
    }
  })

  it('all data files have mode 0600', async () => {
    const app = await makeApp()
    await app.auth.setup(PW)
    await fillEverything(app)
    for (const f of (await walk(app.root)).files) expect((await stat(join(app.root, f))).mode & 0o777, f).toBe(0o600)
    // old-private-keys is made by the test helper here; the app's own creation of it is checked after a migration below
    for (const d of (await walk(app.root)).dirs.filter((n) => n !== 'old-private-keys')) expect((await stat(join(app.root, d))).mode & 0o777, d).toBe(0o700)
  })

  it('locked: every data call is refused as locked and no data file is read or changed', async () => {
    const app = await makeApp()
    await app.auth.setup(PW)
    await fillEverything(app)
    const open = await app.logs.startOperation('open')
    app.auth.lock()
    const before = await snapshot(app.root)
    expect(await code(open.log('s', 'info', CANARY.log))).toBe('LOCKED')
    expect(await code(open.finish('done'))).toBe('LOCKED')
    expect(await code(app.auth.unlock('wrong-password-zz'))).toBe('WRONG_PASSWORD')
    expect(await code(app.hosts.list())).toBe('LOCKED')
    expect(await code(app.hosts.create({ name: 'x', address: '192.0.2.1', user: 'u', auth: { type: 'password' } }))).toBe('LOCKED')
    expect(await code(app.config.read())).toBe('LOCKED')
    expect(await code(app.logs.listMonths())).toBe('LOCKED')
    expect(await code(app.logs.startOperation('x'))).toBe('LOCKED')
    expect(await code(app.cert.currentMeta())).toBe('LOCKED')
    expect(await code(app.secrets.get('cert.canary'))).toBe('LOCKED')
    expect(await snapshot(app.root)).toEqual(before)
  })

  it('change password re-wraps only the key: every data file stays byte-identical and the old files read with the new password', async () => {
    const app = await makeApp()
    await app.auth.setup(PW)
    await fillEverything(app)
    const before = await snapshot(app.root)
    await app.auth.changePassword(PW, 'another phrase 2')
    expect(await snapshot(app.root)).toEqual(before)
    app.auth.lock()
    expect(await code(app.auth.unlock(PW))).toBe('WRONG_PASSWORD')
    await app.auth.unlock('another phrase 2')
    expect((await app.hosts.list())[0]?.name).toBe(CANARY.host)
    expect((await app.cert.currentMeta())?.domain).toBe(CANARY.domain)
    expect(JSON.parse(await readFile(join(app.root, 'auth.json'), 'utf8')).dataFormat).toBe(2)
  })

  it('a data file altered on disk puts only its store into the error state; the others keep working', async () => {
    const app = await makeApp()
    await app.auth.setup(PW)
    await fillEverything(app)
    const path = join(app.root, 'hosts.json')
    const bytes = await readFile(path)
    bytes[40] = (bytes[40] as number) ^ 0x55
    await writeFile(path, bytes)
    await expect(app.hosts.list()).rejects.toMatchObject({ code: 'CORRUPT' })
    expect(await code(app.hosts.create({ name: 'y', address: '192.0.2.2', user: 'u', auth: { type: 'password' } }))).toBe('CORRUPT')
    expect((await readFile(path)).equals(bytes)).toBe(true)
    expect((await app.config.read()).zoneName).toBe(CANARY.domain)
    expect((await app.cert.currentMeta())?.domain).toBe(CANARY.domain)
  })

  it('a damaged certificate state file is an error and is not rebuilt', async () => {
    const app = await makeApp()
    await app.auth.setup(PW)
    await fillEverything(app)
    const path = join(app.root, 'certificate-state.json')
    const bytes = await readFile(path)
    bytes[bytes.length - 3] = (bytes[bytes.length - 3] as number) ^ 1
    await writeFile(path, bytes)
    await expect(app.cert.currentMeta()).rejects.toMatchObject({ code: 'CORRUPT' })
    expect((await readFile(path)).equals(bytes)).toBe(true)
  })
})

describe('reset', () => {
  it('erases every app file and folder, leaves what Electron wrote, and starts at "no password"', async () => {
    const app = await makeApp()
    await app.auth.setup(PW)
    await fillEverything(app)
    await mkdir(join(app.root, 'Cache'), { recursive: true })
    await writeFile(join(app.root, 'Cache', 'data_0'), 'electron')
    await writeFile(join(app.root, 'Preferences'), '{}')
    await writeFile(join(app.root, '.0123456789ab.tmp'), 'stale')
    app.auth.lock()
    await app.auth.reset('RESET')
    expect(app.auth.currentState).toBe('NO_PASSWORD')
    expect((await walk(app.root)).files).toEqual(['Cache/data_0', 'Preferences'])
    // after reset no store can write until a password is set
    expect(await code(app.hosts.create({ name: 'x', address: '192.0.2.1', user: 'u', auth: { type: 'password' } }))).toBe('LOCKED')
    expect((await walk(app.root)).files).toEqual(['Cache/data_0', 'Preferences'])
    await app.auth.setup(PW)
    expect(await app.hosts.list()).toEqual([])
  })

  it('sealed files of the erased installation that are put back are errors under the new password, never read or overwritten', async () => {
    const app = await makeApp()
    await app.auth.setup(PW)
    await fillEverything(app)
    const names = ['hosts.json', 'certificate-config.json']
    const old = await Promise.all(names.map((n) => readFile(join(app.root, n))))
    app.auth.lock()
    await app.auth.reset('RESET')
    await Promise.all(names.map((n, i) => writeFile(join(app.root, n), old[i] as Buffer)))
    await app.auth.setup('another phrase 2')
    await expect(app.hosts.list()).rejects.toMatchObject({ code: 'CORRUPT' })
    await expect(app.config.read()).rejects.toMatchObject({ code: 'CORRUPT' })
    expect(await code(app.hosts.create({ name: 'n', address: '192.0.2.5', user: 'u', auth: { type: 'password' } }))).toBe('CORRUPT')
    for (const [i, n] of names.entries()) expect((await readFile(join(app.root, n))).equals(old[i] as Buffer), n).toBe(true)
  })

  it('ends a hold and drops the key before it deletes: a run that is still writing cannot leave a file behind', async () => {
    const attempt: { run?: () => Promise<string> } = {}
    let duringErase = ''
    const app = await makeApp({
      erase: async () => {
        // the run tries to write while the data is being deleted
        duringErase = (await attempt.run?.()) ?? 'no attempt'
        const { eraseAppData } = await import('../../src/main/core/erase')
        await eraseAppData(app.root, ['cert'])
      }
    })
    await app.auth.setup(PW)
    const holder = await startHolder(app)
    app.auth.lock()
    // the hold keeps the key after the lock: the run can still write
    expect(await code(holder.run(() => app.logs.startOperation('canary-op')))).toBe('ok')
    attempt.run = () => code(holder.run(() => app.logs.startOperation('canary-op')))
    await app.auth.reset('RESET')
    expect(duringErase).toBe('LOCKED')
    expect(await code(holder.run(() => app.logs.startOperation('canary-op')))).toBe('LOCKED')
    expect((await walk(app.root)).files).toEqual([])
  })

  it('stops with an error before auth.json when a deletion fails, and can be repeated', async () => {
    const app = await makeApp()
    await app.auth.setup(PW)
    await fillEverything(app)
    app.auth.lock()
    const failing = await makeApp({
      dir: app.root,
      erase: async () => {
        throw new Error('cannot delete')
      }
    })
    await expect(failing.auth.reset('RESET')).rejects.toThrow('cannot delete')
    expect(await exists(join(app.root, 'auth.json'))).toBe(true)
    expect(failing.auth.currentState).toBe('LOCKED')
    const again = await makeApp({ dir: app.root })
    await again.auth.reset('RESET')
    expect((await walk(app.root)).files).toEqual([])
  })
})

describe('migration of an installation of the earlier version', () => {
  /** An installation with a password, format 1, plain data of the earlier version, locked. */
  async function legacy(domain = CANARY.domain) {
    const dir = await tmpDir()
    const old = await makeApp({ dir, migrate: false })
    await old.auth.setup(PW)
    const version = '20300101T000000Z'
    const key = old.auth.cipher.encrypt(`cert.key.${domain}.${version}`, Buffer.from('KEY-PEM-BODY'))
    const info = await writeLegacyData(dir, key, domain)
    await putPlain(dir, 'cert/.aaaaaaaaaaaa.tmp', 'stale-temp-canary')
    await putPlain(dir, '.bbbbbbbbbbbb.tmp', 'stale-temp-canary')
    old.auth.lock()
    return { dir, ...info }
  }

  async function expectMigrated(app: App, info: { version: string; opId: string; month: string }) {
    expect(JSON.parse(await readFile(join(app.root, 'auth.json'), 'utf8')).dataFormat).toBe(2)
    expect((await app.hosts.list())[0]).toMatchObject({ id: LEGACY_HOST.id, name: CANARY.host })
    expect((await app.config.read()).zoneName).toBe(CANARY.domain)
    const meta = await app.cert.currentMeta()
    expect(meta).toMatchObject({ domain: CANARY.domain, version: info.version })
    expect(await app.cert.readFullchain(CANARY.domain, info.version)).toBe(CANARY.chain)
    expect(await readVersionKey(app, CANARY.domain, info.version)).toBe('KEY-PEM-BODY')
    expect((await app.logs.read(info.opId)).items.map((i) => i.message)).toEqual([1, 2, 3].map((n) => `${CANARY.log} ${n}`))
    expect((await app.logs.listOperations({ month: info.month })).items[0]).toMatchObject({ id: info.opId, outcome: 'done' })
    expect(await findCanaries(app.root, ALL_CANARIES)).toEqual([])
    const { files, dirs } = await walk(app.root)
    expect(files.filter((f) => f.endsWith('.tmp'))).toEqual([])
    // the old folder is gone and the certificate folder holds certificate files only
    expect(dirs.filter((d) => d === 'cert' || d.startsWith('cert/') || d.startsWith('certificates/'))).toEqual([])
    expect(files.filter((f) => f.startsWith('certificates/'))).toEqual([`certificates/${info.version}.cert.enc`])
    expect(files.some((f) => /\/(cert|fullchain)\.pem$/.test(f))).toBe(false)
  }

  it('the first unlock encrypts the files, renames the folders, removes old temporary files and writes format 2', async () => {
    const { dir, ...info } = await legacy()
    // before: plain data is on disk
    expect((await findCanaries(dir, [CANARY.host, CANARY.domain])).length).toBeGreaterThan(0)
    const app = await makeApp({ dir })
    await app.auth.unlock(PW)
    expect(app.auth.currentState).toBe('UNLOCKED')
    expect(app.events.unlocked).toBe(1)
    await expectMigrated(app, info)
    // a second unlock does not migrate again
    app.auth.lock()
    app.events.migration.length = 0
    await app.auth.unlock(PW)
    expect(app.events.migration).toEqual([])
  })

  it('two old folders that normalize to one name keep both versions', async () => {
    const { dir } = await legacy('Canary-Wild.Example.com')
    const app = await makeApp({ dir })
    await putPlain(dir, 'cert/certs/canary-wild.example.com./20290101T000000Z/meta.json', { version: 1, certificateId: '1000', domain: CANARY.domain, issuedAt: 'x', notBefore: 'x', notAfter: 'x', fingerprintSha256: 'x', names: [], warnings: [], hosts: {} })
    await putPlain(dir, 'cert/certs/canary-wild.example.com./20290101T000000Z/cert.pem', 'P')
    await putPlain(dir, 'cert/certs/canary-wild.example.com./20290101T000000Z/fullchain.pem', 'C')
    await app.auth.unlock(PW)
    expect((await app.cert.versions('canary-wild.example.com')).sort()).toEqual(['20290101T000000Z', '20300101T000000Z'])
    expect((await walk(dir)).dirs.filter((d) => d === 'cert' || d.startsWith('cert/'))).toEqual([])
  })

  const POINTS: MigrationPoint[] = [
    'temp-cleanup:after',
    'file:sealed-written',
    'file:verified',
    'file:before-plain-removed',
    'file:after-plain-removed',
    'index:before-write',
    'index:after-write',
    'folder:before-rename',
    'folder:after-rename',
    'log:sealed-written',
    'log:verified',
    'log:before-replace',
    'log:after-replace',
    'format:before-write',
    'format:after-write'
  ]

  for (const point of POINTS) {
    it(`a crash at ${point} leaves readable data and the next unlock completes`, async () => {
      const { dir, ...info } = await legacy()
      let fired = 0
      const crashing = await makeApp({
        dir,
        hooks: {
          at: (p) => {
            if (p === point && fired++ === 0) throw new MigrationAbort()
          }
        }
      })
      await expect(crashing.auth.unlock(PW)).rejects.toBeInstanceOf(MigrationAbort)
      expect(fired).toBeGreaterThan(0)
      expect(crashing.auth.isMigrating).toBe(false)
      // the format was not written before its own point; plain or sealed, each file is in one form or the other
      if (point !== 'format:after-write') expect(JSON.parse(await readFile(join(dir, 'auth.json'), 'utf8')).dataFormat).toBeUndefined()
      // restart without migration: the data of format 1 still reads (plain or sealed)
      const reader = await makeApp({ dir, migrate: false })
      if (point !== 'format:after-write') {
        await reader.auth.unlock(PW)
        expect((await reader.hosts.list())[0]?.name).toBe(CANARY.host)
        expect((await readLegacyConfig(reader)).zoneName).toBe(CANARY.domain)
        expect((await reader.logs.read(info.opId)).items).toHaveLength(3)
      }
      const app = await makeApp({ dir })
      await app.auth.unlock(PW)
      await expectMigrated(app, info)
    })
  }

  it('a failure of one file keeps format 1, is reported with the file, lets the unlock succeed and the next unlock completes', async () => {
    const { dir, ...info } = await legacy()
    let fail = true
    const app = await makeApp({
      dir,
      hooks: {
        at: (p, path) => {
          if (fail && p === 'file:verified' && path === 'hosts.json') throw new Error('disk problem')
        }
      }
    })
    await app.auth.unlock(PW)
    expect(app.auth.currentState).toBe('UNLOCKED')
    expect(app.events.unlocked).toBe(1)
    const status = await app.auth.status()
    expect(status).toMatchObject({ migrating: false, migrationFailed: 1, migrationFailedFiles: ['hosts.json'] })
    expect(JSON.parse(await readFile(join(dir, 'auth.json'), 'utf8')).dataFormat).toBeUndefined()
    // the plain file stays (ruled exception); the other files were converted
    expect(JSON.parse(await readFile(join(dir, 'hosts.json'), 'utf8')).hosts[0].name).toBe(CANARY.host)
    expect((await app.hosts.list())[0]?.name).toBe(CANARY.host)
    expect((await readLegacyConfig(app)).zoneName).toBe(CANARY.domain)
    expect((await walk(dir)).files.filter((f) => f.endsWith('.tmp'))).toEqual([])
    fail = false
    app.auth.lock()
    await app.auth.unlock(PW)
    await expectMigrated(app, info)
    expect((await app.auth.status()).migrationFailed).toBe(0)
  })

  it('format 2 is not written when auth.json changed during the migration (for example a password change): the run counts as failed', async () => {
    const { dir } = await legacy()
    const app = await makeApp({
      dir,
      hooks: {
        at: async (p) => {
          if (p === 'format:before-write') {
            const path = join(dir, 'auth.json')
            const f = JSON.parse(await readFile(path, 'utf8'))
            f.kdf.salt = Buffer.alloc(32, 1).toString('base64')
            await writeFile(path, JSON.stringify(f))
          }
        }
      }
    })
    await app.auth.unlock(PW)
    expect((await app.auth.status()).migrationFailedFiles).toEqual(['auth.json'])
    expect(JSON.parse(await readFile(join(dir, 'auth.json'), 'utf8')).dataFormat).toBeUndefined()
  })

  it('while a folder named by a domain is left, the certificate store refuses reads and writes as MIGRATING', async () => {
    const { dir } = await legacy()
    const app = await makeApp({
      dir,
      hooks: {
        at: (p, path) => {
          if (p === 'file:verified' && path.endsWith('cert.pem.enc')) throw new Error('disk problem')
        }
      }
    })
    await app.auth.unlock(PW)
    expect(await code(app.cert.currentMeta())).toBe('MIGRATING')
    expect(await code(app.cert.saveVersion(CANARY.domain, '1', fakeCert))).toBe('MIGRATING')
    // the certificate files were not duplicated beside the old ones
    expect((await walk(dir)).dirs.filter((d) => /^cert\/certs\/[^/]+$/.test(d)).map((d) => d.split('/')[2])).toEqual([CANARY.domain])
  })

  it('refuses every other caller as MIGRATING for the whole run: data calls, log writes, unlock, change password, reset, setup', async () => {
    const { dir, ...info } = await legacy()
    let release!: () => void
    const gate = new Promise<void>((r) => (release = r))
    let reached!: () => void
    const inside = new Promise<void>((r) => (reached = r))
    const app = await makeApp({
      dir,
      hooks: {
        at: async (p, path) => {
          if (p === 'file:sealed-written' && path === 'hosts.json') {
            reached()
            await gate
          }
        }
      }
    })
    const unlocking = app.auth.unlock(PW)
    await inside
    expect(app.auth.isMigrating).toBe(true)
    expect(await code(app.hosts.list())).toBe('MIGRATING')
    expect(await code(app.logs.startOperation('x'))).toBe('MIGRATING')
    expect(await code(app.config.read())).toBe('MIGRATING')
    expect(await code(app.secrets.get('x'))).toBe('MIGRATING')
    expect(await code(app.auth.unlock(PW))).toBe('MIGRATING')
    expect(await code(app.auth.setup(PW))).toBe('MIGRATING')
    expect(await code(app.auth.changePassword(PW, 'another phrase 2'))).toBe('MIGRATING')
    expect(await code(app.auth.reset('RESET'))).toBe('MIGRATING')
    // the status answers at once and says so
    expect(await app.auth.status()).toMatchObject({ migrating: true, state: 'LOCKED' })
    release()
    await unlocking
    expect(app.auth.currentState).toBe('UNLOCKED')
    await expectMigrated(app, info)
  })

  it('a lock request during the migration is remembered: the app ends locked and the unlock hook does not run', async () => {
    const { dir } = await legacy()
    let release!: () => void
    const gate = new Promise<void>((r) => (release = r))
    let reached!: () => void
    const inside = new Promise<void>((r) => (reached = r))
    const app = await makeApp({
      dir,
      hooks: {
        at: async (p) => {
          if (p === 'temp-cleanup:after') {
            reached()
            await gate
          }
        }
      }
    })
    const unlocking = app.auth.unlock(PW)
    await inside
    app.auth.lock()
    release()
    await unlocking
    expect(app.auth.currentState).toBe('LOCKED')
    expect(app.events.unlocked).toBe(0)
    expect(JSON.parse(await readFile(join(dir, 'auth.json'), 'utf8')).dataFormat).toBe(2)
    expect(await code(app.hosts.list())).toBe('LOCKED')
    await app.auth.unlock(PW)
    expect(app.events.unlocked).toBe(1)
    expect((await app.hosts.list())[0]?.name).toBe(CANARY.host)
  })

  it('the unlock hook runs after the migration of that call, not before', async () => {
    const { dir } = await legacy()
    const app = await makeApp({ dir })
    const order: string[] = []
    ;(app.auth as unknown as { o: { onUnlocked: () => void } }).o.onUnlocked = () => order.push(`hook after migration=${!app.auth.isMigrating} format=${JSON.parse(readFileSync(join(dir, 'auth.json'), 'utf8')).dataFormat}`)
    await app.auth.unlock(PW)
    expect(order).toEqual(['hook after migration=true format=2'])
  })

  it('is skipped while a hold is active (a run still works after a lock) and runs at a later unlock', async () => {
    const dir = await tmpDir()
    let failRun = true
    const calls: string[] = []
    const app = await makeApp({
      dir,
      hooks: {
        at: (p) => {
          calls.push(p)
          if (failRun && p === 'temp-cleanup:after') throw new Error('first run fails')
        }
      }
    })
    await app.auth.setup(PW)
    expect(JSON.parse(await readFile(join(dir, 'auth.json'), 'utf8')).dataFormat).toBeUndefined()
    const holder = await startHolder(app)
    app.auth.lock()
    calls.length = 0
    failRun = false
    await app.auth.unlock(PW)
    expect(calls).toEqual([])
    expect(JSON.parse(await readFile(join(dir, 'auth.json'), 'utf8')).dataFormat).toBeUndefined()
    holder.release()
    app.auth.lock()
    await app.auth.unlock(PW)
    expect(JSON.parse(await readFile(join(dir, 'auth.json'), 'utf8')).dataFormat).toBe(2)
  })

  it('editing the data format number in auth.json makes the unlock fail as a wrong password', async () => {
    const { dir } = await legacy()
    const app = await makeApp({ dir })
    await app.auth.unlock(PW)
    app.auth.lock()
    const path = join(dir, 'auth.json')
    const file = JSON.parse(await readFile(path, 'utf8'))
    for (const edited of [1, undefined, 3]) {
      const next = { ...file }
      if (edited === undefined) delete next.dataFormat
      else next.dataFormat = edited
      await writeFile(path, JSON.stringify(next))
      const again = await makeApp({ dir })
      expect(await code(again.auth.unlock(PW)), String(edited)).toBe('WRONG_PASSWORD')
    }
    await writeFile(path, JSON.stringify(file))
    await (await makeApp({ dir })).auth.unlock(PW)
  })

  it('a data format that is not a format number never unlocks and no planted plain file is read', async () => {
    const app = await makeApp()
    await app.auth.setup(PW)
    app.auth.lock()
    const path = join(app.root, 'auth.json')
    const file = JSON.parse(await readFile(path, 'utf8'))
    await putPlain(app.root, 'hosts.json', { version: 1, hosts: [LEGACY_HOST] })
    for (const edited of [0, -1, 2.5, '2', null, true]) {
      await writeFile(path, JSON.stringify({ ...file, dataFormat: edited }))
      const again = await makeApp({ dir: app.root })
      expect(['WRONG_PASSWORD', 'CORRUPT_AUTH'], String(edited)).toContain(await code(again.auth.unlock(PW)))
      expect(await code(again.hosts.list()), String(edited)).toBe('LOCKED')
    }
  })

  it('after format 2 a plain data file is an error: not read, not migrated, not overwritten', async () => {
    const { dir } = await legacy()
    const app = await makeApp({ dir })
    await app.auth.unlock(PW)
    await writeFile(join(dir, 'hosts.json'), JSON.stringify({ version: 1, hosts: [{ ...LEGACY_HOST, hostKeyFingerprint: 'planted' }] }))
    await expect(app.hosts.list()).rejects.toMatchObject({ code: 'CORRUPT' })
    app.auth.lock()
    await app.auth.unlock(PW)
    expect(JSON.parse(await readFile(join(dir, 'hosts.json'), 'utf8')).hosts[0].hostKeyFingerprint).toBe('planted')
    expect(await code(app.hosts.create({ name: 'z', address: '192.0.2.3', user: 'u', auth: { type: 'password' } }))).toBe('CORRUPT')
    expect((await app.config.read()).zoneName).toBe(CANARY.domain)
  })

  it('setup on an installation that has plain data and old secrets: secrets are deleted first, the rest is encrypted', async () => {
    const dir = await tmpDir()
    await putPlain(dir, 'secrets.json', { version: 2, entries: { 'old.entry': 'AAAA' } })
    await putPlain(dir, 'hosts.json', { version: 1, hosts: [LEGACY_HOST] })
    await putPlain(dir, 'cert/config.json', { ...emptyConfig(), zoneName: CANARY.domain })
    const app = await makeApp({ dir })
    await app.auth.setup(PW)
    expect(await app.secrets.names()).toEqual([])
    expect((await app.hosts.list())[0]?.name).toBe(CANARY.host)
    expect((await app.config.read()).zoneName).toBe(CANARY.domain)
    expect(await findCanaries(dir, [CANARY.host, CANARY.domain, 'old.entry'])).toEqual([])
    expect(JSON.parse(await readFile(join(dir, 'auth.json'), 'utf8')).dataFormat).toBe(2)
    expect(app.events.unlocked).toBe(1)
  })

  it('a file that is already sealed is left untouched and not rewritten', async () => {
    const app = await makeApp()
    await app.auth.setup(PW)
    await app.hosts.create({ name: CANARY.host, address: CANARY.address, user: 'u', auth: { type: 'password' } })
    const before = await readFile(join(app.root, 'hosts.json'))
    const result = await runDataMigration({ root: app.root, cipher: app.data, tools: [] })
    expect(result.failed).toEqual([])
    expect((await readFile(join(app.root, 'hosts.json'))).equals(before)).toBe(true)
  })

  it('an unexpected error in the migration does not block the unlock; the format stays 1', async () => {
    const { dir } = await legacy()
    const app = await makeApp({
      dir,
      hooks: {
        at: (p) => {
          if (p === 'temp-cleanup:after') throw new Error('unexpected')
        }
      }
    })
    await app.auth.unlock(PW)
    expect(app.auth.currentState).toBe('UNLOCKED')
    expect((await app.auth.status()).migrationFailed).toBe(1)
    expect(JSON.parse(await readFile(join(dir, 'auth.json'), 'utf8')).dataFormat).toBeUndefined()
  })
})

describe('migration: repeated failures, damaged input, and the gate', () => {
  /** An installation with a password, format 1, plain data of the earlier version, locked. */
  async function legacy() {
    const dir = await tmpDir()
    const old = await makeApp({ dir, migrate: false })
    await old.auth.setup(PW)
    const version = '20300101T000000Z'
    const key = old.auth.cipher.encrypt(`cert.key.${CANARY.domain}.${version}`, Buffer.from('KEY-PEM-BODY'))
    const info = await writeLegacyData(dir, key)
    old.auth.lock()
    return { dir, ...info }
  }

  const format = async (dir: string) => JSON.parse(await readFile(join(dir, 'auth.json'), 'utf8')).dataFormat as number | undefined

  async function expectAllData(app: App, info: { version: string; opId: string }) {
    expect(await format(app.root)).toBe(2)
    expect((await app.hosts.list())[0]).toMatchObject({ id: LEGACY_HOST.id, name: CANARY.host })
    expect((await app.config.read()).zoneName).toBe(CANARY.domain)
    expect(await app.cert.readFullchain(CANARY.domain, info.version)).toBe(CANARY.chain)
    expect((await app.logs.read(info.opId)).items).toHaveLength(3)
    expect(await findCanaries(app.root, ALL_CANARIES)).toEqual([])
  }

  /** Blocks the run at `point`; `reached` resolves when it is there. */
  function blocker(point: MigrationPoint) {
    let release!: () => void
    let reached!: () => void
    const gate = new Promise<void>((r) => (release = r))
    const inside = new Promise<void>((r) => (reached = r))
    const hooks = {
      at: async (p: MigrationPoint) => {
        if (p !== point) return
        reached()
        await gate
      }
    }
    return { hooks, inside, release }
  }

  it('crashes in a row at different places, without and with a restart, still end with all data', async () => {
    const { dir, ...info } = await legacy()
    const crashAt = (point: MigrationPoint, occurrence: number) => {
      let n = 0
      return {
        at: (p: MigrationPoint) => {
          if (p === point && ++n === occurrence) throw new MigrationAbort()
        }
      }
    }
    const first = await makeApp({ dir, hooks: crashAt('file:before-plain-removed', 4) })
    await expect(first.auth.unlock(PW)).rejects.toBeInstanceOf(MigrationAbort)
    const second = await makeApp({ dir, hooks: crashAt('folder:after-rename', 1) })
    await expect(second.auth.unlock(PW)).rejects.toBeInstanceOf(MigrationAbort)
    second.setHooks(crashAt('log:before-replace', 2))
    await expect(second.auth.unlock(PW)).rejects.toBeInstanceOf(MigrationAbort)
    second.setHooks(undefined)
    await second.auth.unlock(PW)
    await expectAllData(second, info)
  })

  it.each<MigrationPoint>(['temp-cleanup:after', 'file:sealed-written', 'file:verified', 'file:before-plain-removed', 'file:after-plain-removed', 'index:before-write', 'index:after-write', 'folder:before-rename', 'folder:after-rename', 'log:sealed-written', 'log:verified', 'log:before-replace', 'log:after-replace', 'format:before-write', 'format:after-write'])('a failure (not a crash) at %s unlocks, and the next unlock has all data', async (point) => {
    const { dir, ...info } = await legacy()
    let fired = 0
    const app = await makeApp({
      dir,
      hooks: {
        at: (p) => {
          if (p === point && fired++ === 0) throw new Error('injected')
        }
      }
    })
    await app.auth.unlock(PW)
    expect(fired).toBeGreaterThan(0)
    expect(app.auth.currentState).toBe('UNLOCKED')
    app.auth.lock()
    await app.auth.unlock(PW)
    await expectAllData(app, info)
  })

  it.each([
    ['hosts.json', 'file:sealed-written' as MigrationPoint, 'hosts.json'],
    ['a certificate file', 'file:sealed-written' as MigrationPoint, 'cert.pem.enc'],
    ['a log file', 'log:sealed-written' as MigrationPoint, '.jsonl']
  ])('a corrupted sealed copy of %s never replaces the plain file', async (_, point, suffix) => {
    const { dir, version, opId, month } = await legacy()
    const plainPath = { 'hosts.json': 'hosts.json', 'cert.pem.enc': `cert/certs/${CANARY.domain}/${version}/cert.pem`, '.jsonl': `logs/${month}/${opId}.jsonl` }[suffix] as string
    const before = await readFile(join(dir, plainPath))
    let corrupted = 0
    const app = await makeApp({
      dir,
      hooks: {
        at: async (p, role) => {
          if (p !== point || !role.endsWith(suffix) || corrupted > 0) return
          const folder = join(dir, plainPath, '..')
          for (const n of (await readdir(folder)).filter((f) => f.endsWith('.tmp'))) {
            const bytes = await readFile(join(folder, n))
            const i = suffix === '.jsonl' ? 10 : bytes.length - 3
            bytes[i] = (bytes[i] as number) ^ 1
            await writeFile(join(folder, n), bytes)
            corrupted++
          }
        }
      }
    })
    await app.auth.unlock(PW)
    expect(corrupted).toBe(1)
    expect((await app.auth.status()).migrationFailed).toBeGreaterThan(0)
    expect(await format(dir)).toBeUndefined()
    expect((await readFile(join(dir, plainPath))).equals(before)).toBe(true)
  })

  it('a damaged plain file is sealed as it is: the run completes, its store reports the damage and nothing overwrites it', async () => {
    const { dir } = await legacy()
    await writeFile(join(dir, 'hosts.json'), '{"version":1,"hos')
    const app = await makeApp({ dir })
    await app.auth.unlock(PW)
    expect(await format(dir)).toBe(2)
    const sealed = await readFile(join(dir, 'hosts.json'))
    expect(app.data.open('hosts.json', sealed).toString()).toBe('{"version":1,"hos')
    await expect(app.hosts.list()).rejects.toMatchObject({ code: 'CORRUPT' })
    expect(await code(app.hosts.create({ name: 'x', address: '192.0.2.1', user: 'u', auth: { type: 'password' } }))).toBe('CORRUPT')
    expect((await readFile(join(dir, 'hosts.json'))).equals(sealed)).toBe(true)
  })

  it('converted files and folders get modes 0600 and 0700, and files that are not old temporary files stay', async () => {
    const { dir } = await legacy()
    const loose = await walk(dir)
    for (const d of loose.dirs) await chmod(join(dir, d), 0o755)
    for (const f of loose.files.filter((n) => n !== 'auth.json')) await chmod(join(dir, f), 0o644)
    for (const n of ['Preferences', 'notes.tmp', '.hidden.tmp']) await writeFile(join(dir, n), n)
    const app = await makeApp({ dir })
    await app.auth.unlock(PW)
    for (const n of ['Preferences', 'notes.tmp', '.hidden.tmp']) expect(await readFile(join(dir, n), 'utf8')).toBe(n)
    const after = await walk(dir)
    for (const d of after.dirs) expect((await stat(join(dir, d))).mode & 0o777, d).toBe(0o700)
    for (const f of after.files.filter((n) => !['Preferences', 'notes.tmp', '.hidden.tmp'].includes(n))) expect((await stat(join(dir, f))).mode & 0o777, f).toBe(0o600)
  })

  it('during the migration inside setup the answer is MIGRATING, not "no password", and nothing else starts', async () => {
    const dir = await tmpDir()
    await putPlain(dir, 'hosts.json', { version: 1, hosts: [LEGACY_HOST] })
    const b = blocker('file:sealed-written')
    const app = await makeApp({ dir, hooks: b.hooks })
    const setting = app.auth.setup(PW)
    await b.inside
    expect(app.auth.currentState).toBe('NO_PASSWORD')
    for (const call of [() => app.hosts.list(), () => app.config.read(), () => app.logs.startOperation('x'), () => app.auth.setup(PW), () => app.auth.unlock(PW), () => app.auth.changePassword(PW, 'another phrase 2'), () => app.auth.reset('RESET')]) {
      expect(await code((call as () => Promise<unknown>)())).toBe('MIGRATING')
    }
    b.release()
    await setting
    expect(app.auth.currentState).toBe('UNLOCKED')
    expect((await app.hosts.list())[0]?.name).toBe(CANARY.host)
  })

  it('a log line added to an open operation during a migration is refused, and logging continues without a gap afterwards', async () => {
    const { dir } = await legacy()
    // the first run fails, so that a second one happens while an operation is open
    const app = await makeApp({
      dir,
      hooks: {
        at: (p) => {
          if (p === 'temp-cleanup:after') throw new Error('injected')
        }
      }
    })
    await app.auth.unlock(PW)
    const op = await app.logs.startOperation('cert')
    await op.log('s1', 'info', 'one')
    app.auth.lock()
    const b = blocker('temp-cleanup:after')
    app.setHooks(b.hooks)
    const unlocking = app.auth.unlock(PW)
    await b.inside
    const path = join(dir, 'logs', op.id.slice(0, 7), `${op.id}.jsonl`)
    const before = await readFile(path)
    expect(await code(op.log('s2', 'info', 'refused'))).toBe('MIGRATING')
    expect(await code(op.finish('done'))).toBe('MIGRATING')
    expect((await readFile(path)).equals(before)).toBe(true)
    b.release()
    await unlocking
    await op.log('s3', 'info', 'three')
    await op.finish('done')
    expect((await app.logs.read(op.id)).items.map((i) => i.message)).toEqual(['one', 'three'])
  })
})

describe('gate errors reach the caller with their code', () => {
  it('AuthError for MIGRATING is part of the error codes', () => {
    expect(new AuthError('MIGRATING', 'x').code).toBe('MIGRATING')
  })
})
