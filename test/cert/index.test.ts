import { readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { IpcFailure } from '../../src/main/dispatcher'
import type { ToolContext } from '../../src/main/tools'
import { buildCert, certTool } from '../../src/tools/cert'
import { digestOfTarget } from '../../src/tools/cert/config'
import { makeCipher, validConfig } from '../helpers/cert-kit'
import { makeHarness, ownerCsr } from '../helpers/cert-harness'
import { readDataText, testData } from '../helpers/data'
import { tmpDir } from '../helpers/tmp'

type Handler = (p: unknown) => Promise<unknown>

async function fakeContext(over: Partial<{ secretGet: () => never }> = {}) {
  const handlers = new Map<string, Handler>()
  const guards: ((id: string) => unknown)[] = []
  const events: unknown[] = []
  const notify = vi.fn()
  const setTrayState = vi.fn()
  const secretCalls: string[] = []
  const ctx = {
    ...(await (async () => {
      const dir = await tmpDir()
      return { dataDir: join(dir, 'cert'), dataRoot: dir }
    })()),
    cipher: makeCipher(),
    data: testData,
    ipc: { handle: (a: string, h: Handler) => void handlers.set(a, h), emit: (a: string, p: unknown) => void events.push([a, p]) },
    hosts: { addRemovalListener: () => {}, knownIds: async () => undefined, addRemovalGuard: (g: (id: string) => unknown) => void guards.push(g), list: async () => [{ id: 'h1' }, { id: 'h2' }], get: async () => ({ id: 'h1' }) },
    secrets: {
      describe: async (name: string) => {
        secretCalls.push(`describe ${name}`)
        return { isSet: true, last4: 'wxyz' }
      },
      // the old names of the first versions are not stored: nothing is left to convert
      has: async (name: string) => name !== 'namecheapApiKey' && name !== 'cloudflareToken',
      get: async (name: string) => {
        secretCalls.push(`get ${name}`)
        if (over.secretGet) over.secretGet()
        return 'secret-value-123'
      }
    },
    notify: { notify, setTrayState },
    logs: { startOperation: async () => ({ log: async () => {}, finish: async () => {} }) },
    // status 1 for the private key check of a deployment: the file holds no key
    ssh: { exec: async (_hostId: string, command: string) => ({ code: command.startsWith('test ! -e ') ? 1 : 0, stdout: '', stderr: '' }), upload: async () => {} },
    session: { hold: () => () => {} }
  } as unknown as ToolContext
  return { ctx, handlers, guards, events, notify, setTrayState, secretCalls }
}

describe('cert tool wiring', () => {
  it('C5: saving the form during a run does not change the ids and names; C10: the Namecheap client log is wired', async () => {
    const h = await makeHarness()
    const own = await fakeContext()
    certTool.register(own.ctx)
    await certTool.upgradeNeeded!(own.ctx)
    const parts = buildCert(own.ctx, { makeNamecheap: () => h.nc, makeCloudflare: () => h.cf, sleep: async () => {} })
    await parts.config.save(validConfig())
    h.nc.status = 'PURCHASED'
    await parts.workflow.startRun(ownerCsr())
    await parts.workflow.idle()
    const edited = validConfig({ currentCertificateId: '4242', zoneId: 'zone99999999' })
    await own.handlers.get('setConfig')!({ config: edited })
    const stored = await parts.config.read()
    expect(stored.currentCertificateId).toBe('1001')
    expect(stored.zoneId).toBe('zone99999999')
  })

  it('setConfig asks for every credential change before it waits for one, so a later request cannot get between them', async () => {
    const own = await fakeContext()
    const asked: string[] = []
    let release!: () => void
    const keyStore = new Promise<void>((r) => (release = r))
    Object.assign(own.ctx.secrets, {
      write: async (name: string) => {
        asked.push(name)
        await keyStore
        return { isSet: true }
      }
    })
    certTool.register(own.ctx)
    await certTool.upgradeNeeded!(own.ctx)
    const reply = own.handlers.get('setConfig')!({
      config: validConfig(),
      credentials: { namecheap: { accountId: 'main', action: 'set', value: 'first-key-123456' }, cloudflare: { accountId: 'main', action: 'set', value: 'first-token-123456' } }
    })
    await expect.poll(() => asked).toEqual(['namecheap.main.apiKey', 'cloudflare.main.token'])
    release()
    await expect(reply).resolves.toMatchObject({ result: { credentials: { namecheap: { outcome: 'stored' }, cloudflare: { outcome: 'stored' } } } })
  })

  it('R2: setConfig with a stale certificate id answers STALE_CONFIG', async () => {
    const own = await fakeContext()
    certTool.register(own.ctx)
    await certTool.upgradeNeeded!(own.ctx)
    const { config } = buildCert(own.ctx)
    await config.save(validConfig())
    const err = (await own.handlers.get('setConfig')!({ config: validConfig(), loadedCertificateId: '9999' }).catch((e: unknown) => e)) as IpcFailure
    expect(err).toBeInstanceOf(IpcFailure)
    expect(err.code).toBe('STALE_CONFIG')
  })

  it('ruling 3: a stored secret that Namecheap echoes URL-encoded is redacted in the stored run', async () => {
    const own = await fakeContext()
    const secret = ['key+with', '/special=', 'chars123'].join('')
    ;(own.ctx.secrets as unknown as { get: () => Promise<string> }).get = async () => secret
    const xml = `<?xml version="1.0"?><ApiResponse Status="ERROR" xmlns="http://api.namecheap.com/xml.response"><Errors><Error Number="1011102">Invalid ApiKey ${encodeURIComponent(secret)} and ${secret}</Error></Errors><CommandResponse Type="x"/></ApiResponse>`
    const h = await makeHarness()
    const parts = buildCert(own.ctx, { makeCloudflare: () => h.cf, sleep: async () => {}, fetch: (async () => new Response(xml, { status: 200 })) as typeof fetch })
    await parts.config.save(validConfig())
    await parts.workflow.startRun(ownerCsr())
    await parts.workflow.idle()
    const run = await parts.workflow.latestRun()
    expect(run?.failure?.message).toBe('Namecheap error 1011102: Invalid ApiKey [REDACTED] and [REDACTED]')
  })

  it('C10: the real Namecheap client gets a log sink and writes command, certificate id and outcome only', async () => {
    const own = await fakeContext()
    const lines: string[] = []
    const xml = '<?xml version="1.0"?><ApiResponse Status="OK" xmlns="http://api.namecheap.com/xml.response"><Errors/><CommandResponse Type="namecheap.ssl.getInfo"><SSLGetInfoResult ID="2002" Status="PURCHASED" StatusDescription="pending"/></CommandResponse></ApiResponse>'
    const parts = buildCert(own.ctx, { fetch: (async () => new Response(xml, { status: 200 })) as typeof fetch })
    const client = parts.makeNamecheap(validConfig().namecheapAccounts[0]!, (l) => lines.push(l))
    await client.getInfo('2002', false)
    expect(lines).toEqual(['namecheap.ssl.getInfo certificate=2002 outcome=received'])
    expect(lines.join('')).not.toContain('secret-value-123')
  })

  it('malformed deploy and retry requests are refused before anything happens', async () => {
    const h = await makeHarness()
    const own = await fakeContext()
    certTool.register(own.ctx)
    await certTool.upgradeNeeded!(own.ctx)
    await buildCert(own.ctx).config.save(validConfig())
    const ssh = vi.spyOn(own.ctx.ssh, 'exec')
    const version = '20260102T030405Z'
    for (const [action, payload] of [['deploy', {}], ['deploy', { version: 1 }], ['retryHost', { version }], ['retryHost', { hostId: 'h1' }], ['deploy', { version: '../../x', hostIds: ['h1'] }]] as const) {
      await expect(own.handlers.get(action)!(payload), JSON.stringify(payload)).rejects.toBeInstanceOf(IpcFailure)
    }
    await expect(own.handlers.get('deploy')!({ version: 1 })).rejects.toMatchObject({ code: 'BAD_REQUEST' })
    for (const hostIds of [undefined, 'h1', [1], [''], ['h1', null], { 0: 'h1' }]) {
      await expect(own.handlers.get('deploy')!({ version, hostIds }), JSON.stringify(hostIds)).rejects.toMatchObject({ code: 'BAD_REQUEST', message: 'hostIds must be a list of ids' })
    }
    expect(ssh).not.toHaveBeenCalled()
    void h
  })

  it('startRun takes the request only: a private key sent beside it is stored nowhere and answered nowhere', async () => {
    const own = await fakeContext()
    const xml = '<?xml version="1.0"?><ApiResponse Status="ERROR"><Errors><Error Number="1">refused</Error></Errors></ApiResponse>'
    vi.stubGlobal('fetch', async () => new Response(xml, { status: 200 }))
    try {
      certTool.register(own.ctx)
      await certTool.upgradeNeeded!(own.ctx)
      await buildCert(own.ctx).config.save(validConfig())
      const extra = 'fictional-private-key-material'
      const view = await own.handlers.get('startRun')!({ csrPem: ownerCsr(), privateKeyPem: extra })
      await expect.poll(async () => ((await own.handlers.get('getRun')!(undefined)) as { executing: boolean }).executing).toBe(false)
      const answered = JSON.stringify([view, await own.handlers.get('getRun')!(undefined), own.events])
      expect(answered).not.toContain(extra)
      const files = await readdir(own.ctx.dataRoot, { recursive: true, withFileTypes: true })
      expect(files.some((f) => f.isFile())).toBe(true)
      for (const f of files.filter((x) => x.isFile())) expect(readDataText(join(f.parentPath, f.name))).not.toContain(extra)
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('declares no secret slots and registers every action of the design', async () => {
    const f = await fakeContext()
    expect((certTool as { secretSlots?: unknown }).secretSlots).toBeUndefined()
    certTool.register(f.ctx)
    await certTool.upgradeNeeded!(f.ctx)
    for (const a of ['getConfig', 'setConfig', 'confirmHostCommands', 'getRun', 'startRun', 'resumeRun', 'retryStep', 'retryHost', 'sendReissue', 'keepWaiting', 'retriggerValidation', 'abandonRun']) {
      expect(f.handlers.has(a), a).toBe(true)
    }
    // the credentials travel with setConfig: the two credential-only channels are gone
    expect(f.handlers.has('setCredential')).toBe(false)
    expect(f.handlers.has('clearCredential')).toBe(false)
  })

  it('getConfig answers only whether a credential is set (no value, no last four) and shows the text to confirm per host', async () => {
    const f = await fakeContext()
    certTool.register(f.ctx)
    await certTool.upgradeNeeded!(f.ctx)
    const { config } = buildCert(f.ctx)
    await config.save(validConfig())
    const view = (await f.handlers.get('getConfig')!(undefined)) as { credentials: { namecheap: Record<string, unknown>; cloudflare: Record<string, unknown> }; targets: Record<string, { text: string; confirmed: boolean }> }
    expect(view.credentials.namecheap.main).toEqual({ isSet: true })
    expect(JSON.stringify(view)).not.toContain('wxyz')
    expect(Object.keys(view.credentials.cloudflare)).toEqual(['main'])
    expect(JSON.stringify(view)).not.toContain('secret-value-123')
    expect(view.targets.h1?.text).toContain('/etc/ssl/site/fullchain.pem')
    expect(view.targets.h1?.confirmed).toBe(false)
  })

  it('setConfig stores invalid values and answers them as warnings; confirmHostCommands needs the current digest and refuses a target with warnings', async () => {
    const f = await fakeContext()
    certTool.register(f.ctx)
    await certTool.upgradeNeeded!(f.ctx)
    const bad = validConfig({ targets: { h1: { certPath: 'relative', services: [] } } })
    await f.handlers.get('setConfig')!({ config: bad })
    const answer = (await f.handlers.get('setHostTarget')!({ hostId: 'h1', target: bad.targets.h1 })) as { warnings: Record<string, string>; config: { targets: Record<string, { certPath: string }> }; targets: Record<string, { digest: string }> }
    expect(answer.warnings['targets.h1.certPath']).toMatch(/absolute/)
    expect(answer.config.targets.h1?.certPath).toBe('relative')
    const blocked = (await f.handlers.get('confirmHostCommands')!({ hostId: 'h1', digest: answer.targets.h1!.digest }).catch((e: unknown) => e)) as IpcFailure
    expect(blocked.code).toBe('CONFIRMATION')
    expect(blocked.message).toBe('Correct the values of this host before confirming.')
    // a structurally wrong request is refused with VALIDATION and the exact prefix, and nothing is stored
    const err = (await f.handlers.get('setConfig')!({ config: { ...bad, namecheapAccounts: 'x' } }).catch((e: unknown) => e)) as IpcFailure
    expect(err).toBeInstanceOf(IpcFailure)
    expect(err.code).toBe('VALIDATION')
    expect(err.message).toBe('The configuration is not valid: namecheapAccounts')
    const good = validConfig()
    await f.handlers.get('setConfig')!({ config: good })
    await f.handlers.get('setHostTarget')!({ hostId: 'h1', target: good.targets.h1 })
    const stale = (await f.handlers.get('confirmHostCommands')!({ hostId: 'h1', digest: 'stale' }).catch((e: unknown) => e)) as IpcFailure
    expect(stale.code).toBe('CONFIRMATION')
    const view = (await f.handlers.get('confirmHostCommands')!({ hostId: 'h1', digest: digestOfTarget(good.targets.h1!) })) as { targets: Record<string, { confirmed: boolean }> }
    expect(view.targets.h1?.confirmed).toBe(true)
  })

  it('the removal guard refuses a target only while a deployment executes or a target has failed; a reissue run does not', async () => {
    const h = await makeHarness()
    const own = await fakeContext()
    certTool.register(own.ctx)
    await certTool.upgradeNeeded!(own.ctx)
    const parts = buildCert(own.ctx)
    await parts.config.save(validConfig())
    const wf = buildCert(own.ctx, { makeNamecheap: () => h.nc, makeCloudflare: () => h.cf, sleep: async () => {} })
    h.nc.status = 'PURCHASED'
    const started = await wf.workflow.startRun(ownerCsr())
    await wf.workflow.idle()
    expect(await own.guards[0]!('h1')).toBeUndefined() // an unfinished reissue run connects to no host
    await wf.workflow.abandonRun(started.id)
    const leaf = h.nc.certificatePem
    const { version } = await parts.store.saveVersion('example.com', '2002', { certificatePem: leaf, fullchainPem: leaf, notBefore: '2026-01-01T00:00:00.000Z', notAfter: '2027-01-01T00:00:00.000Z', fingerprintSha256: 'ab', names: ['*.example.com'], warnings: [] })
    expect(await own.guards[0]!('h1')).toBeUndefined()
    await parts.store.updateHosts('example.com', version, { h1: { status: 'failed', at: '2026-01-02T00:00:00.000Z' } })
    expect(await own.guards[0]!('h1')).toMatch(/deployment target/)
    expect(await own.guards[0]!('not-a-target')).toBeUndefined()
    // unticking the failed target and saving releases it
    await parts.config.save(validConfig({ targets: {} }))
    expect(await own.guards[0]!('h1')).toBeUndefined()
  })

  it('onAppStart reads no secret and notifies from the stored certificate alone', async () => {
    const f = await fakeContext({
      secretGet: () => {
        throw new Error('onAppStart must not read secrets')
      }
    })
    await certTool.upgradeNeeded!(f.ctx)
    await certTool.onAppStart!(f.ctx)
    expect(f.secretCalls).toEqual([])
    expect(f.notify).not.toHaveBeenCalled() // no certificate stored: nothing shown
  })

  it('the chain check is gone: no precheckChain channel is registered and the function does not exist', async () => {
    const f = await fakeContext()
    certTool.register(f.ctx)
    await certTool.upgradeNeeded!(f.ctx)
    expect(f.handlers.has('precheckChain')).toBe(false)
    expect([...f.handlers.keys()].filter((k) => /chain/i.test(k))).toEqual([])
    const csr = (await import('../../src/tools/cert/csr')) as Record<string, unknown>
    expect(csr.precheckChain).toBeUndefined()
    expect(typeof csr.checkChain).toBe('function') // the download verification still uses it
  })
})
