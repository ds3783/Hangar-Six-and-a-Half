import { chmod, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { CANARY, LEGACY_HOST, PW, exists, makeApp, putPlain, readLegacyConfig, readVersionKey, writeLegacyData } from '../helpers/data-app'
import { tmpDir } from '../helpers/tmp'

/** An installation with a password, format 1, plain data of the earlier version, locked. */
async function legacy() {
  const dir = await tmpDir()
  const old = await makeApp({ dir, migrate: false })
  await old.auth.setup(PW)
  const version = '20300101T000000Z'
  const key = old.auth.cipher.encrypt(`cert.key.${CANARY.domain}.${version}`, Buffer.from('KEY-PEM-BODY'))
  const info = await writeLegacyData(dir, key)
  old.auth.lock()
  return { dir, ...info }
}

const format = async (dir: string) => JSON.parse(await readFile(join(dir, 'auth.json'), 'utf8')).dataFormat as number | undefined

describe('M1: an old temporary file that cannot be removed fails only itself', () => {
  it('a stale temp file in a read-only folder is reported by its path; the other files are still converted', async () => {
    const { dir } = await legacy()
    await putPlain(dir, 'cert/runs/.0123456789ad.tmp', 'stale')
    await chmod(join(dir, 'cert/runs'), 0o500)
    try {
      const app = await makeApp({ dir })
      await app.auth.unlock(PW)
      expect(app.auth.currentState).toBe('UNLOCKED')
      const st = await app.auth.status()
      expect(st.migrationFailed).toBeGreaterThan(0)
      expect(st.migrationFailedFiles).toContain('cert/runs/.0123456789ad.tmp')
      expect(st.migrationFailedFiles.every((f) => f.includes('/') || f.endsWith('.json'))).toBe(true)
      // the files elsewhere were converted
      expect((await app.hosts.list())[0]).toMatchObject({ id: LEGACY_HOST.id, name: CANARY.host })
      expect((await readLegacyConfig(app)).zoneName).toBe(CANARY.domain)
      expect(await readFile(join(dir, 'hosts.json'))).not.toSatisfy((b: Buffer) => b[0] === 0x7b)
      expect(await format(dir)).toBeUndefined()
    } finally {
      await chmod(join(dir, 'cert/runs'), 0o700)
    }
  })
})

describe('M1: several old temporary files that cannot be removed', () => {
  it('each is named by its path, the other files are converted, and a later unlock completes', async () => {
    const { dir, month } = await legacy()
    const stale = ['cert/certs/.0123456789b1.tmp', `logs/${month}/.0123456789ae.tmp`]
    for (const s of stale) await putPlain(dir, s, 'stale')
    const folders = stale.map((s) => join(dir, s, '..'))
    for (const f of folders) await chmod(f, 0o500)
    const app = await makeApp({ dir })
    try {
      await app.auth.unlock(PW)
      const failed = (await app.auth.status()).migrationFailedFiles
      for (const s of stale) expect(failed).toContain(s)
      expect(failed).not.toContain('migration')
      expect((await app.hosts.list())[0]?.name).toBe(CANARY.host)
      expect(await readFile(join(dir, 'hosts.json'))).not.toSatisfy((b: Buffer) => b[0] === 0x7b)
      expect(await format(dir)).toBeUndefined()
    } finally {
      for (const f of folders) await chmod(f, 0o700).catch(() => undefined)
    }
    app.auth.lock()
    await app.auth.unlock(PW)
    expect((await app.auth.status()).migrationFailed).toBe(0)
    expect(await format(dir)).toBe(2)
  })
})

describe('M2: a damaged sealed file beside the plain file is written again', () => {
  it.each(['cert.pem', 'fullchain.pem'])('a %s.enc that does not authenticate does not fail the run: it is rewritten and the plain file is removed', async (name) => {
    const { dir, version } = await legacy()
    const folder = join(dir, 'cert/certs', CANARY.domain, version)
    await writeFile(join(folder, `${name}.enc`), Buffer.concat([Buffer.from('H6ENC\x01', 'latin1'), Buffer.alloc(60, 7)]))
    const app = await makeApp({ dir })
    await app.auth.unlock(PW)
    const st = await app.auth.status()
    expect(st.migrationFailedFiles).toEqual([])
    expect(st.migrationFailed).toBe(0)
    expect(await format(dir)).toBe(2)
    expect(await app.cert.readFullchain(CANARY.domain, version)).toBe(CANARY.chain)
    expect(await readVersionKey(app, CANARY.domain, version)).toBe('KEY-PEM-BODY')
    expect(await exists(join(folder, name))).toBe(false)
  })
})
