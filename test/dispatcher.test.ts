import { describe, expect, it, vi } from 'vitest'
import { Dispatcher, DuplicateChannelError, InvalidChannelError, IpcFailure } from '../src/main/dispatcher'

describe('Dispatcher (pure, no Electron)', () => {
  it('prefixes tool channels: tool "cert" registering "start" gives tool:cert:start', async () => {
    const d = new Dispatcher()
    d.scoped('cert').handle('start', () => 'started')
    expect(d.list().map((e) => e.channel)).toEqual(['tool:cert:start'])
    expect(await d.dispatch('tool:cert:start', null)).toEqual({ ok: true, data: 'started' })
  })

  it('lists every channel including core ones, with metadata defaulting to requires-unlock', () => {
    const d = new Dispatcher()
    d.registerCore('core:hosts:list', () => [])
    d.registerCore('core:auth:status', () => 1, { access: 'always' })
    d.scoped('cert').handle('run', () => 1)
    expect(d.list()).toEqual([
      { channel: 'core:hosts:list', meta: { access: 'requires-unlock' } },
      { channel: 'core:auth:status', meta: { access: 'always' } },
      { channel: 'tool:cert:run', meta: { access: 'requires-unlock' } }
    ])
  })

  it('rejects an unknown channel and runs nothing', async () => {
    const d = new Dispatcher()
    const handler = vi.fn()
    d.registerCore('core:a:b', handler)
    expect(await d.dispatch('core:a:c', null)).toMatchObject({ ok: false, error: { code: 'UNKNOWN_CHANNEL' } })
    expect(await d.dispatch(42, null)).toMatchObject({ ok: false, error: { code: 'UNKNOWN_CHANNEL' } })
    expect(handler).not.toHaveBeenCalled()
  })

  it('a guard that throws stops the handler from running', async () => {
    const d = new Dispatcher()
    const handler = vi.fn()
    d.registerCore('core:a:b', handler)
    d.addGuard(() => {
      throw new IpcFailure('LOCKED', 'locked')
    })
    expect(await d.dispatch('core:a:b', null)).toEqual({ ok: false, error: { code: 'LOCKED', message: 'locked' } })
    expect(handler).not.toHaveBeenCalled()
  })

  it('guards run in order and see the channel and its metadata', async () => {
    const d = new Dispatcher()
    const seen: string[] = []
    d.registerCore('core:a:b', () => 1, { access: 'always' })
    d.addGuard((c, m) => void seen.push(`1:${c}:${m.access}`))
    d.addGuard((c) => void seen.push(`2:${c}`))
    await d.dispatch('core:a:b', null)
    expect(seen).toEqual(['1:core:a:b:always', '2:core:a:b'])
  })

  it('registering the same channel twice throws and names the channel', () => {
    const d = new Dispatcher()
    d.registerCore('core:a:b', () => 1)
    expect(() => d.registerCore('core:a:b', () => 2)).toThrow(DuplicateChannelError)
    expect(() => d.registerCore('core:a:b', () => 2)).toThrow('core:a:b')
    d.scoped('cert').handle('x', () => 1)
    expect(() => d.scoped('cert').handle('x', () => 1)).toThrow('tool:cert:x')
  })

  it('a tool cannot register outside its prefix: names with colons or core names are refused', () => {
    const d = new Dispatcher()
    const ipc = d.scoped('cert')
    expect(() => ipc.handle('core:hosts:list', () => 1)).toThrow(InvalidChannelError)
    expect(() => ipc.handle('a:b', () => 1)).toThrow(InvalidChannelError)
    expect(() => d.registerCore('tool:cert:x', () => 1)).toThrow(InvalidChannelError)
    expect(() => d.scoped('Bad Id')).toThrow(InvalidChannelError)
  })

  it('handler errors become INTERNAL results and messages pass through the redactor', async () => {
    const d = new Dispatcher((t) => t.replaceAll('hunter2hunter2', '[REDACTED]'))
    d.registerCore('core:a:b', () => {
      throw new Error('failed with hunter2hunter2')
    })
    expect(await d.dispatch('core:a:b', null)).toEqual({ ok: false, error: { code: 'INTERNAL', message: 'failed with [REDACTED]' } })
  })

  it('emit sends events on the prefixed channel', () => {
    const sent: unknown[] = []
    const d = new Dispatcher(undefined, (c, p) => sent.push([c, p]))
    d.scoped('cert').emit('progress', { step: 1 })
    expect(sent).toEqual([['tool:cert:progress', { step: 1 }]])
  })

  it('unregisterTool removes only that tool\'s channels', () => {
    const d = new Dispatcher()
    d.scoped('a').handle('x', () => 1)
    d.scoped('b').handle('x', () => 1)
    d.unregisterTool('a')
    expect(d.list().map((e) => e.channel)).toEqual(['tool:b:x'])
  })
})

describe('channel names are matched exactly', () => {
  it('a name that only resembles a registered channel is refused and runs nothing (AS-TC-004)', async () => {
    const d = new Dispatcher()
    const handler = vi.fn()
    d.scoped('cert').handle('start', handler)
    for (const channel of ['tool:cert:start ', ' tool:cert:start', 'TOOL:CERT:START', 'tool:cert', 'start']) {
      expect(await d.dispatch(channel, null), channel).toMatchObject({ ok: false, error: { code: 'UNKNOWN_CHANNEL' } })
    }
    expect(handler).not.toHaveBeenCalled()
  })
})
