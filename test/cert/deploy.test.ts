// Deploying the newest stored certificate as its own action (change `local-cert-deploy`).
import { X509Certificate } from 'node:crypto'
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import { AuthService } from '../../src/main/core/auth'
import { createMemoryDataCipher } from '../../src/main/core/data-cipher'
import { JsonStore } from '../../src/main/core/json-store'
import { Redactor } from '../../src/main/core/redactor'
import { SecretsService } from '../../src/main/core/secrets'
import { digestOfTarget } from '../../src/tools/cert/config'
import { versionKeyName } from '../../src/tools/cert/paths'
import { checkExpiry } from '../../src/tools/cert/reminder'
import { DEPLOY_RUNNING, NO_TARGET, type CertificateView, type Workflow } from '../../src/tools/cert/workflow'
import { makeHarness,sharedPki, type Harness, ownerCsr } from '../helpers/cert-harness'
import { readAllLogs } from '../helpers/data'
import { FakeCryptoBackend } from '../helpers/fake-crypto'

beforeAll(() => {
  sharedPki()
}, 120_000)

async function reissue(h: Harness, wf: Workflow = h.wf): Promise<CertificateView> {
  h.nc.status = 'ACTIVE'
  h.nc.accepted = false
  await wf.startRun(ownerCsr())
  await wf.idle()
  return (await wf.certificate())!
}

async function deploy(wf: Workflow): Promise<CertificateView> {
  const cert = (await wf.certificate())!
  await wf.deploy(cert.version, cert.targets)
  await wf.idle()
  return (await wf.certificate())!
}

const connections = (h: Harness) => Object.values(h.remotes.byHost).reduce((n, r) => n + r.connections, 0)
const apiCalls = (h: Harness) => h.events.filter((e) => e === 'namecheap' || e === 'cloudflare').length

describe('the stored certificate', () => {
  it('nothing is stored: no certificate; after a reissue its id and dates; a second reissue shows only the newer one', async () => {
    const h = await makeHarness()
    expect(await h.wf.certificate()).toBeUndefined()
    const first = await reissue(h)
    expect(first).toMatchObject({ certificateId: '2002', hosts: {}, executing: false, current: false })
    expect(first.notAfter).toMatch(/^\d{4}-/)
    h.clock.t += 60_000
    const second = await reissue(h)
    expect(second.version > first.version).toBe(true)
    expect(JSON.stringify(second)).not.toMatch(/PRIVATE KEY/)
  })

  it('a file that is not a certificate file is ignored; a damaged newest file is an error, nothing older is offered and it is not overwritten', async () => {
    const h = await makeHarness()
    const { version } = await reissue(h)
    const dir = join(h.dir, 'certificates')
    await writeFile(join(dir, '29990101T000000Z.txt'), 'not ours')
    expect((await h.wf.certificate())?.version).toBe(version)
    await writeFile(join(dir, '29990101T000000Z.cert.enc'), 'damaged')
    await expect(h.wf.certificate()).rejects.toThrow(/cannot be read|not valid/)
    expect(await readFile(join(dir, '29990101T000000Z.cert.enc'), 'utf8')).toBe('damaged')
    expect((await h.config.read()).wildcardName).toBe('*.example.com')
  })
})

