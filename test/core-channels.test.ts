import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { registerCoreChannels } from '../src/main/core-channels'
import { HostsService } from '../src/main/core/hosts'
import { LogsService } from '../src/main/core/logs'
import { Redactor } from '../src/main/core/redactor'
import { SecretsService } from '../src/main/core/secrets'
import { Dispatcher } from '../src/main/dispatcher'
import type { HostView } from '../src/shared/api-types'
import type { IpcResult } from '../src/shared/ipc'
import { readDataText } from './helpers/data'
import { FakeCryptoBackend } from './helpers/fake-crypto'
import { tmpDir } from './helpers/tmp'

const FP = 'SHA256:' + 'A'.repeat(43)

async function make() {
  const dir = await tmpDir()
  const redactor = new Redactor()
  const secrets = new SecretsService(join(dir, 'secrets.json'), new FakeCryptoBackend(), redactor)
  let n = 0
  const hosts = new HostsService(join(dir, 'hosts.json'), secrets, () => `h${++n}`)
  const logs = new LogsService(join(dir, 'logs'), redactor, () => new Date(2026, 11, 18, 10, 0, 0))
  const probeResult: { fingerprint: string; fail: boolean; gate?: Promise<void> } = { fingerprint: FP, fail: false }
  const ssh = {
    probeHostKey: async () => {
      await probeResult.gate
      if (probeResult.fail) throw new Error('connection refused')
      return probeResult.fingerprint
    }
  }
  const dispatcher = new Dispatcher((t) => redactor.redact(t))
  registerCoreChannels({ dispatcher, hosts, secrets, ssh, logs })
  const call = async <T = unknown>(channel: string, payload?: unknown) => (await dispatcher.dispatch(channel, payload)) as IpcResult<T>
  const okData = async <T>(channel: string, payload?: unknown) => {
    const r = await call<T>(channel, payload)
    if (!r.ok) throw new Error(`${channel}: ${r.error.code} ${r.error.message}`)
    return r.data
  }
  return { dir, secrets, hosts, logs, dispatcher, probeResult, call, okData }
}

const host = (over: Record<string, unknown> = {}) => ({
  name: 'web-1', address: '192.0.2.10', port: 22, user: 'deploy', auth: { type: 'password' }, tags: [], ...over
})

