// The asynchronous system key store calls (change `safestorage-async`). No real Keychain is used.
import { AsyncResource } from 'node:async_hooks'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { registerCoreChannels } from '../src/main/core-channels'
import { AuthService } from '../src/main/core/auth'
import { HostsService } from '../src/main/core/hosts'
import { LogsService } from '../src/main/core/logs'
import { safeStorageBackend, type SafeStorageLike } from '../src/main/core/crypto-backend'
import { createDataCipher } from '../src/main/core/data-cipher'
import { Redactor } from '../src/main/core/redactor'
import { SecretsService } from '../src/main/core/secrets'
import { Dispatcher } from '../src/main/dispatcher'
import type { ToolContext } from '../src/main/tools'
import { buildCert } from '../src/tools/cert'
import { makeHarness, ownerCsr } from './helpers/cert-harness'
import { validConfig } from './helpers/cert-kit'
import { wire } from './helpers/tool-wire'
import { FakeCryptoBackend } from './helpers/fake-crypto'
import { tmpDir } from './helpers/tmp'

const VALUE = 'api-key-value-123456'
const PW = 'correct-horse-staple'

function fakeSafeStorage(over: Partial<SafeStorageLike> = {}): SafeStorageLike {
  return {
    isAsyncEncryptionAvailable: async () => true,
    encryptStringAsync: async (plain) => Buffer.from(`enc:${plain}`),
    decryptStringAsync: async (b) => ({ result: b.toString().slice(4), shouldReEncrypt: false }),
    ...over
  }
}

async function service(safeStorage: SafeStorageLike) {
  const path = join(await tmpDir(), 'secrets.json')
  return { path, secrets: new SecretsService(path, safeStorageBackend(safeStorage), new Redactor()) }
}

describe('system key store backend', () => {
  it('round trip', async () => {
    const { secrets } = await service(fakeSafeStorage())
    await secrets.set('cert.apiKey', VALUE)
    expect(await secrets.get('cert.apiKey')).toBe(VALUE)
  })

  const refused = async () => {
    throw new Error('the Keychain refused')
  }
  it.each<[string, Partial<SafeStorageLike>]>([
    ['reports unavailable', { isAsyncEncryptionAvailable: async () => false }],
    ['fails to answer', { isAsyncEncryptionAvailable: refused }],
    ['has only the basic_text backend', { getSelectedStorageBackend: () => 'basic_text' }],
    ['reports available but cannot encrypt', { encryptStringAsync: refused }]
  ])('a key store that %s answers ENCRYPTION_UNAVAILABLE, also for a value of the wrong length', async (_what, over) => {
    const { secrets, path } = await service(fakeSafeStorage(over))
    for (const value of [VALUE, 'short', 'x'.repeat(5000)]) {
      await expect(secrets.set('cert.apiKey', value)).rejects.toMatchObject({ code: 'ENCRYPTION_UNAVAILABLE' })
    }
    await expect(secrets.get('cert.apiKey')).rejects.toMatchObject({ code: 'ENCRYPTION_UNAVAILABLE' })
    await expect(readFile(path)).rejects.toMatchObject({ code: 'ENOENT' })
  })

  it('a request to encrypt again returns the value and writes nothing', async () => {
    const { secrets, path } = await service(fakeSafeStorage({ decryptStringAsync: async (b) => ({ result: b.toString().slice(4), shouldReEncrypt: true }) }))
    await secrets.set('cert.apiKey', VALUE)
    const before = await readFile(path)
    expect(await secrets.get('cert.apiKey')).toBe(VALUE)
    expect(await readFile(path)).toEqual(before)
  })
})

/** A fake whose encrypt or decrypt calls wait until released, in the order they were made. */
class HeldBackend extends FakeCryptoBackend {
  hold: 'encrypt' | 'decrypt' | undefined
  readonly waiting: (() => void)[] = []
  private gate(kind: 'encrypt' | 'decrypt') {
    return this.hold === kind ? new Promise<void>((r) => this.waiting.push(r)) : Promise.resolve()
  }
  override async encrypt(plain: Buffer) {
    await this.gate('encrypt')
    return super.encrypt(plain)
  }
  override async decrypt(encrypted: Buffer) {
    await this.gate('decrypt')
    return super.decrypt(encrypted)
  }
}