describe('Deploy', () => {
  it('asks Namecheap and Cloudflare nothing and needs no credential', async () => {
    const h = await makeHarness()
    await reissue(h)
    const before = apiCalls(h)
    const wf = h.build({
      hasSecret: async () => false,
      makeNamecheap: () => {
        throw new Error('no client')
      },
      makeCloudflare: () => {
        throw new Error('no client')
      }
    })
    const cert = await deploy(wf)
    expect(cert.current).toBe(true)
    expect(apiCalls(h)).toBe(before)
  })

  it('validates only the wildcard name and the targets', async () => {
    const h = await makeHarness()
    await reissue(h)
    await h.config.save({ ...(await h.config.read()), zoneId: '' })
    expect((await deploy(h.wf)).current).toBe(true)
    const good = await h.config.read()
    await h.config.save({ ...good, targets: { ...good.targets, h1: { ...good.targets.h1!, certPath: 'rel' } } })
    const before = connections(h)
    await expect(h.wf.deploy((await h.wf.certificate())!.version, ['h1', 'h2'])).rejects.toThrow('The configuration is incomplete')
    expect(connections(h)).toBe(before)
    expect((await h.wf.certificate())!.hosts.h1?.status).toBe('ok') // a refused Deploy keeps the results
    expect(h.holds.active).toBe(0)
  })

  it('with no target says to add one and changes neither the results nor the current version; a missing host is refused', async () => {
    const h = await makeHarness()
    const { version } = await reissue(h)
    await expect(h.build({ listHostIds: async () => ['h1'] }).deploy(version, ['h1', 'h2'])).rejects.toThrow(/inventory/)
    await h.config.update((c) => {
      c.targets = {}
    })
    await expect(h.wf.deploy(version, ['h1', 'h2'])).rejects.toThrow(NO_TARGET)
    expect(await h.store.currentMeta()).toBeUndefined()
    expect(connections(h)).toBe(0)
    expect(h.holds.active).toBe(0)
  })

  it('refuses a version that is no longer the newest, for Deploy and for a retry; the old results are not shown', async () => {
    const h = await makeHarness()
    h.remotes.byHost.h1!.failIf = (c) => (c === 'nginx -t' ? 1 : undefined)
    const first = await reissue(h)
    await deploy(h.wf)
    h.clock.t += 60_000
    const second = await reissue(h)
    expect(second.hosts).toEqual({})
    await expect(h.wf.deploy(first.version, ['h1', 'h2'])).rejects.toMatchObject({ kind: 'STALE_CERTIFICATE' })
    await expect(h.wf.retryHost(first.version, 'h1')).rejects.toMatchObject({ kind: 'STALE_CERTIFICATE' })
    expect(await h.wf.protectedHostIds()).toEqual([]) // the newer certificate releases the failed target
  })

  it('a second call is refused while one executes; hosts are protected and the session is held until it stops', async () => {
    const h = await makeHarness()
    const { version } = await reissue(h)
    let open!: () => void
    const gate = new Promise<void>((r) => (open = r))
    const wf = h.build({
      hostInfo: async () => {
        await gate
        return { viaJump: false, useSudo: false }
      }
    })
    const started = await wf.deploy(version, ['h1', 'h2'])
    expect(started.executing).toBe(true)
    await expect(wf.deploy(version, ['h1', 'h2'])).rejects.toThrow(DEPLOY_RUNNING)
    await expect(wf.retryHost(version, 'h1')).rejects.toThrow(DEPLOY_RUNNING)
    expect((await wf.protectedHostIds()).sort()).toEqual(['h1', 'h2'])
    expect(h.holds.active).toBe(1)
    open()
    await wf.idle()
    expect(h.holds.active).toBe(0)
    expect(await wf.protectedHostIds()).toEqual([])
  })

  it('does not block a reissue, and abandoning the reissue does not wait for the deployment', async () => {
    const h = await makeHarness()
    const { version } = await reissue(h)
    let open!: () => void
    const gate = new Promise<void>((r) => (open = r))
    const wf = h.build({
      hostInfo: async () => {
        await gate
        return { viaJump: false, useSudo: false }
      }
    })
    await wf.deploy(version, ['h1', 'h2'])
    h.nc.status = 'PURCHASED'
    h.nc.accepted = false
    const run = await wf.startRun(ownerCsr())
    const abandoned = await wf.abandonRun(run.id)
    expect(abandoned.state).toBe('ABANDONED')
    expect((await wf.certificate())!.executing).toBe(true)
    open()
    await wf.idle()
  })

  it('nothing continues after a restart; the next Deploy processes every target', async () => {
    const h = await makeHarness()
    await reissue(h)
    h.crashAt = 'deploy:h2'
    await h.wf.deploy((await h.wf.certificate())!.version, ['h1', 'h2'])
    await h.wf.idle()
    const before = connections(h)
    const again = h.build()
    const cert = (await again.certificate())!
    expect(cert.executing).toBe(false)
    expect(Object.keys(cert.hosts)).toEqual(['h1'])
    expect(connections(h)).toBe(before)
    expect((await deploy(again)).current).toBe(true)
  })

  it('removing the failed target and pressing Deploy again makes the version current', async () => {
    const h = await makeHarness()
    h.remotes.byHost.h2!.failIf = () => 1
    await reissue(h)
    expect((await deploy(h.wf)).current).toBe(false)
    expect((await h.wf.protectedHostIds()).sort()).toEqual(['h1', 'h2'])
    await h.config.update((c) => {
      delete c.targets.h2
    })
    expect(await h.wf.protectedHostIds()).toEqual([])
    expect((await deploy(h.wf)).current).toBe(true)
  })

  it('a result that cannot be written is reported and stops the deployment', async () => {
    const h = await makeHarness()
    await reissue(h)
    const real = h.store.updateHosts.bind(h.store)
    h.store.updateHosts = async () => {
      throw new Error('disk full')
    }
    const cert = await deploy(h.wf)
    h.store.updateHosts = real
    expect(cert.error).toBe('The deployment stopped: disk full')
    expect(cert.current).toBe(false)
    expect(h.remotes.byHost.h2!.connections).toBe(0)
    expect(h.holds.active).toBe(0)
  })
})

