import { readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { fail, hasValidChannelShape, hasValidEventShape } from '../src/shared/ipc'
import { CSP, WEB_PREFERENCES, isAppUrl } from '../src/main/window-security'
import { solidPng } from '../src/main/tray-icon'
import type { ToolContext } from '../src/main/tools'
import { tmpDir } from './helpers/tmp'

describe('window security policy', () => {
  it('uses context isolation, no node integration, and the sandbox', () => {
    expect(WEB_PREFERENCES).toMatchObject({ contextIsolation: true, nodeIntegration: false, sandbox: true })
  })

  it('CSP allows only the app\'s own scripts and styles', () => {
    expect(CSP).toContain("default-src 'none'")
    expect(CSP).toContain("script-src 'self'")
    expect(CSP).not.toContain('unsafe-inline')
    expect(CSP).not.toContain('unsafe-eval')
    expect(CSP).not.toMatch(/https?:/)
  })

  it('isAppUrl accepts the dev server origin and files under the built renderer, nothing else', () => {
    const o = { devServer: 'http://localhost:5173/', fileRoot: 'file:///app/out/renderer' }
    expect(isAppUrl('http://localhost:5173/index.html', o)).toBe(true)
    expect(isAppUrl('file:///app/out/renderer/index.html', o)).toBe(true)
    expect(isAppUrl('https://example.com/', o)).toBe(false)
    expect(isAppUrl('http://localhost:9999/', o)).toBe(false)
    expect(isAppUrl('file:///etc/passwd', o)).toBe(false)
    expect(isAppUrl('file:///app/out/renderer-evil/x', o)).toBe(false)
    expect(isAppUrl('not a url', o)).toBe(false)
  })
})

describe('preload channel whitelist shape', () => {
  it('accepts core and tool channels', () => {
    for (const c of ['core:hosts:list', 'core:auth:status', 'tool:cert:startRun', 'tool:my-tool:go']) {
      expect(hasValidChannelShape(c)).toBe(true)
    }
  })

  it('rejects everything else (unknown prefix, missing parts, extra parts, non-strings)', () => {
    for (const c of ['hangar:invoke', 'core:status', 'core:a:b:c', 'tool:cert', 'tool:Cert:x', 'ipc:x:y', '', 'core::x', 42, null, undefined, {}]) {
      expect(hasValidChannelShape(c)).toBe(false)
    }
  })

  it('event channels may be core:<name> and tool:<id>:<action>', () => {
    expect(hasValidEventShape('core:status')).toBe(true)
    expect(hasValidEventShape('tool:cert:progress')).toBe(true)
    expect(hasValidEventShape('electron:foo')).toBe(false)
    expect(hasValidEventShape('tool:cert')).toBe(false)
  })

  it('fail() builds the error result shape', () => {
    expect(fail('X', 'y')).toEqual({ ok: false, error: { code: 'X', message: 'y' } })
  })
})

describe('tray icon', () => {
  it('generates a valid PNG signature and IHDR size', () => {
    const png = solidPng(16, [1, 2, 3])
    expect([...png.subarray(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    expect(png.readUInt32BE(16)).toBe(16)
    expect(png.readUInt32BE(20)).toBe(16)
  })
})

// The real src/main/index.ts and src/preload/index.ts against a fake `electron` module.
const h = vi.hoisted(() => ({
  windows: [] as Record<string, unknown>[],
  trayTips: [] as string[],
  dockIcons: [] as { path: string }[],
  notifications: [] as { title: string; body: string }[],
  setPaths: [] as [string, string][],
  setNames: 0,
  packaged: false,
  appData: '',
  ipc: new Map<string, (...a: unknown[]) => unknown>(),
  api: undefined as undefined | { invoke(channel: string): Promise<{ ok: boolean }> },
  rendererInvoke: vi.fn(async () => ({ ok: true }))
}))

vi.mock('electron', () => ({
  app: {
    getName: () => 'hangar6',
    get isPackaged() {
      return h.packaged
    },
    setName: () => void h.setNames++,
    getPath: (name: string) => (name === 'userData' ? (h.setPaths.at(-1)?.[1] ?? h.appData) : h.appData),
    setPath: (name: string, value: string) => void h.setPaths.push([name, value]),
    requestSingleInstanceLock: () => true,
    whenReady: async () => {},
    on() {},
    quit() {},
    exit() {},
    dock: { setIcon: (icon: { path: string }) => void h.dockIcons.push(icon) }
  },
  BrowserWindow: class {
    webContents = { setWindowOpenHandler() {}, on() {}, once() {}, send() {} }
    constructor(options: Record<string, unknown>) {
      h.windows.push(options)
    }
    loadFile() {}
    loadURL() {}
    on() {}
  },
  Tray: class {
    setToolTip(text: string) {
      h.trayTips.push(text)
    }
    setContextMenu() {}
    on() {}
    setImage() {}
  },
  Notification: class {
    constructor(options: { title: string; body: string }) {
      h.notifications.push(options)
    }
    show() {}
  },
  ipcMain: { handle: (channel: string, fn: (...a: unknown[]) => unknown) => void h.ipc.set(channel, fn) },
  Menu: { buildFromTemplate: () => ({}) },
  nativeImage: { createFromBuffer: () => ({}), createFromPath: (path: string) => ({ isEmpty: () => false, path }) },
  nativeTheme: { shouldUseDarkColors: false },
  powerMonitor: { getSystemIdleTime: () => 0, on() {} },
  safeStorage: { isEncryptionAvailable: () => true, encryptString: (s: string) => Buffer.from(s), decryptString: (b: Buffer) => b.toString() },
  session: { defaultSession: { webRequest: { onHeadersReceived() {} } } },
  contextBridge: { exposeInMainWorld: (_name: string, api: typeof h.api) => void (h.api = api) },
  ipcRenderer: { invoke: h.rendererInvoke, on() {}, removeListener() {} }
}))
vi.mock('../src/main/tool-list', () => ({
  toolLoaders: [
    {
      id: 'qa',
      title: 'QA tool',
      load: async () => ({
        id: 'qa',
        title: 'QA tool',
        register: (ctx: ToolContext) => ctx.ipc.handle('notify', () => ctx.notify.notify('Renewed', 'cert ok'))
      })
    }
  ]
}))

async function bootMain(smoke: boolean): Promise<void> {
  h.appData = await tmpDir()
  h.setPaths.length = 0
  h.windows.length = 0
  h.ipc.clear()
  vi.resetModules()
  vi.stubEnv('HANGAR_SMOKE', smoke ? '1' : '')
  const platform = Object.getOwnPropertyDescriptor(process, 'platform') as PropertyDescriptor
  Object.defineProperty(process, 'platform', { value: 'darwin' })
  try {
    await import('../src/main/index')
    await vi.waitFor(() => expect(h.windows).toHaveLength(1), { timeout: 5000 })
  } finally {
    Object.defineProperty(process, 'platform', platform)
  }
}

describe('main process wiring', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
  })

  it('creates the window, Dock icon and tray with the policy, size, name and data folder of the app', async () => {
    await bootMain(false)
    const window = h.windows[0] as { icon: { path: string }; webPreferences: object }
    expect(window).toMatchObject({ title: 'Hangar 6½', width: 1100, height: 720, minWidth: 900, minHeight: 600 })
    expect(window.webPreferences).toMatchObject({ contextIsolation: true, nodeIntegration: false, sandbox: true })
    expect(window.icon.path).toMatch(/dock-icon[^/]*\.png/)
    expect(h.dockIcons.map((i) => i.path)).toEqual([window.icon.path])
    expect(h.trayTips).toEqual(['Hangar 6½'])
    expect(h.setPaths).toEqual([['userData', join(h.appData, 'hangar6-dev')]])
    expect(h.setNames).toBe(0)

    // a notification raised by a tool reaches the system with its title and body (AS-TC-044)
    const invoke = h.ipc.get('hangar:invoke')!
    expect(await invoke({}, 'core:auth:setup', { password: 'wiring pw 1' })).toMatchObject({ ok: true })
    expect(await invoke({}, 'tool:qa:notify', undefined)).toMatchObject({ ok: true })
    expect(h.notifications).toContainEqual({ title: 'Renewed', body: 'cert ok' })
  })

  it('the packaged app uses the production data folder', async () => {
    h.packaged = true
    h.setPaths.length = 0
    h.windows.length = 0
    vi.resetModules()
    try {
      await bootMain(false)
      expect(h.setPaths).toEqual([['userData', join(h.appData, 'hangar6')]])
    } finally {
      h.packaged = false
    }
  })

  it('a smoke run uses a temporary data folder, never the real one; the capture script does the same', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {})
    await bootMain(true)
    expect(h.setPaths).toHaveLength(1)
    expect(h.setPaths[0]![1].startsWith(join(tmpdir(), 'hangar6-smoke-'))).toBe(true)
    expect(readFileSync('scripts/capture/main.cjs', 'utf8')).toMatch(/app\.setPath\('userData', mkdtempSync\([^\n]*'hangar6-capture-'/)
  })

  it('the preload forwards a well-formed channel and never forwards any other name (AS-TC-003)', async () => {
    await import('../src/preload/index')
    for (const channel of ['fs:readFile', '', 'hangar:invoke']) expect((await h.api!.invoke(channel)).ok, channel).toBe(false)
    expect(h.rendererInvoke).not.toHaveBeenCalled()
    await h.api!.invoke('core:hosts:list')
    expect(h.rendererInvoke).toHaveBeenCalledTimes(1)
  })
})
