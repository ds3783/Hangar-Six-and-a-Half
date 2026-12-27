/**
 * The names of the certificate tool's data, all directly in the app data folder (design `cert-storage-layout` 1). This
 * file imports nothing: the tool list reads it for reset without loading the tool.
 */

/** Stored certificate versions and nothing else. */
export const CERTIFICATES_DIR = 'certificates'
export const CONFIG_FILE = 'certificate-config.json'
/** Current version per domain, deployment results per version. */
export const STATE_FILE = 'certificate-state.json'
export const REMINDER_FILE = 'certificate-reminder.json'
export const RUNS_DIR = 'reissue-runs'
/** Key files of app-generated keys left by earlier versions; only on upgraded installations. */
export const OLD_KEYS_DIR = 'old-private-keys'

/** Everything a reset has to erase. */
export const DATA_PATHS: readonly string[] = [CERTIFICATES_DIR, CONFIG_FILE, STATE_FILE, REMINDER_FILE, RUNS_DIR, OLD_KEYS_DIR]

export const CERT_SUFFIX = '.cert.enc'
export const certFileName = (version: string): string => `${version}${CERT_SUFFIX}`
/** A version name: the time stamp it was stored, with `x` appended while the name was taken. */
export const VERSION_NAME = /^\d{8}T\d{6}Zx*$/

export const versionKeyName = (version: string): string => `${version}.key.enc`
export const runKeyName = (runId: string): string => `${runId}.runkey.enc`
