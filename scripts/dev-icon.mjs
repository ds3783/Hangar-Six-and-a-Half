// Gives the local Electron bundle the app icon before `npm run dev`. macOS shows the icon of the bundle as soon as the
// process starts, before any code of the app runs. A reinstall restores Electron's icon; the next run replaces it again.
import { existsSync, readFileSync, renameSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

/** An .icns container with one entry: a 1024 px PNG (type ic10). */
export function makeIcns(png) {
  const header = Buffer.alloc(16)
  header.write('icns', 0, 'ascii')
  header.writeUInt32BE(header.length + png.length, 4)
  header.write('ic10', 8, 'ascii')
  header.writeUInt32BE(8 + png.length, 12)
  return Buffer.concat([header, png])
}

/** Replaces the icon file of the bundle. Answers 'written', 'unchanged', 'missing' (no bundle) or 'skipped' (not macOS). */
export function applyDevIcon({ appDir, pngPath, platform = process.platform }) {
  if (platform !== 'darwin') return 'skipped'
  const target = join(appDir, 'Contents', 'Resources', 'electron.icns')
  if (!existsSync(target)) return 'missing'
  const icns = makeIcns(readFileSync(pngPath))
  if (readFileSync(target).equals(icns)) return 'unchanged'
  const temporary = `${target}.tmp`
  try {
    writeFileSync(temporary, icns)
    renameSync(temporary, target)
  } finally {
    rmSync(temporary, { force: true })
  }
  // a new modification time makes macOS read the icon again
  const now = new Date()
  utimesSync(appDir, now, now)
  return 'written'
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..')
  // the icon must never stop the development run
  try {
    const result = applyDevIcon({ appDir: join(root, 'node_modules', 'electron', 'dist', 'Electron.app'), pngPath: join(root, 'src', 'main', 'assets', 'dock-icon.png') })
    if (result === 'missing') console.log('dev-icon: the Electron bundle was not found; its icon is unchanged')
  } catch (e) {
    console.log(`dev-icon: the icon could not be replaced: ${e instanceof Error ? e.message : e}`)
  }
}
