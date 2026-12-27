// Request and response shapes of the `core:*` channels. Types only.
import type { Host, HostAuth } from './ipc'

/** Host record plus whether its per-host secret (key passphrase or password) is stored. */
export interface HostView extends Host {
  secretIsSet: boolean
}

export interface HostFormInput {
  name: string
  address: string
  /** A number, or an empty string when the field is empty (rejected by validation). */
  port: number | ''
  user: string
  auth: HostAuth
  jumpHostId?: string
  tags: string[]
  useSudo?: boolean
  /** Optional passphrase (key auth) or password (password auth); stored as a per-host secret. */
  secret?: string
}

export interface LogPage<T> {
  items: T[]
  next?: number
}

export interface StatusEvent {
  level: 'info' | 'warn' | 'error'
  text: string
}

export interface AuthStatusView {
  state: 'NO_PASSWORD' | 'LOCKED' | 'UNLOCKED'
  /** Present when the credential file is damaged. */
  error?: string
  /** Seconds until the next unlock attempt is allowed. */
  retryAfterSeconds?: number
  idleTimeoutMinutes: number
  /** Only meaningful in NO_PASSWORD: whether stored secrets exist (they are erased when a password is set). */
  secretsExist: boolean
  /** True while existing data is being encrypted after an unlock or a password setup. */
  migrating: boolean
  /** Number of files the last migration could not convert (they are retried at the next unlock). */
  migrationFailed: number
  /** Their paths in the data folder, never content. */
  migrationFailedFiles: string[]
  /** Items a tool could not convert to a newer shape (`tool-secrets`): count and names (stored names and file roles, never values). */
  upgradeFailed: number
  upgradeFailedItems: string[]
}

/**
 * The status bar message for a store whose data cannot be read: the text of the store's own error
 * ("<store name> data cannot be read (damaged or altered). A reset erases all data and is the only way to start again.").
 * Any other error is not shown there.
 */
export function damagedStoreNote(message: string): StatusEvent | undefined {
  return /data cannot be read \(damaged or altered\)\. A reset erases all data and is the only way to start again\.$/.test(message) ? { level: 'error', text: message } : undefined
}

export const MIGRATING_NOTE = 'Encrypting existing data. Keep the app open.'
export const NOT_CONVERTED_TEXT = 'Certificate data was not converted yet. Lock and unlock the app to try again.'
export const UPGRADE_FAILED_NOTE = 'Some data could not be converted. It will be retried at the next unlock.'
export const MIGRATION_FAILED_NOTE = 'Some existing data could not be encrypted. It will be retried at the next unlock.'

export const MIN_PASSWORD_LENGTH = 6
export const MAX_PASSWORD_LENGTH = 20
export const LOG_PAGE_SIZE = 100
