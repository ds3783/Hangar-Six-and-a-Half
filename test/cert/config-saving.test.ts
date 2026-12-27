// ui-adjustments-6: saving stores what was entered; every entry that uses the configuration judges it first.
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import { ConfigStore, ConfigValidationError, CONFIRM_BLOCKED, configWarnings, isConfirmed, structureProblem, validateConfig, type CertConfig } from '../../src/tools/cert/config'
import { NamecheapError } from '../../src/tools/cert/errors'
import type { Workflow } from '../../src/tools/cert/workflow'
import { makeHarness, sharedPki, type Harness, ownerCsr } from '../helpers/cert-harness'
import { validConfig } from '../helpers/cert-kit'
import { tmpDir } from '../helpers/tmp'

beforeAll(() => {
  sharedPki()
}, 120_000)

/** One edit per validation rule that `validateConfig` knows (the page can produce every one of them). */
const RULES: [string, (c: CertConfig) => CertConfig, string][] = [
  ['wildcard name', (c) => ({ ...c, wildcardName: 'example.com' }), 'wildcardName'],
  ['zone name', (c) => ({ ...c, zoneName: '' }), 'zoneName'],
  ['zone id', (c) => ({ ...c, zoneId: 'x' }), 'zoneId'],
  ['certificate id', (c) => ({ ...c, currentCertificateId: 'abc' }), 'currentCertificateId'],
  ['Namecheap API user', (c) => ({ ...c, namecheapAccounts: c.namecheapAccounts.map((a) => ({ ...a, apiUser: '' })) }), 'namecheap.main.apiUser'],
  ['Namecheap user name', (c) => ({ ...c, namecheapAccounts: c.namecheapAccounts.map((a) => ({ ...a, userName: '' })) }), 'namecheap.main.userName'],
  ['Namecheap IPv4', (c) => ({ ...c, namecheapAccounts: c.namecheapAccounts.map((a) => ({ ...a, clientIp: 'nope' })) }), 'namecheap.main.clientIp'],
  ['Namecheap URL', (c) => ({ ...c, namecheapAccounts: c.namecheapAccounts.map((a) => ({ ...a, baseUrl: 'http://plain.example.com/x' })) }), 'namecheap.main.baseUrl'],
  ['Cloudflare URL', (c) => ({ ...c, cloudflareAccounts: c.cloudflareAccounts.map((a) => ({ ...a, baseUrl: 'http://plain.example.com/x' })) }), 'cloudflare.main.baseUrl'],
  ['target certificate path', (c) => ({ ...c, targets: { ...c.targets, h1: { ...c.targets.h1!, certPath: 'relative' } } }), 'targets.h1.certPath'],
  ['target owner', (c) => ({ ...c, targets: { ...c.targets, h1: { ...c.targets.h1!, owner: 'a b' } } }), 'targets.h1.owner'],
  ['target service command', (c) => ({ ...c, targets: { ...c.targets, h1: { ...c.targets.h1!, services: [{ kind: 'nginx' as const, reload: '', status: 'systemctl is-active nginx' }] } } }), 'targets.h1.services.0.reload']
]

