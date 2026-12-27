// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { LogsView } from '../../src/renderer/LogsView'
import { LOG_PAGE_SIZE } from '../../src/shared/api-types'
import { fail, installHangar } from '../helpers/fake-hangar'

afterEach(cleanup)

const op = { id: 'op1', tool: 'cert', startedAt: '2026-01-02T03:04:05Z', outcome: 'success' }
const lines = (from: number, n: number) =>
  Array.from({ length: n }, (_, i) => ({ ts: 't', step: 's', level: 'info', message: `line-${from + i}` }))

describe('log viewer', () => {
  it('shows "No logs" when there are no months', async () => {
    installHangar([], { 'core:logs:listMonths': () => [] })
    render(<LogsView />)
    expect(await screen.findByText('No logs')).toBeTruthy()
  })

  it('reports an unreadable log store instead of an empty view', async () => {
    installHangar([], { 'core:logs:listMonths': () => fail('IO', 'permission denied') })
    render(<LogsView />)
    expect(await screen.findByText(/Cannot read the logs: permission denied/)).toBeTruthy()
    expect(screen.queryByText('No logs')).toBeNull()
  })

  it('page two requests the next offset and never re-requests page one', async () => {
    const h = installHangar([], {
      'core:logs:listMonths': () => ['2026-01'],
      'core:logs:listOperations': () => ({ items: [op] }),
      'core:logs:read': (p) => {
        const { offset } = p as { offset: number }
        return offset === 0 ? { items: lines(0, LOG_PAGE_SIZE), next: LOG_PAGE_SIZE } : { items: lines(LOG_PAGE_SIZE, 5) }
      }
    })
    render(<LogsView />)
    fireEvent.click(await screen.findByRole('button', { name: /cert · success/ }))
    await screen.findByText(/line-0$/)
    expect(h.calls.filter((c) => c.channel === 'core:logs:read').map((c) => (c.payload as { offset: number }).offset)).toEqual([0])
    fireEvent.click(screen.getByRole('button', { name: 'More lines' }))
    await screen.findByText(new RegExp(`line-${LOG_PAGE_SIZE + 4}$`))
    expect(h.calls.filter((c) => c.channel === 'core:logs:read').map((c) => (c.payload as { offset: number }).offset)).toEqual([0, LOG_PAGE_SIZE])
    expect(screen.getByText(/line-0$/)).toBeTruthy() // page one is still shown
    expect(screen.queryByRole('button', { name: 'More lines' })).toBeNull() // short page = last page
  })

  it('a short first page is the last page: no further request is offered', async () => {
    const h = installHangar([], {
      'core:logs:listMonths': () => ['2026-01'],
      'core:logs:listOperations': () => ({ items: [op], next: 7 }),
      'core:logs:read': () => ({ items: lines(0, 3), next: 3 })
    })
    render(<LogsView />)
    fireEvent.click(await screen.findByRole('button', { name: /cert · success/ }))
    await screen.findByText(/line-2$/)
    expect(screen.queryByRole('button', { name: 'More lines' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'More operations' })).toBeNull()
    expect(h.count('core:logs:read')).toBe(1)
  })

  it('scrolling to the bottom loads the next page once', async () => {
    const h = installHangar([], {
      'core:logs:listMonths': () => ['2026-01'],
      'core:logs:listOperations': () => ({ items: [op] }),
      'core:logs:read': (p) => ((p as { offset: number }).offset === 0 ? { items: lines(0, LOG_PAGE_SIZE), next: LOG_PAGE_SIZE } : { items: lines(LOG_PAGE_SIZE, 1) })
    })
    render(<LogsView />)
    fireEvent.click(await screen.findByRole('button', { name: /cert · success/ }))
    await screen.findByText(/line-0$/)
    const pane = screen.getByLabelText('Log lines')
    Object.defineProperty(pane, 'scrollHeight', { value: 1000, configurable: true })
    Object.defineProperty(pane, 'clientHeight', { value: 300, configurable: true })
    pane.scrollTop = 100
    fireEvent.scroll(pane)
    expect(h.count('core:logs:read')).toBe(1) // not near the bottom
    pane.scrollTop = 700
    fireEvent.scroll(pane)
    await waitFor(() => expect(h.count('core:logs:read')).toBe(2))
  })

  it('a read error is shown and keeps the lines already loaded', async () => {
    let n = 0
    installHangar([], {
      'core:logs:listMonths': () => ['2026-01'],
      'core:logs:listOperations': () => ({ items: [op] }),
      'core:logs:read': () => {
        if (n++ === 0) return { items: lines(0, LOG_PAGE_SIZE), next: LOG_PAGE_SIZE }
        return fail('IO', 'file vanished')
      }
    })
    render(<LogsView />)
    fireEvent.click(await screen.findByRole('button', { name: /cert · success/ }))
    await screen.findByText(/line-0$/)
    fireEvent.click(screen.getByRole('button', { name: 'More lines' }))
    expect(await screen.findByText(/Cannot read the logs: file vanished/)).toBeTruthy()
    expect(screen.getByText(/line-0$/)).toBeTruthy()
  })

  it('operations beyond one page are loaded on request with the cursor', async () => {
    const h = installHangar([], {
      'core:logs:listMonths': () => ['2026-01'],
      'core:logs:listOperations': (p) => {
        const { cursor } = p as { cursor?: number }
        return cursor === undefined
          ? { items: Array.from({ length: LOG_PAGE_SIZE }, (_, i) => ({ ...op, id: `a${i}`, tool: `tool${i}` })), next: LOG_PAGE_SIZE }
          : { items: [{ ...op, id: 'last', tool: 'lasttool' }] }
      }
    })
    render(<LogsView />)
    fireEvent.click(await screen.findByRole('button', { name: 'More operations' }))
    expect(await screen.findByRole('button', { name: /lasttool/ })).toBeTruthy()
    expect(h.calls.filter((c) => c.channel === 'core:logs:listOperations').map((c) => (c.payload as { cursor?: number }).cursor)).toEqual([undefined, LOG_PAGE_SIZE])
  })
})