async function app() {
  const dir = await tmpDir()
  const path = join(dir, 'secrets.json')
  const backend = new HeldBackend()
  const redactor = new Redactor()
  // wired as in `src/main/index.ts`: the data file is sealed with the data key, so nothing is written while locked
  const data = createDataCipher(dir)
  const secrets = new SecretsService(path, backend, redactor, undefined, data)
  const auth: AuthService = new AuthService({ path: join(dir, 'auth.json'), secrets, redactor, kdf: { N: 2 ** 14, r: 8, p: 1 }, waitForWrites: () => data.idle() })
  secrets.setCipher(auth.cipher)
  await auth.init()
  data.install(auth.keyring)
  await auth.setup(PW)
  return { dir, path, backend, secrets, auth }
}

function channels(secrets: SecretsService, dir: string) {
  const hosts = new HostsService(join(dir, 'hosts.json'), secrets)
  const redactor = new Redactor()
  const dispatcher = new Dispatcher((t) => redactor.redact(t))
  registerCoreChannels({ dispatcher, hosts, secrets, ssh: { probeHostKey: async () => '' }, logs: new LogsService(join(dir, 'logs'), redactor) })
  return { call: (channel: string, payload: unknown) => dispatcher.dispatch(channel, payload) }
}

const called = (backend: HeldBackend) => expect.poll(() => backend.waiting.length).toBeGreaterThan(0)

describe('operations while a key store call has not returned', () => {
  it('a delete asked for after a save wins', async () => {
    const { backend, secrets } = await app()
    backend.hold = 'encrypt'
    const saved = secrets.write('cert.apiKey', VALUE, 'apiKey')
    const removed = secrets.delete('cert.apiKey')
    await called(backend)
    backend.waiting.shift()!()
    await Promise.all([saved, removed])
    expect(await secrets.has('cert.apiKey')).toBe(false)
  })

  it('a clear asked for while a save waits does not turn the save into an error', async () => {
    const { backend, secrets } = await app()
    // the real availability check takes a key store round trip
    backend.isAvailable = () => new Promise((r) => setTimeout(() => r(true), 30))
    const saved = secrets.write('cert.apiKey', VALUE, 'apiKey')
    const cleared = secrets.clear('cert.apiKey', 'apiKey')
    await expect(saved).resolves.toBeDefined()
    await expect(cleared).resolves.toEqual({ isSet: false })
    expect(await secrets.has('cert.apiKey')).toBe(false)
  })

  it('of two saves the second one is stored', async () => {
    const { backend, secrets } = await app()
    backend.hold = 'encrypt'
    const first = secrets.set('cert.apiKey', 'first-value-123456')
    const second = secrets.set('cert.apiKey', 'second-value-123456')
    await called(backend)
    backend.waiting.shift()!()
    await called(backend)
    backend.waiting.shift()!()
    await Promise.all([first, second])
    backend.hold = undefined
    expect(await secrets.get('cert.apiKey')).toBe('second-value-123456')
  })

  it('a reset during a save leaves no secrets file', async () => {
    const { backend, secrets, auth, path } = await app()
    backend.hold = 'encrypt'
    const saved = secrets.set('cert.apiKey', VALUE).catch((e: { code?: string }) => e.code)
    await called(backend)
    auth.lock()
    let done = false
    const reset = auth.reset('RESET').then(() => (done = true))
    await new Promise((r) => setTimeout(r, 50))
    expect(done).toBe(false)
    backend.waiting.shift()!()
    await reset
    expect(await saved).toBe('LOCKED')
    await expect(readFile(path)).rejects.toMatchObject({ code: 'ENOENT' })
  })

  it('a lock during a save fails it and writes nothing', async () => {
    const { backend, secrets, auth, path } = await app()
    backend.hold = 'encrypt'
    const saved = secrets.set('cert.apiKey', VALUE).catch((e: { code?: string }) => e.code)
    await called(backend)
    auth.lock()
    backend.waiting.shift()!()
    expect(await saved).toBe('LOCKED')
    await expect(readFile(path)).rejects.toMatchObject({ code: 'ENOENT' })
  })

  it.each<[string, (s: SecretsService) => Promise<void>]>([
    ['delete', (s) => s.delete('cert.apiKey')],
    ['prefix delete', (s) => s.deleteByPrefix('cert.')]
  ])('a %s during a save completes at once, also when the app locks afterwards; the save writes nothing', async (_what, remove) => {
    const { backend, secrets, auth, path } = await app()
    await secrets.set('cert.apiKey', VALUE)
    backend.hold = 'encrypt'
    const saved = secrets.set('cert.apiKey', 'new-value-123456').catch((e: { code?: string }) => e.code)
    await called(backend)
    await remove(secrets)
    const before = await readFile(path)
    auth.lock()
    backend.waiting.shift()!()
    await saved
    expect(await readFile(path)).toEqual(before)
    await auth.unlock(PW)
    expect(await secrets.has('cert.apiKey')).toBe(false)
  })

  it('a delete cancels a save that has no entry yet, and not a save asked for after it', async () => {
    const { backend, secrets } = await app()
    backend.hold = 'encrypt'
    const first = secrets.set('cert.apiKey', 'first-value-123456')
    const removed = secrets.delete('cert.apiKey')
    const second = secrets.set('cert.apiKey', 'second-value-123456')
    await removed
    await called(backend)
    backend.waiting.shift()!()
    await first
    expect(await secrets.has('cert.apiKey')).toBe(false)
    await called(backend)
    backend.waiting.shift()!()
    await second
    backend.hold = undefined
    expect(await secrets.get('cert.apiKey')).toBe('second-value-123456')
  })

  it('a save that fails does not stop the next one', async () => {
    const { backend, secrets } = await app()
    const real = backend.encrypt.bind(backend)
    let calls = 0
    backend.encrypt = async (plain) => {
      if (calls++ === 0) throw new Error('refused')
      return real(plain)
    }
    const first = secrets.set('cert.one', VALUE)
    const second = secrets.set('cert.two', VALUE)
    await expect(first).rejects.toThrow('refused')
    await second
    expect(await secrets.has('cert.two')).toBe(true)
  })

  it('an unavailable key store is reported before a file that cannot be read', async () => {
    const { backend, secrets, auth } = await app()
    await secrets.set('cert.apiKey', VALUE)
    auth.lock()
    backend.available = false
    await expect(secrets.set('cert.apiKey', VALUE)).rejects.toMatchObject({ code: 'ENCRYPTION_UNAVAILABLE' })
  })

  it('removing a host while another save waits leaves no password behind', async () => {
    const { backend, secrets, dir } = await app()
    const { call } = channels(secrets, dir)
    const made = await call('core:hosts:create', { name: 'web-1', address: '192.0.2.10', port: 22, user: 'deploy', auth: { type: 'password' }, tags: [] })
    const id = (made as { data: { id: string } }).data.id
    backend.hold = 'encrypt'
    const other = secrets.set('cert.apiKey', VALUE)
    await called(backend)
    const updated = call('core:hosts:update', { id, name: 'web-1', address: '192.0.2.10', port: 22, user: 'deploy', auth: { type: 'password' }, tags: [], secret: 'host-password-123' })
    await new Promise((r) => setTimeout(r, 50))
    const removed = call('core:hosts:remove', { id })
    await removed
    backend.hold = undefined
    backend.waiting.shift()!()
    await Promise.all([other, updated])
    expect(await secrets.has(`host.${id}.password`)).toBe(false)
  })

  it('a lock during a read fails it', async () => {
    const { backend, secrets, auth } = await app()
    await secrets.set('cert.apiKey', VALUE)
    backend.hold = 'decrypt'
    const read = secrets.get('cert.apiKey').catch((e: { code?: string }) => e.code)
    await called(backend)
    auth.lock()
    backend.waiting.shift()!()
    expect(await read).toBe('LOCKED')
  })
})

