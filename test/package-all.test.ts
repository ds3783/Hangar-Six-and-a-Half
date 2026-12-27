import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { TARGETS, builderArgs, fileName, packageAll, targetName, type Runner, type Target } from '../scripts/package-all.mjs'

const VERSION = '9.8.7'

function fakeRunner(options: { appFails?: boolean; fails?: string[]; throws?: string[]; missing?: string[] } = {}) {
  const lines: string[] = []
  const calls: string[] = []
  const runner: Runner = {
    clean: () => void calls.push('clean'),
    buildApp: () => {
      calls.push('app')
      return !options.appFails
    },
    buildTarget: (t: Target) => {
      calls.push(targetName(t))
      if (options.throws?.includes(targetName(t))) throw new Error('spawn failed')
      return !options.fails?.includes(targetName(t))
    },
    exists: (file) => !options.missing?.includes(file),
    log: (line) => void lines.push(line)
  }
  return { runner, lines, calls }
}

describe('installer targets', () => {
  it('are the eight installers, with no 32-bit one', () => {
    expect(TARGETS.map((t) => fileName(t, VERSION)).sort()).toEqual(
      [
        'hangar6-9.8.7-linux-amd64.deb',
        'hangar6-9.8.7-linux-arm64.AppImage',
        'hangar6-9.8.7-linux-arm64.deb',
        'hangar6-9.8.7-linux-x86_64.AppImage',
        'hangar6-9.8.7-mac-arm64.dmg',
        'hangar6-9.8.7-mac-x64.dmg',
        'hangar6-9.8.7-win-arm64.exe',
        'hangar6-9.8.7-win-x64.exe'
      ]
    )
  })

  it('build the deb of an architecture before its AppImage', () => {
    const names = TARGETS.map(targetName)
    for (const arch of ['x64', 'arm64']) expect(names.indexOf(`linux deb ${arch}`)).toBeLessThan(names.indexOf(`linux AppImage ${arch}`))
  })

  it('never publish', () => {
    for (const t of TARGETS) expect(builderArgs(t).join(' ')).toContain('--publish never')
  })

  it('put no update channel into the packages (electron-builder would infer one from the git remote)', () => {
    const { build } = JSON.parse(readFileSync(join(process.cwd(), 'package.json'), 'utf8')) as { build: { publish?: unknown } }
    expect(build.publish).toBeNull()
  })

  it('have the file names that the package.json settings produce', () => {
    const { build } = JSON.parse(readFileSync(join(process.cwd(), 'package.json'), 'utf8')) as {
      build: Record<'mac' | 'win' | 'linux', { artifactName: string }>
    }
    for (const t of TARGETS) {
      const produced = build[t.system].artifactName.replace('${version}', VERSION).replace('${arch}', t.fileArch).replace('${ext}', t.ext)
      expect(produced).toBe(fileName(t, VERSION))
    }
  })
})

describe('Linux icon', () => {
  it('comes from a folder whose only file is a 512 x 512 PNG, the largest size the hicolor theme lists', () => {
    const { build } = JSON.parse(readFileSync(join(process.cwd(), 'package.json'), 'utf8')) as { build: { linux: { icon: string } } }
    const folder = join(process.cwd(), build.linux.icon)
    expect(readdirSync(folder)).toEqual(['512x512.png'])
    const png = readFileSync(join(folder, '512x512.png'))
    // width and height in the PNG header
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([512, 512])
  })
})

describe('packaging run', () => {
  it('cleans, builds the app once, builds every target and returns 0', () => {
    const { runner, calls, lines } = fakeRunner()
    expect(packageAll(VERSION, runner)).toBe(0)
    expect(calls).toEqual(['clean', 'app', ...TARGETS.map(targetName)])
    expect(lines).toHaveLength(TARGETS.length)
    expect(lines.join('\n')).not.toContain('FAILED')
  })

  it('goes on after a failed target and names each failed one', () => {
    const { runner, calls, lines } = fakeRunner({ fails: ['win nsis x64'], throws: ['linux deb arm64'], missing: ['hangar6-9.8.7-mac-x64.dmg'] })
    expect(packageAll(VERSION, runner)).toBe(1)
    expect(calls).toEqual(['clean', 'app', ...TARGETS.map(targetName)])
    expect(lines.at(-1)).toBe('FAILED: mac dmg x64, win nsis x64, linux deb arm64')
  })

  it('builds no installer when the app does not build', () => {
    const { runner, calls, lines } = fakeRunner({ appFails: true })
    expect(packageAll(VERSION, runner)).toBe(1)
    expect(calls).toEqual(['clean', 'app'])
    expect(lines.join('\n')).toContain('FAILED: build')
  })
})