describe('a Deploy accepted while the previous one is finishing', () => {
  it('stays registered: a third one is refused and the targets cannot be removed', async () => {
    const h = await makeHarness()
    const { version } = await reissue(h)
    let openRead!: () => void
    const readGate = new Promise<void>((r) => (openRead = r))
    let openHost!: () => void
    let hostGate = Promise.resolve()
    const wf = h.build({
      emitDeploy: () => {},
      hostInfo: async () => {
        await hostGate
        return { viaJump: false, useSudo: false }
      }
    })
    const realCurrent = h.store.currentVersion.bind(h.store)
    let started = false
    let gated = false
    h.store.currentVersion = async (domain: string) => {
      // the first read after the hold is released belongs to the last progress event of the first deployment
      if (started && !gated && h.holds.active === 0) {
        gated = true
        await readGate
      }
      return realCurrent(domain)
    }
    await wf.deploy(version, ['h1', 'h2'])
    started = true
    await expect.poll(() => gated).toBe(true)
    hostGate = new Promise<void>((r) => (openHost = r))
    await wf.deploy(version, ['h1', 'h2'])
    openRead()
    await new Promise((r) => setTimeout(r, 100))
    expect((await wf.certificate())!.executing).toBe(true)
    expect((await wf.protectedHostIds()).sort()).toEqual(['h1', 'h2'])
    await expect(wf.deploy(version, ['h1', 'h2'])).rejects.toThrow(DEPLOY_RUNNING)
    openHost()
    await wf.idle()
    expect((await wf.certificate())!.executing).toBe(false)
    expect(h.holds.active).toBe(0)
  })
})

