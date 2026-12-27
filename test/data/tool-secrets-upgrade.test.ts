// The conversion of the certificate tool to the account model (tool-secrets D and E): one version 1 configuration and the two
// old secret names become version 2 and the names of the account `main`, inside the unlock, with real services.
import { AsyncResource } from 'node:async_hooks'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { MigrationAbort, type MigrationPoint, type UpgradeHooks } from '../../src/main/core/migration'
import { JsonStore } from '../../src/main/core/json-store'
import { readSealedFile, writeSealedFile } from '../../src/main/core/sealed-file'
import { Dispatcher } from '../../src/main/dispatcher'
import { Registry, type SharedContext } from '../../src/main/registry'
import { certTool } from '../../src/tools/cert'
import { NOT_CONVERTED_TEXT, UPGRADE_FAILED_NOTE } from '../../src/shared/api-types'
import { validConfig, validConfigV1 } from '../helpers/cert-kit'
import { PW, makeApp, walk } from '../helpers/data-app'
import { tmpDir } from '../helpers/tmp'
import { wire, type Wired } from '../helpers/tool-wire'

const NC = 'nc-canary-key-0123456789'
const CF = 'cf-canary-token-0123456789'
const NC_OLD = 'cert.namecheapApiKey'
const CF_OLD = 'cert.cloudflareToken'
const NC_NEW = 'cert.namecheap.main.apiKey'
const CF_NEW = 'cert.cloudflare.main.token'
const NC_ROLE = `cert.${NC_NEW.slice('cert.'.length)}`
const CF_ROLE = `cert.${CF_NEW.slice('cert.'.length)}`

/** An installation of the format after `data-encryption`: password set, format 2, one sealed version 1 configuration, the two old names. */
async function seed(opts: { keys?: boolean; config?: boolean } = {}) {
  const dir = await tmpDir()
  const first = await makeApp({ dir, upgrade: false })
  await first.auth.setup(PW)
  first.auth.lock()
  await first.auth.unlock(PW) // migration of an empty folder: writes format 2
  expect(JSON.parse(await readFile(join(dir, 'auth.json'), 'utf8')).dataFormat).toBe(2)
  if (opts.config !== false) {
    const store = new JsonStore<{ version: number }>(join(dir, 'cert', 'config.json'), 1, () => ({ version: 1 }), {}, undefined, { cipher: first.data, label: 'Certificate configuration' })
    await store.forceWrite(validConfigV1({ zoneName: 'example.com' }) as { version: number })
  }
  if (opts.keys !== false) {
    await first.secrets.set(NC_OLD, NC)
    await first.secrets.set(CF_OLD, CF)
  }
  first.auth.lock()
  return dir
}

const bytes = (dir: string, name: string) => readFile(join(dir, name))

async function expectConverted(w: Wired, dir: string) {
  const { app } = w
  const cfg = (await app.config.read()) as unknown as Record<string, unknown>
  expect(cfg.version).toBe(2)
  expect(cfg.zoneName).toBe('example.com')
  expect(cfg.namecheapAccountId).toBe('main')
  expect(cfg.cloudflareAccountId).toBe('main')
  expect((cfg.namecheapAccounts as { id: string; apiUser: string; clientIp: string }[])[0]).toMatchObject({ id: 'main', apiUser: 'apiuser', clientIp: '192.0.2.5' })
  expect(cfg).not.toHaveProperty('namecheap')
  expect(cfg).not.toHaveProperty('cloudflare')
  expect(await app.secrets.get(NC_NEW)).toBe(NC)
  expect(await app.secrets.get(CF_NEW)).toBe(CF)
  expect(await app.secrets.has(NC_OLD)).toBe(false)
  expect(await app.secrets.has(CF_OLD)).toBe(false)
  expect((await app.auth.status()).upgradeFailed).toBe(0)
  const view = (await w.call('getConfig')) as { ok: boolean; data: { credentials: Record<string, Record<string, unknown>> } }
  expect(view.ok).toBe(true)
  expect(view.data.credentials.namecheap!.main).toEqual({ isSet: true })
  expect(view.data.credentials.cloudflare!.main).toEqual({ isSet: true })
  void dir
}

