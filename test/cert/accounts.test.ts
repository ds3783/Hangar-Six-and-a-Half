// Accounts of the certificate tool (tool-secrets): a run records its accounts when it starts and keeps using them.
import { join } from 'node:path'
import { readdir } from 'node:fs/promises'
import { beforeAll, describe, expect, it } from 'vitest'
import { createMemoryDataCipher } from '../../src/main/core/data-cipher'
import { JsonStore } from '../../src/main/core/json-store'
import { ACCOUNT_GONE, ConfigStore, cloudflareTokenName, credentialNames, emptyConfig, namecheapKeyName, removeAccountCredentials, validateConfig, type CertConfig } from '../../src/tools/cert/config'
import { makeHarness, sharedPki, type Harness, ownerCsr } from '../helpers/cert-harness'
import { validConfig } from '../helpers/cert-kit'

beforeAll(() => {
  sharedPki()
}, 120_000)

/** Writes the stored configuration without the rules of `ConfigStore.save` (what a hand edit or a later version could leave). */
async function forceConfig(h: Harness, next: CertConfig): Promise<void> {
  const store = new JsonStore<CertConfig>(join(h.dir, 'certificate-config.json'), 2, emptyConfig, {}, undefined, { cipher: createMemoryDataCipher(), label: 'Certificate configuration' })
  await store.forceWrite(next)
}

const second = (c: CertConfig): CertConfig => ({
  ...c,
  namecheapAccounts: [...c.namecheapAccounts, { ...c.namecheapAccounts[0]!, id: 'second', apiUser: 'other-user' }],
  cloudflareAccounts: [...c.cloudflareAccounts, { ...c.cloudflareAccounts[0]!, id: 'second' }]
})

async function startWaiting(h: Harness) {
  h.nc.status = 'PURCHASED'
  await h.wf.startRun(ownerCsr())
  return h.go()
}

describe('the accounts of a run', () => {
  it('are recorded at the start from the references of the configuration', async () => {
    const h = await makeHarness()
    const run = await startWaiting(h)
    expect(run.accounts).toEqual({ namecheap: 'main', cloudflare: 'main' })
  })

  it('the clients of a later step are built from the recorded accounts, not from the references of the moment', async () => {
    const h = await makeHarness()
    const used: string[] = []
    const wf = h.build({
      makeNamecheap: (a, log) => {
        used.push(`nc:${a.id}`)
        h.nc.log = log
        return h.nc
      },
      makeCloudflare: (a) => {
        used.push(`cf:${a.id}`)
        return h.cf
      }
    })
    h.nc.status = 'PURCHASED'
    await wf.startRun(ownerCsr())
    await wf.idle()
    const run = await wf.latestRun()
    expect(run?.accounts).toEqual({ namecheap: 'main', cloudflare: 'main' })
    // another account becomes the reference (the form cannot do it during a run; a forced write can)
    const cfg = second(await h.config.read())
    await forceConfig(h, { ...cfg, namecheapAccountId: 'second', cloudflareAccountId: 'second' })
    used.length = 0
    h.nc.status = (poll: number) => (poll < 1 ? 'PURCHASED' : 'ACTIVE')
    await wf.keepWaiting(run!.id)
    await wf.idle()
    expect(used.length).toBeGreaterThan(0)
    expect(used.every((u) => u.endsWith(':main'))).toBe(true)
  })

  it('a run file without the field resumes as the account main', async () => {
    const h = await makeHarness()
    const run = await startWaiting(h)
    const file = join(h.dir, 'reissue-runs', `${run.id}.json`)
    const store = new JsonStore<{ version: number; run: Record<string, unknown> }>(file, 1, () => ({ version: 1, run: {} }), {}, undefined, { cipher: createMemoryDataCipher(), label: 'Certificate run' })
    const stored = await store.read()
    delete stored.run.accounts
    await store.forceWrite(stored)
    const used: string[] = []
    const wf = h.build({
      makeNamecheap: (a, log) => {
        used.push(a.id)
        h.nc.log = log
        return h.nc
      }
    })
    h.nc.status = (poll: number) => (poll < 1 ? 'PURCHASED' : 'ACTIVE')
    await wf.keepWaiting(run.id)
    await wf.idle()
    expect(used.length).toBeGreaterThan(0)
    expect(new Set(used)).toEqual(new Set(['main']))
  })

  it('stops with "The account of this run no longer exists." when the account entry is gone, and changes nothing else', async () => {
    const h = await makeHarness()
    const run = await startWaiting(h)
    const cfg = second(await h.config.read())
    await forceConfig(h, { ...cfg, namecheapAccounts: cfg.namecheapAccounts.filter((a) => a.id !== 'main'), namecheapAccountId: 'second' })
    await h.wf.keepWaiting(run.id).catch(() => undefined)
    await h.wf.idle()
    const after = await h.wf.latestRun()
    const text = JSON.stringify({ failure: after?.failure, waiting: after?.waiting })
    expect(text).toContain(ACCOUNT_GONE)
    expect(after?.state).toBe(run.state)
  })
})

