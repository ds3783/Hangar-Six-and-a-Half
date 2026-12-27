import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { Redactor } from '../src/main/core/redactor'
import { SecretsError, SecretsService } from '../src/main/core/secrets'
import { FakeCryptoBackend } from './helpers/fake-crypto'
import { tmpDir } from './helpers/tmp'

async function make(available = true) {
  const dir = await tmpDir()
  const path = join(dir, 'secrets.json')
  const redactor = new Redactor()
  const backend = new FakeCryptoBackend(available)
  return { path, redactor, backend, service: new SecretsService(path, backend, redactor) }
}

describe('SecretsService (fake crypto backend, no Electron)', () => {
  it('never writes the plain value to disk', async () => {
    const { service, path } = await make()
    await service.set('cert.apiKey', 'plain-value-1234567890')
    expect(await readFile(path, 'utf8')).not.toContain('plain-value-1234567890')
    expect(await service.get('cert.apiKey')).toBe('plain-value-1234567890')
  })

  it('describe returns last4 for an API key of at least 12 characters', async () => {
    const { service } = await make()
    await service.set('cert.apiKey', 'abcdefghijkl')
    expect(await service.describe('cert.apiKey', 'apiKey')).toEqual({ isSet: true, last4: 'ijkl' })
  })

  it('describe returns no last4 for an API key shorter than 12 characters', async () => {
    const { service } = await make()
    await service.set('cert.apiKey', 'abcdefghijk') // 11
    expect(await service.describe('cert.apiKey', 'apiKey')).toEqual({ isSet: true })
  })

  it('describe never returns last4 for passphrases and passwords, whatever the length', async () => {
    const { service } = await make()
    await service.set('host.h1.passphrase', 'a-very-long-passphrase-value')
    expect(await service.describe('host.h1.passphrase', 'passphrase')).toEqual({ isSet: true })
    expect(await service.describe('host.h1.password', 'password')).toEqual({ isSet: false })
  })

  it('refuses to save when encryption is unavailable and writes no file', async () => {
    const { service, path } = await make(false)
    await expect(service.set('cert.apiKey', 'abcdefghijkl')).rejects.toMatchObject({ code: 'ENCRYPTION_UNAVAILABLE' })
    await expect(readFile(path)).rejects.toMatchObject({ code: 'ENOENT' })
  })

  it('rejects secrets shorter than 6 characters', async () => {
    const { service } = await make()
    await expect(service.set('a.b', '12345')).rejects.toBeInstanceOf(SecretsError)
    await expect(service.set('a.b', '12345')).rejects.toMatchObject({ code: 'TOO_SHORT' })
    await expect(service.set('a.b', '123456')).resolves.toBeUndefined()
  })

  it('registers every stored value with the redactor, so logs mask it', async () => {
    const { service, redactor } = await make()
    await service.set('cert.apiKey', 'abcdefghijkl')
    expect(redactor.redact('key=abcdefghijkl')).not.toContain('abcdefghijkl')
  })

  it('applies the cipher layer in both directions and passes the secret name', async () => {
    const { service, path } = await make()
    const seen: string[] = []
    service.setCipher({
      encrypt: (name, data) => (seen.push(name), Buffer.from(data.map((b) => b ^ 1))),
      decrypt: (_n, data) => Buffer.from(data.map((b) => b ^ 1))
    })
    await service.set('x.y', 'secret-value-1')
    expect(seen).toEqual(['x.y'])
    expect(await service.get('x.y')).toBe('secret-value-1')
    expect(await readFile(path, 'utf8')).not.toContain('secret-value-1')
  })

  it('delete and deleteByPrefix remove entries', async () => {
    const { service } = await make()
    await service.set('host.h1.password', 'password-one')
    await service.set('host.h1.passphrase', 'passphrase-one')
    await service.set('host.h2.password', 'password-two')
    await service.deleteByPrefix('host.h1.')
    expect(await service.names()).toEqual(['host.h2.password'])
    await service.delete('host.h2.password')
    expect(await service.has('host.h2.password')).toBe(false)
  })

  it('rejects malformed names', async () => {
    const { service } = await make()
    await expect(service.set('../x', 'abcdefghijkl')).rejects.toMatchObject({ code: 'BAD_NAME' })
  })
})

