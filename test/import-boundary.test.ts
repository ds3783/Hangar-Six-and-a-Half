import { readFile } from 'node:fs/promises'
import { join, relative } from 'node:path'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { FakeCryptoBackend } from './helpers/fake-crypto'
import { checkBoundaries, importsOf, type SourceFile } from './helpers/import-boundary'
import { tmpDir } from './helpers/tmp'

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) walk(p, out)
    else if (/\.(ts|tsx)$/.test(name)) out.push(p)
  }
  return out
}

describe('import boundary', () => {
  it('the real source tree has no violations', async () => {
    const root = process.cwd()
    const files: SourceFile[] = []
    for (const p of walk(join(root, 'src'))) {
      files.push({ path: relative(root, p).split('\\').join('/'), content: await readFile(p, 'utf8') })
    }
    expect(files.length).toBeGreaterThan(10)
    expect(checkBoundaries(files)).toEqual([])
  })

  it('a renderer file importing fs fails the check', () => {
    const bad = checkBoundaries([{ path: 'src/renderer/Bad.tsx', content: "import { readFileSync } from 'fs'" }])
    expect(bad).toHaveLength(1)
    expect(bad[0]).toContain('"fs"')
  })

  it('catches node: prefixed, electron, ssh2 and require() forms in renderer and tool ui', () => {
    const files: SourceFile[] = [
      { path: 'src/renderer/a.ts', content: "import fs from 'node:fs'" },
      { path: 'src/renderer/b.ts', content: "import { ipcRenderer } from 'electron'" },
      { path: 'src/tools/cert/ui/c.tsx', content: "const s = require('ssh2')" },
      { path: 'src/tools/cert/ui/d.tsx', content: "const n = await import('net')" }
    ]
    expect(checkBoundaries(files)).toHaveLength(4)
  })

  it('catches renderer imports of src/main and src/preload', () => {
    const files: SourceFile[] = [
      { path: 'src/renderer/a.ts', content: "import { x } from '../main/registry'" },
      { path: 'src/renderer/b.ts', content: "import type { HangarApi } from '../preload'" }
    ]
    expect(checkBoundaries(files)).toHaveLength(2)
  })

  it('catches a tool ui importing the non-ui part of its tool, and a tool importing another tool', () => {
    const files: SourceFile[] = [
      { path: 'src/tools/cert/ui/Page.tsx', content: "import { x } from '../workflow'" },
      { path: 'src/tools/cert/index.ts', content: "import { y } from '../other/index'" },
      { path: 'src/renderer/tools.ts', content: "import { z } from '../tools/cert/workflow'" }
    ]
    expect(checkBoundaries(files)).toHaveLength(3)
  })

  it('allows what the design allows: shared types, own ui, tool ui from the renderer', () => {
    const files: SourceFile[] = [
      { path: 'src/renderer/App.tsx', content: "import { ToolInfo } from '../shared/ipc'\nimport('../tools/cert/ui/Page')" },
      { path: 'src/tools/cert/ui/Page.tsx', content: "import { A } from './A'\nimport { T } from '../../../shared/ipc'" },
      { path: 'src/tools/cert/index.ts', content: "import { w } from './workflow'\nimport type { ToolModule } from '../../main/tools'" }
    ]
    expect(checkBoundaries(files)).toEqual([])
  })

  it('importsOf reads static, dynamic, side-effect and re-export forms', () => {
    expect(importsOf("import a from 'a'; import 'b'; export * from 'c'; import('d'); require('e')").sort()).toEqual(['a', 'b', 'c', 'd', 'e'])
  })
})

describe('the core runs without Electron (AS-TC-066, 075, 131)', () => {
  it('the dispatcher, registry and secret store load and work while importing electron throws', async () => {
    vi.doMock('electron', () => {
      throw new Error('electron must not be imported here')
    })
    vi.resetModules()
    try {
      await expect(import('electron')).rejects.toThrow()
      const { Dispatcher } = await import('../src/main/dispatcher')
      const { Registry } = await import('../src/main/registry')
      const { SecretsService } = await import('../src/main/core/secrets')
      const { Redactor } = await import('../src/main/core/redactor')
      new Registry([], new Dispatcher(), {} as never, { error: () => {} }).registerAll()
      const secrets = new SecretsService(join(await tmpDir(), 'secrets.json'), new FakeCryptoBackend(), new Redactor())
      await secrets.set('a.b', 'abcdefgh1234')
      expect(await secrets.get('a.b')).toBe('abcdefgh1234')
    } finally {
      vi.doUnmock('electron')
      vi.resetModules()
    }
  })

  it('no core service imports a tool', () => {
    const dir = join(process.cwd(), 'src/main/core')
    const specs = walk(dir).flatMap((p) => importsOf(readFileSync(p, 'utf8')))
    expect(specs.length).toBeGreaterThan(10)
    expect(specs.filter((s) => s.includes('tools/'))).toEqual([])
  })
})
