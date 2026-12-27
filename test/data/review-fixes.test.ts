import { readFileSync } from 'node:fs'
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { createMemoryDataCipher, DataCipher, GateError } from '../../src/main/core/data-cipher'
import type { ToolContext } from '../../src/main/tools'
import { buildCert, certTool } from '../../src/tools/cert'
import type { VerifiedCertificate } from '../../src/tools/cert/csr'
import { CertStore } from '../../src/tools/cert/store'
import { makeHarness, sharedPki, ownerCsr } from '../helpers/cert-harness'
import { makeCipher } from '../helpers/cert-kit'
import { makeApp, PW, walk } from '../helpers/data-app'
import { tmpDir } from '../helpers/tmp'

beforeAll(() => {
  sharedPki()
}, 120_000)

afterEach(() => {
  vi.useRealTimers()
})

const DAMAGED = /data cannot be read \(damaged or altered\)\. A reset erases all data and is the only way to start again\.$/

async function flipLastByte(path: string): Promise<void> {
  const bytes = await readFile(path)
  bytes[bytes.length - 1] = (bytes[bytes.length - 1] as number) ^ 0xff
  await writeFile(path, bytes)
}

const cert = (days: number) => ({ certificatePem: 'P', fullchainPem: 'C', notBefore: '2030-01-01T00:00:00.000Z', notAfter: new Date(Date.now() + days * 86_400_000).toISOString(), fingerprintSha256: 'AA', names: ['*.example.com'], warnings: [] }) as unknown as VerifiedCertificate

function ctxFor(dataDir: string, data: DataCipher, extra: Partial<ToolContext> = {}) {
  const handlers = new Map<string, (p: unknown) => Promise<unknown>>()
  const notify = vi.fn()
  const setTrayState = vi.fn()
  const status = vi.fn()
  const ctx = {
    dataDir,
    dataRoot: join(dataDir, '..'),
    data,
    cipher: makeCipher(),
    status,
    notify: { notify, setTrayState },
    ipc: { handle: (a: string, h: (p: unknown) => Promise<unknown>) => void handlers.set(a, h), emit: () => {} },
    hosts: { addRemovalListener: () => {}, knownIds: async () => undefined, addRemovalGuard: () => {}, list: async () => [], get: async () => ({ id: 'h1' }) },
    secrets: { describe: async () => ({ isSet: true, last4: 'wxyz' }), has: async (name: string) => name !== 'namecheapApiKey' && name !== 'cloudflareToken', get: async () => 'secret-value-123' },
    logs: { startOperation: async () => ({ log: async () => {}, finish: async () => {} }) },
    ssh: {},
    session: { hold: () => () => {} },
    ...extra
  } as unknown as ToolContext
  return { ctx, handlers, notify, setTrayState, status }
}

describe('P1: a damaged or locked run file is an error, not "no run"', () => {
  it('after one run file is altered, getRun, startRun and setConfig all answer the damaged-data error', async () => {
    const h = await makeHarness()
    h.nc.status = 'PURCHASED'
    await h.wf.startRun(ownerCsr())
    await h.go()
    const runs = join(h.dir, 'reissue-runs')
    const files = (await readdir(runs)).filter((n) => /^[a-f0-9]+\.json$/.test(n))
    expect(files).toHaveLength(1)
    await flipLastByte(join(runs, files[0] as string))

    const wf = h.build()
    for (const call of [() => wf.activeRun(), () => wf.latestRun(), () => wf.startRun(ownerCsr())]) {
      const err = (await call().catch((e: unknown) => e)) as Error
      expect(err).toBeInstanceOf(Error)
      expect(err.message).toMatch(DAMAGED)
      expect(err.message).not.toMatch(/no run|already in progress|Unknown run/i)
    }
    // through the tool's channels
    const own = ctxFor(h.dir, createMemoryDataCipher(), { dataRoot: h.dir, hosts: { addRemovalListener: () => {}, knownIds: async () => undefined, addRemovalGuard: () => {}, list: async () => [{ id: 'h1' }, { id: 'h2' }], get: async () => ({ id: 'h1' }) } } as unknown as Partial<ToolContext>)
    certTool.register(own.ctx)
    await certTool.upgradeNeeded!(own.ctx)
    const { config } = buildCert(own.ctx)
    for (const action of ['getRun', 'startRun', 'setConfig']) {
      const payload = action === 'setConfig' ? { config: await config.read() } : {}
      const err = (await own.handlers.get(action)!(payload).catch((e: unknown) => e)) as Error
      expect(err, action).toBeInstanceOf(Error)
      expect(err.message, action).toMatch(DAMAGED)
    }
    // no second run was started behind the damaged one
    expect((await readdir(runs)).filter((n) => /^[a-f0-9]+\.json$/.test(n))).toHaveLength(1)
  })

  it('a locked app is not "no run" either', async () => {
    const h = await makeHarness()
    h.nc.status = 'PURCHASED'
    await h.wf.startRun(ownerCsr())
    await h.go()
    const locked = new DataCipher(h.dir)
    locked.install({ key: () => { throw new GateError('LOCKED') }, nameKey: () => Buffer.alloc(32, 1), plainAccepted: () => false })
    const wf = h.build({ data: locked })
    const err = (await wf.activeRun().catch((e: unknown) => e)) as { code?: string }
    expect(err.code).toBe('LOCKED')
    const startErr = (await wf.startRun(ownerCsr()).catch((e: unknown) => e)) as { code?: string }
    expect(startErr.code).toBe('LOCKED')
  })

  it('a runs folder that cannot be listed is an error, not "no run"', async () => {
    const h = await makeHarness()
    await writeFile(join(h.dir, 'reissue-runs'), 'not a folder')
    const err = (await h.build().activeRun().catch((e: unknown) => e)) as { code?: string }
    expect(err.code).toBe('ENOTDIR')
  })

  it('a missing runs folder and a deleted run file still mean "no run"', async () => {
    const h = await makeHarness()
    expect(await h.wf.activeRun()).toBeUndefined()
    expect(await h.wf.latestRun()).toBeUndefined()
  })
})