describe('SecretsService concurrency, shape and reset', () => {
  it('two concurrent sets of different names both survive', async () => {
    const { service } = await make()
    await Promise.all([service.set('a.one', 'value-one-123'), service.set('a.two', 'value-two-456')])
    expect((await service.names()).sort()).toEqual(['a.one', 'a.two'])
    expect(await service.get('a.one')).toBe('value-one-123')
    expect(await service.get('a.two')).toBe('value-two-456')
  })

  it('many mixed concurrent set, delete and deleteByPrefix calls end in a consistent file', async () => {
    const { service } = await make()
    await service.set('host.h1.password', 'password-h1-aa')
    await Promise.all([
      ...Array.from({ length: 10 }, (_, i) => service.set(`t.k${i}`, `value-number-${i}`)),
      service.deleteByPrefix('host.h1.'),
      service.set('host.h2.password', 'password-h2-bb')
    ])
    expect((await service.names()).sort()).toEqual(['host.h2.password', ...Array.from({ length: 10 }, (_, i) => `t.k${i}`)].sort())
  })

  it('an entries value that is not a map of strings counts as corruption', async () => {
    const { service, path } = await make()
    await writeFile(path, JSON.stringify({ version: 2, entries: { a: 5 } }))
    await expect(service.names()).rejects.toMatchObject({ code: 'CORRUPT' })
    await expect(service.set('x.y', 'abcdefghijkl')).rejects.toBeTruthy()
    await writeFile(path, JSON.stringify({ version: 2, entries: [] }))
    await expect(service.names()).rejects.toMatchObject({ code: 'CORRUPT' })
  })

  it('clearAll deletes the file, also a corrupt one, and the store then reads empty', async () => {
    const { service, path } = await make()
    await writeFile(path, '{broken')
    await expect(service.names()).rejects.toBeTruthy()
    await service.clearAll()
    expect(await service.names()).toEqual([])
    await expect(readFile(path)).rejects.toMatchObject({ code: 'ENOENT' })
    await service.set('a.b', 'abcdefghijkl')
    expect(await service.get('a.b')).toBe('abcdefghijkl')
  })
})

describe('SecretsService cases carried over from the earlier QA runs', () => {
  it('one character and the empty string are too short, and no file is written (AS-TC-082)', async () => {
    const { service, path } = await make()
    for (const value of ['a', '']) await expect(service.set('a.b', value)).rejects.toMatchObject({ code: 'TOO_SHORT' })
    await expect(readFile(path)).rejects.toMatchObject({ code: 'ENOENT' })
  })

  it('a stored password is described by isSet only (AS-TC-100)', async () => {
    const { service } = await make()
    await service.set('host.h1.password', 'a-very-long-password-value')
    expect(await service.describe('host.h1.password', 'password')).toEqual({ isSet: true })
  })

  it('a replacement while encryption is unavailable is refused and the file stays byte-identical (AS-TC-016)', async () => {
    const { service, path, backend } = await make()
    await service.set('a.b', 'first-value-12345')
    const before = await readFile(path)
    backend.available = false
    await expect(service.set('a.b', 'second-value-12345')).rejects.toMatchObject({ code: 'ENCRYPTION_UNAVAILABLE' })
    expect((await readFile(path)).equals(before)).toBe(true)
  })

  it('a value stored by an earlier run is masked once a new instance has read it (AS-TC-135)', async () => {
    const first = await make()
    await first.service.set('a.b', 'stored-earlier-4417')
    const redactor = new Redactor()
    const second = new SecretsService(first.path, first.backend, redactor)
    await second.get('a.b')
    expect(redactor.redact('x stored-earlier-4417 y')).toBe('x [REDACTED] y')
  })
})
