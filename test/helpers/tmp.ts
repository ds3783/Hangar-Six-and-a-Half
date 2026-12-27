import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach } from 'vitest'

const dirs: string[] = []

/** A fresh temp directory, removed after each test. */
export async function tmpDir(): Promise<string> {
  const d = await mkdtemp(join(tmpdir(), 'hangar6-test-'))
  dirs.push(d)
  return d
}

afterEach(async () => {
  while (dirs.length) await rm(dirs.pop() as string, { recursive: true, force: true })
})
