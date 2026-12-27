import type { UpgradeHooks } from '../../src/main/core/migration'
import { installLockGuard } from '../../src/main/auth-channels'
import { Dispatcher } from '../../src/main/dispatcher'
import { Registry, type SharedContext } from '../../src/main/registry'
import { certTool } from '../../src/tools/cert'
import { makeApp, type App, type AppOptions } from './data-app'

export interface Wired {
  app: App
  dispatcher: Dispatcher
  registry: Registry
  /** The hooks the unlock calls; a test can swap them. */
  holder: { hooks?: UpgradeHooks }
  call: (action: string, payload?: unknown) => Promise<{ ok: boolean; data?: unknown; error?: { code: string; message: string } }>
}

/** The real registry, dispatcher and certificate tool over the services of one app; the unlock calls the registry's hooks. */
export async function wire(dir: string, hooks?: AppOptions['hooks'], extra: Record<string, unknown> | ((app: App) => Record<string, unknown>) = {}): Promise<Wired> {
  const holder: { hooks?: UpgradeHooks } = {}
  const app = await makeApp({
    dir,
    hooks,
    upgrade: { needed: () => holder.hooks!.needed(), unanswered: () => holder.hooks!.unanswered?.() ?? false, run: (env) => holder.hooks!.run(env) }
  })
  const dispatcher = new Dispatcher()
  installLockGuard(dispatcher, app.auth) // production wiring: the lock guard answers before any handler
  const shared = {
    secrets: app.secrets,
    hosts: { addRemovalListener: () => {}, knownIds: async () => undefined, addRemovalGuard: () => {}, list: async () => [], get: async () => ({ id: 'h1' }) },
    logs: { startOperation: async () => ({ log: async () => {}, finish: async () => {} }) },
    ssh: {},
    notify: { notify: () => {}, setTrayState: () => {} },
    session: { hold: () => () => {} },
    status: () => {},
    cipher: app.auth.cipher,
    data: app.data,
    ...(typeof extra === 'function' ? extra(app) : extra)
  } as unknown as SharedContext
  const registry = new Registry([certTool], dispatcher, shared, { error: () => {} }, undefined, app.root)
  registry.registerAll()
  holder.hooks = registry.upgradeHooks()
  return { app, dispatcher, registry, holder, call: (a, p) => dispatcher.dispatch(`tool:cert:${a}`, p) as never }
}

