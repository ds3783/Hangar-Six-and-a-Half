import { EventEmitter } from 'node:events'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { installLockGuard } from '../../src/main/auth-channels'
import { DataCipher, GateError } from '../../src/main/core/data-cipher'
import { Redactor } from '../../src/main/core/redactor'
import { Dispatcher } from '../../src/main/dispatcher'
import { Registry, type SharedContext } from '../../src/main/registry'
import type { ToolContext, ToolModule } from '../../src/main/tools'
import { certTool } from '../../src/tools/cert'
import { CertStore } from '../../src/tools/cert/store'
import type { VerifiedCertificate } from '../../src/tools/cert/csr'
import { makeCipher } from '../helpers/cert-kit'
import { tmpDir } from '../helpers/tmp'

afterEach(() => vi.useRealTimers())

describe('gate answers on the channels', () => {
  it('a handler that fails with the gate error code answers LOCKED or MIGRATING, not INTERNAL', async () => {
    const d = new Dispatcher()
    d.registerCore('core:x:locked', () => {
      throw new GateError('LOCKED')
    })
    d.registerCore('core:x:migrating', () => {
      throw new GateError('MIGRATING')
    })
    expect(await d.dispatch('core:x:locked', null)).toMatchObject({ ok: false, error: { code: 'LOCKED' } })
    expect(await d.dispatch('core:x:migrating', null)).toMatchObject({ ok: false, error: { code: 'MIGRATING', message: 'Data migration in progress. Try again in a moment.' } })
  })

  it('the lock guard answers MIGRATING first while a migration runs, LOCKED otherwise, and leaves "always" channels alone', async () => {
    const auth = { unlocked: false, isMigrating: true }
    const d = new Dispatcher()
    installLockGuard(d, auth)
    d.registerCore('core:x:data', () => 'data')
    d.registerCore('core:x:always', () => 'always', { access: 'always' })
    expect(await d.dispatch('core:x:data', null)).toMatchObject({ ok: false, error: { code: 'MIGRATING' } })
    expect(await d.dispatch('core:x:always', null)).toEqual({ ok: true, data: 'always' })
    auth.isMigrating = false
    expect(await d.dispatch('core:x:data', null)).toMatchObject({ ok: false, error: { code: 'LOCKED' } })
    auth.unlocked = true
    expect(await d.dispatch('core:x:data', null)).toEqual({ ok: true, data: 'data' })
  })
})

describe('registry hooks', () => {
  const make = (tools: ToolModule[]) => {
    const errors: string[] = []
    const registry = new Registry(tools, new Dispatcher(), {} as unknown as SharedContext, { error: (m) => void errors.push(m) }, (t) => t)
    registry.registerAll()
    return { registry, errors }
  }
  const tool = (id: string, over: Partial<ToolModule> = {}): ToolModule => ({ id, title: id, register: () => {}, ...over })

  it('onUnlock runs for every healthy tool; an error is logged and does not stop the others or mark the tool failed', async () => {
    const calls: string[] = []
    const { registry, errors } = make([
      tool('a', { onUnlock: () => void calls.push('a') }),
      tool('b', {
        onUnlock: () => {
          throw new Error('boom')
        }
      }),
      tool('c', { onUnlock: async () => void calls.push('c') }),
      tool('d')
    ])
    await registry.unlockAll()
    expect(calls).toEqual(['a', 'c'])
    expect(errors).toEqual(['tool b failed after unlock: boom'])
    expect(registry.list().every((i) => i.status === 'ok')).toBe(true)
  })

  it('onAppStart and onUnlock are separate: starting the app never calls onUnlock', async () => {
    const calls: string[] = []
    const { registry } = make([tool('a', { onAppStart: () => void calls.push('start'), onUnlock: () => void calls.push('unlock') })])
    await registry.startAll()
    expect(calls).toEqual(['start'])
  })

  it('lists the tools that convert their own data and the ids of tools that failed to load', () => {
    const { registry } = make([tool('a', { migrateData: async () => {} }), tool('b')])
    registry.reportLoadFailure('broken', 'Broken', 'import failed')
    const m = registry.migrationTools()
    expect(m.tools.map((t) => [t.id, typeof t.migrateData])).toEqual([['a', 'function'], ['b', 'undefined']])
    expect(m.failedToolIds).toEqual(['broken'])
  })
})