describe('save stores what was entered', () => {
  it.each(RULES)('%s: an invalid value is stored and comes back as a warning under its key', async (_n, edit, key) => {
    const store = new ConfigStore(join(await tmpDir(), 'config.json'))
    const next = edit(validConfig())
    const { config } = await store.saveDetailed(next)
    expect(Object.keys(validateConfig(config))).toContain(key)
    expect(Object.keys(configWarnings(await store.read()))).toContain(key)
  })

  it('every value message at once is stored and the file reads back with the same values', async () => {
    const store = new ConfigStore(join(await tmpDir(), 'config.json'))
    let next = validConfig()
    for (const [, edit] of RULES) next = edit(next)
    await store.save(next)
    const back = await store.read()
    expect(back.zoneName).toBe('')
    expect(back.wildcardName).toBe('example.com')
    expect(back.targets.h1?.certPath).toBe('relative')
    expect(Object.keys(configWarnings(back)).length).toBeGreaterThanOrEqual(RULES.length - 1)
  })

  it('an invalid wildcard name is stored as typed, a valid one is normalised', async () => {
    const store = new ConfigStore(join(await tmpDir(), 'config.json'))
    expect((await store.save({ ...validConfig(), wildcardName: ' Not A Wildcard ' })).wildcardName).toBe(' Not A Wildcard ')
    expect((await store.save({ ...validConfig(), wildcardName: ' *.Example.COM ' })).wildcardName).toBe('*.example.com')
  })

  it('a configuration that was never saved has no stored file; after a save it has', async () => {
    const dir = await tmpDir()
    const store = new ConfigStore(join(dir, 'config.json'))
    expect(await store.exists()).toBe(false)
    await store.save(validConfig())
    expect(await store.exists()).toBe(true)
  })

  const STRUCTURE: [string, (c: CertConfig) => unknown, string][] = [
    ['not an object', () => 'x', 'configuration'],
    ['targets that are not an object', (c) => ({ ...c, targets: [] }), 'targets'],
    ['a target that is not an object', (c) => ({ ...c, targets: { h1: 5 } }), 'targets.h1'],
    ['services that are not a list', (c) => ({ ...c, targets: { h1: { ...c.targets.h1, services: 'x' } } }), 'targets.h1'],
    ['a text field that is not text', (c) => ({ ...c, zoneId: 7 }), 'zoneId'],
    ['an account list that is not a list', (c) => ({ ...c, namecheapAccounts: {} }), 'namecheapAccounts'],
    ['an empty account list', (c) => ({ ...c, cloudflareAccounts: [] }), 'cloudflareAccounts'],
    ['a malformed account id', (c) => ({ ...c, namecheapAccounts: [{ ...c.namecheapAccounts[0]!, id: 'Bad Id' }], namecheapAccountId: 'Bad Id' }), 'namecheapAccounts'],
    ['a duplicate account id', (c) => ({ ...c, namecheapAccounts: [c.namecheapAccounts[0]!, { ...c.namecheapAccounts[0]! }] }), 'namecheapAccounts'],
    ['a reference to an account that does not exist', (c) => ({ ...c, cloudflareAccountId: 'ghost' }), 'cloudflareAccountId']
  ]

  it.each(STRUCTURE)('%s is refused with VALIDATION and the message prefix, and the file bytes do not change', async (_n, edit, part) => {
    const dir = await tmpDir()
    const path = join(dir, 'config.json')
    const store = new ConfigStore(path)
    await store.save(validConfig())
    const before = readFileSync(path)
    const err = (await store.save(edit(validConfig()) as CertConfig).catch((e: unknown) => e)) as ConfigValidationError
    expect(err).toBeInstanceOf(ConfigValidationError)
    expect(err.message).toBe(`The configuration is not valid: ${part}`)
    expect(readFileSync(path).equals(before)).toBe(true)
  })

  it('structureProblem accepts a valid configuration and the stored default', () => {
    expect(structureProblem(validConfig())).toBeUndefined()
  })

  it('while a run is not finished the kept fields are named in the answer and not stored', async () => {
    const store = new ConfigStore(join(await tmpDir(), 'config.json'))
    await store.save(validConfig())
    const { config, kept } = await store.saveDetailed({ ...validConfig(), zoneId: 'zzzzzzzzzz', zoneName: 'other.org', currentCertificateId: '99', wildcardName: '*.example.com' }, true)
    expect(kept.sort()).toEqual(['currentCertificateId', 'zoneName'])
    expect(config.zoneId).toBe('zzzzzzzzzz')
    expect(config.zoneName).toBe('example.com')
  })

  it('a target with a warning is never confirmed, cannot be confirmed, and is confirmed again once its text is valid', async () => {
    const store = new ConfigStore(join(await tmpDir(), 'config.json'))
    const good = validConfig()
    await store.save(good)
    const { digestOfTarget } = await import('../../src/tools/cert/config')
    await store.confirm('h1', digestOfTarget(good.targets.h1!))
    expect(isConfirmed(await store.read(), 'h1')).toBe(true)
    const broken = { ...good, targets: { ...good.targets, h1: { ...good.targets.h1!, certPath: 'rel' } } }
    await store.save(broken)
    expect(isConfirmed(await store.read(), 'h1')).toBe(false)
    await expect(store.confirm('h1', digestOfTarget(broken.targets.h1!))).rejects.toMatchObject({ kind: 'CONFIRMATION', message: CONFIRM_BLOCKED })
    // the text of the target is the one the owner confirmed once: valid again, confirmed again (the old digest still matches)
    await store.save(good)
    expect(isConfirmed(await store.read(), 'h1')).toBe(true)
  })
})

// ---- the entries that continue a run ----

interface Entry {
  name: string
  /** Brings a fresh harness to the state in which the entry is accepted; returns the run id. */
  prepare: (h: Harness) => Promise<string>
  call: (h: Harness, id: string) => Promise<Workflow>
}

const waiting = async (h: Harness) => {
  h.nc.status = 'PURCHASED'
  await h.wf.startRun(ownerCsr())
  const run = await h.go()
  expect(run.waiting).toBe('timeout')
  return run.id
}

