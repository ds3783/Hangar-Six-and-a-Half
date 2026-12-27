import { describe, expect, it, vi } from 'vitest'
import { Dispatcher, DuplicateChannelError } from '../src/main/dispatcher'
import { Registry, type SharedContext } from '../src/main/registry'
import type { ToolContext, ToolModule } from '../src/main/tools'

const shared = {} as unknown as SharedContext

function make(tools: ToolModule[]) {
  const dispatcher = new Dispatcher()
  const errors: string[] = []
  const registry = new Registry(tools, dispatcher, shared, { error: (m) => void errors.push(m) }, (t) => t.replaceAll('s3cretValue', '[REDACTED]'))
  return { dispatcher, registry, errors }
}

const good = (id: string, over: Partial<ToolModule> = {}): ToolModule => ({
  id,
  title: id.toUpperCase(),
  register: (ctx) => ctx.ipc.handle('ping', () => id),
  ...over
})

describe('Registry', () => {
  it('registers tools: they appear in the list and their channels are callable', async () => {
    const { dispatcher, registry } = make([good('cert'), good('other')])
    registry.registerAll()
    expect(registry.list()).toEqual([
      { id: 'cert', title: 'CERT', status: 'ok' },
      { id: 'other', title: 'OTHER', status: 'ok' }
    ])
    expect(await dispatcher.dispatch('tool:cert:ping', null)).toEqual({ ok: true, data: 'cert' })
  })

  it('a tool that throws on register is logged and skipped; others still register', async () => {
    const bad = good('bad', {
      register: (ctx) => {
        ctx.ipc.handle('half', () => 1)
        throw new Error('boom s3cretValue')
      }
    })
    const { dispatcher, registry, errors } = make([bad, good('ok')])
    registry.registerAll()
    expect(registry.list()).toEqual([
      { id: 'bad', title: 'BAD', status: 'failed', error: 'boom [REDACTED]' },
      { id: 'ok', title: 'OK', status: 'ok' }
    ])
    expect(errors[0]).toContain('tool bad failed')
    expect(errors[0]).not.toContain('s3cretValue')
    // the half-registered channel of the failed tool is gone, the healthy tool works
    expect(dispatcher.list().map((e) => e.channel)).toEqual(['tool:ok:ping'])
  })

  it('a tool registering the same action twice fails startup and names the channel', () => {
    const dup = good('cert', {
      register: (ctx) => {
        ctx.ipc.handle('x', () => 1)
        ctx.ipc.handle('x', () => 2)
      }
    })
    const { registry } = make([dup])
    expect(() => registry.registerAll()).toThrow(DuplicateChannelError)
    expect(() => make([dup]).registry.registerAll()).toThrow('tool:cert:x')
  })

  it('two tools with the same id fail startup', () => {
    expect(() => make([good('cert'), good('cert')]).registry.registerAll()).toThrow(DuplicateChannelError)
  })

  it('validates id and title', () => {
    const { registry } = make([good('Bad Id'), good('ok', { title: ' ' })])
    registry.registerAll()
    expect(registry.list().map((t) => t.status)).toEqual(['failed', 'failed'])
  })

  it('onAppStart runs after registration; a failing onAppStart marks only that tool failed and removes its channels', async () => {
    const started = vi.fn()
    const { dispatcher, registry } = make([
      good('a', { onAppStart: () => { throw new Error('start failed') } }),
      good('b', { onAppStart: started })
    ])
    registry.registerAll()
    await registry.startAll()
    expect(started).toHaveBeenCalledOnce()
    expect(registry.list()).toEqual([
      { id: 'a', title: 'A', status: 'failed', error: 'start failed' },
      { id: 'b', title: 'B', status: 'ok' }
    ])
    expect(dispatcher.list().map((e) => e.channel)).toEqual(['tool:b:ping'])
  })

  it('refuses the tool ids host and core, which the core keeps for its own secret names', () => {
    const { registry } = make([good('host'), good('core'), good('cert')])
    registry.registerAll()
    expect(registry.list().map((t) => [t.id, t.status])).toEqual([
      ['host', 'failed'],
      ['core', 'failed'],
      ['cert', 'ok']
    ])
  })

  it('gives a tool its own secrets object: local names, the owner prefix is added by the core', async () => {
    const stored: string[] = []
    const shared = { secrets: { has: async (n: string) => (stored.push(n), true) } } as unknown as SharedContext
    let seen: ToolContext | undefined
    const reg = new Registry([good('cert', { register: (ctx) => void (seen = ctx) })], new Dispatcher(), shared, { error: () => {} })
    reg.registerAll()
    await seen!.secrets.has('namecheap.main.apiKey')
    expect(stored).toEqual(['cert.namecheap.main.apiKey'])
    await expect(seen!.secrets.has('host.h1.password')).resolves.toBe(true) // a local name; the stored name is cert.host.h1.password
    expect(stored[1]).toBe('cert.host.h1.password')
  })

  it('gives every tool the same session and cipher entries as the shared context', () => {
    let seen: unknown
    const sharedWithSession = { session: { hold: () => () => {} }, cipher: { encrypt: (_n: string, d: Buffer) => d, decrypt: (_n: string, d: Buffer) => d } } as unknown as SharedContext
    const dispatcher = new Dispatcher()
    const reg = new Registry([good('cert', { register: (ctx) => void (seen = ctx) })], dispatcher, sharedWithSession, { error: () => {} })
    reg.registerAll()
    expect(typeof (seen as { session: { hold: unknown } }).session.hold).toBe('function')
    expect((seen as { session: { hold: (r: string) => () => void } }).session.hold('x')).toBeInstanceOf(Function)
  })
})

describe('the secrets object of a tool', () => {
  it('has exactly the per-tool methods: a tool gets no way to list names or to reach the whole store', () => {
    let seen: ToolContext | undefined
    const reg = new Registry([good('probe', { register: (ctx) => void (seen = ctx) })], new Dispatcher(), { secrets: {} } as unknown as SharedContext, { error: () => {} })
    reg.registerAll()
    expect(Object.keys(seen!.secrets).sort()).toEqual(['clear', 'deleteByPrefix', 'describe', 'get', 'has', 'write'])
  })
})
