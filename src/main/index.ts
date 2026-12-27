import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { app, BrowserWindow, ipcMain, Menu, nativeImage, nativeTheme, Notification, powerMonitor, safeStorage, session, Tray } from 'electron'
import { fail, hasValidChannelShape } from '../shared/ipc'
import { safeStorageBackend } from './core/crypto-backend'
import { gateEvents, installLockGuard, registerAuthChannels } from './auth-channels'
import { APP_ICON_PATH } from './app-icon'
import { AuthService } from './core/auth'
import { createDataCipher } from './core/data-cipher'
import { eraseAppData } from './core/erase'
import { runDataMigration } from './core/migration'
import { createContextBridge } from './context-bridge'
import { registerCoreChannels } from './core-channels'
import { HostsService } from './core/hosts'
import { removeOrphanHostSecrets } from './core/host-cleanup'
import { LogsService } from './core/logs'
import { NotifyService, type TrayState } from './core/notify'
import { Redactor } from './core/redactor'
import { SecretsService } from './core/secrets'
import { SshService } from './core/ssh'
import { Dispatcher } from './dispatcher'
import { Registry } from './registry'
import { toolLoaders } from './tool-list'
import { loadTools } from './tool-loader'
import { solidPng } from './tray-icon'
import { CSP, WEB_PREFERENCES, WINDOW_BACKGROUND, WINDOW_OPTIONS, isAppUrl, userDataPath } from './window-security'

const EVENT_CHANNEL = 'hangar:event'
const INVOKE_CHANNEL = 'hangar:invoke'

let mainWindow: BrowserWindow | undefined
let tray: Tray | undefined
let quitting = false

function sendEvent(channel: string, payload: unknown): void {
  mainWindow?.webContents.send(EVENT_CHANNEL, channel, payload)
}

function trayImage(state: TrayState) {
  const rgb: [number, number, number] = state === 'warning' ? [230, 140, 20] : [110, 110, 110]
  return nativeImage.createFromBuffer(solidPng(16, rgb))
}

/** The app icon, or an empty image when the file cannot be loaded (startup continues without it). */
function appIcon() {
  return nativeImage.createFromPath(APP_ICON_PATH)
}

function createWindow(): BrowserWindow {
  const icon = appIcon()
  const win = new BrowserWindow({
    ...WINDOW_OPTIONS,
    ...(icon.isEmpty() ? {} : { icon }),
    backgroundColor: nativeTheme.shouldUseDarkColors ? WINDOW_BACKGROUND.dark : WINDOW_BACKGROUND.light,
    show: process.env.HANGAR_SMOKE !== '1',
    webPreferences: { ...WEB_PREFERENCES, preload: join(__dirname, '../preload/index.cjs') }
  })
  const devServer = process.env['ELECTRON_RENDERER_URL']
  const fileRoot = pathToFileURL(join(__dirname, '../renderer')).href
  // Deny every new window and every navigation away from the app's own pages.
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', (event, url) => {
    if (!isAppUrl(url, { devServer, fileRoot })) event.preventDefault()
  })
  if (devServer) void win.loadURL(devServer)
  else void win.loadFile(join(__dirname, '../renderer/index.html'))
  // Closing the window keeps the app in the tray.
  win.on('close', (event) => {
    if (!quitting && process.platform !== 'linux') {
      event.preventDefault()
      win.hide()
    }
  })
  return win
}

