import { randomBytes } from 'node:crypto'
import { chmod, mkdir, open, readFile, rename, rm } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import type { DataCipher } from './data-cipher'

/**
 * Sealed files that are not JSON stores: certificate and chain copies. Written like a store writes: a sealed temporary
 * file in the same folder (mode 0600), flushed, renamed over the target. The temporary file holds only sealed bytes.
 */
export async function writeSealedFile(cipher: DataCipher, path: string, plain: Buffer, role?: string): Promise<void> {
  const end = cipher.begin()
  try {
    const bytes = cipher.seal(role ?? cipher.roleOf(path), plain)
    await writeBytesAtomically(path, bytes)
  } finally {
    end()
  }
}

/** Atomic replace with bytes that are already sealed. */
export async function writeBytesAtomically(path: string, bytes: Buffer): Promise<void> {
  const dir = dirname(path)
  await mkdir(dir, { recursive: true, mode: 0o700 })
  const tmp = join(dir, `.${randomBytes(6).toString('hex')}.tmp`)
  const handle = await open(tmp, 'w', 0o600)
  try {
    await handle.writeFile(bytes)
    await handle.sync()
  } finally {
    await handle.close()
  }
  try {
    await chmod(tmp, 0o600)
    await rename(tmp, path)
  } catch (e) {
    await rm(tmp, { force: true })
    throw e
  }
}

/** Opens a sealed file. Throws a gate error when locked, `SealError` when it is damaged, altered, moved or not sealed. */
export async function readSealedFile(cipher: DataCipher, path: string, role?: string): Promise<Buffer> {
  cipher.check()
  const bytes = await readFile(path)
  return cipher.open(role ?? cipher.roleOf(path), bytes)
}
