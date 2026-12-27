import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { ALWAYS_CHANNELS, gateEvents, installLockGuard, registerAuthChannels } from '../src/main/auth-channels'
import { AuthService } from '../src/main/core/auth'
import { registerCoreChannels } from '../src/main/core-channels'
import { HostsService } from '../src/main/core/hosts'
import { LogsService } from '../src/main/core/logs'
import { Redactor } from '../src/main/core/redactor'
import { SecretsService } from '../src/main/core/secrets'
import { Dispatcher, type Handler } from '../src/main/dispatcher'
import { Registry } from '../src/main/registry'
import type { ToolModule } from '../src/main/tools'
import type { IpcResult } from '../src/shared/ipc'
import { FakeCryptoBackend } from './helpers/fake-crypto'
import { tmpDir } from './helpers/tmp'

const PW = 'correct-horse-staple'

/** Wraps every handler registered through the dispatcher in a spy, so a test can see which ones ran. */
class SpyDispatcher extends Dispatcher {
  readonly spies = new Map<string, ReturnType<typeof vi.fn>>()
  override registerCore(channel: string, handler: Handler, meta = {}) {
    const spy = vi.fn(handler)
    this.spies.set(channel, spy)
    super.registerCore(channel, spy, meta)
  }
  override scoped(toolId: string) {
    const inner = super.scoped(toolId)
    return {
      ...inner,
      handle: (action: string, handler: Handler, meta = {}) => {
        const spy = vi.fn(handler)
        this.spies.set(`tool:${toolId}:${action}`, spy)
        inner.handle(action, spy, meta)
      }
    }
  }
}

async function make() {
  const dir = await tmpDir()
  const redactor = new Redactor()
  const secrets = new SecretsService(join(dir, 'secrets.json'), new FakeCryptoBackend(), redactor)
  const auth = new AuthService({ path: join(dir, 'auth.json'), secrets, redactor, kdf: { N: 16, r: 1, p: 1 } })
  secrets.setCipher(auth.cipher)
  await auth.init()
  let n = 0
  const hosts = new HostsService(join(dir, 'hosts.json'), secrets, () => `h${++n}`)
  const logs = new LogsService(join(dir, 'logs'), redactor)
  const sent: Array<[string, unknown]> = []
  const dispatcher = new SpyDispatcher((t) => redactor.redact(t), gateEvents((c, p) => sent.push([c, p]), auth))
  installLockGuard(dispatcher, auth)
  const tool: ToolModule = {
    id: 'cert',
    title: 'Certificates',
    register: (ctx) => {
      ctx.ipc.handle('run', () => 'ran')
      ctx.ipc.handle('status', () => 'status') // a tool channel named like a core one is still requires-unlock
    }
  }
  const registry = new Registry([tool], dispatcher, {} as never, { error: () => {} })
  registry.registerAll()
  dispatcher.registerCore('core:tools:list', () => registry.list())
  registerAuthChannels(dispatcher, auth, secrets)
  registerCoreChannels({ dispatcher, hosts, secrets, ssh: { probeHostKey: async () => 'SHA256:' + 'A'.repeat(43) }, logs })
  const call = (channel: string, payload?: unknown) => dispatcher.dispatch(channel, payload) as Promise<IpcResult>
  return { auth, dispatcher, call, sent, secrets }
}

describe('lock guard', () => {
  it('the set of channels with access "always" is exactly the four named in the spec', async () => {
    const t = await make()
    const always = t.dispatcher.list().filter((c) => c.meta.access === 'always').map((c) => c.channel).sort()
    expect(always).toEqual([...ALWAYS_CHANNELS].sort())
    expect(always).toEqual(['core:auth:reset', 'core:auth:setup', 'core:auth:status', 'core:auth:unlock'])
    // lock, changePassword and the timeout setting need the unlocked state
    for (const c of ['core:auth:lock', 'core:auth:changePassword', 'core:auth:setIdleTimeout']) {
      expect(t.dispatcher.list().find((x) => x.channel === c)?.meta.access).toBe('requires-unlock')
    }
  })

  it.each(['NO_PASSWORD', 'LOCKED'] as const)('state %s: every runtime channel outside the four returns LOCKED and its handler is not called', async (state) => {
    const t = await make()
    await t.auth.setup(PW)
    if (state === 'NO_PASSWORD') {
      t.auth.lock()
      await t.auth.reset('RESET')
    } else t.auth.lock()
    expect(t.auth.currentState).toBe(state)
    const all = t.dispatcher.list().map((c) => c.channel)
    expect(all.length).toBeGreaterThan(15) // hosts, logs, tools, auth, the tool's own (the three core secret channels are gone)
    for (const s of t.dispatcher.spies.values()) s.mockClear()
    const checked: string[] = []
    for (const channel of all) {
      if ((ALWAYS_CHANNELS as readonly string[]).includes(channel)) continue
      const r = await t.call(channel, { id: 'x', name: 'cert.apiKey', value: 'abcdefgh', password: PW, month: '2026-12', operationId: 'x' })
      expect(r, channel).toMatchObject({ ok: false, error: { code: 'LOCKED' } })
      expect(t.dispatcher.spies.get(channel)?.mock.calls.length, `${channel} handler ran`).toBe(0)
      checked.push(channel)
    }
    expect(checked).toContain('tool:cert:run')
    expect(checked).toContain('core:hosts:list')
    expect(checked).toContain('core:auth:lock')
    expect(checked).toContain('core:auth:changePassword')
    expect(checked).toHaveLength(all.length - 4)
  })

  it('unknown channels stay UNKNOWN_CHANNEL, also while locked', async () => {
    const t = await make()
    expect(await t.call('core:nothing:here')).toMatchObject({ ok: false, error: { code: 'UNKNOWN_CHANNEL' } })
  })

  it('once unlocked the same channels work', async () => {
    const t = await make()
    await t.call('core:auth:setup', { password: PW })
    expect(await t.call('tool:cert:run')).toEqual({ ok: true, data: 'ran' })
    expect(await t.call('core:hosts:list')).toEqual({ ok: true, data: [] })
    await t.call('core:auth:lock')
    expect(await t.call('tool:cert:run')).toMatchObject({ ok: false, error: { code: 'LOCKED' } })
  })
})