async function main(): Promise<void> {
  // the smoke run must never touch the real data of the app
  if (process.env.HANGAR_SMOKE === '1') console.log('SMOKE-NAME ' + JSON.stringify({ appName: app.getName(), userData: app.getPath('userData'), pinned: userDataPath(app.getPath('appData'), app.isPackaged) }))
  // the data folder is pinned, so it does not depend on the application name
  app.setPath('userData', process.env.HANGAR_SMOKE === '1' ? mkdtempSync(join(tmpdir(), 'hangar6-smoke-')) : userDataPath(app.getPath('appData'), app.isPackaged))
  // two processes must never convert or append to the same files; the lock is per data folder (set above)
  if (!app.requestSingleInstanceLock()) {
    app.quit()
    return
  }
  app.on('second-instance', () => {
    if (mainWindow?.isMinimized()) mainWindow.restore()
    mainWindow?.show()
    mainWindow?.focus()
  })
  await app.whenReady()
  const dockIcon = appIcon()
  if (!dockIcon.isEmpty()) app.dock?.setIcon(dockIcon)
  const userData = app.getPath('userData')

  const redactor = new Redactor()
  const redact = (t: string) => redactor.redact(t)

  // one object for all data files and logs; it refuses everything until AuthService is installed behind it
  const data = createDataCipher(userData)
  const secrets = new SecretsService(join(userData, 'secrets.json'), safeStorageBackend(safeStorage), redactor, undefined, data)
  const hosts = new HostsService(join(userData, 'hosts.json'), secrets, undefined, data)
  const logs = new LogsService(join(userData, 'logs'), redactor, undefined, data)
  const ssh = new SshService({
    getHost: (id) => hosts.get(id),
    getSecret: (n) => secrets.get(n),
    hasSecret: (n) => secrets.has(n),
    redactor
  })

  tray = new Tray(trayImage('normal'))
  tray.setToolTip('Hangar 6½')
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: 'Show', click: () => mainWindow?.show() },
      { label: 'Quit', click: () => app.quit() }
    ])
  )
  tray.on('click', () => mainWindow?.show())
  const notify = new NotifyService({
    showNotification: (title, body) => new Notification({ title, body }).show(),
    setTrayState: (state) => tray?.setImage(trayImage(state))
  })

  // the registry is created after AuthService, which needs it for the migration and the unlock hooks
  const registryRef: { current?: Registry } = {}
  let upgradeHooksObject: ReturnType<Registry['upgradeHooks']> | undefined
  const upgradeHooks = () => (upgradeHooksObject ??= (registryRef.current as Registry).upgradeHooks())
  const auth: AuthService = new AuthService({
    path: join(userData, 'auth.json'),
    secrets,
    redactor,
    getIdleSeconds: () => powerMonitor.getSystemIdleTime(),
    onStateChange: (state) => {
      sendEvent('core:auth:state', { state })
      // the core sets the tray to its default state at every lock
      if (state === 'LOCKED') notify.setTrayState('normal')
    },
    migrate: () => runDataMigration({ root: userData, cipher: data, ...(registryRef.current as Registry).migrationTools() }),
    erase: () => eraseAppData(userData, toolLoaders.map((l) => l.id), toolLoaders.flatMap((l) => l.dataPaths ?? [])),
    waitForWrites: () => data.idle(),
    // one object for the check and the conversion of the same unlock: the check remembers which tools answered yes
    upgrade: {
      needed: () => upgradeHooks().needed(),
      unanswered: () => upgradeHooks().unanswered?.() ?? false,
      run: (env) => upgradeHooks().run(env)
    },
    onMigrationChange: () => sendEvent('core:auth:state', { state: auth.currentState }),
    onUnlocked: () => {
      void registryRef.current?.unlockAll()
      // independent of the tools: a failure shows nothing and is tried again at the next unlock
      removeOrphanHostSecrets(hosts, secrets).catch((e: unknown) => console.error(redact(`removing secrets of removed hosts failed: ${e instanceof Error ? e.message : String(e)}`)))
    }
  })
  await auth.init()
  data.install(auth.keyring)
  secrets.setCipher(auth.cipher)

  const bridge = createContextBridge()
  bridge.setSession({ hold: (reason) => auth.hold(reason) })
  bridge.setCipher(auth.cipher)
  // events other than core:auth:* are dropped while locked
  const dispatcher = new Dispatcher(redact, gateEvents(sendEvent, auth))
  installLockGuard(dispatcher, auth)
  const loaded = await loadTools(toolLoaders)
  const registry = new Registry(
    loaded.modules,
    dispatcher,
    {
      secrets,
      hosts,
      ssh,
      notify,
      logs,
      // fixed forwarding objects; password-protection plugs its implementations into `bridge`
      session: bridge.session,
      cipher: bridge.cipher,
      data,
      status: (level, text) => dispatcher.emitCore('core:status', { level, text })
    },
    { error: (m) => console.error(redact(m)) },
    redact,
    userData
  )
  registryRef.current = registry
  dispatcher.registerCore('core:tools:list', () => registry.list())
  registerAuthChannels(dispatcher, auth, secrets)
  registerCoreChannels({ dispatcher, hosts, secrets, ssh, logs })
  registry.registerAll()
  for (const f of loaded.failures) registry.reportLoadFailure(f.id, f.title, f.error)

  // The only raw IPC handler: every renderer call goes through the dispatcher.
  ipcMain.handle(INVOKE_CHANNEL, (_event, channel: unknown, payload: unknown) => {
    if (!hasValidChannelShape(channel)) return fail('UNKNOWN_CHANNEL', 'unknown channel')
    return dispatcher.dispatch(channel, payload)
  })

  // The dev server needs inline scripts for hot reload, so the strict header is only for the packaged app.
  // The packaged build still carries the CSP as a meta tag (see electron.vite.config.mts).
  if (!process.env['ELECTRON_RENDERER_URL']) {
    session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
      callback({ responseHeaders: { ...details.responseHeaders, 'Content-Security-Policy': [CSP] } })
    })
  }

  // Locking does not depend on the renderer: idle time is polled here, OS events lock immediately.
  setInterval(() => auth.tick(), 15_000).unref()
  powerMonitor.on('lock-screen', () => auth.lock()) // macOS and Windows only
  powerMonitor.on('suspend', () => auth.lock())

  mainWindow = createWindow()
  await registry.startAll()
  // Failed tools are shown by the shell itself (tool list status); a core:status event sent now would be dropped while locked.

  if (process.env.HANGAR_SMOKE === '1') await runSmoke(mainWindow)
}