describe('empty month (D-UI-2)', () => {
  it('a listed month with zero operations shows "No logs"', async () => {
    installHangar([], { 'core:logs:listMonths': () => ['2026-01'], 'core:logs:listOperations': () => ({ items: [] }) })
    render(<LogsView />)
    expect(await screen.findByText('No logs')).toBeTruthy()
  })

  it('does not show "No logs" while operations are listed', async () => {
    installHangar([], { 'core:logs:listMonths': () => ['2026-01'], 'core:logs:listOperations': () => ({ items: [op] }) })
    render(<LogsView />)
    await screen.findByRole('button', { name: /cert · success/ })
    expect(screen.queryByText('No logs')).toBeNull()
  })
})

describe('months, the last full page and a failed operation list', () => {
  it('selecting another month lists the operations of that month only (UI-TC-100, 101)', async () => {
    installHangar([], {
      'core:logs:listMonths': () => ['2026-02', '2026-01'],
      'core:logs:listOperations': (p) => ({ items: [{ ...op, id: (p as { month: string }).month, tool: `tool-${(p as { month: string }).month}` }] })
    })
    render(<LogsView />)
    await screen.findByRole('button', { name: /tool-2026-02/ })
    fireEvent.change(screen.getByLabelText(/Month/), { target: { value: '2026-01' } })
    await screen.findByRole('button', { name: /tool-2026-01/ })
    expect(screen.queryByRole('button', { name: /tool-2026-02/ })).toBeNull()
  })

  it('a full page without a next cursor offers no further page (UI-TC-134)', async () => {
    const h = installHangar([], {
      'core:logs:listMonths': () => ['2026-01'],
      'core:logs:listOperations': () => ({ items: Array.from({ length: LOG_PAGE_SIZE }, (_, i) => ({ ...op, id: `a${i}`, tool: `tool${i}` })) })
    })
    render(<LogsView />)
    await screen.findByRole('button', { name: /tool99 / })
    expect(screen.queryByRole('button', { name: 'More operations' })).toBeNull()
    expect(h.count('core:logs:listOperations')).toBe(1)
  })

  it('a failed operation list is an error, not "No logs" (UI-TC-080b)', async () => {
    installHangar([], { 'core:logs:listMonths': () => ['2026-01'], 'core:logs:listOperations': () => fail('LOGS', 'log index is not readable') })
    render(<LogsView />)
    expect(await screen.findByText(/log index is not readable/)).toBeTruthy()
    expect(screen.queryByText('No logs')).toBeNull()
  })
})
