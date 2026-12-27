import { describe, expect, it } from 'vitest'
import { checkBoundaries } from '../helpers/import-boundary'

// New rules for src/shared/ui (renderer-only code). The existing assertions of import-boundary.test.ts are unchanged.
describe('src/shared/ui boundary', () => {
  it('is treated as renderer code: Node, Electron, main and preload imports are violations', () => {
    const bad = checkBoundaries([
      { path: 'src/shared/ui/A.tsx', content: "import fs from 'node:fs'" },
      { path: 'src/shared/ui/B.tsx', content: "import { x } from '../../main/registry'" },
      { path: 'src/shared/ui/C.tsx', content: "import { ipcRenderer } from 'electron'" },
      { path: 'src/shared/ui/D.tsx', content: "import { w } from '../../tools/cert/workflow'" }
    ])
    for (const name of ['A', 'B', 'C', 'D']) expect(bad.some((m) => m.startsWith(`src/shared/ui/${name}.tsx`)), name).toBe(true)
  })

  it('shared UI and tool pages must not import the renderer; the renderer may import both', () => {
    const bad = checkBoundaries([
      { path: 'src/shared/ui/A.tsx', content: "import { call } from '../../renderer/api'" },
      { path: 'src/tools/cert/ui/Page.tsx', content: "import { call } from '../../../renderer/api'" }
    ])
    expect(bad).toHaveLength(2)
    expect(bad.every((m) => m.includes('imports the renderer'))).toBe(true)
    expect(
      checkBoundaries([
        { path: 'src/renderer/App.tsx', content: "import { call } from '../shared/ui/api'\nimport P from '../tools/cert/ui/Page'" },
        { path: 'src/tools/cert/ui/Page.tsx', content: "import { call } from '../../../shared/ui/api'" }
      ])
    ).toEqual([])
  })

  it('the main process and the preload script must not import it', () => {
    const bad = checkBoundaries([
      { path: 'src/main/index.ts', content: "import { Icon } from '../shared/ui/Icon'" },
      { path: 'src/preload/index.ts', content: "import { Badge } from '../shared/ui/Badge'" }
    ])
    expect(bad).toHaveLength(2)
  })

  it('a tool page and the renderer may use it', () => {
    expect(
      checkBoundaries([
        { path: 'src/tools/cert/ui/Page.tsx', content: "import { Icon } from '../../../shared/ui/Icon'" },
        { path: 'src/renderer/App.tsx', content: "import { Icon } from '../shared/ui/Icon'" },
        { path: 'src/shared/ui/Badge.tsx', content: "import { Icon } from './Icon'\nimport type { Tone } from './Icon'" }
      ])
    ).toEqual([])
  })
})
