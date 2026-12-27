import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { Redactor } from '../src/main/core/redactor'
import { MAX_SECRET_LENGTH, MIN_SECRET_LENGTH, SecretsError, SecretsService } from '../src/main/core/secrets'
import { createToolSecrets, MAX_STORED_NAME_LENGTH, RESERVED_OWNERS } from '../src/main/core/tool-secrets'
import { FakeCryptoBackend } from './helpers/fake-crypto'
import { tmpDir } from './helpers/tmp'

async function make() {
  const dir = await tmpDir()
  const path = join(dir, 'secrets.json')
  const redactor = new Redactor()
  const service = new SecretsService(path, new FakeCryptoBackend(), redactor)
  return { path, service, redactor, cert: createToolSecrets('cert', service), other: createToolSecrets('other', service) }
}

const code = async (p: Promise<unknown>) => ((await p.then(() => undefined, (e: unknown) => e)) as SecretsError | undefined)?.code

describe('per-tool secrets: names (tool-secrets A)', () => {
  it('stores a local name under the owner prefix and reads it back by the same local name', async () => {
    const { cert, service } = await make()
    await cert.write('namecheap.main.apiKey', 'value-123456', 'apiKey')
    expect(await service.has('cert.namecheap.main.apiKey')).toBe(true)
    expect(await cert.get('namecheap.main.apiKey')).toBe('value-123456')
    expect(await cert.has('namecheap.main.apiKey')).toBe(true)
  })

  it.each([
    ['empty name', ''],
    ['empty segment', 'a..b'],
    ['leading dot', '.a'],
    ['trailing dot', 'a.'],
    ['segment of 65 characters', `a.${'x'.repeat(65)}`],
    ['segment starting with a dash', 'a.-b'],
    ['space', 'a b'],
    ['slash', 'a/b'],
    ['non-ASCII letter', 'a.é'],
    ['wildcard', 'a.*']
  ])('refuses %s with BAD_NAME and stores nothing', async (_why, local) => {
    const { cert, service } = await make()
    expect(await code(cert.write(local, 'value-123456', 'apiKey'))).toBe('BAD_NAME')
    expect(await code(cert.get(local))).toBe('BAD_NAME')
    expect(await code(cert.has(local))).toBe('BAD_NAME')
    expect(await code(cert.clear(local, 'apiKey'))).toBe('BAD_NAME')
    expect(await code(cert.describe(local, 'apiKey'))).toBe('BAD_NAME')
    expect(await service.names()).toEqual([])
  })

  it('accepts a segment of exactly 64 characters and refuses a stored name longer than 160', async () => {
    const { cert, service } = await make()
    const seg = 'x'.repeat(64)
    await cert.write(seg, 'value-123456', 'apiKey')
    expect(await service.has(`cert.${seg}`)).toBe(true)
    // `cert.` is 5 characters: 5 + 64 + 1 + 64 + 1 + 26 = 161
    const long = `${seg}.${seg}.${'y'.repeat(26)}`
    expect(5 + long.length).toBe(MAX_STORED_NAME_LENGTH + 1)
    expect(await code(cert.write(long, 'value-123456', 'apiKey'))).toBe('BAD_NAME')
    const fits = `${seg}.${seg}.${'y'.repeat(25)}`
    expect(5 + fits.length).toBe(MAX_STORED_NAME_LENGTH)
    await cert.write(fits, 'value-123456', 'apiKey')
    expect(await cert.has(fits)).toBe(true)
  })

  it('a tool cannot express a name of another owner or of the host family', async () => {
    const { cert, other, service } = await make()
    await service.set('host.h1.password', 'host-secret-1')
    await other.write('k', 'other-value-1', 'apiKey')
    // the local name is always prefixed: "host.h1.password" becomes "cert.host.h1.password"
    expect(await cert.has('host.h1.password')).toBe(false)
    expect(await cert.has('other.k')).toBe(false)
    await cert.write('host.h1.password', 'cert-value-12', 'apiKey')
    expect(await service.get('host.h1.password')).toBe('host-secret-1')
    expect(await service.get('cert.host.h1.password')).toBe('cert-value-12')
    await cert.deleteByPrefix('host.')
    expect(await service.get('host.h1.password')).toBe('host-secret-1')
    expect(await other.get('k')).toBe('other-value-1')
  })

  it('deleteByPrefix needs a trailing dot and never removes a longer sibling', async () => {
    const { cert, service } = await make()
    await cert.write('namecheap.main.apiKey', 'value-main-1', 'apiKey')
    await cert.write('namecheap.main2.apiKey', 'value-main2-1', 'apiKey')
    expect(await code(cert.deleteByPrefix('namecheap.main'))).toBe('BAD_NAME')
    expect(await code(cert.deleteByPrefix(''))).toBe('BAD_NAME')
    expect(await code(cert.deleteByPrefix('.'))).toBe('BAD_NAME')
    expect(await service.names()).toHaveLength(2)
    await cert.deleteByPrefix('namecheap.main.')
    expect(await service.names()).toEqual(['cert.namecheap.main2.apiKey'])
  })

  it('reserves the ids host and core', () => {
    expect([...RESERVED_OWNERS].sort()).toEqual(['core', 'host'])
  })
})