describe('the certificate tool reads nothing at start', () => {
  const KEY = Buffer.alloc(32, 9)
  const fakeCert = { certificatePem: 'P', fullchainPem: 'C', notBefore: '2030-01-01T00:00:00.000Z', notAfter: new Date(Date.now() + 5 * 86_400_000).toISOString(), fingerprintSha256: 'AA', names: ['*.example.com'], warnings: [] } as unknown as VerifiedCertificate

  it('the daily tick while locked is skipped silently; the first check runs from onUnlock', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'], shouldAdvanceTime: false })
    const root = await tmpDir()
    const dataDir = join(root, 'cert')
    const data = new DataCipher(root)
    let open = false
    data.install({ key: () => (open ? KEY : (() => { throw new GateError('LOCKED') })()), nameKey: () => KEY, plainAccepted: () => false })
    open = true
    const store = new CertStore(root, makeCipher(), () => new Date('2030-01-01T00:00:00Z'), data)
    await store.saveVersion('example.com', '1', fakeCert)
    await store.setCurrent('example.com', (await store.versions('example.com'))[0] as string)
    const notify = vi.fn()
    const setTrayState = vi.fn()
    const ctx = { dataDir, dataRoot: root, data, secrets: { has: async () => false }, hosts: { knownIds: async () => undefined }, cipher: makeCipher(), notify: { notify, setTrayState }, ipc: { handle: () => {}, emit: () => {} } } as unknown as ToolContext
    await certTool.upgradeNeeded!(ctx)
    open = false
    await certTool.onAppStart?.(ctx)
    await vi.advanceTimersByTimeAsync(25 * 3600_000)
    expect(notify).not.toHaveBeenCalled()
    expect(setTrayState).not.toHaveBeenCalled()
    open = true
    await certTool.onUnlock?.(ctx)
    expect(notify).toHaveBeenCalledTimes(1)
    expect(setTrayState).toHaveBeenCalledWith('warning')
  })
})

