import { join } from 'node:path'
import type { ToolInfo } from '../shared/ipc'
import { DuplicateChannelError, type Dispatcher } from './dispatcher'
import type { UpgradeHooks } from './core/migration'
import { createToolSecrets, RESERVED_OWNERS } from './core/tool-secrets'
import type { SecretsService } from './core/secrets'
import type { ToolContext, ToolModule } from './tools'

export interface RegistryLog {
  error(message: string): void
}

/** Services shared by all tools; the registry adds a per-tool `ipc` scope. */
export type SharedContext = Omit<ToolContext, 'ipc' | 'dataDir' | 'dataRoot' | 'secrets'> & { secrets: SecretsService }

export class RegistryError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'RegistryError'
  }
}

const TOOL_ID = /^[a-z][a-z0-9-]*$/

export class Registry {
  private readonly infos: ToolInfo[] = []
  private readonly modules = new Map<string, ToolModule>()
  private readonly contexts = new Map<string, ToolContext>()

  constructor(
    /** Explicit list; directory scanning is deliberately not used. */
    private readonly tools: ToolModule[],
    private readonly dispatcher: Dispatcher,
    private readonly shared: SharedContext,
    private readonly log: RegistryLog,
    private readonly redact: (text: string) => string = (t) => t,
    /** Parent of every tool's data directory (the app's userData). */
    private readonly dataRoot: string = ''
  ) {}

  /**
   * Registers every tool. A tool that throws is logged and marked failed; the others still register.
   * A duplicate tool id or channel is not isolated: it throws and startup fails.
   */
  registerAll(): void {
    const seen = new Set<string>()
    for (const mod of this.tools) {
      const problem = this.validate(mod)
      if (problem) {
        this.fail(String(mod?.id ?? '(no id)'), String((mod as Partial<ToolModule>)?.title ?? ''), problem)
        continue
      }
      if (seen.has(mod.id)) throw new DuplicateChannelError(`tool:${mod.id}:*`)
      seen.add(mod.id)

      const ctx: ToolContext = { ...this.shared, secrets: createToolSecrets(mod.id, this.shared.secrets), ipc: this.dispatcher.scoped(mod.id), dataDir: join(this.dataRoot, mod.id), dataRoot: this.dataRoot }
      try {
        mod.register(ctx)
      } catch (e) {
        if (e instanceof DuplicateChannelError) throw e
        this.dispatcher.unregisterTool(mod.id)
        this.fail(mod.id, mod.title, e instanceof Error ? e.message : String(e))
        continue
      }
      this.modules.set(mod.id, mod)
      this.contexts.set(mod.id, ctx)
      this.infos.push({ id: mod.id, title: mod.title, status: 'ok' })
    }
  }

  /** Runs `onAppStart` of every healthy tool; a failure marks only that tool failed. */
  async startAll(): Promise<void> {
    for (const mod of this.modules.values()) {
      if (!mod.onAppStart) continue
      try {
        await mod.onAppStart(this.contexts.get(mod.id) as ToolContext)
      } catch (e) {
        this.markFailed(mod.id, e instanceof Error ? e.message : String(e))
      }
    }
  }

  /**
   * Calls `onUnlock` of every healthy tool (after an unlock or a setup, when the data can be read). A failure is logged
   * and does not stop the others or mark the tool failed.
   */
  async unlockAll(): Promise<void> {
    for (const mod of this.modules.values()) {
      if (!mod.onUnlock) continue
      try {
        await mod.onUnlock(this.contexts.get(mod.id) as ToolContext)
      } catch (e) {
        this.log.error(`tool ${mod.id} failed after unlock: ${this.redact(e instanceof Error ? e.message : String(e))}`)
      }
    }
  }

  /** The tools that can convert their own data files, and the ids of tools that failed to load (their files cannot be converted). */
  migrationTools(): { tools: { id: string; migrateData?: ToolModule['migrateData'] }[]; failedToolIds: string[] } {
    const tools = [...this.modules.values()].map((m) => ({ id: m.id, migrateData: m.migrateData?.bind(m) }))
    const failedToolIds = this.infos.filter((i) => i.status === 'failed' && !this.modules.has(i.id)).map((i) => i.id)
    return { tools, failedToolIds }
  }

  /** The two calls the core makes inside the unlock for tools that convert their own data (`tool-secrets` design 3.5). */
  upgradeHooks(): UpgradeHooks {
    let yes: ToolModule[] = []
    let unanswered = false
    return {
      unanswered: () => unanswered,
      needed: async () => {
        yes = []
        // a tool that failed to load or register has not answered either
        unanswered = this.infos.some((i) => i.status === 'failed')
        for (const mod of this.modules.values()) {
          if (!mod.upgradeNeeded) continue
          try {
            if (await mod.upgradeNeeded(this.contexts.get(mod.id) as ToolContext)) yes.push(mod)
          } catch (e) {
            // a check that throws is not an answer: the tool keeps its own state and the unlock continues
            unanswered = true
            this.log.error(`tool ${mod.id}: upgrade check failed: ${this.redact(e instanceof Error ? e.message : String(e))}`)
          }
        }
        return yes.length > 0
      },
      run: async (env) => {
        for (const mod of yes) await (mod.upgradeData as NonNullable<ToolModule['upgradeData']>)(this.contexts.get(mod.id) as ToolContext, env)
      }
    }
  }

  list(): ToolInfo[] {
    return this.infos.map((i) => ({ ...i }))
  }

  private validate(mod: ToolModule): string | undefined {
    if (!mod || typeof mod.id !== 'string' || !TOOL_ID.test(mod.id)) return 'invalid tool id'
    if (RESERVED_OWNERS.includes(mod.id)) return 'tool id is reserved'
    if (typeof mod.title !== 'string' || mod.title.trim() === '') return 'tool title is empty'
    if (typeof mod.register !== 'function') return 'tool has no register function'
    return undefined
  }

  /** Marks a tool that could not even be loaded (its module threw on import) as failed. */
  reportLoadFailure(id: string, title: string, message: string): void {
    this.fail(id, title, message)
  }

  private fail(id: string, title: string, message: string): void {
    const error = this.redact(message)
    this.log.error(`tool ${id} failed: ${error}`)
    this.infos.push({ id, title, status: 'failed', error })
  }

  private markFailed(id: string, message: string): void {
    const info = this.infos.find((i) => i.id === id)
    const error = this.redact(message)
    this.log.error(`tool ${id} failed: ${error}`)
    this.dispatcher.unregisterTool(id)
    if (info) {
      info.status = 'failed'
      info.error = error
    }
  }
}
