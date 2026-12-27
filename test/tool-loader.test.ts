import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { toolLoaders } from '../src/main/tool-list'
import { loadTools } from '../src/main/tool-loader'
import { Dispatcher } from '../src/main/dispatcher'
import { Registry } from '../src/main/registry'
import type { ToolModule } from '../src/main/tools'

const good = (id: string): ToolModule => ({ id, title: id.toUpperCase(), register: (ctx) => ctx.ipc.handle('ping', () => 'pong') })

describe('tool loading', () => {
  it('a module that throws while being imported is reported and skipped; the others load', async () => {
    const result = await loadTools([
      { id: 'bad', title: 'Bad', load: async () => (await import('./fixtures/throws-on-import' as string)) as never },
      { id: 'good', title: 'Good', load: async () => good('good') }
    ])
    expect(result.modules.map((m) => m.id)).toEqual(['good'])
    expect(result.failures).toEqual([{ id: 'bad', title: 'Bad', error: 'this tool module fails while it is being imported' }])
  })

  it('a loader that rejects with a non-Error is also reported', async () => {
    const result = await loadTools([{ id: 'x', title: 'X', load: () => Promise.reject('plain string') }])
    expect(result.failures[0]?.error).toBe('plain string')
  })

  it('the app still starts: the registry lists the broken tool as failed, registers the good one and answers its channel', async () => {
    const loaded = await loadTools([
      { id: 'bad', title: 'Bad', load: async () => (await import('./fixtures/throws-on-import' as string)) as never },
      { id: 'good', title: 'Good', load: async () => good('good') }
    ])
    const d = new Dispatcher()
    const logged: string[] = []
    const registry = new Registry(loaded.modules, d, {} as never, { error: (m) => logged.push(m) })
    registry.registerAll()
    for (const f of loaded.failures) registry.reportLoadFailure(f.id, f.title, f.error)
    expect(registry.list()).toEqual([
      { id: 'good', title: 'GOOD', status: 'ok' },
      { id: 'bad', title: 'Bad', status: 'failed', error: 'this tool module fails while it is being imported' }
    ])
    expect(await d.dispatch('tool:good:ping', undefined)).toEqual({ ok: true, data: 'pong' })
    expect(logged.join('\n')).toContain('tool bad failed')
  })
})

describe('the explicit tool list', () => {
  it('the real list loads without failures and registers the cert tool', async () => {
    const loaded = await loadTools(toolLoaders)
    expect(loaded.failures).toEqual([])
    const shared = { hosts: { addRemovalListener: () => {}, knownIds: async () => undefined, addRemovalGuard: () => {} } } as never
    const registry = new Registry(loaded.modules, new Dispatcher(), shared, { error: () => {} })
    registry.registerAll()
    expect(registry.list()).toContainEqual(expect.objectContaining({ id: 'cert', status: 'ok' }))
  })

  it('tools come only from that list: no directory is scanned for modules (AS-TC-009)', () => {
    for (const file of ['tool-list.ts', 'tool-loader.ts', 'registry.ts', 'index.ts']) {
      const source = readFileSync(join(process.cwd(), 'src/main', file), 'utf8')
      expect(source, file).not.toMatch(/import\.meta\.glob|\breaddir|\bopendir|require\.context/)
    }
  })
})
