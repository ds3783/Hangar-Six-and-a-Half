// The conversion of the old certificate folder layout to the new names (change `cert-storage-layout`), inside the unlock,
// with the real services.
import { chmod, mkdir, readdir, readFile, utimes, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { MigrationAbort, type MigrationPoint } from '../../src/main/core/migration'
import { readSealedFile, writeSealedFile } from '../../src/main/core/sealed-file'
import { ConfigStore } from '../../src/tools/cert/config'
import { validConfig } from '../helpers/cert-kit'
import { exists, findCanaries, makeApp, PW, walk, type App } from '../helpers/data-app'
import { tmpDir } from '../helpers/tmp'
import { wire } from '../helpers/tool-wire'

const DOMAIN = 'canary-wild.example.com'
const OLDER = '20300101T000000Z'
const NEWER = '20300201T000000Z'
const RUN = 'abcdef0123456789'
const RUN_KEY_BYTES = 'sealed run key of the earlier version'
const VERSION_KEY_BYTES = 'sealed version key of the earlier version'

const config = () => validConfig({ wildcardName: `*.${DOMAIN}`, zoneName: DOMAIN })
const run = { id: RUN, state: 'DOWNLOADED', note: 'unfinished', startedAt: '2030-02-01T00:00:00.000Z', updatedAt: '2030-02-01T00:00:00.000Z' }
const hosts = { h1: { status: 'ok', at: '2030-01-02T00:00:00.000Z' } }
const meta = (certificateId: string, results: object) => ({
  version: 1,
  certificateId,
  domain: DOMAIN,
  issuedAt: '2030-01-01T00:00:00.000Z',
  notBefore: '2030-01-01T00:00:00.000Z',
  notAfter: '2030-04-01T00:00:00.000Z',
  fingerprintSha256: 'AA:BB',
  names: [`*.${DOMAIN}`],
  warnings: [],
  hosts: results
})

/** An installation with a password and data format 2, locked. */
async function installation(): Promise<string> {
  const dir = await tmpDir()
  const app = await makeApp({ dir, upgrade: false })
  await app.auth.setup(PW)
  app.auth.lock()
  await app.auth.unlock(PW)
  app.auth.lock()
  return dir
}

const domainFolder = (app: App) => join('cert', 'certs', app.data.nameId(DOMAIN))

/** Writes the layout of the version before this change, sealed for its old places. */
async function writeOld(dir: string, over: { config?: object } = {}): Promise<void> {
  const app = await makeApp({ dir, upgrade: false })
  await app.auth.unlock(PW)
  const put = async (rel: string, content: string | object) => {
    await mkdir(dirname(join(dir, rel)), { recursive: true })
    await writeSealedFile(app.data, join(dir, rel), Buffer.from(typeof content === 'string' ? content : JSON.stringify(content), 'utf8'))
  }
  const folder = domainFolder(app)
  await put('cert/config.json', over.config ?? config())
  await put('cert/reminder.json', { version: 1, lastNotifiedDay: '2030-01-05' })
  await put(`cert/runs/${RUN}.json`, { version: 1, run })
  await writeFile(join(dir, 'cert', 'runs', `${RUN}.key.enc`), RUN_KEY_BYTES)
  await put('cert/certs/index.json', { version: 1, domains: { [app.data.nameId(DOMAIN)]: DOMAIN } })
  await put(`${folder}/current.json`, { version: 1, current: NEWER, previous: OLDER })
  for (const [v, id, results] of [[OLDER, '1001', hosts], [NEWER, '2002', {}]] as const) {
    await put(`${folder}/${v}/cert.pem.enc`, `LEAF ${id}\n`)
    await put(`${folder}/${v}/fullchain.pem.enc`, `CHAIN ${id}\n`)
    await put(`${folder}/${v}/meta.json`, meta(id, results))
  }
  await writeFile(join(dir, folder, OLDER, 'privkey.enc'), VERSION_KEY_BYTES)
  app.auth.lock()
}

async function unlocked(dir: string, hooks?: Parameters<typeof wire>[1]) {
  const w = await wire(dir, hooks)
  await w.app.auth.unlock(PW)
  return w
}

/** Everything the app can list of the converted data. */
async function expectConverted(app: App, older = OLDER) {
  expect((await app.config.read()).zoneName).toBe(DOMAIN)
  expect(await app.cert.currentMeta()).toMatchObject({ domain: DOMAIN, version: NEWER, meta: { certificateId: '2002', hosts: {} } })
  expect(await app.cert.readMeta(DOMAIN, older)).toMatchObject({ certificateId: '1001', hosts })
  expect(await app.cert.readFullchain(DOMAIN, older)).toBe('CHAIN 1001\n')
  expect(await app.cert.readFullchain(DOMAIN, NEWER)).toBe('CHAIN 2002\n')
  expect(await app.cert.versions(DOMAIN)).toEqual([older, NEWER].sort())
  const state = JSON.parse((await readSealedFile(app.data, join(app.root, 'certificate-state.json'))).toString('utf8'))
  expect(state.domains[DOMAIN]).toEqual({ current: NEWER })
  const stored = JSON.parse((await readSealedFile(app.data, join(app.root, 'reissue-runs', `${RUN}.json`))).toString('utf8'))
  expect(stored.run).toEqual(run)
  expect(await readFile(join(app.root, 'old-private-keys', `${older}.key.enc`), 'utf8')).toBe(VERSION_KEY_BYTES)
  expect(await readFile(join(app.root, 'old-private-keys', `${RUN}.runkey.enc`), 'utf8')).toBe(RUN_KEY_BYTES)
  expect(await exists(join(app.root, 'certificate-reminder.json'))).toBe(true)
}

async function expectNewLayoutOnly(app: App, versions = [OLDER, NEWER]) {
  expect(await exists(join(app.root, 'cert'))).toBe(false)
  expect((await readdir(join(app.root, 'certificates'), { withFileTypes: true })).filter((e) => e.isDirectory())).toEqual([])
  expect((await readdir(join(app.root, 'certificates'))).sort()).toEqual(versions.map((v) => `${v}.cert.enc`).sort())
  expect(await findCanaries(app.root, [DOMAIN, 'BEGIN '])).toEqual([])
}

describe('conversion of the old layout', () => {
  it('everything listed by the app is the same afterwards, the old folder is gone and a second unlock changes nothing', async () => {
    const dir = await installation()
    await writeOld(dir)
    const w = await unlocked(dir)
    expect((await w.app.auth.status()).upgradeFailedItems).toEqual([])
    await expectConverted(w.app)
    await expectNewLayoutOnly(w.app)
    expect((await w.call('getConfig')).ok).toBe(true)
    const before = await Promise.all((await walk(dir)).files.filter((f) => f !== 'auth.json').map((f) => readFile(join(dir, f))))
    w.app.auth.lock()
    await w.app.auth.unlock(PW)
    expect(await Promise.all((await walk(dir)).files.filter((f) => f !== 'auth.json').map((f) => readFile(join(dir, f))))).toEqual(before)
  })

  const POINTS: MigrationPoint[] = [
    'upgrade:layout:before-write',
    'upgrade:layout:written',
    'upgrade:layout:state-written',
    'upgrade:layout:key-moved',
    'upgrade:layout:meta-deleted',
    'upgrade:layout:before-remove'
  ]

  for (const point of POINTS) {
    it(`a stop at ${point}, every time it is reached in turn, is finished by the next unlock without a duplicate`, async () => {
      for (let n = 1; ; n++) {
        const dir = await installation()
        await writeOld(dir)
        let seen = 0
        const crashing = await wire(dir, { at: (p) => { if (p === point && ++seen === n) throw new MigrationAbort() } })
        const stopped = await crashing.app.auth.unlock(PW).then(() => false, (e) => e instanceof MigrationAbort)
        if (!stopped) {
          expect(n).toBeGreaterThan(1)
          break
        }
        const next = await unlocked(dir)
        expect((await next.app.auth.status()).upgradeFailedItems, `${point} #${n}`).toEqual([])
        await expectConverted(next.app)
        await expectNewLayoutOnly(next.app)
      }
    })
  }

  it('a taken version name: results, markers and the key file use the name with x, and removing that version removes that key', async () => {
    const dir = await installation()
    const pre = await makeApp({ dir, upgrade: false })
    await pre.auth.unlock(PW)
    const other = { ...meta('9999', {}), domain: 'other.example.com', certificatePem: 'P', fullchainPem: 'C' }
    const { hosts: _h, ...record } = other
    void _h
    await mkdir(join(dir, 'certificates'), { recursive: true })
    await writeSealedFile(pre.data, join(dir, 'certificates', `${OLDER}.cert.enc`), Buffer.from(JSON.stringify(record), 'utf8'))
    pre.auth.lock()
    await writeOld(dir)
    const w = await unlocked(dir)
    await expectConverted(w.app, `${OLDER}x`)
    await expectNewLayoutOnly(w.app, [OLDER, `${OLDER}x`, NEWER])
    // a newer certificate pushes it out
    const store = new (await import('../../src/tools/cert/store')).CertStore(dir, w.app.auth.cipher, () => new Date('2031-01-01T00:00:00Z'), w.app.data)
    const saved = await store.saveVersion(DOMAIN, '3', { certificatePem: 'P', fullchainPem: 'C', notBefore: 'x', notAfter: 'x', fingerprintSha256: 'x', names: [], warnings: [] } as never)
    await store.removeExcept(DOMAIN, [saved.version])
    expect(await exists(join(dir, 'old-private-keys', `${OLDER}x.key.enc`))).toBe(false)
  })

  it('a damaged source is a failed item: it is named and kept, the tool, the reminder and host removal wait; a later unlock finishes', async () => {
    const dir = await installation()
    await writeOld(dir)
    const app = await makeApp({ dir, upgrade: false })
    await app.auth.unlock(PW)
    const path = join(dir, domainFolder(app), OLDER, 'fullchain.pem.enc')
    app.auth.lock()
    const good = await readFile(path)
    const bad = Buffer.from(good)
    bad[bad.length - 1] = (bad[bad.length - 1] as number) ^ 1
    await writeFile(path, bad)

    const guards: ((id: string) => Promise<string | undefined>)[] = []
    const notices: string[] = []
    const w = await wire(dir, undefined, {
      hosts: { addRemovalListener: () => {}, knownIds: async () => undefined, addRemovalGuard: (g: (id: string) => Promise<string | undefined>) => void guards.push(g), list: async () => [], get: async () => ({ id: 'h1' }) },
      notify: { notify: (t: string) => void notices.push(t), setTrayState: () => {} }
    })
    await w.app.auth.unlock(PW)
    await w.registry.unlockAll()
    expect((await w.app.auth.status()).upgradeFailedItems).toEqual([w.app.data.roleOf(path)])
    expect(w.app.data.roleOf(path)).toMatch(/^cert\/certs\/[0-9a-f]{32}\//)
    expect((await readFile(path)).equals(bad)).toBe(true)
    expect((await w.call('getConfig')).error?.code).toBe('NOT_CONVERTED')
    expect(await guards[0]!('h1')).toBe('Certificate data was not converted yet. Lock and unlock the app to try again.')
    expect(notices).toEqual([])

    await writeFile(path, good)
    w.app.auth.lock()
    await w.app.auth.unlock(PW)
    await expectConverted(w.app)
    await expectNewLayoutOnly(w.app)
    expect(await guards[0]!('h1')).toBeUndefined()
  })

  it('an old folder restored over converted data is merged away; a different configuration keeps both and fails', async () => {
    const dir = await installation()
    await writeOld(dir)
    const first = await unlocked(dir)
    first.app.auth.lock()

    await writeOld(dir)
    const same = await unlocked(dir)
    expect((await same.app.auth.status()).upgradeFailedItems).toEqual([])
    await expectConverted(same.app)
    await expectNewLayoutOnly(same.app)
    same.app.auth.lock()

    await writeOld(dir, { config: { ...config(), zoneId: 'another123456' } })
    const differing = await unlocked(dir)
    expect((await differing.app.auth.status()).upgradeFailedItems).toEqual(['cert/config.json'])
    expect((await differing.call('getConfig')).error?.code).toBe('NOT_CONVERTED')
    expect(await exists(join(dir, 'cert', 'config.json'))).toBe(true)
    expect((await new ConfigStore(join(dir, 'certificate-config.json'), differing.app.data).read()).zoneId).toBe('zone12345678')
  })

  it('an old folder restored after the current version was removed does not make an older one current', async () => {
    const dir = await installation()
    await writeOld(dir)
    const first = await unlocked(dir)
    const store = new (await import('../../src/tools/cert/store')).CertStore(dir, first.app.auth.cipher, () => new Date('2031-01-01T00:00:00Z'), first.app.data)
    const saved = await store.saveVersion(DOMAIN, '3', { certificatePem: 'P', fullchainPem: 'C', notBefore: 'x', notAfter: '2031-03-01T00:00:00Z', fingerprintSha256: 'x', names: [], warnings: [] } as never)
    await store.removeExcept(DOMAIN, [saved.version])
    const stateOf = async (app: App) => JSON.parse((await readSealedFile(app.data, join(app.root, 'certificate-state.json'))).toString('utf8')).domains[DOMAIN]
    const removedCurrent = (await stateOf(first.app)).removedCurrent
    expect(removedCurrent).toBeDefined()
    first.app.auth.lock()

    await writeOld(dir)
    const restored = await unlocked(dir)
    expect((await restored.app.auth.status()).upgradeFailedItems).toEqual([])
    expect(await restored.app.cert.versions(DOMAIN)).toEqual([OLDER, NEWER, saved.version].sort())
    const after = await stateOf(restored.app)
    expect(after.current).toBeUndefined()
    expect(after.removedCurrent).toEqual(removedCurrent)
  })

  it('a file the app does not know stays in the old folder and is not a failure', async () => {
    const dir = await installation()
    await writeOld(dir)
    await writeFile(join(dir, 'cert', 'notes.txt'), 'mine')
    const w = await unlocked(dir)
    expect((await w.app.auth.status()).upgradeFailedItems).toEqual([])
    expect((await walk(join(dir, 'cert'))).files).toEqual(['notes.txt'])
    expect((await w.call('getConfig')).ok).toBe(true)
  })

  it('with the certificate folder deleted the configuration stays and nothing is reported as stored', async () => {
    const dir = await installation()
    await writeOld(dir)
    const first = await unlocked(dir)
    first.app.auth.lock()
    const { rm } = await import('node:fs/promises')
    await rm(join(dir, 'certificates'), { recursive: true })
    const w = await unlocked(dir)
    expect((await w.app.config.read()).zoneName).toBe(DOMAIN)
    expect(await w.app.cert.currentMeta()).toBeUndefined()
    expect(await w.app.cert.newest(DOMAIN)).toBeUndefined()
  })
})

describe('what cannot be read or listed is a failed item of its own path, and the rest is converted', () => {
  const cases: [string, (folder: string) => string][] = [
    ['configuration', () => 'cert/config.json'],
    ['old folder', () => 'cert'],
    ['runs folder', () => 'cert/runs'],
    ['certificates folder', () => 'cert/certs'],
    ['domain folder', (d) => d],
    ['version folder', (d) => `${d}/${OLDER}`],
    ['key file of a version', (d) => `${d}/${OLDER}/privkey.enc`]
  ]
  for (const [what, path] of cases) {
    it(what, async () => {
      const dir = await installation()
      await writeOld(dir)
      const app = await makeApp({ dir, upgrade: false })
      await app.auth.unlock(PW)
      const rel = path(domainFolder(app))
      app.auth.lock()
      await chmod(join(dir, rel), 0o000)
      let w: Awaited<ReturnType<typeof unlocked>>
      try {
        w = await unlocked(dir)
        expect((await w.app.auth.status()).upgradeFailedItems).toEqual([rel])
        expect((await w.call('getConfig')).error?.code).toBe('NOT_CONVERTED')
        // whatever does not lie below the unreadable path is converted
        expect(await exists(join(dir, 'certificates', `${NEWER}.cert.enc`))).toBe(!['cert', 'cert/certs'].includes(rel) && rel !== domainFolder(w.app))
      } finally {
        await chmod(join(dir, rel), rel.endsWith('.json') || rel.endsWith('.enc') ? 0o600 : 0o700)
      }
      w.app.auth.lock()
      await w.app.auth.unlock(PW)
      await expectConverted(w.app)
      await expectNewLayoutOnly(w.app)
    })
  }

  it('an old folder that cannot be removed is named', async () => {
    const dir = await installation()
    await mkdir(join(dir, 'cert', 'locked', 'empty'), { recursive: true })
    await chmod(join(dir, 'cert', 'locked'), 0o500)
    try {
      const w = await unlocked(dir)
      expect((await w.app.auth.status()).upgradeFailedItems).toEqual(['cert'])
    } finally {
      await chmod(join(dir, 'cert', 'locked'), 0o700)
    }
  })

  it.each(['certificates', 'reissue-runs', 'old-private-keys'])('an unlock removes a temporary file in %s only when it is older than a minute', async (folder) => {
    const dir = await installation()
    await mkdir(join(dir, folder), { recursive: true })
    // the shape of the temporary file of an atomic write; the young one stands for a write that is still going on
    const old = `.${'a'.repeat(12)}.tmp`
    const young = `.${'b'.repeat(12)}.tmp`
    for (const name of [old, young]) await writeFile(join(dir, folder, name), 'copy')
    const at = (secondsAgo: number) => new Date(Date.now() - secondsAgo * 1000)
    await utimes(join(dir, folder, old), at(90), at(90))
    await utimes(join(dir, folder, young), at(30), at(30))
    await unlocked(dir)
    expect(await readdir(join(dir, folder))).toEqual([young])
  })
})

describe('the stored credentials cannot be looked up', () => {
  it('a damaged secrets file is nothing to move: the old layout is converted and nothing is a failed item', async () => {
    const dir = await installation()
    await writeOld(dir)
    await writeFile(join(dir, 'secrets.json'), 'damaged')
    const w = await unlocked(dir)
    expect((await w.app.auth.status()).upgradeFailedItems).toEqual([])
    await expectConverted(w.app)
    await expectNewLayoutOnly(w.app)
    expect(await readFile(join(dir, 'secrets.json'), 'utf8')).toBe('damaged')
  })

  it('another error of the lookup is a failed item under each new name, and the old layout is still converted', async () => {
    const dir = await installation()
    await writeOld(dir)
    const w = await wire(dir)
    vi.spyOn(w.app.secrets, 'has').mockRejectedValue(new Error('input/output error'))
    await w.app.auth.unlock(PW)
    const items = (await w.app.auth.status()).upgradeFailedItems
    expect(items).toEqual(['cert.namecheap.main.apiKey', 'cert.cloudflare.main.token'])
    await expectConverted(w.app)
    await expectNewLayoutOnly(w.app)
  })
})

describe('reset', () => {
  for (const state of ['old', 'converted', 'half converted'] as const) {
    it(`leaves no certificate data of the ${state} layout`, async () => {
      const dir = await installation()
      await writeOld(dir)
      if (state === 'converted') (await unlocked(dir)).app.auth.lock()
      if (state === 'half converted') {
        let seen = 0
        const w = await wire(dir, { at: (p) => { if (p === 'upgrade:layout:state-written' && ++seen === 1) throw new MigrationAbort() } })
        await expect(w.app.auth.unlock(PW)).rejects.toBeInstanceOf(MigrationAbort)
      }
      const app = await makeApp({ dir, upgrade: false })
      await app.auth.reset('RESET')
      expect(await walk(dir)).toEqual({ files: [], dirs: [] })
    })
  }
})