describe('production wiring (src/main/index.ts)', () => {
  const text = readFileSync(join(__dirname, '../../src/main/index.ts'), 'utf8')

  it('uses one data cipher that starts refusing, installs AuthService behind it, and never the in-memory test cipher', () => {
    expect(text).toContain('createDataCipher(userData)')
    expect(text).toContain('data.install(auth.keyring)')
    expect(text).not.toContain('createMemoryDataCipher')
    for (const needle of ["'secrets.json'), safeStorageBackend(safeStorage), redactor, undefined, data)", "'hosts.json'), secrets, undefined, data)", "'logs'), redactor, undefined, data)"]) expect(text).toContain(needle)
    expect(text).toMatch(/cipher: bridge\.cipher,\s*data,\s*status: /)
  })

  it('takes the single-instance lock after the data folder is fixed, quits without it, and shows the window on a second start', () => {
    const lock = text.indexOf('requestSingleInstanceLock')
    expect(lock).toBeGreaterThan(text.indexOf("app.setPath('userData'"))
    expect(text).toContain("app.on('second-instance'")
    expect(text).toMatch(/requestSingleInstanceLock\(\)\) \{\s*app\.quit\(\)/)
  })

  it('calls the unlock hooks and sets the default tray at every lock, and erases only the listed tools', () => {
    expect(text).toMatch(/onUnlocked: \(\) => \{\s*void registryRef\.current\?\.unlockAll\(\)/)
    expect(text).toContain('removeOrphanHostSecrets(hosts, secrets)')
    expect(text).toContain("if (state === 'LOCKED') notify.setTrayState('normal')")
    expect(text).toContain('eraseAppData(userData, toolLoaders.map((l) => l.id), toolLoaders.flatMap((l) => l.dataPaths ?? []))')
    expect(text).toContain('waitForWrites: () => data.idle()')
  })

  it('no production file outside the data cipher module constructs the in-memory cipher by name, except as a default parameter of a service', () => {
    const files = ['src/main/core/hosts.ts', 'src/main/core/secrets.ts', 'src/main/core/logs.ts', 'src/tools/cert/config.ts', 'src/tools/cert/store.ts', 'src/tools/cert/reminder.ts']
    for (const f of files) {
      const t = readFileSync(join(__dirname, '../..', f), 'utf8')
      for (const line of t.split('\n').filter((l) => l.includes('createMemoryDataCipher()'))) expect(line, f).toMatch(/data[?]?: DataCipher = createMemoryDataCipher\(\)|cipher: d\.data \?\? createMemoryDataCipher\(\)/)
    }
    // the certificate tool hands its context's cipher to every store
    const cert = readFileSync(join(__dirname, '../../src/tools/cert/index.ts'), 'utf8')
    expect(cert).toContain('new ConfigStore(join(ctx.dataRoot, CONFIG_FILE), ctx.data)')
    expect(cert).toContain('new CertStore(ctx.dataRoot, ctx.cipher, o.now, ctx.data)')
    expect(cert).toMatch(/data: ctx\.data,/)
    void Redactor
  })
})

describe('src/main/index.ts run with a faked Electron', () => {
  it('lock screen, suspend and the 15 s idle check lock; starting sends no core:status, also when a tool fails to load', async () => {
    const userData = await tmpDir()
    const handlers = new Map<string, (...a: unknown[]) => unknown>()
    const sent: string[] = []
    const power = Object.assign(new EventEmitter(), { idle: 0, getSystemIdleTime: (): number => power.idle })
    class Win {
      webContents = { setWindowOpenHandler() {}, on() {}, once() {}, send: (_c: string, channel: string) => void sent.push(channel) }
      loadFile = async () => {}
      loadURL = async () => {}
      on() {}
    }
    vi.doMock('electron', () => ({
      app: { requestSingleInstanceLock: () => true, setPath() {}, whenReady: async () => {}, getPath: () => userData, on() {}, exit() {}, quit() {}, getName: () => 'test' },
      BrowserWindow: Win,
      Tray: class { setToolTip() {} setContextMenu() {} on() {} setImage() {} },
      Notification: class { show() {} },
      Menu: { buildFromTemplate: () => ({}) },
      nativeImage: { createFromBuffer: () => ({}), createFromPath: () => ({ isEmpty: () => true }) },
      nativeTheme: { shouldUseDarkColors: false },
      powerMonitor: power,
      ipcMain: { handle: (c: string, f: (...a: unknown[]) => unknown) => handlers.set(c, f) },
      safeStorage: { isAsyncEncryptionAvailable: async () => true, encryptStringAsync: async (s: string) => Buffer.from(s), decryptStringAsync: async (b: Buffer) => ({ result: b.toString(), shouldReEncrypt: false }) },
      session: { defaultSession: { webRequest: { onHeadersReceived() {} } } }
    }))
    vi.doMock('../../src/main/tool-list', () => ({ toolLoaders: [{ id: 'broken', title: 'Broken', load: async () => { throw new Error('load failure') } }] }))
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
    try {
      await import('../../src/main/index')
      await vi.waitFor(() => expect(handlers.has('hangar:invoke')).toBe(true))
      const invoke = (channel: string, payload?: unknown) => handlers.get('hangar:invoke')!({}, channel, payload) as Promise<{ ok: boolean; data: { state: string } }>
      const state = async () => (await invoke('core:auth:status')).data.state
      const password = 'wiring-pass-ok'
      expect((await invoke('core:auth:setup', { password })).ok).toBe(true)
      for (const event of ['lock-screen', 'suspend']) {
        power.emit(event)
        expect(await state(), event).toBe('LOCKED')
        await invoke('core:auth:unlock', { password })
        expect(await state()).toBe('UNLOCKED')
      }
      power.idle = 601
      await vi.advanceTimersByTimeAsync(15_000)
      expect(await state()).toBe('LOCKED')
      expect(sent).toContain('core:auth:state')
      expect(sent).not.toContain('core:status')
    } finally {
      vi.doUnmock('electron')
      vi.doUnmock('../../src/main/tool-list')
    }
  }, 30_000)
})