describe('core:hosts channels', () => {
  it('creates a host, lists it with the per-host secret status and persists', async () => {
    const t = await make()
    const created = await t.okData<HostView>('core:hosts:create', host({ secret: 'host-password-1' }))
    expect(created).toMatchObject({ id: 'h1', name: 'web-1', secretIsSet: true, hostKeyFingerprint: '' })
    expect(await t.secrets.has('host.h1.password')).toBe(true)
    const list = await t.okData<HostView[]>('core:hosts:list')
    expect(list).toHaveLength(1)
    expect(JSON.stringify(list)).not.toContain('host-password-1')
  })

  it('a passphrase or password is optional', async () => {
    const t = await make()
    const created = await t.okData<HostView>('core:hosts:create', host())
    expect(created.secretIsSet).toBe(false)
  })

  it('returns a message per field for invalid input', async () => {
    const t = await make()
    const r = await t.call('core:hosts:create', host({ name: '', port: 0, address: 'a b', user: '', auth: { type: 'key', keyPath: '' } }))
    expect(r).toMatchObject({ ok: false, error: { code: 'VALIDATION' } })
    if (r.ok) throw new Error('unreachable')
    expect(Object.keys(r.error.fields ?? {}).sort()).toEqual(['address', 'keyPath', 'name', 'port', 'user'])
  })

  it('rejects an empty port, a non-integer port and duplicate tags', async () => {
    const t = await make()
    for (const port of ['', 22.5, 65536, 'x']) {
      const r = await t.call('core:hosts:create', host({ port }))
      expect(r.ok, String(port)).toBe(false)
    }
    const dup = await t.call('core:hosts:create', host({ tags: ['a', 'a'] }))
    expect(dup).toMatchObject({ ok: false, error: { code: 'VALIDATION' } })
  })

  it('accepts an IPv6 address and the documentation IPv6 range', async () => {
    const t = await make()
    expect((await t.call('core:hosts:create', host({ address: '2001:db8::10' }))).ok).toBe(true)
  })

  it('editing keeps the host\'s own name and the confirmed fingerprint unless address or port changes', async () => {
    const t = await make()
    const h = await t.okData<HostView>('core:hosts:create', host())
    await t.okData('core:hosts:probeHostKey', { id: h.id })
    await t.okData('core:hosts:confirmHostKey', { id: h.id, fingerprint: FP })
    const same = await t.okData<HostView>('core:hosts:update', { id: h.id, ...host({ tags: ['x'] }) })
    expect(same.hostKeyFingerprint).toBe(FP)
    const moved = await t.okData<HostView>('core:hosts:update', { id: h.id, ...host({ port: 2200 }) })
    expect(moved.hostKeyFingerprint).toBe('')
  })

  it('confirm requires the fingerprint that the last probe returned', async () => {
    const t = await make()
    const h = await t.okData<HostView>('core:hosts:create', host())
    expect(await t.call('core:hosts:confirmHostKey', { id: h.id, fingerprint: FP })).toMatchObject({ ok: false, error: { code: 'NOT_PROBED' } })
    await t.okData('core:hosts:probeHostKey', { id: h.id })
    const other = 'SHA256:' + 'B'.repeat(43)
    expect(await t.call('core:hosts:confirmHostKey', { id: h.id, fingerprint: other })).toMatchObject({ ok: false, error: { code: 'NOT_PROBED' } })
    expect((await t.okData<HostView[]>('core:hosts:list'))[0]?.hostKeyFingerprint).toBe('')
    expect(await t.call('core:hosts:confirmHostKey', { id: h.id, fingerprint: 'not-a-fingerprint' })).toMatchObject({ ok: false, error: { code: 'BAD_REQUEST' } })
    await t.okData('core:hosts:confirmHostKey', { id: h.id, fingerprint: FP })
    expect((await t.okData<HostView[]>('core:hosts:list'))[0]?.hostKeyFingerprint).toBe(FP)
  })

  it('a failed probe is an error and nothing is stored', async () => {
    const t = await make()
    const h = await t.okData<HostView>('core:hosts:create', host())
    t.probeResult.fail = true
    expect(await t.call('core:hosts:probeHostKey', { id: h.id })).toMatchObject({ ok: false })
    expect((await t.okData<HostView[]>('core:hosts:list'))[0]?.hostKeyFingerprint).toBe('')
  })

  it('removal deletes the host and its secrets; a jump host in use cannot be removed', async () => {
    const t = await make()
    const a = await t.okData<HostView>('core:hosts:create', host({ name: 'a', secret: 'secret-of-host-a' }))
    const b = await t.okData<HostView>('core:hosts:create', host({ name: 'b', jumpHostId: a.id }))
    expect(await t.call('core:hosts:remove', { id: a.id })).toMatchObject({ ok: false, error: { code: 'REFUSED' } })
    await t.okData('core:hosts:remove', { id: b.id })
    await t.okData('core:hosts:remove', { id: a.id })
    expect(await t.okData<HostView[]>('core:hosts:list')).toEqual([])
    expect(await t.secrets.names()).toEqual([])
  })

  it('a corrupt hosts file is reported and left untouched', async () => {
    const t = await make()
    await writeFile(join(t.dir, 'hosts.json'), '{broken')
    expect(await t.call('core:hosts:list')).toMatchObject({ ok: false, error: { code: 'UNREADABLE_FILE' } })
    expect(await t.call('core:hosts:create', host())).toMatchObject({ ok: false })
    expect(await readFile(join(t.dir, 'hosts.json'), 'utf8')).toBe('{broken')
  })
})

describe('removed secret channels (tool-secrets E1)', () => {
  it('core:secrets:slots, set and remove are answered as unknown channels and are not in the dispatcher list', async () => {
    const t = await make()
    const listed = t.dispatcher.list().map((e) => e.channel)
    for (const channel of ['core:secrets:slots', 'core:secrets:set', 'core:secrets:remove']) {
      expect(listed, channel).not.toContain(channel)
      expect(await t.call(channel, { name: 'host.h1.password', value: 'a-host-password' }), channel).toMatchObject({ ok: false, error: { code: 'UNKNOWN_CHANNEL' } })
    }
    expect(await t.secrets.names()).toEqual([])
  })
})

