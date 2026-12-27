/** Pure helpers for the window security policy, so they can be tested without Electron. */
import { join } from 'node:path'

export const CSP =
  "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"

export const WEB_PREFERENCES = {
  contextIsolation: true,
  nodeIntegration: false,
  sandbox: true,
  webSecurity: true,
  allowRunningInsecureContent: false
} as const

/** True when `url` belongs to the app: the dev server origin, or a file under the built renderer. */
export function isAppUrl(url: string, appOrigins: { devServer?: string; fileRoot?: string }): boolean {
  try {
    const u = new URL(url)
    if (appOrigins.devServer && u.origin === new URL(appOrigins.devServer).origin) return true
    if (u.protocol === 'file:' && appOrigins.fileRoot) {
      const root = new URL(appOrigins.fileRoot).pathname
      return u.pathname === root || u.pathname.startsWith(root.endsWith('/') ? root : root + '/')
    }
    return false
  } catch {
    return false
  }
}

/** Size and title of the main window (pure, so tests can read it without Electron). */
export const WINDOW_OPTIONS = {
  title: 'Hangar 6½',
  width: 1100,
  height: 720,
  minWidth: 900,
  minHeight: 600
} as const

/** Folder name of the app data under the application-data root. It is fixed and does not follow the display name, so
 * stored passwords, secrets and hosts stay where they are. */
export const USER_DATA_FOLDER = 'hangar6'
/** A development run has a folder of its own, so it never works on the data of the installed app. */
export const DEV_DATA_FOLDER = 'hangar6-dev'

/**
 * The user data path for a given application-data root (pure, so a test can check it without Electron). Only whether
 * the app is packaged decides: no setting or environment variable can point a development run at production data.
 */
export function userDataPath(appDataRoot: string, packaged: boolean): string {
  return join(appDataRoot, packaged ? USER_DATA_FOLDER : DEV_DATA_FOLDER)
}

/** The `--bg` token of tokens.css in each theme; a test keeps these equal to the stylesheet. */
export const WINDOW_BACKGROUND = { light: '#FAF7F4', dark: '#221D21' } as const