describe('secret length rule at the service (tool-secrets A)', () => {
  it('accepts 6 and 4096 characters and refuses 5 and 4097 on the host path (set) and on the tool path (write)', async () => {
    const { cert, service } = await make()
    expect([MIN_SECRET_LENGTH, MAX_SECRET_LENGTH]).toEqual([6, 4096])
    for (const [length, expected] of [
      [5, 'TOO_SHORT'],
      [6, undefined],
      [4096, undefined],
      [4097, 'TOO_LONG']
    ] as const) {
      const value = 'v'.repeat(length)
      expect(await code(service.set('host.h1.password', value)), `set ${length}`).toBe(expected)
      expect(await code(cert.write('k', value, 'apiKey')), `write ${length}`).toBe(expected)
    }
    // the refused values were not stored: the last accepted value (4096) is still there
    expect((await service.get('host.h1.password')).length).toBe(4096)
    expect((await cert.get('k')).length).toBe(4096)
  })

  it('does not trim: six spaces are a valid secret', async () => {
    const { cert } = await make()
    await cert.write('k', '      ', 'apiKey')
    expect(await cert.get('k')).toBe('      ')
  })

  it('an unset credential: clear keeps "not set" without an error', async () => {
    const { cert } = await make()
    expect(await cert.clear('k', 'apiKey')).toEqual({ isSet: false })
  })
})

describe('last four characters', () => {
  it('are whole characters: a key ending with an emoji never starts in the middle of a surrogate pair', async () => {
    const { cert } = await make()
    const value = 'abcdefgh-key-' + String.fromCodePoint(0x1f600)
    expect(await cert.write('k', value, 'apiKey')).toEqual({ isSet: true, last4: 'key-' .slice(1) + String.fromCodePoint(0x1f600) })
    const r = await cert.describe('k', 'apiKey')
    expect(Array.from(r.last4 ?? '')).toHaveLength(4)
    expect(r.last4 ?? '').not.toMatch(/^[\udc00-\udfff]/)
  })
})

describe('write and clear answer the status only (tool-secrets A)', () => {
  it('the answer carries no value; the last four only for an API key of 12 or more characters', async () => {
    const { cert } = await make()
    const long = 'canary-ABCDEFGH-wxyz'
    const answer = await cert.write('k', long, 'apiKey')
    expect(answer).toEqual({ isSet: true, last4: 'wxyz' })
    expect(JSON.stringify(answer)).not.toContain('canary')
    expect(await cert.write('k', 'short-key1', 'apiKey')).toEqual({ isSet: true })
    expect(await cert.write('p', 'a-long-passphrase-value', 'passphrase')).toEqual({ isSet: true })
    expect(await cert.clear('k', 'apiKey')).toEqual({ isSet: false })
  })

  it('the stored file does not contain the value, a stored value is masked by the redactor, and no refusal quotes the value', async () => {
    const { cert, path, redactor } = await make()
    const canary = 'canary-value-0123456789'
    await cert.write('k', canary, 'apiKey')
    expect(await readFile(path, 'utf8')).not.toContain(canary)
    expect(redactor.redact(`failed with ${canary}`)).not.toContain(canary)
    const tooLong = `canary-${'z'.repeat(MAX_SECRET_LENGTH)}`
    const tooShort = 'c-ab'
    for (const value of [tooLong, tooShort]) {
      const e = (await cert.write('k2', value, 'apiKey').then(() => undefined, (x: unknown) => x)) as SecretsError
      expect(e).toBeInstanceOf(SecretsError)
      expect(e.message).not.toContain(value)
    }
  })
})

describe('two accounts of one tool at the service level (tool-secrets A)', () => {
  it('the second account is written, read and removed without touching the first', async () => {
    const { cert, service } = await make()
    await cert.write('namecheap.main.apiKey', 'first-account-1', 'apiKey')
    await cert.write('namecheap.second.apiKey', 'second-account-2', 'apiKey')
    expect(await cert.get('namecheap.main.apiKey')).toBe('first-account-1')
    expect(await cert.get('namecheap.second.apiKey')).toBe('second-account-2')
    await cert.clear('namecheap.second.apiKey', 'apiKey')
    expect(await cert.has('namecheap.second.apiKey')).toBe(false)
    expect(await cert.get('namecheap.main.apiKey')).toBe('first-account-1')
    await cert.write('namecheap.second.apiKey', 'second-again-3', 'apiKey')
    await cert.deleteByPrefix('namecheap.second.')
    expect(await service.names()).toEqual(['cert.namecheap.main.apiKey'])
  })
})

describe('values and names are taken as they are', () => {
  it('a value with non-ASCII, combining and no-break characters is stored without trimming or normalisation', async () => {
    const { cert } = await make()
    for (const value of ['ключ-密钥-🔑-key', 'e\u0301e\u0301e\u0301e\u0301', '\u00a0\u00a0\u00a0abc', 'tab\there-1234']) {
      await cert.write('k', value, 'apiKey')
      expect(await cert.get('k'), value).toBe(value)
    }
  })

  it('an owner that starts with another owner id does not share its names', async () => {
    const { cert, service } = await make()
    await cert.write('namecheap.main.apiKey', 'value-cert-1', 'apiKey')
    await createToolSecrets('cert-two', service).write('namecheap.main.apiKey', 'value-two-1', 'apiKey')
    await cert.deleteByPrefix('namecheap.main.')
    expect(await service.names()).toEqual(['cert-two.namecheap.main.apiKey'])
    expect(await cert.has('namecheap.main.apiKey')).toBe(false)
  })

  it('names like members of Object.prototype are ordinary names: not set until written, gone after clear', async () => {
    const { cert, service } = await make()
    for (const local of ['constructor', 'toString', 'hasOwnProperty']) {
      expect(await cert.has(local), local).toBe(false)
      await cert.write(local, 'value-123456', 'apiKey')
      expect(await cert.get(local)).toBe('value-123456')
      await cert.clear(local, 'apiKey')
      expect(await cert.has(local)).toBe(false)
    }
    expect(await service.names()).toEqual([])
  })
})