describe('no channel returns a secret value', () => {
  it('every registered channel, called with plausible payloads, never echoes a stored secret', async () => {
    const t = await make()
    const value = 'TOP-SECRET-VALUE-0123456789'
    const h = await t.okData<HostView>('core:hosts:create', host({ secret: value + '-host' }))
    await t.secrets.set('cert.apiKey', value)
    await t.secrets.set('cert.passphrase', value + '-pass')
    const op = await t.logs.startOperation('cert')
    await op.log('step', 'info', 'a line')

    const channels = t.dispatcher.list().map((e) => e.channel)
    expect(channels).toEqual(expect.arrayContaining(['core:hosts:list', 'core:logs:read', 'core:hosts:probeHostKey']))
    const payloads: unknown[] = [
      undefined,
      {},
      { id: h.id },
      { id: h.id, fingerprint: FP },
      { name: 'cert.apiKey', value: 'another-new-value-1' },
      { name: 'cert.apiKey' },
      { month: op.id.slice(0, 7) },
      { operationId: op.id, offset: 0, limit: 10 },
      { name: `host.${h.id}.password`, value: 'x' }
    ]
    const seen: string[] = []
    for (const channel of channels) {
      for (const payload of payloads) {
        const r = await t.call(channel, payload)
        seen.push(JSON.stringify(r))
      }
    }
    expect(seen.length).toBe(channels.length * payloads.length)
    for (const s of seen) {
      expect(s).not.toContain(value) // the two long values and the host secret share this prefix
    }
    // the same holds for a host create that stores a fresh secret
    const echoed = JSON.stringify(await t.call('core:hosts:create', host({ name: 'fresh', address: '192.0.2.50', secret: 'brand-new-secret-77' })))
    expect(echoed).not.toContain('brand-new-secret-77')
  })
})

describe('core:logs channels', () => {
  it('lists months that have operations and pages operations and lines', async () => {
    const t = await make()
    expect(await t.okData('core:logs:listMonths')).toEqual([])
    const op = await t.logs.startOperation('cert')
    for (let i = 0; i < 3; i++) await op.log(`s${i}`, 'info', 'm')
    await op.finish('ok')
    const month = op.id.slice(0, 7)
    expect(await t.okData('core:logs:listMonths')).toEqual([month])
    const ops = await t.okData<{ items: { id: string; outcome?: string }[] }>('core:logs:listOperations', { month })
    expect(ops.items[0]).toMatchObject({ id: op.id, outcome: 'ok' })
    const lines = await t.okData<{ items: { step: string }[] }>('core:logs:read', { operationId: op.id })
    expect(lines.items.map((l) => l.step)).toEqual(['s0', 's1', 's2'])
  })

  it('a bad operation id or month is an error, not a file read', async () => {
    const t = await make()
    expect(await t.call('core:logs:read', { operationId: '../../x' })).toMatchObject({ ok: false, error: { code: 'LOGS' } })
    expect(await t.call('core:logs:listOperations', { month: '../x' })).toMatchObject({ ok: false, error: { code: 'LOGS' } })
  })
})

