export interface Target {
  system: 'mac' | 'win' | 'linux'
  format: string
  arch: 'x64' | 'arm64'
  ext: string
  fileArch: string
}
export interface Runner {
  clean(): void
  buildApp(): boolean
  buildTarget(target: Target): boolean
  exists(file: string): boolean
  log(line: string): void
}
export const OUTPUT_DIR: string
export const TARGETS: Target[]
export function targetName(t: Target): string
export function fileName(t: Target, version: string): string
export function builderArgs(t: Target): string[]
export function packageAll(version: string, runner: Runner, targets?: Target[]): 0 | 1
