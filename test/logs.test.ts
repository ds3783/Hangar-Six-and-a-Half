import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { LogsError, LogsService, MAX_PAGE_SIZE } from '../src/main/core/logs'
import { Redactor } from '../src/main/core/redactor'
import { readLogFileText } from './helpers/data'
import { tmpDir } from './helpers/tmp'

async function make() {
  const dir = await tmpDir()
  const redactor = new Redactor()
  let t = Date.UTC(2026, 11, 18, 10, 0, 0)
  const logs = new LogsService(dir, redactor, () => new Date((t += 1000)))
  return { dir, redactor, logs }
}

describe('LogsService', () => {
  it('writes redacted lines: secret value, PEM block and ApiKey URL are all removed on disk', async () => {
    const { dir, redactor, logs } = await make()
    redactor.register('registered-secret-1')
    const op = await logs.startOperation('cert')
    await op.log('reissue', 'info', 'url https://u:pw12345@example.com/x?ApiKey=abc123 secret registered-secret-1', {
      key: ['-----BEGIN ' + 'PRIVATE KEY-----', 'AAA', '-----END ' + 'PRIVATE KEY-----'].join('\n')
    })
    const month = op.id.slice(0, 7)
    const text = readLogFileText(join(dir, month, `${op.id}.jsonl`))
    for (const leaked of ['pw12345', 'abc123', 'registered-secret-1', 'AAA']) expect(text).not.toContain(leaked)
    expect(text).toContain('[REDACTED]')
    expect(JSON.parse(text.trim())).toMatchObject({ step: 'reissue', level: 'info' })
  })

  it('a secret saved but never read is still redacted once registered (register on save)', async () => {
    const { dir, redactor, logs } = await make()
    redactor.register('saved-never-read-9')
    const op = await logs.startOperation('cert')
    await op.log('x', 'warn', 'value saved-never-read-9 here')
    expect(readLogFileText(join(dir, op.id.slice(0, 7), `${op.id}.jsonl`))).not.toContain('saved-never-read-9')
  })

  it('lists operations of a month newest first with their outcome, and pages with a cursor', async () => {
    const { logs } = await make()
    const ids: string[] = []
    for (let i = 0; i < 5; i++) {
      const op = await logs.startOperation(`tool${i}`)
      ids.push(op.id)
      await op.finish(i % 2 ? 'failed' : 'ok')
    }
    const month = ids[0]!.slice(0, 7)
    const first = await logs.listOperations({ month, limit: 2 })
    expect(first.items.map((o) => o.tool)).toEqual(['tool4', 'tool3'])
    expect(first.items[0]).toMatchObject({ outcome: 'ok' })
    expect(first.next).toBe(2)
    const second = await logs.listOperations({ month, limit: 2, cursor: first.next })
    expect(second.items.map((o) => o.tool)).toEqual(['tool2', 'tool1'])
    const third = await logs.listOperations({ month, limit: 2, cursor: second.next })
    expect(third.items.map((o) => o.tool)).toEqual(['tool0'])
    expect(third.next).toBeUndefined()
  })

  it('reads lines in pages by offset and returns next only when more remain', async () => {
    const { logs } = await make()
    const op = await logs.startOperation('cert')
    for (let i = 0; i < 5; i++) await op.log(`s${i}`, 'info', `m${i}`)
    const p1 = await logs.read(op.id, { offset: 0, limit: 2 })
    expect(p1.items.map((l) => l.step)).toEqual(['s0', 's1'])
    expect(p1.next).toBe(2)
    const p2 = await logs.read(op.id, { offset: 2, limit: 2 })
    expect(p2.items.map((l) => l.step)).toEqual(['s2', 's3'])
    const p3 = await logs.read(op.id, { offset: 4, limit: 2 })
    expect(p3.items.map((l) => l.step)).toEqual(['s4'])
    expect(p3.next).toBeUndefined()
  })

  it('caps the page size at the hard maximum', async () => {
    const { logs } = await make()
    const op = await logs.startOperation('cert')
    for (let i = 0; i < MAX_PAGE_SIZE + 5; i++) await op.log('s', 'info', 'm')
    expect((await logs.read(op.id, { limit: 100000 })).items.length).toBe(MAX_PAGE_SIZE)
  })

  it('an empty month lists nothing; path-like ids and months are rejected', async () => {
    const { logs } = await make()
    expect(await logs.listOperations({ month: '2020-01' })).toEqual({ items: [] })
    await expect(logs.read('../../etc/passwd')).rejects.toBeInstanceOf(LogsError)
    await expect(logs.listOperations({ month: '../x' })).rejects.toBeInstanceOf(LogsError)
  })

  it('an unknown operation id reads as empty', async () => {
    const { logs } = await make()
    expect(await logs.read('2020-01-aaaaaaaaaaaa')).toEqual({ items: [] })
  })
})