describe('auth channels', () => {
  it('status reports the state and whether secrets exist for the erase warning (no password yet)', async () => {
    const t = await make()
    expect(await t.call('core:auth:status')).toMatchObject({ ok: true, data: { state: 'NO_PASSWORD', secretsExist: false } })
  })

  it('status reports secretsExist when an unreadable or non-empty secrets file is there', async () => {
    const t = await make()
    const { writeFile } = await import('node:fs/promises')
    await writeFile(join((t.secrets as unknown as { store: { filePath: string } }).store.filePath), JSON.stringify({ version: 2, entries: { 'a.b': 'AAAA' } }))
    expect(await t.call('core:auth:status')).toMatchObject({ data: { secretsExist: true } })
  })

  it('setup, unlock errors, lock, change password and the timeout work through the channels', async () => {
    const t = await make()
    expect(await t.call('core:auth:setup', { password: 'short' })).toMatchObject({ ok: false, error: { code: 'VALIDATION' } })
    expect(await t.call('core:auth:setup', { password: PW })).toMatchObject({ ok: true })
    expect(await t.call('core:auth:setup', { password: PW })).toMatchObject({ ok: false, error: { code: 'BAD_STATE' } })
    expect(await t.call('core:auth:setIdleTimeout', { minutes: 61 })).toMatchObject({ ok: false, error: { code: 'VALIDATION' } })
    expect(await t.call('core:auth:setIdleTimeout', { minutes: 30 })).toMatchObject({ ok: true, data: 30 })
    expect(await t.call('core:auth:changePassword', { oldPassword: PW, newPassword: 'another phrase 2' })).toMatchObject({ ok: true })
    await t.call('core:auth:lock')
    expect(await t.call('core:auth:unlock', { password: PW })).toMatchObject({ ok: false, error: { code: 'WRONG_PASSWORD' } })
    expect(await t.call('core:auth:unlock', { password: 'another phrase 2' })).toMatchObject({ ok: true })
  })

  it('a throttled unlock reports the remaining seconds as a field', async () => {
    const t = await make()
    await t.call('core:auth:setup', { password: PW })
    await t.call('core:auth:lock')
    for (let i = 0; i < 4; i++) await t.call('core:auth:unlock', { password: 'bad password ' + i + 'xxxx' })
    const r = await t.call('core:auth:unlock', { password: PW })
    expect(r).toMatchObject({ ok: false, error: { code: 'THROTTLED', fields: { retryAfterSeconds: expect.stringMatching(/^\d+$/) } } })
  })

  it('reset needs the exact phrase', async () => {
    const t = await make()
    await t.call('core:auth:setup', { password: PW })
    await t.call('core:auth:lock')
    expect(await t.call('core:auth:reset', { phrase: 'reset' })).toMatchObject({ ok: false, error: { code: 'BAD_PHRASE' } })
    expect(await t.call('core:auth:reset', { phrase: 'RESET' })).toMatchObject({ ok: true })
    expect(await t.call('core:auth:status')).toMatchObject({ data: { state: 'NO_PASSWORD' } })
  })

  it('the password never comes back in a response or error', async () => {
    const t = await make()
    const results = [
      await t.call('core:auth:setup', { password: PW }),
      await t.call('core:auth:changePassword', { oldPassword: 'wrong old password', newPassword: PW }),
      await t.call('core:auth:status')
    ]
    expect(JSON.stringify(results)).not.toContain(PW)
    expect(JSON.stringify(results)).not.toContain('wrong old password')
  })
})

describe('events while locked', () => {
  it('only core:auth:* events are sent while locked; all are sent when unlocked', async () => {
    const t = await make()
    t.dispatcher.emitCore('core:status', { level: 'info', text: 'secret-ish' })
    t.dispatcher.scoped('cert').emit('progress', { step: 1 })
    t.dispatcher.emitCore('core:auth:state', { state: 'LOCKED' })
    expect(t.sent.map((s) => s[0])).toEqual(['core:auth:state'])
    await t.auth.setup(PW)
    t.dispatcher.emitCore('core:status', { level: 'info', text: 'x' })
    t.dispatcher.scoped('cert').emit('progress', { step: 2 })
    expect(t.sent.map((s) => s[0])).toEqual(['core:auth:state', 'core:status', 'tool:cert:progress'])
  })
})