describe('conversion at the unlock after the update', () => {
  it('converts the configuration and both keys inside the first unlock; the second unlock changes no byte', async () => {
    const dir = await seed()
    const w = await wire(dir)
    await w.app.auth.unlock(PW)
    expect(w.app.auth.currentState).toBe('UNLOCKED')
    expect(w.app.events.unlocked).toBe(1)
    await expectConverted(w, dir)
    const before = [await bytes(dir, 'secrets.json'), await bytes(dir, 'certificate-config.json'), await bytes(dir, 'auth.json')]
    w.app.auth.lock()
    w.app.events.migration.length = 0
    await w.app.auth.unlock(PW)
    expect(w.app.events.migration).toEqual([])
    expect([await bytes(dir, 'secrets.json'), await bytes(dir, 'certificate-config.json'), await bytes(dir, 'auth.json')]).toEqual(before)
  })

  it('states and events of an unlock with nothing to convert equal those of an unlock without hooks; migrating is never observed set', async () => {
    const dirA = await seed({ keys: false, config: false })
    const dirB = await seed({ keys: false, config: false })
    const plain = await makeApp({ dir: dirA, upgrade: false })
    const wired = await wire(dirB)
    for (const a of [plain, wired.app]) {
      a.events.states.length = 0
      a.events.migration.length = 0
      await a.auth.unlock(PW)
    }
    expect(wired.app.events.states).toEqual(plain.events.states)
    expect(wired.app.events.migration).toEqual(plain.events.migration)
    expect(wired.app.events.migration).toEqual([])
    expect(wired.app.events.unlocked).toBe(plain.events.unlocked)
  })

  it('does nothing and keeps the old names when neither key exists: the credential stays "not set"', async () => {
    const dir = await seed({ keys: false })
    const w = await wire(dir)
    await w.app.auth.unlock(PW)
    const view = (await w.call('getConfig')) as { data: { credentials: Record<string, Record<string, unknown>> } }
    expect(view.data.credentials.namecheap!.main).toEqual({ isSet: false })
    expect(view.data.credentials.cloudflare!.main).toEqual({ isSet: false })
    expect(((await w.app.config.read()) as unknown as { version: number }).version).toBe(2)
  })

  it('keys without a configuration file: the keys move, the configuration stays absent, nothing is created', async () => {
    const dir = await seed({ config: false })
    const w = await wire(dir)
    await w.app.auth.unlock(PW)
    expect(await w.app.secrets.get(NC_NEW)).toBe(NC)
    expect(await w.app.secrets.get(CF_NEW)).toBe(CF)
    expect((await walk(dir)).files.filter((f) => f === 'cert/config.json' || f === 'certificate-config.json')).toEqual([])
    expect((await w.app.auth.status()).upgradeFailed).toBe(0)
  })

  it('both names present with a different new value: the old value is the source, the new name is rewritten and the old name removed after the read-back', async () => {
    const dir = await seed()
    const pre = await makeApp({ dir, upgrade: false })
    await pre.auth.unlock(PW)
    await pre.secrets.set(NC_NEW, 'wrong-nc-value-0123456789')
    pre.auth.lock()
    const w = await wire(dir)
    await w.app.auth.unlock(PW)
    expect(await w.app.secrets.get(NC_NEW)).toBe(NC)
    expect(await w.app.secrets.has(NC_OLD)).toBe(false)
    expect(await w.app.secrets.get(CF_NEW)).toBe(CF)
    expect((await w.app.auth.status()).upgradeFailed).toBe(0)
  })

  it('both names present with an equal new value: nothing is written again and the old name is removed', async () => {
    const dir = await seed()
    const pre = await makeApp({ dir, upgrade: false })
    await pre.auth.unlock(PW)
    await pre.secrets.set(NC_NEW, NC)
    pre.auth.lock()
    const points: string[] = []
    const w = await wire(dir, { at: (p, path) => void (path === NC_ROLE && points.push(p)) })
    await w.app.auth.unlock(PW)
    expect(points).toEqual(['upgrade:key:before-old-removed', 'upgrade:key:after-old-removed'])
    expect(await w.app.secrets.get(NC_NEW)).toBe(NC)
    expect(await w.app.secrets.has(NC_OLD)).toBe(false)
  })

  it('a failed rewrite of a different new value is a failed item and the old name stays', async () => {
    const dir = await seed()
    const pre = await makeApp({ dir, upgrade: false })
    await pre.auth.unlock(PW)
    await pre.secrets.set(NC_NEW, 'wrong-nc-value-0123456789')
    pre.auth.lock()
    const w = await wire(dir, {
      at: (p, path) => {
        if (p === 'upgrade:key:new-written' && path === NC_ROLE) throw new Error('disk problem')
      }
    })
    await w.app.auth.unlock(PW)
    expect((await w.app.auth.status()).upgradeFailedItems).toEqual([NC_ROLE])
    expect(await w.app.secrets.get(NC_OLD)).toBe(NC)
  })
})