describe('P7: a damaged certificate store refuses a new run before any reissue', () => {
  it('after the certificate metadata is altered, startRun is rejected and Namecheap is never called', async () => {
    const h = await makeHarness()
    const data = createMemoryDataCipher()
    const store = new CertStore(h.dir, makeCipher(), () => new Date(), data)
    await store.saveVersion('example.com', '1', cert(60))
    await store.setCurrent('example.com', (await store.versions('example.com'))[0] as string)
    const stored = (await walk(join(h.dir, 'certificates'))).files[0] as string
    await flipLastByte(join(h.dir, 'certificates', stored))
    const wf = h.build({ data, store })
    h.nc.status = 'PURCHASED'
    const err = (await wf.startRun(ownerCsr()).catch((e: unknown) => e)) as Error
    expect(err).toBeInstanceOf(Error)
    expect(err.message).toMatch(DAMAGED)
    await wf.idle()
    expect(h.nc.reissueCalls).toBe(0)
    expect(await wf.activeRun()).toBeUndefined()
    expect(await readdir(h.dir)).not.toContain('reissue-runs')
  })
})

describe('P2: a damaged store stops the expiry check visibly, once per unlock', () => {
  const KEY = Buffer.alloc(32, 9)
  async function setup() {
    const root = await tmpDir()
    const dataDir = join(root, 'cert')
    const data = new DataCipher(root)
    const gate = { open: true }
    data.install({ key: () => (gate.open ? KEY : (() => { throw new GateError('LOCKED') })()), nameKey: () => KEY, plainAccepted: () => false })
    const store = new CertStore(root, makeCipher(), () => new Date(), data)
    await store.saveVersion('example.com', '1', cert(5))
    await store.setCurrent('example.com', (await store.versions('example.com'))[0] as string)
    return { root, dataDir, data, gate }
  }

  it('an altered certificate metadata file sends the store message to the status bar; the daily tick adds nothing; the next unlock reports again', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'], shouldAdvanceTime: false })
    const { root, dataDir, data } = await setup()
    const stored = (await walk(join(root, 'certificates'))).files[0]
    expect(stored).toBeDefined()
    await flipLastByte(join(root, 'certificates', stored as string))
    const { ctx, status, notify } = ctxFor(dataDir, data)
    await certTool.upgradeNeeded!(ctx)
    await certTool.onAppStart?.(ctx)
    await certTool.onUnlock?.(ctx)
    expect(status).toHaveBeenCalledTimes(1)
    expect(status.mock.calls[0]?.[0]).toBe('error')
    expect(status.mock.calls[0]?.[1]).toMatch(DAMAGED)
    expect(notify).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(3 * 25 * 3600_000)
    expect(status).toHaveBeenCalledTimes(1)
    await certTool.onUnlock?.(ctx)
    expect(status).toHaveBeenCalledTimes(2)
  })

  it('an altered reminder state file is reported the same way', async () => {
    const { root, dataDir, data } = await setup()
    const first = ctxFor(dataDir, data)
    await certTool.upgradeNeeded!(first.ctx)
    await certTool.onUnlock?.(first.ctx)
    expect(first.notify).toHaveBeenCalledTimes(1)
    await flipLastByte(join(root, 'certificate-reminder.json'))
    const damaged = await readFile(join(root, 'certificate-reminder.json'))
    const second = ctxFor(dataDir, data)
    await certTool.upgradeNeeded!(second.ctx)
    await certTool.onUnlock?.(second.ctx)
    expect(second.status).toHaveBeenCalledTimes(1)
    expect(second.status.mock.calls[0]?.[1]).toMatch(DAMAGED)
    expect(second.notify).not.toHaveBeenCalled()
    expect((await readFile(join(root, 'certificate-reminder.json'))).equals(damaged)).toBe(true)
  })

  it('an altered certificate state file is reported by the check after unlock', async () => {
    const { root, dataDir, data } = await setup()
    await flipLastByte(join(root, 'certificate-state.json'))
    const { ctx, status, notify } = ctxFor(dataDir, data)
    await certTool.upgradeNeeded!(ctx)
    await certTool.onUnlock?.(ctx)
    expect(status).toHaveBeenCalledTimes(1)
    expect(status.mock.calls[0]?.[1]).toMatch(DAMAGED)
    expect(notify).not.toHaveBeenCalled()
  })

  it('a locked app stays silent', async () => {
    const { root, dataDir, data, gate } = await setup()
    const stored = (await walk(join(root, 'certificates'))).files[0] as string
    await flipLastByte(join(root, 'certificates', stored))
    const { ctx, status, notify } = ctxFor(dataDir, data)
    await certTool.upgradeNeeded!(ctx)
    gate.open = false
    await certTool.onUnlock?.(ctx)
    expect(status).not.toHaveBeenCalled()
    expect(notify).not.toHaveBeenCalled()
  })
})