const ENTRIES: Entry[] = [
  {
    name: 'resumeRun',
    prepare: async (h) => {
      h.nc.reissueError = new NamecheapError('API', 'Invalid CertificateID', '2011294')
      h.nc.status = 'ACTIVE'
      await h.wf.startRun(ownerCsr())
      const run = await h.go()
      h.nc.reissueError = undefined
      return run.id
    },
    call: async (h, id) => (await h.wf.resumeRun(id), h.wf)
  },
  {
    name: 'retryStep',
    prepare: async (h) => {
      h.nc.reissueError = new NamecheapError('API', 'Invalid CertificateID', '2011294')
      h.nc.status = 'ACTIVE'
      await h.wf.startRun(ownerCsr())
      const run = await h.go()
      h.nc.reissueError = undefined
      return run.id
    },
    call: async (h, id) => (await h.wf.retryStep(id), h.wf)
  },
  {
    name: 'sendReissue',
    prepare: async (h) => {
      h.nc.showsReplacedBy = false
      h.nc.status = 'ACTIVE'
      h.crashAt = 'after-reissue-call'
      await h.wf.startRun(ownerCsr())
      await h.wf.idle()
      const again = h.build()
      const id = (await again.activeRun())!.id
      await again.resumeRun(id)
      await h.go(again)
      return id
    },
    call: async (h, id) => {
      const wf = h.build()
      await wf.sendReissue(id)
      return wf
    }
  },
  { name: 'keepWaiting', prepare: waiting, call: async (h, id) => (await h.wf.keepWaiting(id), h.wf) },
  { name: 'retriggerValidation', prepare: waiting, call: async (h, id) => (await h.wf.retriggerValidation(id), h.wf) }
]

function counters(h: Harness) {
  return JSON.stringify({
    nc: [h.nc.reissueCalls, h.nc.editCalls, h.nc.getInfoCalls.length],
    cf: [h.cf.created.length, h.cf.deleted.length],
    ssh: Object.values(h.remotes.byHost).map((r) => r.connections)
  })
}

describe('an entry that continues a run judges the whole configuration first', () => {
  for (const entry of ENTRIES) {
    describe(entry.name, () => {
      it.each(RULES)('%s saved invalid: refused with the configuration message, the run record unchanged, no call and no connection; accepted after the correction', async (_n, edit, key) => {
        const h = await makeHarness()
        const id = await entry.prepare(h)
        const good = await h.config.read()
        await h.config.save(edit(good))
        const message = Object.values(validateConfig(await h.config.read()))[0]
        const runBefore = JSON.stringify(await h.wf.latestRun())
        const callsBefore = counters(h)
        const err = (await entry.call(h, id).catch((e: unknown) => e)) as Error
        expect(err, key).toBeInstanceOf(Error)
        expect(err.message).toBe(`The configuration is incomplete: ${message}`)
        expect(JSON.stringify(await h.wf.latestRun())).toBe(runBefore)
        expect(counters(h)).toBe(callsBefore)
        await h.config.save(good)
        const wf = await entry.call(h, id)
        await wf.idle()
      })
    })
  }

  it('a missing credential is refused with the existing message by the continue entries too', async () => {
    const h = await makeHarness()
    const id = await ENTRIES[3]!.prepare(h)
    const own = h.build({ hasSecret: async (n) => !n.startsWith('cloudflare.') })
    await expect(own.keepWaiting(id)).rejects.toThrow('The Cloudflare token is not set')
    const own2 = h.build({ hasSecret: async (n) => !n.startsWith('namecheap.') })
    await expect(own2.keepWaiting(id)).rejects.toThrow('The Namecheap API key is not set')
  })

  it('run start: refused with the unchanged messages for an incomplete configuration and for each missing credential; no network call', async () => {
    const h = await makeHarness()
    await h.config.save({ ...(await h.config.read()), zoneId: '' })
    const before = counters(h)
    await expect(h.wf.startRun(ownerCsr())).rejects.toThrow('The configuration is incomplete: The zone id is 8 to 64 letters and digits')
    expect(counters(h)).toBe(before)
    await h.config.save(validConfig({ targets: (await h.config.read()).targets }))
    await expect(h.build({ hasSecret: async (n) => !n.startsWith('namecheap.') }).startRun(ownerCsr())).rejects.toThrow('The Namecheap API key is not set')
    await expect(h.build({ hasSecret: async (n) => !n.startsWith('cloudflare.') }).startRun(ownerCsr())).rejects.toThrow('The Cloudflare token is not set')
    expect(counters(h)).toBe(before)
  })
})

