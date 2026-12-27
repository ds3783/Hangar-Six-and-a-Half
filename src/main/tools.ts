import type { DataCipher } from './core/data-cipher'
import type { HostsService } from './core/hosts'
import type { LogsService } from './core/logs'
import type { NotifyService } from './core/notify'
import type { ToolSecrets } from './core/tool-secrets'
import type { SshService } from './core/ssh'
import type { ScopedIpc } from './dispatcher'

/** Keeps the session open while a long operation runs. Returns the release function. */
export interface SessionApi {
  hold(reason: string): () => void
}

/** Encrypts tool-owned files the way secrets are encrypted. */
export interface CipherApi {
  encrypt(name: string, data: Buffer): Buffer
  decrypt(name: string, data: Buffer): Buffer
}

export interface ToolContext {
  /** The tool's own secrets: local names, the owner prefix is added by the core (`tool-secrets` design 3.1). */
  secrets: ToolSecrets
  hosts: HostsService
  ssh: SshService
  notify: NotifyService
  logs: LogsService
  ipc: ScopedIpc
  /** Private data directory of this tool: `<userData>/<toolId>`. Created on first write. */
  dataDir: string
  /** The app data folder itself, for a tool whose files are not kept under its id. */
  dataRoot: string
  session: SessionApi
  cipher: CipherApi
  /** Seals and opens this tool's data files and logs with the data key. A tool never sees the key. */
  data: DataCipher
  /** Shows a message in the status bar (the `core:status` event). Dropped while the app is locked. */
  status(level: 'info' | 'warn' | 'error', text: string): void
}

export interface ToolModule {
  /** Lower-case id, for example `cert`. */
  id: string
  /** Sidebar name. */
  title: string
  register(ctx: ToolContext): void
  /** Starts timers and similar. Reads no data: the app may be locked. */
  onAppStart?(ctx: ToolContext): void | Promise<void>
  /**
   * Called by the core after every successful unlock and password setup, after any migration of that call has ended, and
   * never while locked. This is where a tool may first read its data.
   */
  onUnlock?(ctx: ToolContext): void | Promise<void>
  /**
   * Converts this tool's plain data files of an earlier version to sealed ones (data-encryption migration). Works on
   * bytes and reports every failed file through `env.fail`.
   */
  migrateData?(env: import('./core/migration').MigrationEnv): Promise<void>
  /**
   * Whether this tool has data of an older shape to convert. Reads only. Called by the core after the key is known and
   * before the state becomes unlocked (data format 2 only). A throw is not an answer.
   */
  upgradeNeeded?(ctx: ToolContext): Promise<boolean>
  /**
   * Converts that data. Called only when a check answered yes and no hold is active, inside the migration window (the state
   * is not unlocked and every other caller is answered MIGRATING).
   */
  upgradeData?(ctx: ToolContext, env: import('./core/migration').UpgradeEnv): Promise<void>
}
