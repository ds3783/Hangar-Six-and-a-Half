import { readdir, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { TEMP_FILE } from './json-store'

/**
 * Deletes the app's own data (reset), in a fixed order and nothing else: the hosts file, the secrets file, the folder of
 * every tool in the built-in list (also tools that failed to load) and the files it keeps beside it, the logs folder, and temporary files at the top level
 * of the data folder. Electron's own entries (Cache, Cookies, Preferences, ...) and `auth.json` are not touched here;
 * the caller deletes `auth.json` last. A failed deletion throws, so the reset stops and can be repeated.
 */
export async function eraseAppData(root: string, toolIds: string[], toolPaths: readonly string[] = []): Promise<void> {
  await rm(join(root, 'hosts.json'), { force: true })
  await rm(join(root, 'secrets.json'), { force: true })
  for (const name of [...toolIds, ...toolPaths]) await rm(join(root, name), { recursive: true, force: true })
  await rm(join(root, 'logs'), { recursive: true, force: true })
  for (const name of await readdir(root).catch(() => [] as string[])) {
    if (TEMP_FILE.test(name)) await rm(join(root, name), { force: true })
  }
}