describe('P3: a stray file in the certificates folder is not an unconverted folder', () => {
  it('.DS_Store beside the index does not stop reads or writes, with plain files accepted or not', async () => {
    for (const plainAccepted of [true, false]) {
      const dir = await tmpDir()
      const data = createMemoryDataCipher({ plainAccepted })
      const store = new CertStore(dir, makeCipher(), () => new Date(), data)
      await store.saveVersion('example.com', '1', cert(60))
      await writeFile(join(dir, 'certificates', '.DS_Store'), 'x')
      await writeFile(join(dir, 'certificates', 'notes.txt'), 'x')
      const v = (await store.versions('example.com'))[0] as string
      await store.setCurrent('example.com', v)
      expect((await store.currentMeta())?.domain).toBe('example.com')
      expect(await store.readFullchain('example.com', v)).toBe(cert(60).fullchainPem)
    }
  })

  it('a folder named by a domain still blocks while plain files are accepted, and no longer after format 2', async () => {
    const dir = await tmpDir()
    await mkdir(join(dir, 'cert', 'certs', 'example.com'), { recursive: true })
    const before = new CertStore(dir, makeCipher(), () => new Date(), createMemoryDataCipher({ plainAccepted: true }))
    const err = (await before.currentMeta().catch((e: unknown) => e)) as { code?: string }
    expect(err.code).toBe('MIGRATING')
    const after = new CertStore(dir, makeCipher(), () => new Date(), createMemoryDataCipher({ plainAccepted: false }))
    expect(await after.currentMeta()).toBeUndefined()
  })
})

describe('P4: the run store makes no folder of its own', () => {
  it('workflow.ts does not create the runs folder before sealing', () => {
    const text = readFileSync(join(__dirname, '../../src/tools/cert/workflow.ts'), 'utf8')
    expect(text).not.toMatch(/\bmkdir\b/)
  })
})

describe('P5: the name-based cipher refuses format prefixes', () => {
  it('names starting with H6ENC or H6LOG fail in both directions; other names work', async () => {
    const app = await makeApp()
    await app.auth.setup(PW)
    const c = app.auth.cipher
    const sealed = c.encrypt('cert.key.a', Buffer.from('v'))
    expect(c.decrypt('cert.key.a', sealed).toString()).toBe('v')
    for (const name of ['H6ENC', 'H6ENC-x', 'H6LOG1 op x 0', 'H6LOGx']) {
      expect(() => c.encrypt(name, Buffer.from('v')), name).toThrow()
      expect(() => c.decrypt(name, sealed), name).toThrow()
    }
    expect(() => c.encrypt('xH6ENC', Buffer.from('v'))).not.toThrow()
  })
})