describe('stop positions of the conversion (design: ten positions)', () => {
  const POSITIONS: [MigrationPoint, string][] = [
    ...(['upgrade:key:new-written', 'upgrade:key:verified', 'upgrade:key:before-old-removed', 'upgrade:key:after-old-removed'] as const).flatMap(
      (p) => [[p, NC_ROLE], [p, CF_ROLE]] as [MigrationPoint, string][]
    ),
    ['upgrade:config:before-write', 'cert/config.json'],
    ['upgrade:config:after-write', 'cert/config.json']
  ]

  it('lists ten positions', () => {
    expect(POSITIONS).toHaveLength(10)
  })

  for (const [point, role] of POSITIONS) {
    it(`a crash at ${point} (${role}) leaves both values readable and the next unlock completes the conversion`, async () => {
      const dir = await seed()
      let fired = 0
      const crashing = await wire(dir, {
        at: (p, path) => {
          if (p === point && (path === role || role === 'cert/config.json') && fired++ === 0) throw new MigrationAbort()
        }
      })
      await expect(crashing.app.auth.unlock(PW)).rejects.toBeInstanceOf(MigrationAbort)
      expect(fired).toBeGreaterThan(0)
      expect(crashing.app.auth.isMigrating).toBe(false)
      // restart: each value is readable under the old name, the new name, or both; never lost
      const next = await wire(dir)
      await next.app.auth.unlock(PW)
      await expectConverted(next, dir)
    })
  }
})

describe('failed items', () => {
  const ITEMS: [string, MigrationPoint, string][] = [
    ['Namecheap key', 'upgrade:key:verified', NC_ROLE],
    ['Cloudflare token', 'upgrade:key:verified', CF_ROLE],
    ['configuration', 'upgrade:config:before-write', 'cert/config.json']
  ]

  for (const [what, point, role] of ITEMS) {
    it(`a failure of the ${what} is listed, the unlock still succeeds, the tool stays "not converted", the next unlock completes`, async () => {
      const dir = await seed()
      let fail = true
      const w = await wire(dir, {
        at: (p, path) => {
          if (fail && p === point && (path === role || role === 'cert/config.json')) throw new Error('disk problem')
        }
      })
      await w.app.auth.unlock(PW)
      expect(w.app.auth.currentState).toBe('UNLOCKED')
      const status = await w.app.auth.status()
      expect(status.upgradeFailed).toBe(1)
      expect(status.upgradeFailedItems).toEqual([role])
      expect(status.migrationFailed).toBe(0)
      for (const action of ['getConfig', 'getRun', 'setConfig', 'startRun']) {
        const r = await w.call(action, {})
        expect(r.ok, action).toBe(false)
        expect(r.error, action).toEqual({ code: 'NOT_CONVERTED', message: NOT_CONVERTED_TEXT })
      }
      fail = false
      w.app.auth.lock()
      await w.app.auth.unlock(PW)
      await expectConverted(w, dir)
    })
  }

  it('a failed unlock note is a status-bar sentence only; the text names no item and no value', () => {
    expect(UPGRADE_FAILED_NOTE).toBe('Some data could not be converted. It will be retried at the next unlock.')
    expect(NOT_CONVERTED_TEXT).toBe('Certificate data was not converted yet. Lock and unlock the app to try again.')
  })
})

describe('check outcomes', () => {
  it('an old configuration that does not authenticate cannot be moved: a failed item, the file is kept, the tool is "not converted"', async () => {
    const dir = await seed({ keys: false })
    const path = join(dir, 'cert', 'config.json')
    const b = await readFile(path)
    b[b.length - 1] = (b[b.length - 1] as number) ^ 1
    const { writeFile } = await import('node:fs/promises')
    await writeFile(path, b)
    const w = await wire(dir)
    await w.app.auth.unlock(PW)
    expect((await w.call('getConfig')).error?.code).toBe('NOT_CONVERTED')
    expect((await w.app.auth.status()).upgradeFailedItems).toEqual(['cert/config.json'])
    expect((await readFile(path)).equals(b)).toBe(true)
  })

  it('a check that throws keeps the tool "not converted" and the unlock succeeds', async () => {
    const dir = await seed()
    const w = await wire(dir)
    const real = w.app.secrets.has.bind(w.app.secrets)
    let throwing = true
    w.app.secrets.has = async (n: string) => {
      if (throwing) throw new Error('read problem')
      return real(n)
    }
    await w.app.auth.unlock(PW)
    expect(w.app.auth.currentState).toBe('UNLOCKED')
    const r = await w.call('getConfig')
    expect(r.error?.code).toBe('NOT_CONVERTED')
    throwing = false
    w.app.auth.lock()
    await w.app.auth.unlock(PW)
    await expectConverted(w, dir)
  })
})

