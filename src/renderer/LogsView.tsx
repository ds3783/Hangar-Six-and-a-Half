import { useCallback, useEffect, useRef, useState } from 'react'
import { LOG_PAGE_SIZE, damagedStoreNote, type LogPage, type StatusEvent } from '../shared/api-types'
import { Badge } from '../shared/ui/Badge'
import { Banner } from '../shared/ui/Banner'
import { Icon } from '../shared/ui/Icon'
import type { Tone } from '../shared/ui/Icon'
import { call } from '../shared/ui/api'

interface Operation {
  id: string
  tool: string
  startedAt: string
  finishedAt?: string
  outcome?: string
}

interface Line {
  ts: string
  step: string
  level: string
  message: string
}

function outcomeTone(outcome: string | undefined): Tone {
  if (!outcome) return 'neutral'
  if (/fail|error|abandon/i.test(outcome)) return 'error'
  if (/success|ok|done|finish/i.test(outcome)) return 'success'
  return 'neutral'
}

/** Fetches pages until the server marks the last one; a short page is also the last. */
function nextCursor<T>(page: LogPage<T>): number | undefined {
  return page.items.length < LOG_PAGE_SIZE ? undefined : page.next
}

export function LogsView({ onStatus }: { onStatus?: (s: StatusEvent) => void } = {}) {
  const [months, setMonths] = useState<string[] | undefined>()
  const [month, setMonth] = useState<string | undefined>()
  const [ops, setOps] = useState<Operation[]>([])
  const [opsNext, setOpsNext] = useState<number | undefined>()
  const [opsLoaded, setOpsLoaded] = useState(false)
  const [opId, setOpId] = useState<string | undefined>()
  const [lines, setLines] = useState<Line[]>([])
  const [linesNext, setLinesNext] = useState<number | undefined>()
  const [error, setError] = useState<string | undefined>()
  const linesBusy = useRef(false)

  const onStatusRef = useRef(onStatus)
  onStatusRef.current = onStatus
  const fail = (e: unknown) => {
    const text = e instanceof Error ? e.message : String(e)
    setError(text)
    const note = damagedStoreNote(text)
    if (note) onStatusRef.current?.(note)
  }

  useEffect(() => {
    call<string[]>('core:logs:listMonths')
      .then((m) => {
        setMonths(m)
        setMonth(m[0])
      })
      .catch(fail)
  }, [])

  const loadOps = useCallback(async (m: string, cursor?: number) => {
    try {
      const page = await call<LogPage<Operation>>('core:logs:listOperations', { month: m, cursor, limit: LOG_PAGE_SIZE })
      setOps((cur) => (cursor === undefined ? page.items : [...cur, ...page.items]))
      setOpsNext(nextCursor(page))
      setOpsLoaded(true)
      setError(undefined)
    } catch (e) {
      fail(e)
    }
  }, [])

  useEffect(() => {
    setOps([])
    setOpsLoaded(false)
    setOpsNext(undefined)
    setOpId(undefined)
    setLines([])
    if (month) void loadOps(month)
  }, [month, loadOps])

  const loadLines = useCallback(async (id: string, offset: number) => {
    if (linesBusy.current) return
    linesBusy.current = true
    try {
      const page = await call<LogPage<Line>>('core:logs:read', { operationId: id, offset, limit: LOG_PAGE_SIZE })
      setLines((cur) => (offset === 0 ? page.items : [...cur, ...page.items]))
      setLinesNext(nextCursor(page))
      setError(undefined)
    } catch (e) {
      fail(e)
    } finally {
      linesBusy.current = false
    }
  }, [])

  function select(id: string) {
    setOpId(id)
    setLines([])
    setLinesNext(undefined)
    void loadLines(id, 0)
  }

  if (error && !months) return <Banner tone="error" role="alert">Cannot read the logs: {error}</Banner>
  if (!months) return <p>Loading…</p>
  if (months.length === 0) return <p className="muted">No logs</p>

  return (
    <section className="logs">
      <h1>Logs</h1>
      <label>
        Month{' '}
        <select value={month} onChange={(e) => setMonth(e.target.value)}>
          {months.map((m) => (
            <option key={m} value={m}>{m}</option>
          ))}
        </select>
      </label>
      {error && <Banner tone="error" role="alert">Cannot read the logs: {error}</Banner>}
      <div className="logs-panes">
        <ul className="operations" aria-label="Operations">
          {opsLoaded && ops.length === 0 && <li className="muted">No logs</li>}
          {ops.map((o) => (
            <li key={o.id}>
              <button type="button" className={`op${o.id === opId ? ' active' : ''}`} onClick={() => select(o.id)}>
                <span>
                  {o.startedAt} · {o.tool} ·
                </span>{' '}
                <Badge tone={outcomeTone(o.outcome)} icon={o.outcome ? undefined : 'spin'}>{o.outcome ?? 'running'}</Badge>
              </button>
            </li>
          ))}
          {opsNext !== undefined && month && (
            <li>
              <button type="button" onClick={() => loadOps(month, opsNext)}>More operations</button>
            </li>
          )}
        </ul>
        <div
          className="lines"
          aria-label="Log lines"
          onScroll={(e) => {
            const el = e.currentTarget
            if (opId && linesNext !== undefined && el.scrollTop + el.clientHeight >= el.scrollHeight - 20) void loadLines(opId, linesNext)
          }}
        >
          {opId && lines.length === 0 && !error && <p>No lines.</p>}
          {lines.map((l, i) => (
            <div key={i} className={`line ${l.level}`}>
              <span className="lv">{l.level === 'error' ? <Icon name="err" /> : l.level === 'warn' ? <Icon name="warn" /> : null}</span>
              {l.ts} [{l.step}] {l.message}
            </div>
          ))}
          {opId && linesNext !== undefined && (
            <button type="button" onClick={() => loadLines(opId, linesNext)}>More lines</button>
          )}
        </div>
      </div>
    </section>
  )
}