describe('password change, holds and reads while a key store call has not returned', () => {
  it('a password change during a save and during a read: both finish, the value is readable with the new password', async () => {
    const { backend, secrets, auth } = await app()
    backend.hold = 'encrypt'
    const saved = secrets.set('cert.apiKey', VALUE)
    await called(backend)
    await auth.changePassword(PW, 'another-horse-9')
    backend.hold = undefined
    backend.waiting.shift()!()
    await saved
    backend.hold = 'decrypt'
    const read = secrets.get('cert.apiKey')
    await called(backend)
    await auth.changePassword('another-horse-9', PW)
    backend.waiting.shift()!()
    expect(await read).toBe(VALUE)
    auth.lock()
    await auth.unlock(PW)
    backend.hold = undefined
    expect(await secrets.get('cert.apiKey')).toBe(VALUE)
  })

  it('a delete is not held up by a read that has not returned', async () => {
    const { backend, secrets } = await app()
    await secrets.set('cert.apiKey', VALUE)
    backend.hold = 'decrypt'
    const read = secrets.get('cert.apiKey').catch((e: { code?: string }) => e.code)
    await called(backend)
    await secrets.delete('cert.apiKey')
    expect(await secrets.has('cert.apiKey')).toBe(false)
    backend.waiting.shift()!()
    expect([VALUE, 'NOT_FOUND']).toContain(await read)
  })

  it('a lock during a save and a read of a caller that holds the session: both succeed, the save queued before it without a hold fails', async () => {
    const { backend, secrets, auth } = await app()
    await secrets.set('cert.stored', VALUE)
    // two async contexts made before any hold: one for the holder, one for the key store answering
    const holder = new AsyncResource('holder')
    const keyStoreAnswers = AsyncResource.bind(() => backend.waiting.shift()!())
    backend.hold = 'encrypt'
    const other = secrets.set('cert.other', VALUE).then(() => 'stored', (e: { code?: string }) => e.code)
    await called(backend)
    const held = holder.runInAsyncScope(() => {
      const release = auth.hold('run')
      return { release, mine: secrets.set('cert.apiKey', VALUE), read: secrets.get('cert.stored') }
    })
    auth.lock()
    backend.hold = undefined
    keyStoreAnswers()
    expect(await other).toBe('LOCKED')
    await held.mine
    expect(await held.read).toBe(VALUE)
    held.release()
    await auth.unlock(PW)
    expect([await secrets.get('cert.apiKey'), await secrets.has('cert.other')]).toEqual([VALUE, false])
  })

  it('the value is masked while its save is pending and after the save failed', async () => {
    const redactor = new Redactor()
    let refuse!: () => void
    const secrets = new SecretsService(
      join(await tmpDir(), 'secrets.json'),
      safeStorageBackend(fakeSafeStorage({ encryptStringAsync: (s) => (s === VALUE || s.length > 12 ? new Promise((_r, rej) => (refuse = () => rej(new Error('refused')))) : Promise.resolve(Buffer.from(s))) })),
      redactor
    )
    const saved = secrets.set('cert.apiKey', VALUE).catch(() => 'failed')
    await expect.poll(() => typeof refuse).toBe('function')
    expect(redactor.redact(`x ${VALUE} y`)).toBe('x [REDACTED] y')
    refuse()
    expect(await saved).toBe('failed')
    expect(redactor.redact(VALUE)).toBe('[REDACTED]')
  })
})