/**
 * Verifies, in the real app with production scrypt parameters, that the sandboxed preload loads, the lock gate
 * works, and set / lock / unlock take a sensible time. Used by `npm run smoke`.
 */
async function runSmoke(win: BrowserWindow): Promise<void> {
  try {
    await new Promise<void>((resolve) => win.webContents.once('did-finish-load', () => resolve()))
    const run = (code: string) => win.webContents.executeJavaScript(code) as Promise<string>
    await new Promise((r) => setTimeout(r, 800))
    const first = await run(`(async () => JSON.stringify({
      bridge: typeof window.hangar,
      node: typeof require,
      process: typeof process,
      csp: !!document.querySelector('meta[http-equiv="Content-Security-Policy"]'),
      screen: (document.getElementById('root') || {}).innerText,
      lockedCall: await window.hangar.invoke('core:hosts:list')
    }))()`)
    const flow = await run(`(async () => {
      const t = async (fn) => { const s = performance.now(); const r = await fn(); return [Math.round(performance.now() - s), r] }
      const pw = 'smoke test pw 123'
      const setup = await t(() => window.hangar.invoke('core:auth:setup', { password: pw }))
      await window.hangar.invoke('core:auth:lock')
      const bad = await t(() => window.hangar.invoke('core:auth:unlock', { password: 'wrong password here' }))
      const good = await t(() => window.hangar.invoke('core:auth:unlock', { password: pw }))
      await new Promise((r) => setTimeout(r, 1500))
      return JSON.stringify({
        setupMs: setup[0], setupOk: setup[1].ok,
        wrongUnlockMs: bad[0], wrongCode: bad[1].error && bad[1].error.code,
        unlockMs: good[0], unlockOk: good[1].ok,
        tools: await window.hangar.listTools(),
        screen: (document.getElementById('root') || {}).innerText
      })
    })()`)
    const icon = appIcon()
    console.log('SMOKE-ICON ' + JSON.stringify({ iconEmpty: icon.isEmpty(), iconSize: icon.getSize(), iconPathInDocs: APP_ICON_PATH.includes('/docs/'), title: win.getTitle(), minSize: win.getMinimumSize() }))
    console.log('SMOKE ' + first)
    console.log('SMOKE-FLOW ' + flow)
    app.exit(0)
  } catch (e) {
    console.log('SMOKE ' + JSON.stringify({ error: String(e) }))
    app.exit(1)
  }
}

app.on('before-quit', () => {
  quitting = true
})
app.on('activate', () => mainWindow?.show())
main().catch((e) => {
  console.error(e)
  app.exit(1)
})