describe('a missing Cloudflare account', () => {
  it('stops the run with the same sentence and no other account is used in its place', async () => {
    const h = await makeHarness()
    const run = await startWaiting(h)
    const cfg = second(await h.config.read())
    await forceConfig(h, { ...cfg, cloudflareAccounts: cfg.cloudflareAccounts.filter((a) => a.id !== 'main'), cloudflareAccountId: 'second' })
    const used: string[] = []
    const wf = h.build({ makeCloudflare: (a) => (used.push(a.id), h.cf) })
    h.nc.status = 'ACTIVE'
    await wf.keepWaiting(run.id).catch((e: unknown) => expect((e as Error).message).toBe(ACCOUNT_GONE))
    await wf.idle()
    const after = await wf.latestRun()
    expect(JSON.stringify(wf.view(after!))).toContain(ACCOUNT_GONE)
    expect(used).toEqual([])
  })
})

describe('the configuration while a run is not finished', () => {
  it('keeps the references and the entries the run uses, whatever the form sends', async () => {
    const h = await makeHarness()
    const base = second(await h.config.read())
    await h.config.save(base)
    const sent: CertConfig = {
      ...base,
      namecheapAccounts: [{ ...base.namecheapAccounts[1]!, apiUser: 'changed' }],
      cloudflareAccounts: [base.cloudflareAccounts[1]!],
      namecheapAccountId: 'second',
      cloudflareAccountId: 'second'
    }
    const saved = await h.config.save(sent, true)
    expect(saved.namecheapAccountId).toBe('main')
    expect(saved.cloudflareAccountId).toBe('main')
    expect(saved.namecheapAccounts.map((a) => a.id).sort()).toEqual(['main', 'second'])
    expect(saved.cloudflareAccounts.map((a) => a.id).sort()).toEqual(['main', 'second'])
    expect(saved.namecheapAccounts.find((a) => a.id === 'second')?.apiUser).toBe('changed')
  })

  it('is refused as a plain store when a reference points at a missing account', async () => {
    const h = await makeHarness()
    const bad = { ...validConfig(), namecheapAccountId: 'ghost' }
    await expect(new ConfigStore(join(h.dir, 'other.json')).save(bad)).rejects.toThrow()
    expect((await readdir(h.dir)).includes('other.json')).toBe(false)
  })
})

describe('account validation and credential removal', () => {
  it('reports an empty list, a duplicate or malformed id and a reference to a missing account', () => {
    const base = validConfig()
    expect(validateConfig({ ...base, namecheapAccounts: [] })).toMatchObject({ namecheapAccounts: 'At least one account is required' })
    const a = base.namecheapAccounts[0]!
    expect(validateConfig({ ...base, namecheapAccounts: [a, { ...a }] })).toMatchObject({ namecheapAccounts: 'Account ids must be unique' })
    for (const id of ['', 'Main', 'a b', 'a.b', 'x'.repeat(37)]) {
      expect(validateConfig({ ...base, namecheapAccounts: [{ ...a, id }], namecheapAccountId: id }), id).toHaveProperty('namecheapAccounts')
    }
    expect(validateConfig({ ...base, cloudflareAccountId: 'ghost' })).toMatchObject({ cloudflareAccountId: 'The account in use does not exist' })
  })

  it('names the fields of a second account by its id', () => {
    const base = second(validConfig())
    const bad = { ...base, namecheapAccounts: base.namecheapAccounts.map((x) => (x.id === 'second' ? { ...x, clientIp: 'nope', apiUser: '' } : x)) }
    const errors = validateConfig(bad)
    expect(errors['namecheap.second.clientIp']).toBeTruthy()
    expect(errors['namecheap.second.apiUser']).toBe('Required')
    expect(Object.keys(errors).some((k) => k.startsWith('namecheap.main.'))).toBe(false)
  })

  it('the credential names of an account are derived from its id, and removing one account never touches another', async () => {
    expect(namecheapKeyName('main')).toBe('namecheap.main.apiKey')
    expect(cloudflareTokenName('second')).toBe('cloudflare.second.token')
    expect(credentialNames('namecheap', 'main')).toEqual(['namecheap.main.apiKey'])
    const deleted: string[] = []
    await removeAccountCredentials({ deleteByPrefix: async (p) => void deleted.push(p) }, 'namecheap', 'main')
    expect(deleted).toEqual(['namecheap.main.'])
  })
})