describe('configuration and host saves through the channels while the key store has not answered', () => {
  const NC = 'cert.namecheap.main.apiKey'
  const CF = 'cert.cloudflare.main.token'
  const set = (value: string) => ({ accountId: 'main', action: 'set', value })
  const later = () => new Promise((r) => setTimeout(r, 50))

  async function full() {
    const w = await wire(await tmpDir())
    const backend = new HeldBackend()
    ;(w.app.secrets as unknown as { backend: HeldBackend }).backend = backend
    await w.app.auth.setup(PW)
    registerCoreChannels({ dispatcher: w.dispatcher, hosts: w.app.hosts, secrets: w.app.secrets, ssh: { probeHostKey: async () => '' }, logs: w.app.logs })
    const call = (channel: string, payload: unknown) => w.dispatcher.dispatch(channel, payload) as Promise<{ ok: boolean; data?: { id: string }; error?: { code: string } }>
    const save = (credentials: Record<string, unknown>) => call('tool:cert:setConfig', { config: validConfig(), credentials })
    /** Lets every held call go, including those made after this one. */
    const releaseAll = () => {
      backend.hold = undefined
      for (const go of backend.waiting.splice(0)) go()
    }
    return { ...w, backend, call, save, releaseAll }
  }
  const host = (over: Record<string, unknown> = {}) => ({ name: 'web-1', address: '192.0.2.10', port: 22, user: 'deploy', auth: { type: 'password' }, tags: [], ...over })
  const hostSecrets = async (t: Awaited<ReturnType<typeof full>>) => (await t.app.secrets.names()).filter((n) => n.startsWith('host.'))

  it.each([
    ['token', set('cf-second-value-000003'), 'cf-second-value-000003'],
    ['removal', { accountId: 'main', action: 'remove' }, undefined]
  ])('a later %s for Cloudflare is not overwritten by the configuration save that is still waiting', async (_what, second, want) => {
    const t = await full()
    await t.app.secrets.set(CF, 'stored-before-000000')
    t.backend.hold = 'encrypt'
    const one = t.save({ namecheap: set('nc-first-value-000001'), cloudflare: set('cf-first-value-000002') })
    await called(t.backend)
    const two = t.save({ cloudflare: second })
    await later()
    t.releaseAll()
    await Promise.all([one, two])
    if (want) expect(await t.app.secrets.get(CF)).toBe(want)
    else expect(await t.app.secrets.has(CF)).toBe(false)
  })

  it('a lock during a configuration save answers LOCKED and writes no credential', async () => {
    const t = await full()
    t.backend.hold = 'encrypt'
    const one = t.save({ namecheap: set('nc-first-value-000001'), cloudflare: set('cf-first-value-000002') })
    await called(t.backend)
    t.app.auth.lock()
    t.releaseAll()
    expect((await one).error?.code).toBe('LOCKED')
    await t.app.auth.unlock(PW)
    expect([await t.app.secrets.has(NC), await t.app.secrets.has(CF)]).toEqual([false, false])
  })

  it('a host removed while its create still waits keeps no password', async () => {
    const t = await full()
    t.backend.hold = 'encrypt'
    const create = t.call('core:hosts:create', host({ secret: 'host-password-000001' }))
    await called(t.backend)
    const id = (await t.app.hosts.list())[0]!.id
    const removed = t.call('core:hosts:remove', { id })
    await later()
    t.releaseAll()
    await Promise.all([create, removed])
    expect(await hostSecrets(t)).toEqual([])
  })

  it('a password save followed by a change to key authentication: the password is not written back', async () => {
    const t = await full()
    const id = (await t.call('core:hosts:create', host())).data!.id
    t.backend.hold = 'encrypt'
    const other = t.app.secrets.set('cert.unrelated', VALUE)
    await called(t.backend)
    const one = t.call('core:hosts:update', { id, ...host({ secret: 'host-password-000003' }) })
    await later()
    const two = t.call('core:hosts:update', { id, ...host({ auth: { type: 'key', keyPath: '/home/deploy/.ssh/id_ed25519' } }) })
    await later()
    t.releaseAll()
    await Promise.all([other, one, two])
    expect((await t.app.hosts.list())[0]!.auth.type).toBe('key')
    expect(await hostSecrets(t)).toEqual([])
  })

  it('a host removal during a pending save completes although the app locks: no host and no password remain', async () => {
    const t = await full()
    const id = (await t.call('core:hosts:create', host({ secret: 'host-password-000006' }))).data!.id
    t.backend.hold = 'encrypt'
    const other = t.app.secrets.set('cert.unrelated', VALUE).catch(() => 'locked')
    await called(t.backend)
    const removed = t.call('core:hosts:remove', { id })
    await later()
    t.app.auth.lock()
    t.releaseAll()
    const [, r] = await Promise.all([other, removed])
    expect(r.ok).toBe(true)
    await t.app.auth.unlock(PW)
    expect(await t.app.hosts.list()).toEqual([])
    expect(await hostSecrets(t)).toEqual([])
  })

  it('a lock during a host create answers LOCKED and writes no password', async () => {
    const t = await full()
    t.backend.hold = 'encrypt'
    const create = t.call('core:hosts:create', host({ secret: 'host-password-000007' }))
    await called(t.backend)
    t.app.auth.lock()
    t.releaseAll()
    expect((await create).error?.code).toBe('LOCKED')
    await t.app.auth.unlock(PW)
    expect(await hostSecrets(t)).toEqual([])
  })

  it('an unusable key store is reported per credential by the configuration save', async () => {
    const t = await full()
    t.backend.encrypt = async () => {
      throw new Error('refused')
    }
    t.backend.available = false
    const r = (await t.save({ namecheap: set('nc-first-value-000001') })) as { data?: unknown }
    expect(r.data).toMatchObject({ result: { credentials: { namecheap: { outcome: 'failed', message: 'secret encryption is not available' } } } })
  })

  it('a run reading its API key while the app locks holds the session: the request carries the key', async () => {
    const t = await full()
    const key = 'nc-run-canary-0000001'
    expect((await t.save({ namecheap: set(key), cloudflare: set('cf-run-canary-0000002') })).ok).toBe(true)
    const sent: string[] = []
    const h = await makeHarness()
    const parts = buildCert(
      {
        ...t.app.toolCtx,
        cipher: t.app.auth.cipher,
        hosts: { list: async () => [{ id: 'h1' }], get: async () => ({ id: 'h1' }) },
        logs: t.app.logs,
        ssh: {},
        notify: { notify: () => {}, setTrayState: () => {} },
        session: { hold: (r: string) => t.app.auth.hold(r) },
        ipc: { handle: () => {}, emit: () => {} }
      } as unknown as ToolContext,
      {
        fetch: (async (url: unknown, init?: { body?: unknown }) => {
          sent.push(`${String(url)} ${String(init?.body ?? '')}`)
          throw new Error('no network')
        }) as typeof fetch,
        makeCloudflare: () => h.cf,
        retrySleep: async () => {},
        sleep: async () => {}
      }
    )
    t.backend.hold = 'decrypt'
    const started = parts.workflow.startRun(ownerCsr())
    await called(t.backend)
    t.app.auth.lock()
    t.releaseAll()
    await started
    await parts.workflow.idle()
    expect(sent.join('\n')).toContain(key)
    await expect(t.app.secrets.get(NC)).rejects.toMatchObject({ code: 'LOCKED' })
  })
})
