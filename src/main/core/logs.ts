import { randomBytes } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { appendFile, mkdir, readdir, readFile, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { createMemoryDataCipher, isGateError, type DataCipher } from './data-cipher'
import type { Redactor } from './redactor'

export type LogLevel = 'info' | 'warn' | 'error'

export interface LogLine {
  ts: string
  step: string
  level: LogLevel
  message: string
  fields?: Record<string, unknown>
}

export interface OperationSummary {
  id: string
  tool: string
  startedAt: string
  finishedAt?: string
  outcome?: string
}

export interface Page<T> {
  items: T[]
  /** Pass back to get the next page; absent when there is none. */
  next?: number
}

export const MAX_PAGE_SIZE = 200
const OPERATION_ID = /^(\d{4}-\d{2})-[0-9a-f]{12}$/
const MONTH = /^\d{4}-\d{2}$/

/** Authenticated data of a line of an operation file: the operation id and the line's position (design 4.2). */
export const opLineAad = (operationId: string, position: number): string => `H6LOG1 op ${operationId} ${position}`
/** Authenticated data of a line of a month index. No position: several operations append to it. */
export const indexLineAad = (month: string): string => `H6LOG1 index ${month}`

const UNREADABLE = 'Log data cannot be read (damaged or altered). A reset erases all data and is the only way to start again.'

export class LogsError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'LogsError'
  }
}

function clampLimit(limit: number | undefined): number {
  const n = Number.isInteger(limit) && (limit as number) > 0 ? (limit as number) : 50
  return Math.min(n, MAX_PAGE_SIZE)
}

/** Redacts every string in a value, at any depth (object keys and array items included). */
export function redactDeep(value: unknown, redactor: Redactor): unknown {
  if (typeof value === 'string') return redactor.redact(value)
  if (Array.isArray(value)) return value.map((v) => redactDeep(v, redactor))
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(value)) out[redactor.redact(k)] = redactDeep(v, redactor)
    return out
  }
  return value
}

export class OperationLog {
  private lastWrite: Promise<void> = Promise.resolve()
  /** Position of the next line. It advances only after a line was sealed, so numbers always equal positions. */
  private position = 0

  constructor(
    public readonly id: string,
    private readonly file: string,
    private readonly indexFile: string,
    private readonly redactor: Redactor,
    private readonly now: () => Date,
    private readonly data: DataCipher,
    private readonly month: string
  ) {}

  /** Appends one redacted line. Resolves when the line is on disk. */
  log(step: string, level: LogLevel, message: string, fields?: Record<string, unknown>): Promise<void> {
    const line: LogLine = {
      ts: this.now().toISOString(),
      step: this.redactor.redact(step),
      level,
      message: this.redactor.redact(message)
    }
    // Every string value is redacted before serializing: JSON escaping would change a secret that
    // contains quotes or backslashes, and the exact value would no longer match in the finished line.
    if (fields) line.fields = redactDeep(fields, this.redactor) as Record<string, unknown>
    // sealed inside the logging call, in call order, so the gate sees the caller (a run inside its hold)
    let text: string
    try {
      text = this.data.sealLine(opLineAad(this.id, this.position), JSON.stringify(line)) + '\n'
    } catch (e) {
      return Promise.reject(e)
    }
    this.position++
    const end = this.data.begin()
    this.lastWrite = this.lastWrite.then(() => appendFile(this.file, text, { mode: 0o600 })).finally(end)
    return this.lastWrite
  }

  async finish(outcome: string): Promise<void> {
    await this.lastWrite
    const entry = { type: 'end', id: this.id, finishedAt: this.now().toISOString(), outcome: this.redactor.redact(outcome) }
    const text = this.data.sealLine(indexLineAad(this.month), JSON.stringify(entry)) + '\n'
    await this.data.track(() => appendFile(this.indexFile, text, { mode: 0o600 }))
  }
}

export class LogsService {
  constructor(
    private readonly dir: string,
    private readonly redactor: Redactor,
    private readonly now: () => Date = () => new Date(),
    /** Seals every line with the data key. Production passes the shared object. */
    private readonly data: DataCipher = createMemoryDataCipher()
  ) {}