describe('the expiry reminder while the tool is not converted', () => {
  it('still notifies about a certificate that expires soon when only a stored credential failed to convert, while every certificate channel answers NOT_CONVERTED', async () => {
    const dir = await seed()
    const pre = await makeApp({ dir, upgrade: false })
    await pre.auth.unlock(PW)
    const soon = { certificatePem: 'P', fullchainPem: 'C', notBefore: '2030-01-01T00:00:00.000Z', notAfter: new Date(Date.now() + 5 * 86_400_000).toISOString(), fingerprintSha256: 'AA', names: ['*.example.com'], warnings: [] }
    await pre.cert.saveVersion('example.com', '1001', soon as never)
    await pre.cert.setCurrent('example.com', (await pre.cert.versions('example.com'))[0] as string)
    pre.auth.lock()
    const notices: string[] = []
    const guards: ((id: string) => Promise<string | undefined>)[] = []
    const w = await wire(dir, { at: (p) => { if (p === 'upgrade:key:new-written') throw new Error('refused') } }, {
      notify: { notify: (t: string) => void notices.push(t), setTrayState: () => {} },
      hosts: { addRemovalListener: () => {}, knownIds: async () => undefined, addRemovalGuard: (g: (id: string) => Promise<string | undefined>) => void guards.push(g), list: async () => [], get: async () => ({ id: 'h1' }) }
    })
    await w.app.auth.unlock(PW)
    const items = (await w.app.auth.status()).upgradeFailedItems
    expect(items.length).toBeGreaterThan(0)
    expect(items.every((i) => i.startsWith('cert.'))).toBe(true)
    await w.registry.unlockAll()
    expect((await w.call('getConfig')).error?.code).toBe('NOT_CONVERTED')
    expect(notices).toHaveLength(1)
    expect(notices[0]).toMatch(/^Certificate expires in [45] days$/)
    expect(await guards[0]!('h1')).toBeUndefined()
  })

  it('is skipped, also for a certificate that expires soon, while every certificate channel answers NOT_CONVERTED', async () => {
    const dir = await seed()
    const pre = await makeApp({ dir, upgrade: false })
    await pre.auth.unlock(PW)
    const soon = { certificatePem: 'P', fullchainPem: 'C', notBefore: '2030-01-01T00:00:00.000Z', notAfter: new Date(Date.now() + 5 * 86_400_000).toISOString(), fingerprintSha256: 'AA', names: ['*.example.com'], warnings: [] }
    await pre.cert.saveVersion('example.com', '1001', soon as never)
    await pre.cert.setCurrent('example.com', (await pre.cert.versions('example.com'))[0] as string)
    pre.auth.lock()
    const notices: string[] = []
    const w = await wire(dir, undefined, { notify: { notify: (t: string) => void notices.push(t), setTrayState: () => {} } })
    const real = w.holder.hooks
    w.holder.hooks = { needed: async () => false, run: async () => {} }
    await w.app.auth.unlock(PW)
    const release = w.app.auth.hold('test run')
    w.app.auth.lock()
    w.holder.hooks = real
    await w.app.auth.unlock(PW)
    release()
    expect((await w.call('getConfig')).error?.code).toBe('NOT_CONVERTED')
    await w.registry.unlockAll()
    expect(notices).toEqual([])
    expect((await w.call('getRun')).error?.code).toBe('NOT_CONVERTED')
    // after the unlock that converts, the reminder is back
    w.app.auth.lock()
    await w.app.auth.unlock(PW)
    await w.registry.unlockAll()
    expect(notices).toHaveLength(1)
    expect(notices[0]).toMatch(/^Certificate expires in [45] days$/)
  })
})

