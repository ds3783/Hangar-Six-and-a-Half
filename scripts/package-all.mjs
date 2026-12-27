// Builds every installer with one command (`npm run dist`), one electron-builder call per target,
// so that a failure names its target and the other targets still run.
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, rmSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const OUTPUT_DIR = join('dist', 'installers')

const target = (system, format, arch, ext, fileArch = arch) => ({ system, format, arch, ext, fileArch })

// The deb of an architecture is built before its AppImage: both use one unpacked folder.
export const TARGETS = [
  target('mac', 'dmg', 'arm64', 'dmg'),
  target('mac', 'dmg', 'x64', 'dmg'),
  target('win', 'nsis', 'x64', 'exe'),
  target('win', 'nsis', 'arm64', 'exe'),
  target('linux', 'deb', 'x64', 'deb', 'amd64'),
  target('linux', 'deb', 'arm64', 'deb'),
  target('linux', 'AppImage', 'x64', 'AppImage', 'x86_64'),
  target('linux', 'AppImage', 'arm64', 'AppImage')
]

export const targetName = (t) => `${t.system} ${t.format} ${t.arch}`

/** Must agree with the `artifactName` settings in package.json. */
export const fileName = (t, version) => `hangar6-${version}-${t.system}-${t.fileArch}.${t.ext}`

export const builderArgs = (t) => [`--${t.system}`, t.format, `--${t.arch}`, '--publish', 'never', `-c.directories.output=${OUTPUT_DIR}`]

/**
 * Cleans the output folder, builds the app once, then builds each target.
 * The runner does the work: clean(), buildApp(), buildTarget(target), exists(fileName), log(line).
 * Returns the exit status.
 */
export function packageAll(version, runner, targets = TARGETS) {
  const attempt = (work) => {
    try {
      return work()
    } catch (e) {
      runner.log(e instanceof Error ? e.message : String(e))
      return false
    }
  }
  runner.clean()
  if (!attempt(() => runner.buildApp())) {
    runner.log('FAILED: build (the app did not build; no installer was made)')
    return 1
  }
  const results = targets.map((t) => {
    const file = fileName(t, version)
    if (!attempt(() => runner.buildTarget(t))) return { name: targetName(t), file, error: 'the build failed' }
    if (!runner.exists(file)) return { name: targetName(t), file, error: 'the expected file is missing' }
    return { name: targetName(t), file }
  })
  for (const r of results) runner.log(r.error ? `FAILED  ${r.name}: ${r.error} (${r.file})` : `ok      ${r.name}: ${r.file}`)
  const failed = results.filter((r) => r.error)
  if (failed.length === 0) return 0
  runner.log(`FAILED: ${failed.map((r) => r.name).join(', ')}`)
  return 1
}

function systemRunner(root) {
  const env = { ...process.env }
  delete env.HANGAR_SMOKE // a smoke build must never end up in an installer
  const node = (script, args) =>
    spawnSync(process.execPath, [join(root, 'node_modules', script), ...args], { cwd: root, env, stdio: 'inherit' }).status === 0
  return {
    clean: () => rmSync(join(root, OUTPUT_DIR), { recursive: true, force: true }),
    buildApp: () => node(join('electron-vite', 'bin', 'electron-vite.js'), ['build']),
    buildTarget: (t) => node(join('electron-builder', 'cli.js'), builderArgs(t)),
    exists: (file) => existsSync(join(root, OUTPUT_DIR, file)),
    log: (line) => console.log(line)
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..')
  const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
  process.exitCode = packageAll(version, systemRunner(root))
}
