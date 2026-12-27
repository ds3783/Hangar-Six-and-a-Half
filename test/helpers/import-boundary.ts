import { posix } from 'node:path'

export interface SourceFile {
  /** Repo-relative path with forward slashes, for example `src/renderer/App.tsx`. */
  path: string
  content: string
}

const IMPORT = /(?:import|export)\s[^'"]*?from\s*['"]([^'"]+)['"]|import\s*['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)|require\(\s*['"]([^'"]+)['"]\s*\)/g
const FORBIDDEN_MODULES = ['electron', 'fs', 'net', 'child_process', 'ssh2']

export function importsOf(content: string): string[] {
  return [...content.matchAll(IMPORT)].map((m) => (m[1] ?? m[2] ?? m[3] ?? m[4]) as string)
}

function bareModule(spec: string): string {
  return spec.startsWith('node:') ? spec.slice(5) : spec
}

function inDir(path: string | undefined, dir: string): boolean {
  return path === dir || (path?.startsWith(dir + '/') ?? false)
}

function resolveRelative(from: string, spec: string): string {
  return posix.normalize(posix.join(posix.dirname(from), spec))
}

/** The import boundary from design.md section 3. Returns one message per violation. */
export function checkBoundaries(files: SourceFile[]): string[] {
  const violations: string[] = []
  for (const file of files) {
    // src/shared/ui holds renderer-only components that the shell and the tool pages share
    const isSharedUi = file.path.startsWith('src/shared/ui/')
    const isRenderer = file.path.startsWith('src/renderer/') || isSharedUi
    const toolMatch = /^src\/tools\/([^/]+)\/(.*)$/.exec(file.path)
    const isToolUi = !!toolMatch && (toolMatch[2] as string).startsWith('ui/')
    for (const spec of importsOf(file.content)) {
      const target = spec.startsWith('.') ? resolveRelative(file.path, spec) : undefined
      if (isRenderer || isToolUi) {
        if (FORBIDDEN_MODULES.includes(bareModule(spec)) || spec.startsWith('node:')) {
          violations.push(`${file.path}: renderer code imports "${spec}"`)
        }
        if (inDir(target, 'src/main') || inDir(target, 'src/preload')) {
          violations.push(`${file.path}: renderer code imports ${target}`)
        }
        if (isToolUi && target) {
          const m = /^src\/tools\/([^/]+)\/(.*)$/.exec(target)
          if (m && m[1] === toolMatch[1] && !(m[2] as string).startsWith('ui/')) {
            violations.push(`${file.path}: tool ui imports the non-ui part of its tool (${target})`)
          }
        }
      }
      if (toolMatch && !isToolUi && bareModule(spec).split('/')[0] === 'electron') {
        violations.push(`${file.path}: tool imports electron (use ctx.ipc instead of ipcMain)`)
      }
      if (toolMatch && target) {
        const m = /^src\/tools\/([^/]+)\//.exec(target)
        if (m && m[1] !== toolMatch[1]) violations.push(`${file.path}: tool imports another tool (${target})`)
      }
      if ((inDir(file.path, 'src/main') || inDir(file.path, 'src/preload')) && inDir(target, 'src/shared/ui')) {
        violations.push(`${file.path}: main process or preload imports renderer-only code (${target})`)
      }
      // the dependency runs one way: the renderer and tool UI use shared UI, never the reverse
      if ((isSharedUi || isToolUi) && inDir(target, 'src/renderer')) {
        violations.push(`${file.path}: shared or tool UI code imports the renderer (${target})`)
      }
      if (isRenderer && target) {
        const m = /^src\/tools\/([^/]+)\/(.*)$/.exec(target)
        if (m && !(m[2] as string).startsWith('ui/')) {
          violations.push(`${file.path}: renderer imports the non-ui part of a tool (${target})`)
        }
      }
    }
  }
  return violations
}
