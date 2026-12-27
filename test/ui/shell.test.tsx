// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { App } from '../../src/renderer/App'
import { toolPages } from '../../src/renderer/tools'
import { installHangar } from '../helpers/fake-hangar'

afterEach(cleanup)

describe('shell', () => {
  it('shows "No tools" and opens Settings when no tool is registered', async () => {
    installHangar([], { 'core:hosts:list': () => [] })
    render(<App />)
    expect(await screen.findByText('No tools')).toBeTruthy()
    expect(await screen.findByRole('heading', { name: 'Settings' })).toBeTruthy()
    expect(screen.getByRole('status').textContent).toBe('Ready')
  })

  it('lists the cert tool and shows its page', async () => {
    installHangar([{ id: 'cert', title: 'Certificates', status: 'ok' }], { 'tool:cert:getRun': () => null })
    render(<App />)
    expect(await screen.findByRole('button', { name: 'Certificates' })).toBeTruthy()
    expect(await screen.findByRole('tablist', { name: 'Certificate views' })).toBeTruthy()
  })

  it('a registered tool without a renderer page shows the placeholder', async () => {
    installHangar([{ id: 'nopage', title: 'No Page Tool', status: 'ok' }])
    render(<App />)
    expect(await screen.findByText('No page for this tool.')).toBeTruthy()
  })

  it('navigates between a tool, Settings and Logs', async () => {
    installHangar([{ id: 'cert', title: 'Certificates', status: 'ok' }], {
      'core:hosts:list': () => [],
      'core:logs:listMonths': () => [],
      'tool:cert:getRun': () => null
    })
    render(<App />)
    await screen.findByRole('tablist', { name: 'Certificate views' })
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
    expect((await screen.findByRole('tab', { name: 'Security' })).getAttribute('aria-selected')).toBe('true')
    expect(screen.queryByRole('tab', { name: 'Hosts' })).toBeNull()
    expect(screen.queryByRole('tablist', { name: 'Certificate views' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Logs' }))
    expect(await screen.findByText('No logs')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Certificates' }))
    expect(await screen.findByRole('tablist', { name: 'Certificate views' })).toBeTruthy()
  })

  it('a failed tool is marked in the sidebar, its page shows the error and the status bar reports it', async () => {
    installHangar([{ id: 'cert', title: 'Certificates', status: 'failed', error: 'boom' }])
    render(<App />)
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain('boom')
    expect(screen.getByRole('button', { name: /Certificates.*failed: boom/ })).toBeTruthy()
    expect(screen.getByRole('status').textContent).toContain('Tool "Certificates" failed to start: boom')
    expect(screen.queryByRole('tablist', { name: 'Certificate views' })).toBeNull()
  })

  it('the status bar shows only the latest core:status event', async () => {
    const h = installHangar([], { 'core:hosts:list': () => [] })
    render(<App />)
    await screen.findByText('No tools')
    act(() => h.emit('core:status', { level: 'warn', text: 'first' }))
    act(() => h.emit('core:status', { level: 'error', text: 'second' }))
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('second'))
    expect(screen.getByRole('status').className).toContain('error')
  })

  it('shows a visible error when the tool list cannot be loaded', async () => {
    installHangar([])
    ;(window as unknown as { hangar: { listTools: () => Promise<never> } }).hangar.listTools = async () => {
      throw new Error('no bridge')
    }
    render(<App />)
    expect(await screen.findByText(/Cannot load the tool list: no bridge/)).toBeTruthy()
  })
})

describe('shell with several tools', () => {
  afterEach(() => {
    for (const id of ['a', 'b']) delete toolPages[id]
  })

  it('lists every tool and shows the page of the one clicked (UI-TC-001, 004)', async () => {
    toolPages.a = () => Promise.resolve({ default: () => <div>PAGE-A</div> })
    toolPages.b = () => Promise.resolve({ default: () => <div>PAGE-B</div> })
    installHangar(['a', 'b', 'c'].map((id) => ({ id, title: `Tool ${id}`, status: 'ok' as const })))
    render(<App />)
    await screen.findByText('PAGE-A')
    for (const name of ['Tool a', 'Tool b', 'Tool c']) expect(screen.getByRole('button', { name })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Tool b' }))
    expect(await screen.findByText('PAGE-B')).toBeTruthy()
    expect(screen.queryByText('PAGE-A')).toBeNull()
  })

  it('a failed tool that is not selected is reported in the status bar; a later status replaces the text, the sidebar keeps the failure (UI-TC-121b, 122, 140)', async () => {
    const h = installHangar([
      { id: 'a', title: 'A tool', status: 'ok' },
      { id: 'f', title: 'F tool', status: 'failed', error: 'boom' }
    ])
    render(<App />)
    await waitFor(() => expect(screen.getByRole('status').textContent).toContain('boom'))
    expect(screen.queryByRole('alert')).toBeNull()
    act(() => h.emit('core:status', { level: 'info', text: 'Saved' }))
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Saved'))
    fireEvent.click(screen.getByRole('button', { name: /F tool.*failed: boom/ }))
    expect((await screen.findByRole('alert')).textContent).toContain('boom')
  })
})
