// The icon of the development run (change `startup-icon-and-layout-fixes`).
import { mkdir, readdir, readFile, stat, utimes, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { applyDevIcon, makeIcns } from '../scripts/dev-icon.mjs'
import pkg from '../package.json'
import { tmpDir } from './helpers/tmp'

const PNG = join(__dirname, '..', 'src', 'main', 'assets', 'dock-icon.png')

async function bundle() {
  const appDir = join(await tmpDir(), 'Electron.app')
  const resources = join(appDir, 'Contents', 'Resources')
  await mkdir(resources, { recursive: true })
  await writeFile(join(resources, 'electron.icns'), 'the Electron icon')
  await utimes(appDir, new Date(0), new Date(0))
  return { appDir, resources, icon: join(resources, 'electron.icns') }
}

describe('icon of the development run', () => {
  it('replaces the icon file with the app icon and touches the bundle; a second run writes nothing', async () => {
    const b = await bundle()
    const options = { appDir: b.appDir, pngPath: PNG, platform: 'darwin' }
    expect(applyDevIcon(options)).toBe('written')
    const png = await readFile(PNG)
    const written = await readFile(b.icon)
    expect(written.equals(makeIcns(png))).toBe(true)
    expect([written.toString('ascii', 0, 4), written.readUInt32BE(4), written.toString('ascii', 8, 12), written.readUInt32BE(12)]).toEqual(['icns', written.length, 'ic10', png.length + 8])
    expect(written.subarray(16).equals(png)).toBe(true)
    expect(png.readUInt32BE(16)).toBe(1024)
    expect((await stat(b.appDir)).mtimeMs).toBeGreaterThan(0)
    expect(await readdir(b.resources)).toEqual(['electron.icns'])
    await utimes(b.icon, new Date(0), new Date(0))
    expect(applyDevIcon(options)).toBe('unchanged')
    expect((await stat(b.icon)).mtimeMs).toBe(0)
  })

  it('does nothing without a bundle or on another system', async () => {
    const b = await bundle()
    expect(applyDevIcon({ appDir: join(b.appDir, 'absent'), pngPath: PNG, platform: 'darwin' })).toBe('missing')
    expect(applyDevIcon({ appDir: b.appDir, pngPath: PNG, platform: 'linux' })).toBe('skipped')
    expect(await readFile(b.icon, 'utf8')).toBe('the Electron icon')
  })

  it('runs before the development run', () => {
    expect(pkg.scripts.predev).toBe('node scripts/dev-icon.mjs')
  })
})