describe('gate and holds', () => {
  it('inside the window the conversion writes its secret, while a caller outside the window is answered MIGRATING; before the unlock it is answered LOCKED', async () => {
    const dir = await seed()
    // a context created outside the unlock: no key scope, as any other caller
    const outside = AsyncResource.bind(<T,>(fn: () => T): T => fn())
    const ref: { w?: Wired } = {}
    const seen: string[] = []
    const w = await wire(dir, {
      at: async (p) => {
        if (p === 'upgrade:key:new-written' && ref.w && seen.length === 0) {
          const e = await outside(() => ref.w!.app.secrets.get(NC_NEW)).then(() => 'ok', (x: { code?: string }) => x.code ?? 'error')
          seen.push(e)
          // production wiring: the lock guard answers a tool channel with MIGRATING before the handler runs
          seen.push(((await ref.w!.call('getConfig')).error?.code) ?? 'ok')
        }
      }
    })
    ref.w = w
    const lockedBefore = await outside(() => w.app.secrets.get(NC_OLD)).then(() => 'ok', (x: { code?: string }) => x.code ?? 'error')
    expect(lockedBefore).toBe('LOCKED')
    await w.app.auth.unlock(PW)
    expect(seen).toEqual(['MIGRATING', 'MIGRATING'])
    await expectConverted(w, dir)
  })

  it('a hold (a run in progress) skips the conversion, the tool stays "not converted", and the unlock after the hold converts', async () => {
    const dir = await seed()
    const w = await wire(dir)
    const real = w.holder.hooks
    w.holder.hooks = { needed: async () => false, run: async () => {} } // the first unlock converts nothing, so the run can start
    await w.app.auth.unlock(PW)
    const release = w.app.auth.hold('test run')
    w.app.auth.lock()
    w.holder.hooks = real
    await w.app.auth.unlock(PW)
    expect(w.app.auth.currentState).toBe('UNLOCKED')
    expect(w.app.events.migration).toEqual([])
    expect(await w.app.secrets.has(NC_OLD)).toBe(true)
    expect((await w.call('getConfig')).error?.code).toBe('NOT_CONVERTED')
    expect((await w.app.auth.status()).upgradeFailed).toBe(0)
    release()
    w.app.auth.lock()
    await w.app.auth.unlock(PW)
    await expectConverted(w, dir)
  })

  it('format 1 (the encryption migration was not run): the conversion is skipped and every certificate channel answers NOT_CONVERTED', async () => {
    const dir = await tmpDir()
    const old = await makeApp({ dir, migrate: false, upgrade: false })
    await old.auth.setup(PW)
    old.auth.lock()
    const w = await wire(dir)
    await w.app.auth.unlock(PW)
    expect(JSON.parse(await readFile(join(dir, 'auth.json'), 'utf8')).dataFormat).toBe(2)
    // the wired app migrates an empty folder at this unlock, so build a second app that skips the migration
    w.app.auth.lock()
    const dir2 = await tmpDir()
    const legacy = await makeApp({ dir: dir2, migrate: false, upgrade: false })
    await legacy.auth.setup(PW)
    legacy.auth.lock()
    const holder: { hooks?: UpgradeHooks } = {}
    const skipped = await makeApp({ dir: dir2, migrate: false, upgrade: { needed: () => holder.hooks!.needed(), run: (e) => holder.hooks!.run(e) } })
    const dispatcher = new Dispatcher()
    const registry = new Registry([certTool], dispatcher, { secrets: skipped.secrets, hosts: { addRemovalListener: () => {}, knownIds: async () => undefined, addRemovalGuard: () => {}, list: async () => [] }, logs: {}, ssh: {}, notify: {}, session: { hold: () => () => {} }, status: () => {}, cipher: skipped.auth.cipher, data: skipped.data } as unknown as SharedContext, { error: () => {} }, undefined, dir2)
    registry.registerAll()
    holder.hooks = registry.upgradeHooks()
    await skipped.auth.unlock(PW)
    expect(JSON.parse(await readFile(join(dir2, 'auth.json'), 'utf8')).dataFormat).toBeUndefined()
    for (const action of ['getConfig', 'getRun', 'setConfig', 'startRun', 'confirmHostCommands', 'retryHost']) {
      const r = (await dispatcher.dispatch(`tool:cert:${action}`, {})) as { ok: boolean; error?: { code: string } }
      expect(r.error?.code, action).toBe('NOT_CONVERTED')
    }
  })
})

const CONFIG_V1_ROLE = 'cert/config.json'

/** What a stopped conversion left on disk, read by an app that converts nothing. */
async function onDisk(dir: string) {
  const app = await makeApp({ dir, upgrade: false })
  await app.auth.unlock(PW)
  const value = async (n: string) => ((await app.secrets.has(n)) ? app.secrets.get(n) : undefined)
  const config = JSON.parse((await readSealedFile(app.data, join(dir, 'cert', 'config.json'))).toString('utf8')) as { version: number }
  const out = { ncOld: await value(NC_OLD), ncNew: await value(NC_NEW), cfOld: await value(CF_OLD), cfNew: await value(CF_NEW), config: config.version }
  app.auth.lock()
  return out
}

function pause() {
  let reach!: () => void
  let release!: () => void
  const reached = new Promise<void>((r) => (reach = r))
  const released = new Promise<void>((r) => (release = r))
  return { reached, release, wait: async () => (reach(), await released) }
}