  async startOperation(tool: string): Promise<OperationLog> {
    this.data.check()
    const date = this.now()
    const month = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
    const id = `${month}-${randomBytes(6).toString('hex')}`
    const monthDir = join(this.dir, month)
    const indexFile = join(monthDir, 'index.jsonl')
    const entry = { type: 'start', id, tool, startedAt: date.toISOString() }
    const text = this.data.sealLine(indexLineAad(month), JSON.stringify(entry)) + '\n'
    await this.data.track(async () => {
      await mkdir(monthDir, { recursive: true, mode: 0o700 })
      await appendFile(indexFile, text, { mode: 0o600 })
    })
    return new OperationLog(id, join(monthDir, `${id}.jsonl`), indexFile, this.redactor, this.now, this.data, month)
  }

  /** Months that have at least one operation, newest first. */
  async listMonths(): Promise<string[]> {
    this.data.check()
    let names: string[]
    try {
      names = await readdir(this.dir)
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') return []
      throw new LogsError('log directory is not readable')
    }
    const months: string[] = []
    for (const name of names) {
      if (!MONTH.test(name)) continue
      try {
        if ((await stat(join(this.dir, name, 'index.jsonl'))).size > 0) months.push(name)
      } catch {
        // a month directory without an index has no operations
      }
    }
    return months.sort().reverse()
  }

  /** The text of one stored line: sealed lines are opened; a plain line is accepted only while plain data may exist. */
  private lineText(line: string, aad: string): string {
    if (this.data.isSealedLine(line)) {
      try {
        return this.data.openLine(aad, line)
      } catch (e) {
        if (isGateError(e)) throw e
        throw new LogsError(UNREADABLE)
      }
    }
    if (!this.data.plainAccepted()) throw new LogsError(UNREADABLE)
    return line
  }

  /** Operations of one month, newest first. The index holds one short line per operation. */
  async listOperations(opts: { month: string; cursor?: number; limit?: number }): Promise<Page<OperationSummary>> {
    if (!MONTH.test(opts.month)) throw new LogsError('invalid month')
    this.data.check()
    let raw: string
    try {
      raw = await readFile(join(this.dir, opts.month, 'index.jsonl'), 'utf8')
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') return { items: [] }
      throw new LogsError('log index is not readable')
    }
    const byId = new Map<string, OperationSummary>()
    for (const line of raw.split('\n')) {
      if (!line.trim()) continue
      let entry: { type?: string; id?: string; tool?: string; startedAt?: string; finishedAt?: string; outcome?: string }
      try {
        entry = JSON.parse(this.lineText(line, indexLineAad(opts.month)))
      } catch (e) {
        if (isGateError(e) || e instanceof LogsError) throw e
        continue
      }
      if (!entry.id) continue
      if (entry.type === 'start' && entry.tool && entry.startedAt) {
        byId.set(entry.id, { id: entry.id, tool: entry.tool, startedAt: entry.startedAt })
      } else if (entry.type === 'end') {
        const op = byId.get(entry.id)
        if (op) {
          op.finishedAt = entry.finishedAt
          op.outcome = entry.outcome
        }
      }
    }
    // newest start time first; ties keep the later-created operation first
    const all = [...byId.values()]
      .map((op, i) => ({ op, i }))
      .sort((a, b) => (a.op.startedAt < b.op.startedAt ? 1 : a.op.startedAt > b.op.startedAt ? -1 : b.i - a.i))
      .map((x) => x.op)
    const start = Math.max(0, opts.cursor ?? 0)
    const limit = clampLimit(opts.limit)
    const items = all.slice(start, start + limit)
    return start + limit < all.length ? { items, next: start + limit } : { items }
  }

  /** Lines of one operation, `offset` lines skipped, at most `limit` returned. */
  async read(operationId: string, opts: { offset?: number; limit?: number } = {}): Promise<Page<LogLine>> {
    const match = OPERATION_ID.exec(operationId)
    if (!match) throw new LogsError('invalid operation id')
    this.data.check()
    const file = join(this.dir, match[1] as string, `${operationId}.jsonl`)
    const offset = Math.max(0, opts.offset ?? 0)
    const limit = clampLimit(opts.limit)
    const items: LogLine[] = []
    let index = 0
    let more = false
    try {
      const rl = createInterface({ input: createReadStream(file, { encoding: 'utf8' }), crlfDelay: Infinity })
      for await (const line of rl) {
        if (!line.trim()) continue
        if (index >= offset + limit) {
          more = true
          rl.close()
          break
        }
        // skipped lines are counted, not opened; each line of the page is opened with its position
        if (index >= offset) items.push(JSON.parse(this.lineText(line, opLineAad(operationId, index))) as LogLine)
        index++
      }
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') return { items: [] }
      if (isGateError(e) || e instanceof LogsError) throw e
      throw new LogsError('log file is not readable')
    }
    return more ? { items, next: offset + limit } : { items }
  }
}
