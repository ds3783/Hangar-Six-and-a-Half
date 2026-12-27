import { createDecipheriv, createHmac, hkdfSync } from 'node:crypto'
import { copyFile, mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { createMemoryDataCipher, DataCipher, GateError, HEADER, SealError } from '../../src/main/core/data-cipher'
import { HostsService } from '../../src/main/core/hosts'
import { JsonStore } from '../../src/main/core/json-store'
import { indexLineAad, LogsError, LogsService, opLineAad } from '../../src/main/core/logs'
import { Redactor } from '../../src/main/core/redactor'
import { normalizeDomain } from '../../src/tools/cert/domain'
import { tmpDir } from '../helpers/tmp'

const KEY = Buffer.alloc(32, 7)
const code = (p: Promise<unknown>) => p.then(() => 'ok', (e) => (e as { code?: string }).code ?? (e as Error).message)

/** Independent decryption with the formulas of design.md section 4 (not the app's code). */
function openByFormula(file: Buffer, role: string): string {
  expect(file.subarray(0, 5).toString('ascii')).toBe('H6ENC')
  expect(file[5]).toBe(1)
  const nonce = file.subarray(6, 18)
  const tag = file.subarray(file.length - 16)
  const d = createDecipheriv('aes-256-gcm', KEY, nonce)
  d.setAAD(Buffer.concat([file.subarray(0, 6), Buffer.from(role, 'utf8')]))
  d.setAuthTag(tag)
  return Buffer.concat([d.update(file.subarray(18, file.length - 16)), d.final()]).toString('utf8')
}

describe('sealed file format', () => {
  it('a hosts file is header, nonce, ciphertext, tag; it opens with the formula and the role (path in the data folder)', async () => {
    const root = await tmpDir()
    const data = createMemoryDataCipher({ root, key: KEY })
    const hosts = new HostsService(join(root, 'hosts.json'), { deleteByPrefix: async () => {} } as never, undefined, data)
    await hosts.create({ name: 'format-host.example.com', address: '192.0.2.10', user: 'u', auth: { type: 'password' } })
    const bytes = await readFile(join(root, 'hosts.json'))
    expect(bytes.subarray(0, 6).equals(HEADER)).toBe(true)
    expect(bytes.length).toBeGreaterThan(6 + 12 + 16)
    expect(JSON.parse(openByFormula(bytes, 'hosts.json')).hosts[0].name).toBe('format-host.example.com')
    expect(bytes.includes(Buffer.from('format-host'))).toBe(false)
  })

  it('every write uses a fresh nonce', async () => {
    const root = await tmpDir()
    const data = createMemoryDataCipher({ root, key: KEY })
    const a = data.seal('x.json', Buffer.from('same'))
    const b = data.seal('x.json', Buffer.from('same'))
    expect(a.subarray(6, 18).equals(b.subarray(6, 18))).toBe(false)
    expect(a.equals(b)).toBe(false)
  })

  it('a file opens only for its own role: another path, another header byte or another version fails', async () => {
    const data = createMemoryDataCipher({ root: '/data', key: KEY })
    const sealed = data.seal('hosts.json', Buffer.from('{}'))
    expect(data.open('hosts.json', sealed).toString()).toBe('{}')
    expect(() => data.open('secrets.json', sealed)).toThrow(SealError)
    const v2 = Buffer.from(sealed)
    v2[5] = 2
    expect(() => data.open('hosts.json', v2)).toThrowError(expect.objectContaining({ kind: 'UNKNOWN_FORMAT' }))
    const flipped = Buffer.from(sealed)
    flipped[flipped.length - 1] = (flipped[flipped.length - 1] as number) ^ 1
    expect(() => data.open('hosts.json', flipped)).toThrowError(expect.objectContaining({ kind: 'AUTH' }))
  })

  it('a log line is "1." and base64 of nonce, ciphertext, tag; it opens with the formula and fails at another position', async () => {
    const data = createMemoryDataCipher({ key: KEY })
    const line = data.sealLine(opLineAad('2026-12-0123456789ab', 2), '{"a":1}')
    expect(line.startsWith('1.')).toBe(true)
    const blob = Buffer.from(line.slice(2), 'base64')
    const d = createDecipheriv('aes-256-gcm', KEY, blob.subarray(0, 12))
    d.setAAD(Buffer.from('H6LOG1 op 2026-12-0123456789ab 2', 'utf8'))
    d.setAuthTag(blob.subarray(blob.length - 16))
    expect(Buffer.concat([d.update(blob.subarray(12, blob.length - 16)), d.final()]).toString()).toBe('{"a":1}')
    expect(() => data.openLine(opLineAad('2026-12-0123456789ab', 3), line)).toThrow(SealError)
    expect(indexLineAad('2026-12')).toBe('H6LOG1 index 2026-12')
  })

  it('the folder identifier is the first 16 bytes of HMAC-SHA-256 with the HKDF name key, as 32 hex characters', () => {
    const data = createMemoryDataCipher({ key: KEY })
    const nameKey = Buffer.from(hkdfSync('sha256', KEY, Buffer.alloc(0), 'hangar6/name-id/v1', 32))
    const expected = createHmac('sha256', nameKey).update('example.com', 'utf8').digest().subarray(0, 16).toString('hex')
    expect(data.nameId('example.com')).toBe(expected)
    expect(expected).toMatch(/^[0-9a-f]{32}$/)
    expect(data.nameId('other.example.com')).not.toBe(expected)
  })

  it('the production object refuses everything until a keyring is installed', () => {
    const data = new DataCipher('/data')
    expect(() => data.seal('x', Buffer.from('a'))).toThrowError(expect.objectContaining({ code: 'LOCKED' }))
    expect(() => data.openLine('a', '1.AAAA')).toThrow(GateError)
    expect(() => data.nameId('a')).toThrow(GateError)
    expect(() => data.check()).toThrow(GateError)
  })

  it('roles are paths relative to the data folder with "/" as separator', () => {
    const data = createMemoryDataCipher({ root: '/data/app' })
    expect(data.roleOf('/data/app/cert/runs/ab.json')).toBe('cert/runs/ab.json')
    expect(data.roleOf('/data/app/hosts.json')).toBe('hosts.json')
  })
})

describe('sealed JsonStore', () => {
  const make = async (data?: DataCipher) => {
    const root = await tmpDir()
    const cipher = data ?? createMemoryDataCipher({ root, key: KEY, plainAccepted: false })
    const store = new JsonStore<{ version: number; v?: string }>(join(root, 's.json'), 1, () => ({ version: 1 }), {}, undefined, { cipher, label: 'Test store' })
    return { root, cipher, store }
  }

  it('the temporary file of a write holds only sealed bytes', async () => {
    const root = await tmpDir()
    const cipher = createMemoryDataCipher({ root, key: KEY })
    const seen: Buffer[] = []
    const store = new JsonStore<{ version: number; v?: string }>(
      join(root, 's.json'),
      1,
      () => ({ version: 1 }),
      {
        beforeRename: async () => {
          for (const n of await readdir(root)) if (n.endsWith('.tmp')) seen.push(await readFile(join(root, n)))
        }
      },
      undefined,
      { cipher, label: 'Test store' }
    )
    await store.write({ version: 1, v: 'canary-in-temp-file' })
    expect(seen).toHaveLength(1)
    expect(seen[0]?.subarray(0, 5).toString()).toBe('H6ENC')
    expect(seen[0]?.includes(Buffer.from('canary'))).toBe(false)
    expect((await readdir(root)).filter((n) => n.endsWith('.tmp'))).toEqual([])
  })

  it('a tampered file sets the error state with the stored-data message, is never overwritten and never read as empty', async () => {
    const { root, store } = await make()
    await store.write({ version: 1, v: 'a' })
    const bytes = await readFile(join(root, 's.json'))
    bytes[30] = (bytes[30] as number) ^ 0xff
    await writeFile(join(root, 's.json'), bytes)
    const e = await store.read().catch((x) => x as Error)
    expect((e as Error).message).toBe('Test store data cannot be read (damaged or altered). A reset erases all data and is the only way to start again.')
    expect(store.errorState).toBeTruthy()
    expect(await code(store.write({ version: 1, v: 'b' }))).toBe('READ_ONLY')
    expect((await readFile(join(root, 's.json'))).equals(bytes)).toBe(true)
  })

  it('a file copied to another path fails there (role binding)', async () => {
    const { root, cipher, store } = await make()
    await store.write({ version: 1, v: 'a' })
    await copyFile(join(root, 's.json'), join(root, 'other.json'))
    const other = new JsonStore<{ version: number }>(join(root, 'other.json'), 1, () => ({ version: 1 }), {}, undefined, { cipher, label: 'Other' })
    await expect(other.read()).rejects.toMatchObject({ code: 'CORRUPT' })
    expect(await store.read()).toMatchObject({ v: 'a' })
  })

  it('a file with a higher format version is an error state and is not overwritten', async () => {
    const { root, store } = await make()
    await store.write({ version: 1, v: 'a' })
    const bytes = await readFile(join(root, 's.json'))
    bytes[5] = 2
    await writeFile(join(root, 's.json'), bytes)
    await expect(store.read()).rejects.toMatchObject({ code: 'UNKNOWN_VERSION' })
    expect(await code(store.write({ version: 1 }))).toBe('READ_ONLY')
    expect((await readFile(join(root, 's.json'))).equals(bytes)).toBe(true)
  })

  it('a plain file is read while plain files are accepted (the next write seals it) and is an error afterwards', async () => {
    const root = await tmpDir()
    await writeFile(join(root, 's.json'), JSON.stringify({ version: 1, v: 'old' }))
    const accepting = createMemoryDataCipher({ root, key: KEY, plainAccepted: true })
    const a = new JsonStore<{ version: number; v?: string }>(join(root, 's.json'), 1, () => ({ version: 1 }), {}, undefined, { cipher: accepting, label: 'S' })
    expect(await a.read()).toMatchObject({ v: 'old' })
    await a.write({ version: 1, v: 'new' })
    expect((await readFile(join(root, 's.json'))).subarray(0, 5).toString()).toBe('H6ENC')

    await writeFile(join(root, 's.json'), JSON.stringify({ version: 1, v: 'planted' }))
    const sealedOnly = createMemoryDataCipher({ root, key: KEY, plainAccepted: false })
    const b = new JsonStore<{ version: number; v?: string }>(join(root, 's.json'), 1, () => ({ version: 1 }), {}, undefined, { cipher: sealedOnly, label: 'S' })
    await expect(b.read()).rejects.toMatchObject({ code: 'CORRUPT' })
    expect(await code(b.write({ version: 1, v: 'x' }))).toBe('READ_ONLY')
    expect(JSON.parse(await readFile(join(root, 's.json'), 'utf8')).v).toBe('planted')
  })

  it('locked: a write creates nothing and a read of an existing file is refused without touching the error state', async () => {
    const root = await tmpDir()
    const open = createMemoryDataCipher({ root, key: KEY })
    const writer = new JsonStore<{ version: number }>(join(root, 's.json'), 1, () => ({ version: 1 }), {}, undefined, { cipher: open, label: 'S' })
    await writer.write({ version: 1 })
    const locked = new DataCipher(root)
    const store = new JsonStore<{ version: number }>(join(root, 's.json'), 1, () => ({ version: 1 }), {}, undefined, { cipher: locked, label: 'S' })
    expect(await code(store.read())).toBe('LOCKED')
    expect(store.errorState).toBeUndefined()
    const fresh = new JsonStore<{ version: number }>(join(root, 'new.json'), 1, () => ({ version: 1 }), {}, undefined, { cipher: locked, label: 'S' })
    expect(await code(fresh.write({ version: 1 }))).toBe('LOCKED')
    expect((await readdir(root)).sort()).toEqual(['s.json'])
  })
})

describe('sealed logs', () => {
  const make = async (key = KEY) => {
    const dir = await tmpDir()
    const data = createMemoryDataCipher({ root: dir, key, plainAccepted: false })
    let t = Date.UTC(2026, 11, 18, 10, 0, 0)
    const logs = new LogsService(dir, new Redactor(), () => new Date((t += 1000)), data)
    return { dir, data, logs }
  }
  const file = (dir: string, id: string) => join(dir, id.slice(0, 7), `${id}.jsonl`)
  const lines = async (path: string) => (await readFile(path, 'utf8')).split('\n').filter(Boolean)

  it('every line of an operation file and of the index is sealed; no message is readable', async () => {
    const { dir, logs } = await make()
    const op = await logs.startOperation('cert')
    await op.log('s', 'info', 'readable-message-canary')
    await op.finish('done')
    const all = [...(await lines(file(dir, op.id))), ...(await lines(join(dir, op.id.slice(0, 7), 'index.jsonl')))]
    expect(all).toHaveLength(3)
    for (const l of all) expect(l.startsWith('1.')).toBe(true)
    expect(all.join('')).not.toContain('canary')
    expect((await logs.read(op.id)).items.map((i) => i.message)).toEqual(['readable-message-canary'])
    expect((await logs.listOperations({ month: op.id.slice(0, 7) })).items[0]).toMatchObject({ id: op.id, outcome: 'done' })
  })

  it('paging is unchanged: a cursor walks the lines and the last page has no next', async () => {
    const { logs } = await make()
    const op = await logs.startOperation('cert')
    for (let i = 0; i < 7; i++) await op.log('s', 'info', `m${i}`)
    const first = await logs.read(op.id, { limit: 3 })
    expect(first.items.map((i) => i.message)).toEqual(['m0', 'm1', 'm2'])
    const second = await logs.read(op.id, { offset: first.next, limit: 3 })
    expect(second.items.map((i) => i.message)).toEqual(['m3', 'm4', 'm5'])
    const third = await logs.read(op.id, { offset: second.next, limit: 3 })
    expect(third.items.map((i) => i.message)).toEqual(['m6'])
    expect(third.next).toBeUndefined()
  })

  it('a changed, swapped, duplicated or removed middle line makes only that operation unreadable', async () => {
    const { dir, logs } = await make()
    const ops = []
    for (let k = 0; k < 2; k++) {
      const op = await logs.startOperation('cert')
      for (let i = 0; i < 4; i++) await op.log('s', 'info', `op${k}-line${i}`)
      ops.push(op)
    }
    const path = file(dir, ops[0]!.id)
    const original = await lines(path)
    const variants: Record<string, string[]> = {
      changed: [original[0]!, original[1]!.slice(0, -4) + 'AAAA', original[2]!, original[3]!],
      swapped: [original[0]!, original[2]!, original[1]!, original[3]!],
      duplicated: [original[0]!, original[1]!, original[1]!, original[3]!],
      removed: [original[0]!, original[2]!, original[3]!]
    }
    for (const [name, v] of Object.entries(variants)) {
      await writeFile(path, v.join('\n') + '\n')
      const e = await logs.read(ops[0]!.id).catch((x) => x as Error)
      expect(e, name).toBeInstanceOf(LogsError)
      expect((e as Error).message).toContain('cannot be read (damaged or altered)')
      expect((await logs.read(ops[1]!.id)).items).toHaveLength(4)
    }
    // lines cut off the end are not detected (known limit)
    await writeFile(path, original.slice(0, 2).join('\n') + '\n')
    expect((await logs.read(ops[0]!.id)).items.map((i) => i.message)).toEqual(['op0-line0', 'op0-line1'])
  })

  it('a changed month index line makes that month\'s listing an error; a line copied from another month fails', async () => {
    const { dir, logs } = await make()
    const op = await logs.startOperation('cert')
    const idx = join(dir, op.id.slice(0, 7), 'index.jsonl')
    const sealed = (await lines(idx))[0]!
    await writeFile(idx, sealed.slice(0, -4) + 'AAAA\n')
    await expect(logs.listOperations({ month: op.id.slice(0, 7) })).rejects.toBeInstanceOf(LogsError)
    await mkdir(join(dir, '2026-11'), { recursive: true })
    await writeFile(join(dir, '2026-11', 'index.jsonl'), sealed + '\n')
    await expect(logs.listOperations({ month: '2026-11' })).rejects.toBeInstanceOf(LogsError)
  })

  it('a plain line is accepted while plain files are accepted and is an error afterwards', async () => {
    const dir = await tmpDir()
    const id = '2026-12-0123456789ab'
    await mkdir(join(dir, '2026-12'), { recursive: true })
    await writeFile(join(dir, '2026-12', `${id}.jsonl`), JSON.stringify({ ts: 't', step: 's', level: 'info', message: 'plain-old' }) + '\n')
    const accepting = new LogsService(dir, new Redactor(), undefined, createMemoryDataCipher({ key: KEY, plainAccepted: true }))
    expect((await accepting.read(id)).items[0]?.message).toBe('plain-old')
    const sealedOnly = new LogsService(dir, new Redactor(), undefined, createMemoryDataCipher({ key: KEY, plainAccepted: false }))
    await expect(sealedOnly.read(id)).rejects.toBeInstanceOf(LogsError)
  })

  it('the number of a line advances only after it was sealed: a refused line leaves no gap', async () => {
    const dir = await tmpDir()
    let locked = false
    const data = new DataCipher(dir, { key: () => (locked ? (() => { throw new GateError('LOCKED') })() : KEY), nameKey: () => KEY, plainAccepted: () => false })
    const logs = new LogsService(dir, new Redactor(), undefined, data)
    const op = await logs.startOperation('cert')
    await op.log('s', 'info', 'first')
    locked = true
    expect(await code(op.log('s', 'info', 'refused'))).toBe('LOCKED')
    locked = false
    await op.log('s', 'info', 'second')
    expect((await logs.read(op.id)).items.map((i) => i.message)).toEqual(['first', 'second'])
  })

  it('locked: starting, reading and listing are refused and nothing is written', async () => {
    const dir = await tmpDir()
    const logs = new LogsService(dir, new Redactor(), undefined, new DataCipher(dir))
    expect(await code(logs.startOperation('cert'))).toBe('LOCKED')
    expect(await code(logs.listMonths())).toBe('LOCKED')
    expect(await code(logs.read('2026-12-0123456789ab'))).toBe('LOCKED')
    expect(await readdir(dir)).toEqual([])
  })

  it('performance: the first page of a 10,000-line log opens within 500 ms; sealing and opening 10,000 lines within 5 s', async () => {
    const { dir, data, logs } = await make()
    const id = '2026-12-aaaaaaaaaaaa'
    await mkdir(join(dir, '2026-12'), { recursive: true })
    const started = performance.now()
    const text: string[] = []
    for (let i = 0; i < 10_000; i++) text.push(data.sealLine(opLineAad(id, i), JSON.stringify({ ts: 't', step: 's', level: 'info', message: `line ${i} `.padEnd(120, 'x') })))
    for (let i = 0; i < 10_000; i++) data.openLine(opLineAad(id, i), text[i]!)
    expect(performance.now() - started).toBeLessThan(5000)
    await writeFile(join(dir, '2026-12', `${id}.jsonl`), text.join('\n') + '\n')
    const t0 = performance.now()
    const page = await logs.read(id, { limit: 100 })
    expect(performance.now() - t0).toBeLessThan(500)
    expect(page.items).toHaveLength(100)
    expect(page.next).toBe(100)
  })
})

describe('domain normalization', () => {
  it('lower case, one trailing dot removed, wildcard kept, internationalized names converted', () => {
    expect(normalizeDomain('  Example.COM. ')).toBe('example.com')
    expect(normalizeDomain('*.Example.com')).toBe('*.example.com')
    expect(normalizeDomain('bücher.example')).toBe('xn--bcher-kva.example')
    expect(normalizeDomain('*.bücher.example.')).toBe('*.xn--bcher-kva.example')
    expect(normalizeDomain('example.com')).toBe(normalizeDomain('EXAMPLE.com.'))
  })
})
