import { mkdir, readdir, stat, writeFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import { verifyCertificate, type VerifiedCertificate } from '../../src/tools/cert/csr'
import { CertStore } from '../../src/tools/cert/store'
import { versionKeyName } from '../../src/tools/cert/paths'
import { makeCipher } from '../helpers/cert-kit'
import { keyPair, makeAuthority, makeCsr } from '../helpers/pki'
import { tmpDir } from '../helpers/tmp'

let verified: VerifiedCertificate

beforeAll(() => {
  const ca = makeAuthority('Store')
  const k = keyPair()
  verified = verifyCertificate({ certificatePem: ca.issueLeaf({ key: k }).pem, intermediatePems: [ca.intermediate.pem], csrPem: makeCsr(k), wildcardName: '*.example.com', now: new Date(), roots: [ca.root.pem] })
}, 60_000)

let clock = new Date('2030-01-01T00:00:00Z')
const make = async (keyId = 'k1') => new CertStore(await tmpDir(), makeCipher(keyId), () => clock)

describe('store', () => {
  it('writes a version with cert, fullchain and meta, and no private key; the key source is recorded', async () => {
    const s = await make()
    const { version, meta } = await s.saveVersion('example.com', '2002', verified, 'owner')
    expect(version).toBe('20300101T000000Z')
    const root = (s as unknown as { dir: string }).dir
    // one file per version, directly in the folder, and no name carries the domain
    expect(await readdir(join(root, 'certificates'))).toEqual([`${version}.cert.enc`])
    expect((await readdir(root)).sort()).toEqual(['certificates'])
    expect((await stat(join(root, 'certificates', `${version}.cert.enc`))).mode & 0o777).toBe(0o600)
    expect(await s.readFullchain('example.com', version)).toBe(verified.fullchainPem)
    expect(meta.certificateId).toBe('2002')
    expect(meta.fingerprintSha256).toBe(verified.fingerprintSha256)
    expect((await s.readMeta('example.com', version)).keySource).toBe('owner')
    const older = await s.saveVersion('example.com', '2003', verified)
    expect((await s.readMeta('example.com', older.version)).keySource).toBeUndefined()
  })

  it('never overwrites a version, even when two are saved in the same second', async () => {
    const s = await make()
    const a = await s.saveVersion('example.com', '1', verified)
    const b = await s.saveVersion('example.com', '2', verified)
    expect(a.version).not.toBe(b.version)
    expect((await s.readMeta('example.com', a.version)).certificateId).toBe('1')
    expect((await s.readMeta('example.com', b.version)).certificateId).toBe('2')
  })

  it('a saved version is not current until setCurrent', async () => {
    const s = await make()
    const { version } = await s.saveVersion('example.com', '1', verified)
    expect(await s.currentMeta()).toBeUndefined()
    await s.setCurrent('example.com', version)
    expect((await s.currentMeta())?.version).toBe(version)
  })

  it('records the deployment result per host', async () => {
    const s = await make()
    const { version } = await s.saveVersion('example.com', '1', verified)
    await s.updateHosts('example.com', version, { h1: { status: 'ok', at: 'x', tls: 'verified' } })
    await s.updateHosts('example.com', version, { h2: { status: 'failed', at: 'y' } })
    expect(Object.keys((await s.readMeta('example.com', version)).hosts)).toEqual(['h1', 'h2'])
  })

  const saveAt = async (s: CertStore, id: string, domain = 'example.com') => {
    clock = new Date(clock.getTime() + 86_400_000)
    return (await s.saveVersion(domain, id, verified)).version
  }

  it('removes every version of the domain except the named ones, also a newer-named one, and no other domain', async () => {
    const s = await make()
    const a = await saveAt(s, 'A')
    const b = await saveAt(s, 'B')
    const c = await saveAt(s, 'C')
    const other = await saveAt(s, 'O', 'example.org')
    const { removed, failed } = await s.removeExcept('example.com', [b])
    expect(removed).toEqual([a, c])
    expect(failed).toEqual([])
    expect(await s.versions('example.com')).toEqual([b])
    expect(await s.versions('example.org')).toEqual([other])
  })

  it('removing the current version clears its marker and keeps its expiry date until another becomes current', async () => {
    const s = await make()
    const a = await saveAt(s, 'A')
    await s.setCurrent('example.com', a)
    const b = await saveAt(s, 'B')
    await s.removeExcept('example.com', [b])
    expect(await s.currentMeta()).toBeUndefined()
    expect(await s.expirySubject()).toEqual({ domain: 'example.com', notAfter: verified.notAfter, pending: true })
    // a version of the removed name must not inherit the marker
    clock = new Date(clock.getTime() - 86_400_000)
    expect((await s.saveVersion('example.com', 'again', verified)).version).toBe(a)
    expect(await s.currentVersion('example.com')).toBeUndefined()
    await s.setCurrent('example.com', b)
    expect(await s.expirySubject()).toMatchObject({ pending: false })
  })

  it('follows no certificate when none is stored, also with a remembered expiry date', async () => {
    const dir = await tmpDir()
    const s = new CertStore(dir, makeCipher(), () => clock)
    const a = await saveAt(s, 'A')
    await s.setCurrent('example.com', a)
    const b = await saveAt(s, 'B')
    await s.removeExcept('example.com', [b])
    await rm(join(dir, 'certificates', `${b}.cert.enc`))
    expect(await s.expirySubject()).toBeUndefined()
  })

  it('a version that cannot be removed is reported and does not stop the others', async () => {
    const dir = await tmpDir()
    const s = new CertStore(dir, makeCipher(), () => clock)
    const a = await saveAt(s, 'A')
    const b = await saveAt(s, 'B')
    const c = await saveAt(s, 'C')
    // a folder where the key file of the oldest would be: removing it fails
    await mkdir(join(dir, 'old-private-keys', versionKeyName(a), 'x'), { recursive: true })
    const { removed, failed } = await s.removeExcept('example.com', [c])
    expect(removed).toEqual([b])
    expect(failed.map((f) => f.version)).toEqual([a])
    expect(await s.versions('example.com')).toEqual([a, c])
  })

  it("removes the key file of an earlier version's run", async () => {
    const dir = await tmpDir()
    const s = new CertStore(dir, makeCipher(), () => clock)
    await mkdir(join(dir, 'old-private-keys'), { recursive: true })
    for (const n of ['run1.runkey.enc', 'run1x.runkey.enc', 'run2.runkey.enc']) await writeFile(join(dir, 'old-private-keys', n), 'sealed')
    await s.removeRunKey('run1')
    expect(await readdir(join(dir, 'old-private-keys'))).toEqual(['run2.runkey.enc'])
    await s.removeRunKey('run1')
  })
})