describe('review fixes U1, U3, U4', () => {
  it('U1: an update discards the last probe, even one that left the fingerprint empty', async () => {
    const t = await make()
    const h = await t.okData<HostView>('core:hosts:create', host())
    await t.okData('core:hosts:probeHostKey', { id: h.id })
    await t.okData('core:hosts:update', { id: h.id, ...host({ address: '192.0.2.77' }) })
    expect(await t.call('core:hosts:confirmHostKey', { id: h.id, fingerprint: FP })).toMatchObject({ ok: false, error: { code: 'NOT_PROBED' } })
    expect((await t.okData<HostView[]>('core:hosts:list'))[0]?.hostKeyFingerprint).toBe('')
  })

  it('U1: an update that changes nothing about the route also discards the probe', async () => {
    const t = await make()
    const h = await t.okData<HostView>('core:hosts:create', host())
    await t.okData('core:hosts:probeHostKey', { id: h.id })
    await t.okData('core:hosts:update', { id: h.id, ...host({ tags: ['x'] }) })
    expect(await t.call('core:hosts:confirmHostKey', { id: h.id, fingerprint: FP })).toMatchObject({ ok: false, error: { code: 'NOT_PROBED' } })
  })

  it('U3: a too-short new secret on update changes nothing (record, old secrets)', async () => {
    const t = await make()
    const h = await t.okData<HostView>('core:hosts:create', host({ secret: 'old-password-1' }))
    const r = await t.call('core:hosts:update', { id: h.id, ...host({ name: 'renamed', secret: 'short' }) })
    expect(r).toMatchObject({ ok: false, error: { code: 'VALIDATION', fields: { secret: expect.any(String) } } })
    const after = (await t.okData<HostView[]>('core:hosts:list'))[0] as HostView
    expect(after.name).toBe('web-1')
    expect(await t.secrets.get(`host.${h.id}.password`)).toBe('old-password-1')
  })

  it('U3: a failing update does not delete the other authentication method\'s secret', async () => {
    const t = await make()
    const h = await t.okData<HostView>('core:hosts:create', host({ secret: 'old-password-1' }))
    const r = await t.call('core:hosts:update', { id: h.id, ...host({ auth: { type: 'key', keyPath: '/home/example/.ssh/id' }, secret: 'abc' }) })
    expect(r).toMatchObject({ ok: false, error: { code: 'VALIDATION' } })
    expect(await t.secrets.has(`host.${h.id}.password`)).toBe(true)
    expect(((await t.okData<HostView[]>('core:hosts:list'))[0] as HostView).auth).toEqual({ type: 'password' })
  })

  it('U3: a too-short secret on create creates no host', async () => {
    const t = await make()
    expect(await t.call('core:hosts:create', host({ secret: 'abc' }))).toMatchObject({ ok: false, error: { code: 'VALIDATION' } })
    expect(await t.okData<HostView[]>('core:hosts:list')).toEqual([])
  })

  it('U4: a host secret is stored only under the name of the host\'s current auth type', async () => {
    const t = await make()
    const key = await t.okData<HostView>('core:hosts:create', host({ name: 'k', auth: { type: 'key', keyPath: '/home/example/.ssh/id' }, secret: 'a-host-passphrase' }))
    const pw = await t.okData<HostView>('core:hosts:create', host({ name: 'p', address: '192.0.2.11', secret: 'a-host-password' }))
    expect(await t.secrets.has(`host.${key.id}.passphrase`)).toBe(true)
    expect(await t.secrets.has(`host.${key.id}.password`)).toBe(false)
    expect(await t.secrets.has(`host.${pw.id}.password`)).toBe(true)
    expect(await t.secrets.has(`host.${pw.id}.passphrase`)).toBe(false)
  })
})

describe('review fix U5: a probe that returns after an update is not recorded', () => {
  it('update while the probe is in flight: the probe fails as stale and confirm is rejected', async () => {
    const t = await make()
    const h = await t.okData<HostView>('core:hosts:create', host())
    let open!: () => void
    t.probeResult.gate = new Promise<void>((r) => (open = r))
    const probing = t.call('core:hosts:probeHostKey', { id: h.id })
    await t.okData('core:hosts:update', { id: h.id, ...host({ address: '192.0.2.99' }) })
    open()
    expect(await probing).toMatchObject({ ok: false, error: { code: 'STALE_PROBE' } })
    expect(await t.call('core:hosts:confirmHostKey', { id: h.id, fingerprint: FP })).toMatchObject({ ok: false, error: { code: 'NOT_PROBED' } })
    expect(((await t.okData<HostView[]>('core:hosts:list'))[0] as HostView).hostKeyFingerprint).toBe('')
  })

  it('a probe started after the update works normally', async () => {
    const t = await make()
    const h = await t.okData<HostView>('core:hosts:create', host())
    await t.okData('core:hosts:update', { id: h.id, ...host({ address: '192.0.2.99' }) })
    await t.okData('core:hosts:probeHostKey', { id: h.id })
    await t.okData('core:hosts:confirmHostKey', { id: h.id, fingerprint: FP })
  })

  it('an update of another host does not make this probe stale', async () => {
    const t = await make()
    const a = await t.okData<HostView>('core:hosts:create', host())
    const b = await t.okData<HostView>('core:hosts:create', host({ name: 'b', address: '192.0.2.12' }))
    let open!: () => void
    t.probeResult.gate = new Promise<void>((r) => (open = r))
    const probing = t.call('core:hosts:probeHostKey', { id: a.id })
    await t.okData('core:hosts:update', { id: b.id, ...host({ name: 'b', address: '192.0.2.13' }) })
    open()
    expect(await probing).toMatchObject({ ok: true })
  })
})