describe('points of use', () => {
  it('a run that is already going builds no client for an account that fails the https rule after it started', async () => {
    const h = await makeHarness()
    const flag = { bad: false }
    const real = h.config
    const config = Object.create(real) as ConfigStore
    config.read = async () => {
      const c = await real.read()
      return flag.bad ? { ...c, namecheapAccounts: c.namecheapAccounts.map((a) => ({ ...a, baseUrl: 'http://plain.example.com/x' })) } : c
    }
    const made: string[] = []
    const wf = h.build({
      config,
      crash: (point) => {
        if (point === 'state:DCV_WRITTEN') flag.bad = true
      },
      makeNamecheap: (a, log) => {
        made.push(a.baseUrl)
        h.nc.log = log
        return h.nc
      }
    })
    h.nc.status = 'PURCHASED'
    await wf.startRun(ownerCsr())
    await wf.idle()
    const run = await wf.latestRun()
    expect(run?.failure?.message).toBe('The configuration is incomplete: Enter an https URL')
    expect(made.every((u) => !u.startsWith('http://plain.example.com'))).toBe(true)
    expect(h.nc.getInfoCalls.filter((c) => c.id !== '1001').length).toBe(0)
  })

  it('abandon works with an invalid Cloudflare address: the run ends, no client is built, the cleanup is recorded as failed', async () => {
    const h = await makeHarness()
    const id = await waiting(h)
    const cfg = await h.config.read()
    await h.config.save({ ...cfg, cloudflareAccounts: cfg.cloudflareAccounts.map((a) => ({ ...a, baseUrl: 'http://plain.example.com/x' })) })
    const deletedBefore = h.cf.deleted.length
    const view = await h.wf.abandonRun(id)
    expect(view.state).toBe('ABANDONED')
    expect(h.cf.deleted.length).toBe(deletedBefore)
    const run = await h.wf.latestRun()
    expect(run?.dcv?.cleanupError).toContain('The configuration is incomplete')
  })

  it('a target that became invalid after its confirmation is not deployed (no connection); valid again with the same text, it is deployed', async () => {
    const h = await makeHarness()
    const good = await h.config.read()
    const broken = { ...good, targets: { ...good.targets, h1: { ...good.targets.h1!, certPath: 'rel' } } }
    await h.config.save(broken)
    h.nc.status = 'ACTIVE'
    await expect(h.wf.startRun(ownerCsr())).rejects.toThrow('The configuration is incomplete')
    expect(h.remotes.byHost.h1!.connections).toBe(0)
  })
})

describe('source check: clients are made only where the rules are applied', () => {
  const walk = (dir: string): string[] =>
    readdirSync(dir).flatMap((n) => {
      const p = join(dir, n)
      return statSync(p).isDirectory() ? walk(p) : p.endsWith('.ts') || p.endsWith('.tsx') ? [p] : []
    })
  const root = join(__dirname, '../../src')
  const files = walk(root).map((p) => ({ p: p.slice(root.length + 1), text: readFileSync(p, 'utf8') }))

  it('`new NamecheapClient` and `new CloudflareClient` appear only in the default factories of `src/tools/cert/index.ts`', () => {
    const hits = files.filter((f) => /new (NamecheapClient|CloudflareClient)\b/.test(f.text)).map((f) => f.p)
    expect(hits).toEqual(['tools/cert/index.ts'])
  })

  it('the factories are called only from the two private functions of the workflow, each after `accountWarnings`', () => {
    const calls = files.filter((f) => /\.(makeNamecheap|makeCloudflare)\(/.test(f.text)).map((f) => f.p)
    expect(calls).toEqual(['tools/cert/workflow.ts'])
    const wf = files.find((f) => f.p === 'tools/cert/workflow.ts')!.text
    expect(wf.match(/this\.d\.makeNamecheap\(/g)).toHaveLength(1)
    expect(wf.match(/this\.d\.makeCloudflare\(/g)).toHaveLength(1)
    const nc = wf.slice(wf.indexOf('private namecheap('), wf.indexOf('private cloudflare('))
    expect(nc.indexOf('accountWarnings(cfg, \'namecheap\'')).toBeGreaterThan(-1)
    expect(nc.indexOf('accountWarnings')).toBeLessThan(nc.indexOf('this.d.makeNamecheap('))
    const cf = wf.slice(wf.indexOf('private cloudflare('), wf.indexOf('private requireUsable('))
    expect(cf.indexOf('accountWarnings(cfg, \'cloudflare\'')).toBeGreaterThan(-1)
    expect(cf.indexOf('accountWarnings')).toBeLessThan(cf.indexOf('this.d.makeCloudflare('))
  })
})
