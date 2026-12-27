import { ESLint } from 'eslint'
import { describe, expect, it } from 'vitest'
import { checkBoundaries } from './helpers/import-boundary'

describe('tools must not use Electron directly (ipcMain)', () => {
  const rogue = "import { ipcMain } from 'electron'\nipcMain.handle('x', () => 1)\n"

  it('the import-boundary check flags a tool that imports electron, in any import form', () => {
    for (const content of [rogue, "import electron from 'electron'", "const { ipcMain } = require('electron')", "const e = await import('electron')", "import { x } from 'electron/main'"]) {
      const v = checkBoundaries([{ path: 'src/tools/rogue/index.ts', content }])
      expect(v, content).toHaveLength(1)
      expect(v[0]).toContain('imports electron')
    }
  })

  it('does not flag a tool that only uses the ToolContext', () => {
    expect(checkBoundaries([{ path: 'src/tools/cert/index.ts', content: "import type { ToolModule } from '../../main/tools'" }])).toEqual([])
  })

  it('eslint fails on a tool importing ipcMain from electron', async () => {
    const eslint = new ESLint({ cwd: process.cwd() })
    const [r] = await eslint.lintText(rogue, { filePath: 'src/tools/rogue/index.ts' })
    expect(r?.messages.map((m) => m.ruleId)).toContain('no-restricted-imports')
    const [ok] = await eslint.lintText("export const a = 1\n", { filePath: 'src/tools/rogue/index.ts' })
    expect(ok?.messages).toEqual([])
  })

  it('src/main may still import electron (only tools are restricted)', async () => {
    const eslint = new ESLint({ cwd: process.cwd() })
    const [r] = await eslint.lintText("import { app } from 'electron'\nexport const a = app\n", { filePath: 'src/main/x.ts' })
    expect(r?.messages).toEqual([])
  })
})