describe('LogsService redaction of structured fields', () => {
  it('redacts a secret with quotes and backslashes anywhere in fields, in raw and JSON-escaped form', async () => {
    const { dir, redactor, logs } = await make()
    const secret = 'pa"ss\\w0rd\'x/\n9'
    redactor.register(secret)
    const op = await logs.startOperation('cert')
    await op.log('step', 'error', `failed with ${secret}`, {
      detail: secret,
      nested: { deeper: [secret, { again: `prefix ${secret} suffix` }] },
      [secret]: 'value under a secret key',
      count: 3
    })
    const text = readLogFileText(join(dir, op.id.slice(0, 7), `${op.id}.jsonl`))
    expect(text).not.toContain(secret)
    expect(text).not.toContain(JSON.stringify(secret).slice(1, -1))
    const line = JSON.parse(text.trim())
    expect(line.fields.nested.deeper[0]).toBe('[REDACTED]')
    expect(line.fields.count).toBe(3)
  })

  it('leaves non-secret structured values readable', async () => {
    const { logs } = await make()
    const op = await logs.startOperation('cert')
    await op.log('s', 'info', 'm', { host: 'web-1', ports: [22, 2222], ok: true, none: null })
    const page = await logs.read(op.id)
    expect(page.items[0]?.fields).toEqual({ host: 'web-1', ports: [22, 2222], ok: true, none: null })
  })
})

describe('LogsService months and outcome', () => {
  it('lists months newest first, and the outcome written to the index is redacted', async () => {
    const dir = await tmpDir()
    let now = new Date(2026, 9, 10, 9)
    const redactor = new Redactor()
    redactor.register('registered-secret-1')
    const logs = new LogsService(dir, redactor, () => now)
    await (await logs.startOperation('cert')).finish('ok')
    now = new Date(2026, 11, 10, 9)
    await (await logs.startOperation('cert')).finish('failed with registered-secret-1')
    expect(await logs.listMonths()).toEqual(['2026-12', '2026-10'])
    const index = readLogFileText(join(dir, '2026-12', 'index.jsonl'))
    expect(index).not.toContain('registered-secret-1')
    expect(index).toContain('[REDACTED]')
  })
})

describe('LogsService ordering', () => {
  it('lists operations newest start time first, not in reverse creation order', async () => {
    const dir = await tmpDir()
    let now = new Date(2026, 11, 10, 9)
    const logs = new LogsService(dir, new Redactor(), () => now)
    const ids: string[] = []
    for (const day of [10, 12, 11]) {
      now = new Date(2026, 11, day, 9)
      ids.push((await logs.startOperation('cert')).id)
    }
    const page = await logs.listOperations({ month: '2026-12', limit: 3 })
    expect(page.items.map((o) => o.id)).toEqual([ids[1], ids[2], ids[0]])
    const paged = await logs.listOperations({ month: '2026-12', limit: 2 })
    expect(paged.items.map((o) => o.id)).toEqual([ids[1], ids[2]])
    expect(paged.next).toBe(2)
  })
})

describe('LogsService paging past the end', () => {
  it('an offset after the last line and a cursor after the last operation give an empty last page, not an error', async () => {
    const { logs } = await make()
    const op = await logs.startOperation('cert')
    await op.log('s', 'info', 'only')
    const month = op.id.slice(0, 7)
    expect(await logs.read(op.id, { offset: 500, limit: 4 })).toEqual({ items: [] })
    // for example a cursor kept from a month that had more operations
    expect(await logs.listOperations({ month, cursor: 1000, limit: 100 })).toEqual({ items: [] })
  })

  it('lists only the months that have operations', async () => {
    const dir = await tmpDir()
    let now = new Date(2026, 9, 5, 9)
    const logs = new LogsService(dir, new Redactor(), () => now)
    await logs.startOperation('cert')
    now = new Date(2026, 11, 6, 9)
    await logs.startOperation('cert')
    expect((await logs.listMonths()).sort()).toEqual(['2026-10', '2026-12'])
  })
})