describe('deployment: concurrency, lock, pruning', () => {
  const gate = () => {
    let open!: () => void
    const wait = new Promise<void>((r) => (open = r))
    return { wait, open }
  }
  const failNginx = (h: Harness) => (h.remotes.byHost.h1!.failIf = (c) => (c === 'nginx -t' ? 1 : undefined))
  const uploads = (h: Harness, id: string) => h.remotes.byHost[id]!.log.filter((l) => l.startsWith('upload')).length

  it('two Deploy calls in the same tick: one is accepted, one refused, each host is written once', async () => {
    const h = await makeHarness()
    const { version } = await reissue(h)
    const results = await Promise.allSettled([h.wf.deploy(version, ['h1', 'h2']), h.wf.deploy(version, ['h1', 'h2'])])
    expect(results.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected'])
    await h.wf.idle()
    expect([uploads(h, 'h1'), uploads(h, 'h2')]).toEqual([1, 1])
    expect(h.holds.active).toBe(0)
  })

  it('hosts are processed one after the other, and a failed host is logged with its id and service', async () => {
    const h = await makeHarness()
    await reissue(h)
    failNginx(h)
    const trace: string[] = []
    let inflight = 0
    let most = 0
    const tracked = async <T>(host: string, fn: () => Promise<T>) => {
      most = Math.max(most, ++inflight)
      trace.push(host)
      await new Promise((r) => setImmediate(r))
      try {
        return await fn()
      } finally {
        inflight--
      }
    }
    const exec = h.remotes.exec.bind(h.remotes)
    const upload = h.remotes.upload.bind(h.remotes)
    h.remotes.exec = (id, c) => tracked(id, () => exec(id, c))
    h.remotes.upload = (id, d, p, m) => tracked(id, () => upload(id, d, p, m))
    await deploy(h.wf)
    expect(trace.filter((x, i) => x !== trace[i - 1])).toEqual(['h1', 'h2'])
    expect(most).toBe(1)
    expect(readAllLogs(h.logsDir)).toMatch(/host h1: failed \(.*nginx/)
  })

  it('the results of the previous deployment are gone as soon as the next one starts', async () => {
    const h = await makeHarness()
    await reissue(h)
    failNginx(h)
    await deploy(h.wf)
    const g = gate()
    const wf = h.build({ hostInfo: async () => (await g.wait, { viaJump: false, useSudo: false }) })
    const started = await wf.deploy((await wf.certificate())!.version, ['h1', 'h2'])
    expect(started.hosts).toEqual({})
    g.open()
    await wf.idle()
  })

  it('a certificate stored while a deployment executes: the deployment keeps its own, and its results are not shown under the newer one', async () => {
    const h = await makeHarness()
    const first = await reissue(h)
    const firstLeaf = new X509Certificate(h.nc.certificatePem).fingerprint256
    const g = gate()
    let hosts = 0
    const wf = h.build({
      hostInfo: async () => {
        if (++hosts === 2) await g.wait
        return { viaJump: false, useSudo: false }
      }
    })
    await wf.deploy(first.version, ['h1', 'h2'])
    await expect.poll(() => hosts).toBe(2)
    h.clock.t += 60_000
    h.nc.accepted = false
    const p = sharedPki()
    h.nc.certificatePem = p.ca.issueLeaf({ key: p.key }).pem
    await wf.startRun(ownerCsr())
    await expect.poll(async () => (await wf.latestRun())?.state).toBe('DONE')
    expect(await wf.certificate()).toMatchObject({ executing: true, hosts: {}, current: false })
    g.open()
    await wf.idle()
    expect(new X509Certificate(h.remotes.byHost.h2!.files.get('/srv/tls/chain.pem')!.data).fingerprint256).toBe(firstLeaf)
    expect(await wf.certificate()).toMatchObject({ hosts: {}, current: false })
    // the deployed version is removed once its deployment has ended
    expect(await h.store.versions('example.com')).toEqual([(await wf.certificate())!.version])
    expect(h.holds.active).toBe(0)
  })

  it('a lock during a deployment keeps the key until it ends, also with a failed host, then wipes it', async () => {
    const h = await makeHarness()
    const { version } = await reissue(h)
    failNginx(h)
    const redactor = new Redactor()
    const secrets = new SecretsService(join(h.dir, 'secrets.json'), new FakeCryptoBackend(), redactor)
    const auth = new AuthService({ path: join(h.dir, 'auth.json'), secrets, redactor, kdf: { N: 16, r: 1, p: 1 } })
    secrets.setCipher(auth.cipher)
    await auth.init()
    await auth.setup(['lock', 'test', 'pw'].join('-'))
    const g = gate()
    const wf = h.build({ session: auth, hostInfo: async () => (await g.wait, { viaJump: false, useSudo: false }) })
    await wf.deploy(version, ['h1', 'h2'])
    auth.lock()
    expect(auth.keyLoaded).toBe(true)
    g.open()
    await wf.idle()
    await expect.poll(() => auth.keyLoaded).toBe(false)
    const after = (await wf.certificate())!
    expect([after.hosts.h1?.status, after.hosts.h2?.status]).toEqual(['failed', 'ok'])
  })

  it('an expired stored certificate can still be deployed', async () => {
    const h = await makeHarness()
    const cert = await reissue(h)
    h.clock.t += 200 * 86_400_000
    expect(Date.parse(cert.notAfter)).toBeLessThan(h.clock.t)
    expect((await deploy(h.wf)).current).toBe(true)
  })

  it('invalid account values and certificate id do not block Deploy; an invalid wildcard name does, before any host', async () => {
    const h = await makeHarness()
    const { version } = await reissue(h)
    const good = await h.config.read()
    await h.config.save({
      ...good,
      currentCertificateId: 'abc',
      namecheapAccounts: [{ ...good.namecheapAccounts[0]!, baseUrl: 'ftp://x', apiUser: '', clientIp: 'nope' }],
      cloudflareAccounts: [{ id: 'main', baseUrl: 'not a url' }]
    })
    expect((await deploy(h.wf)).current).toBe(true)
    await h.config.save({ ...good, wildcardName: 'www.example.com' })
    const before = connections(h)
    await expect(h.wf.deploy(version, ['h1', 'h2'])).rejects.toThrow('The configuration is incomplete')
    expect(connections(h)).toBe(before)
  })

  it('current moves and the reminder follows only when every target is verified', async () => {
    const h = await makeHarness()
    let done = 0
    const wf = h.build({ onDone: () => void done++ })
    const remind = () => checkExpiry({ store: h.store, dataRoot: h.dir, now: () => new Date(Date.now() + 75 * 86_400_000), notify: () => {}, setTray: () => {} })
    for (let i = 0; i < 2; i++) {
      await reissue(h, wf)
      await deploy(wf)
      h.clock.t += 60_000
    }
    await reissue(h, wf)
    const current = await h.store.currentVersion('example.com')
    failNginx(h)
    const partial = await deploy(wf)
    expect(partial.current).toBe(false)
    expect(done).toBe(2)
    expect(await h.store.currentVersion('example.com')).toBe(current)
    expect(await h.store.versions('example.com')).toEqual([partial.version])
    h.remotes.byHost.h1!.failIf = undefined
    await wf.retryHost(partial.version, 'h1')
    await wf.idle()
    expect(done).toBe(3)
    expect(await h.store.currentVersion('example.com')).toBe(partial.version)
    expect(await h.store.versions('example.com')).toEqual([partial.version])
    expect(await remind()).toBe('notified')
  })

  it('the reminder sees no certificate after a reissue or a partial first deployment', async () => {
    const h = await makeHarness()
    const remind = () => checkExpiry({ store: h.store, dataRoot: h.dir, now: () => new Date(Date.now() + 75 * 86_400_000), notify: () => {}, setTray: () => {} })
    await reissue(h)
    expect(await remind()).toBe('none')
    failNginx(h)
    await deploy(h.wf)
    expect(await remind()).toBe('none')
  })
})

describe('only the newest certificate of a domain is kept', () => {
  const notices = (h: Harness) => {
    const bodies: string[] = []
    const remind = () => checkExpiry({ store: h.store, dataRoot: h.dir, now: () => new Date(Date.now() + 75 * 86_400_000), notify: (_t, body) => void bodies.push(body), setTray: () => {} })
    return { bodies, remind }
  }
  const again = async (h: Harness, wf: Workflow = h.wf) => {
    h.clock.t += 60_000
    return reissue(h, wf)
  }

  it('a second reissue without a deployment leaves one; a reissue that fails before storage removes nothing', async () => {
    const h = await makeHarness()
    await reissue(h)
    const second = await again(h)
    expect(await h.store.versions('example.com')).toEqual([second.version])
    h.nc.certificatePem = 'not a certificate'
    await again(h)
    expect((await h.wf.latestRun())?.failure).toBeDefined()
    expect(await h.store.versions('example.com')).toEqual([second.version])
  })

  it('abandoning a run while its download is in progress returns', async () => {
    const h = await makeHarness()
    await reissue(h)
    h.clock.t += 60_000
    let release!: () => void
    const held = new Promise<void>((r) => (release = r))
    let downloading = false
    const real = h.nc.getInfo.bind(h.nc)
    h.nc.getInfo = async (id, withCertificate) => {
      if (withCertificate) {
        downloading = true
        await held
      }
      return real(id, withCertificate)
    }
    h.nc.accepted = false
    const run = await h.wf.startRun(ownerCsr())
    await expect.poll(() => downloading).toBe(true)
    const abandoned = h.wf.abandonRun(run.id).catch((e: unknown) => e)
    await new Promise((r) => setTimeout(r, 50))
    release()
    await abandoned
    await h.wf.idle()
    expect(await h.store.versions('example.com')).toHaveLength(1)
    expect(h.holds.active).toBe(0)
  }, 10_000)

  it('the reminder keeps the old expiry date and asks to deploy, after a reissue and after a partial deployment', async () => {
    const h = await makeHarness()
    const first = await reissue(h)
    await deploy(h.wf)
    const { bodies, remind } = notices(h)
    await again(h)
    expect(await remind()).toBe('notified')
    expect(bodies[0]).toContain(`valid until ${first.notAfter.slice(0, 10)}. Deploy the stored certificate`)
    h.remotes.byHost.h1!.failIf = (c) => (c === 'nginx -t' ? 1 : undefined)
    await deploy(h.wf)
    await rm(join(h.dir, 'certificate-reminder.json'), { force: true })
    expect(await remind()).toBe('notified')
    expect(bodies[1]).toContain('Deploy the stored certificate')
  })

  it('a removal that fails leaves the run downloaded and is logged; other domains stay', async () => {
    const h = await makeHarness()
    const first = await reissue(h)
    const kept = await h.store.saveVersion('example.org', '9', { certificatePem: 'P', fullchainPem: 'C', notBefore: 'x', notAfter: 'x', fingerprintSha256: 'x', names: [], warnings: [] } as never)
    await mkdir(join(h.dir, 'old-private-keys', versionKeyName(first.version), 'x'), { recursive: true })
    const second = await again(h)
    expect((await h.wf.latestRun())?.state).toBe('DONE')
    expect(second.version).not.toBe(first.version)
    expect(await h.store.versions('example.com')).toEqual([first.version, second.version])
    expect(await h.store.versions('example.org')).toEqual([kept.version])
    expect(await readAllLogs(h.logsDir)).toContain(`an older certificate was not removed: version ${first.version}`)
  })

  it('the view carries the domain names and the issue date written in the certificate', async () => {
    const h = await makeHarness()
    h.clock.t += 3 * 86_400_000
    const view = await reissue(h)
    const leaf = new X509Certificate(h.nc.certificatePem)
    expect(view.notBefore.slice(0, 10)).toBe(new Date(leaf.validFrom).toISOString().slice(0, 10))
    expect(view.notBefore.slice(0, 10)).not.toBe(view.issuedAt.slice(0, 10))
    expect(view.names.length).toBeGreaterThan(0)
    expect(leaf.subjectAltName).toContain(view.names[0]!)
  })
})

describe('runs written by the previous version', () => {
  for (const state of ['DEPLOYING', 'DCV_CLEANED'] as const) {
    it(`a run stored in ${state} counts as a finished reissue: nothing is written, no host is contacted, the certificate can be deployed`, async () => {
      const h = await makeHarness()
      await reissue(h)
      const id = (await h.wf.latestRun())!.id
      const file = join(h.dir, 'reissue-runs', `${id}.json`)
      const store = new JsonStore<{ version: number; run: Record<string, unknown> }>(file, 1, () => ({ version: 1, run: {} }), {}, undefined, { cipher: createMemoryDataCipher(), label: 'Certificate run' })
      const stored = await store.read()
      await store.write({ version: 1, run: { ...stored.run, state, failure: { step: 'deploy', message: '1 host(s) not deployed.' } } })
      const bytes = await readFile(file)
      const wf = h.build()
      expect(await wf.activeRun()).toBeUndefined()
      expect(wf.view((await wf.latestRun())!)).toMatchObject({ state: 'DONE' })
      expect((await wf.latestRun())!.failure).toBeUndefined()
      expect((await readFile(file)).equals(bytes)).toBe(true)
      expect(connections(h)).toBe(0)
      expect((await wf.certificate())!.certificateId).toBe('2002')
      await rm(file)
    })
  }
})

describe('a host with "use sudo"', () => {
  it('needs a confirmation of the text that says so; only that host is deployed as root', async () => {
    const h = await makeHarness()
    await reissue(h)
    const wf = h.build({ hostInfo: async (id) => ({ viaJump: false, useSudo: id === 'h1' }) })
    const first = await deploy(wf)
    expect(first.hosts.h1).toMatchObject({ status: 'failed', error: expect.stringContaining('not confirmed') })
    expect(first.hosts.h2?.status).toBe('ok')
    expect(h.remotes.byHost.h1!.connections).toBe(0)

    const t = (await h.config.read()).targets.h1!
    await h.config.confirm('h1', digestOfTarget(t, true), true)
    expect((await deploy(wf)).hosts.h1?.status).toBe('ok')
    expect(h.remotes.byHost.h1!.rootLog).toEqual(h.remotes.byHost.h1!.log)
    expect(h.remotes.byHost.h2!.rootLog).toEqual([])
  })
})

describe('a leftover target of a removed host', () => {
  it('is left out of the view and does not stop or block the deployment', async () => {
    const h = await makeHarness()
    await reissue(h)
    // the removal whose clean-up failed: h2 is still configured but is not a host any more
    const wf = h.build({ knownHostIds: async () => ['h1'], listHostIds: async () => ['h1'] })
    await h.config.update((c) => {
      c.targets.h2!.certPath = 'relative'
    })
    const view = await deploy(wf)
    expect(view.targets).toEqual(['h1'])
    expect(Object.keys(view.hosts)).toEqual(['h1'])
    expect(view.current).toBe(true)
  })

  it('is shown by id when the host list cannot be read', async () => {
    const h = await makeHarness()
    await reissue(h)
    expect((await h.build({ knownHostIds: async () => undefined }).certificate())!.targets).toEqual(['h1', 'h2'])
  })
})