describe('what the check and the conversion see on disk', () => {
  it('a check that fails after an earlier successful one answers NOT_CONVERTED again', async () => {
    const dir = await seed({ keys: false, config: false })
    const w = await wire(dir)
    await w.app.auth.unlock(PW)
    expect((await w.call('getRun')).ok).toBe(true)
    w.app.auth.lock()
    const real = w.app.secrets.has.bind(w.app.secrets)
    w.app.secrets.has = async () => {
      throw new Error('temporary read failure')
    }
    await w.app.auth.unlock(PW)
    expect((await w.call('getRun')).error?.code).toBe('NOT_CONVERTED')
    w.app.secrets.has = real
    w.app.auth.lock()
    await w.app.auth.unlock(PW)
    expect((await w.call('getRun')).ok).toBe(true)
  })

  it('a configuration of an unknown version is not converted and not a failed item: its own store reports it', async () => {
    const dir = await seed({ keys: false, config: false })
    const pre = await makeApp({ dir, upgrade: false })
    await pre.auth.unlock(PW)
    await mkdir(join(dir, 'cert'), { recursive: true })
    await writeSealedFile(pre.data, join(dir, 'cert', 'config.json'), Buffer.from(JSON.stringify({ version: 3 })))
    pre.auth.lock()
    const w = await wire(dir)
    await w.app.auth.unlock(PW)
    expect((await w.app.auth.status()).upgradeFailedItems).toEqual([])
    const r = await w.call('getConfig')
    expect(r.ok).toBe(false)
    expect(r.error?.code).not.toBe('NOT_CONVERTED')
  })

  it('a damaged secrets file does not stop the unlock and is not reported as "not converted"', async () => {
    const dir = await seed({ keys: false, config: false })
    const pre = await makeApp({ dir, upgrade: false })
    await pre.auth.unlock(PW)
    await pre.secrets.set(NC_NEW, NC)
    pre.auth.lock()
    const file = await bytes(dir, 'secrets.json')
    file[file.length - 1] = (file[file.length - 1] as number) ^ 1
    await writeFile(join(dir, 'secrets.json'), file)
    const w = await wire(dir)
    await w.app.auth.unlock(PW)
    expect(w.app.auth.currentState).toBe('UNLOCKED')
    expect((await w.app.auth.status()).upgradeFailed).toBe(0)
    const r = await w.call('getConfig')
    expect(r.ok).toBe(false)
    expect(r.error?.code).not.toBe('NOT_CONVERTED')
    expect(r.error?.message).toContain('damaged or altered')
  })

  it('plain files at data format 1: one unlock encrypts them and then converts them', async () => {
    const dir = await tmpDir()
    const old = await makeApp({ dir, migrate: false, upgrade: false })
    await old.auth.setup(PW)
    await old.secrets.set(NC_OLD, NC)
    await old.secrets.set(CF_OLD, CF)
    // as the version before the encryption left them
    await writeFile(join(dir, 'secrets.json'), old.data.open('secrets.json', await bytes(dir, 'secrets.json')))
    await mkdir(join(dir, 'cert'), { recursive: true })
    await writeFile(join(dir, 'cert', 'config.json'), JSON.stringify(validConfigV1({ zoneName: 'example.com' })))
    old.auth.lock()
    const w = await wire(dir)
    await w.app.auth.unlock(PW)
    const status = await w.app.auth.status()
    expect([status.migrationFailed, status.upgradeFailed]).toEqual([0, 0])
    await expectConverted(w, dir)
  })

  it('an old key that cannot be read stays under its old name as one failed item, also on the next try; the other key moves', async () => {
    const dir = await seed()
    const pre = await makeApp({ dir, upgrade: false })
    await pre.auth.unlock(PW)
    const raw = new JsonStore<{ version: number; entries: Record<string, string> }>(join(dir, 'secrets.json'), 2, () => ({ version: 2, entries: {} }), {}, undefined, { cipher: pre.data, label: 'Secrets' })
    const stored = await raw.read()
    stored.entries[NC_OLD] = 'not-a-real-entry'
    await raw.forceWrite(stored)
    pre.auth.lock()
    const w = await wire(dir)
    for (let attempt = 1; attempt <= 2; attempt++) {
      await w.app.auth.unlock(PW)
      expect((await w.app.auth.status()).upgradeFailedItems, `attempt ${attempt}`).toEqual([NC_ROLE])
      expect(await w.app.secrets.has(NC_OLD)).toBe(true)
      expect(await w.app.secrets.has(NC_NEW)).toBe(false)
      expect(await w.app.secrets.get(CF_NEW)).toBe(CF)
      // the configuration is converted although a key failed
      expect(((await w.app.config.read()) as unknown as { version: number }).version).toBe(2)
      w.app.auth.lock()
    }
  })

  it('an old name that cannot be deleted is a failed item that quotes no value, and the next unlock finishes', async () => {
    const dir = await seed()
    const w = await wire(dir)
    const real = w.app.secrets.clear.bind(w.app.secrets)
    w.app.secrets.clear = async (name, kind) => {
      if (name === CF_OLD) throw new Error(`delete refused for ${CF}`)
      return real(name, kind)
    }
    await w.app.auth.unlock(PW)
    const status = await w.app.auth.status()
    expect(status.upgradeFailedItems).toEqual([CF_ROLE])
    expect(JSON.stringify([status, await w.call('getConfig')])).not.toContain(CF)
    expect(await w.app.secrets.get(CF_OLD)).toBe(CF)
    w.app.secrets.clear = real
    w.app.auth.lock()
    await w.app.auth.unlock(PW)
    await expectConverted(w, dir)
  })

  it('a new entry that does not read back equal keeps the old name; the next unlock rewrites it from the old value', async () => {
    const dir = await seed()
    const w = await wire(dir)
    const real = w.app.secrets.write.bind(w.app.secrets)
    w.app.secrets.write = async (name, value, kind) => real(name, name === NC_NEW ? `${value}-damaged` : value, kind)
    await w.app.auth.unlock(PW)
    expect((await w.app.auth.status()).upgradeFailedItems).toEqual([NC_ROLE])
    expect(await w.app.secrets.get(NC_OLD)).toBe(NC)
    w.app.secrets.write = real
    w.app.auth.lock()
    await w.app.auth.unlock(PW)
    await expectConverted(w, dir)
  })

  it('while the check runs a caller is answered LOCKED and no state event is sent', async () => {
    const dir = await seed()
    const outside = AsyncResource.bind(<T,>(fn: () => T): T => fn())
    const w = await wire(dir)
    const p = pause()
    const real = w.app.secrets.has.bind(w.app.secrets)
    let first = true
    w.app.secrets.has = async (n: string) => {
      if (first) {
        first = false
        await p.wait()
      }
      return real(n)
    }
    w.app.events.states.length = 0
    const unlocking = w.app.auth.unlock(PW)
    await p.reached
    expect(w.app.auth.isMigrating).toBe(false)
    expect((await w.call('getConfig')).error?.code).toBe('LOCKED')
    await expect(outside(() => w.app.secrets.get(NC_OLD))).rejects.toMatchObject({ code: 'LOCKED' })
    expect([w.app.events.states, w.app.events.migration]).toEqual([[], []])
    p.release()
    await unlocking
    expect(w.app.auth.currentState).toBe('UNLOCKED')
  })

  it('a lock request during the conversion is applied after it: everything is converted and the app ends locked', async () => {
    const dir = await seed()
    const p = pause()
    const w = await wire(dir, { at: async (point, role) => { if (point === 'upgrade:key:verified' && role === CF_ROLE) await p.wait() } })
    const unlocking = w.app.auth.unlock(PW)
    await p.reached
    w.app.auth.lock()
    p.release()
    await unlocking
    expect(w.app.auth.currentState).toBe('LOCKED')
    expect(w.app.events.unlocked).toBe(0)
    expect((await w.call('getConfig')).error?.code).toBe('LOCKED')
    w.app.events.migration.length = 0
    await w.app.auth.unlock(PW)
    expect(w.app.events.migration).toEqual([])
    await expectConverted(w, dir)
  })

  it('each stop position leaves on disk exactly what its name says, and the app stays locked', async () => {
    const both = (v: string) => [v, v]
    const moved = (v: string) => [undefined, v]
    const table: [MigrationPoint, string, (string | undefined)[], (string | undefined)[], number][] = [
      ['upgrade:key:new-written', NC_ROLE, both(NC), [CF, undefined], 1],
      ['upgrade:key:verified', NC_ROLE, both(NC), [CF, undefined], 1],
      ['upgrade:key:before-old-removed', NC_ROLE, both(NC), [CF, undefined], 1],
      ['upgrade:key:after-old-removed', NC_ROLE, moved(NC), [CF, undefined], 1],
      ['upgrade:key:new-written', CF_ROLE, moved(NC), both(CF), 1],
      ['upgrade:key:verified', CF_ROLE, moved(NC), both(CF), 1],
      ['upgrade:key:before-old-removed', CF_ROLE, moved(NC), both(CF), 1],
      ['upgrade:key:after-old-removed', CF_ROLE, moved(NC), moved(CF), 1],
      ['upgrade:config:before-write', CONFIG_V1_ROLE, moved(NC), moved(CF), 1],
      ['upgrade:config:after-write', CONFIG_V1_ROLE, moved(NC), moved(CF), 2]
    ]
    for (const [point, role, nc, cf, version] of table) {
      const dir = await seed()
      const w = await wire(dir, { at: (p, r) => { if (p === point && r === role) throw new MigrationAbort() } })
      await expect(w.app.auth.unlock(PW)).rejects.toBeInstanceOf(MigrationAbort)
      expect((await w.call('getConfig')).error?.code, `${point} ${role}`).toBe('LOCKED')
      const s = await onDisk(dir)
      expect([s.ncOld, s.ncNew, s.cfOld, s.cfNew, s.config], `${point} ${role}`).toEqual([...nc, ...cf, version])
    }
  })
})