describe('U3 with a secret over the length limit', () => {
  it('a 4097-character secret is rejected before the host is created or changed', async () => {
    const t = await make()
    const tooLong = 'x'.repeat(4097)
    expect(await t.call('core:hosts:create', host({ secret: tooLong }))).toMatchObject({ ok: false, error: { code: 'VALIDATION', fields: { secret: expect.any(String) } } })
    expect(await t.okData<HostView[]>('core:hosts:list')).toEqual([])
    const h = await t.okData<HostView>('core:hosts:create', host({ secret: 'old-password-1' }))
    expect(await t.call('core:hosts:update', { id: h.id, ...host({ name: 'renamed', secret: tooLong }) })).toMatchObject({ ok: false, error: { code: 'VALIDATION' } })
    expect(((await t.okData<HostView[]>('core:hosts:list'))[0] as HostView).name).toBe('web-1')
    expect(await t.secrets.get(`host.${h.id}.password`)).toBe('old-password-1')
    // exactly 4096 is fine
    await t.okData('core:hosts:update', { id: h.id, ...host({ secret: 'y'.repeat(4096) }) })
  })
})

describe('the host secret when the way of signing in changes', () => {
  it('a new secret replaces the one of the other kind, a save without a secret keeps it, and no reply carries a value', async () => {
    const t = await make()
    const h = await t.okData<HostView>('core:hosts:create', host({ auth: { type: 'key', keyPath: '/home/example/.ssh/id' }, secret: 'canary-passphrase-1' }))
    const changed = await t.okData<HostView>('core:hosts:update', { id: h.id, ...host({ secret: 'canary-password-1' }) })
    expect(await t.secrets.names()).toEqual([`host.${h.id}.password`])
    expect(await t.secrets.get(`host.${h.id}.password`)).toBe('canary-password-1')
    const kept = await t.okData<HostView>('core:hosts:update', { id: h.id, ...host({ tags: ['x'] }) })
    expect(kept.secretIsSet).toBe(true)
    expect(await t.secrets.get(`host.${h.id}.password`)).toBe('canary-password-1')
    expect(JSON.stringify([h, changed, kept, await t.call('core:hosts:list')])).not.toContain('canary-')
  })
})

describe('host secret and port handling on the channels', () => {
  it('a key passphrase sent with a new host is stored under the host, not in the hosts file (UI-TC-035)', async () => {
    const t = await make()
    const secret = ['passphrase', 'for', 'web1'].join('-')
    const h = await t.okData<HostView>('core:hosts:create', host({ auth: { type: 'key', keyPath: '/home/example/.ssh/id' }, secret }))
    expect(await t.secrets.get(`host.${h.id}.passphrase`)).toBe(secret)
    expect(readDataText(join(t.dir, 'hosts.json'))).not.toContain(secret)
  })

  it('clearing the port while editing is rejected on the port field and the stored port stays (UI-TC-139)', async () => {
    const t = await make()
    const h = await t.okData<HostView>('core:hosts:create', host({ port: 2222 }))
    const r = await t.call('core:hosts:update', { id: h.id, ...host({ port: '' }) })
    expect(r).toMatchObject({ ok: false, error: { code: 'VALIDATION', fields: { port: expect.any(String) } } })
    expect((await t.okData<HostView[]>('core:hosts:list'))[0]?.port).toBe(2222)
  })
})