describe('conversion of one provider and of every configuration field', () => {
  async function unlocked(prepare: (pre: Awaited<ReturnType<typeof makeApp>>) => Promise<void>, seeded = seed()) {
    const dir = await seeded
    const pre = await makeApp({ dir, upgrade: false })
    await pre.auth.unlock(PW)
    await prepare(pre)
    pre.auth.lock()
    const w = await wire(dir)
    return { dir, w, unlock: () => w.app.auth.unlock(PW) }
  }

  it.each([
    ['Namecheap key', CF_OLD, NC_NEW, NC, CF_NEW],
    ['Cloudflare token', NC_OLD, CF_NEW, CF, NC_NEW]
  ])('only the %s was stored: it moves and nothing is made up for the other provider', async (_what, absent, moved, value, empty) => {
    const t = await unlocked((pre) => pre.secrets.delete(absent))
    await t.unlock()
    expect(await t.w.app.secrets.get(moved)).toBe(value)
    expect(await t.w.app.secrets.has(empty)).toBe(false)
    expect((await t.w.app.auth.status()).upgradeFailed).toBe(0)
  })

  it('new names that cannot be read are rewritten from the old values', async () => {
    const t = await unlocked(async (pre) => {
      const raw = new JsonStore<{ version: number; entries: Record<string, string> }>(join(pre.root, 'secrets.json'), 2, () => ({ version: 2, entries: {} }), {}, undefined, { cipher: pre.data, label: 'Secrets' })
      const stored = await raw.read()
      stored.entries[NC_NEW] = 'not-a-real-entry'
      stored.entries[CF_NEW] = 'not-a-real-entry'
      await raw.forceWrite(stored)
    })
    await t.unlock()
    expect([await t.w.app.secrets.get(NC_NEW), await t.w.app.secrets.get(CF_NEW)]).toEqual([NC, CF])
    expect([await t.w.app.secrets.has(NC_OLD), await t.w.app.secrets.has(CF_OLD)]).toEqual([false, false])
    expect((await t.w.app.auth.status()).upgradeFailed).toBe(0)
  })

  it('every field of the version 1 configuration is carried over, and only the account fields change shape', async () => {
    const old = validConfigV1({ pendingCertificateId: '3003', confirmed: { h1: 'digest-1' } })
    const t = await unlocked(async (pre) => {
      const store = new JsonStore<{ version: number }>(join(pre.root, 'cert', 'config.json'), 1, () => ({ version: 1 }), {}, undefined, { cipher: pre.data, label: 'Certificate configuration' })
      await store.forceWrite(old as { version: number })
    })
    await t.unlock()
    const { namecheap, cloudflare, ...kept } = old
    expect(await t.w.app.config.read()).toEqual({
      ...kept,
      version: 2,
      namecheapAccounts: [{ id: 'main', ...(namecheap as object) }],
      cloudflareAccounts: [{ id: 'main', ...(cloudflare as object) }],
      namecheapAccountId: 'main',
      cloudflareAccountId: 'main'
    })
  })

  it('a configuration that is already version 2 is not rewritten while the old key names are moved', async () => {
    const t = await unlocked(async (pre) => {
      await pre.config.save(validConfig())
    }, seed({ config: false }))
    const before = await bytes(t.dir, 'certificate-config.json')
    await t.unlock()
    expect(await bytes(t.dir, 'certificate-config.json')).toEqual(before)
    expect(await t.w.app.secrets.get(NC_NEW)).toBe(NC)
    expect(await t.w.app.secrets.has(NC_OLD)).toBe(false)
  })
})
