import { useCallback, useEffect, useState } from 'react'
import type { StatusEvent } from '../shared/api-types'
import type { ToolInfo } from '../shared/ipc'
import { Icon } from '../shared/ui/Icon'
import appIcon from './assets/app-icon.png'
import { LogsView } from './LogsView'
import { SettingsView, type SettingsTab } from './SettingsView'
import { StatusBar } from './StatusBar'
import { ToolPage } from './ToolPage'

export type View = { view: 'tool'; toolId: string } | { view: 'settings'; tab: SettingsTab } | { view: 'logs' }

/**
 * The whole shell lives under this one component and keeps its state in React state only
 * (no module-level caches), so `password-protection` can replace the tree as a unit.
 */
export function App({ initialStatus }: { initialStatus?: StatusEvent } = {}) {
  const [tools, setTools] = useState<ToolInfo[] | undefined>()
  const [view, setView] = useState<View | undefined>()
  const [status, setStatus] = useState<StatusEvent | undefined>(initialStatus)
  const [loadError, setLoadError] = useState<string | undefined>()

  const loadTools = useCallback(async () => {
    try {
      const list = await window.hangar.listTools()
      setTools(list)
      setView((current) => current ?? (list[0] ? { view: 'tool', toolId: list[0].id } : { view: 'settings', tab: 'security' }))
      const failed = list.filter((t) => t.status === 'failed')
      if (failed.length > 0) {
        const t = failed[0] as ToolInfo
        setStatus((s) => s ?? { level: 'error', text: `Tool "${t.title}" failed to start: ${t.error ?? 'unknown error'}` })
      }
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : String(e))
    }
  }, [])

  useEffect(() => {
    void loadTools()
    return window.hangar.on('core:status', (payload) => setStatus(payload as StatusEvent))
  }, [loadTools])

  if (loadError) return <main className="h6 fatal">Cannot load the tool list: {loadError}</main>
  if (!tools || !view) return <main className="h6 fatal">Loading…</main>

  const selectedTool = view.view === 'tool' ? tools.find((t) => t.id === view.toolId) : undefined

  return (
    <div className="shell h6">
      <div className="body">
        <nav className="sidebar" aria-label="Tools">
          <div className="brand">
            <img alt="" src={appIcon} />
            Hangar 6½
          </div>
          <ul className="nav">
            {tools.length === 0 && <li className="empty">No tools</li>}
            {tools.map((t) => (
              <li key={t.id}>
                <button
                  type="button"
                  className={`side${view.view === 'tool' && view.toolId === t.id ? ' active' : ''}`}
                  onClick={() => setView({ view: 'tool', toolId: t.id })}
                >
                  {t.title}
                  {t.status === 'failed' && (
                    <span className="failed fail" title={t.error}>
                      <Icon name="err" />
                      {' '}
                      (failed: {t.error})
                    </span>
                  )}
                </button>
              </li>
            ))}
          </ul>
          <ul className="nav bottom">
            <li>
              <button
                type="button"
                className={`side${view.view === 'settings' ? ' active' : ''}`}
                onClick={() => setView({ view: 'settings', tab: 'security' })}
              >
                Settings
              </button>
            </li>
            <li>
              <button type="button" className="side" onClick={() => void window.hangar.invoke('core:auth:lock')}>
                Lock now
              </button>
            </li>
            <li>
              <button type="button" className={`side${view.view === 'logs' ? ' active' : ''}`} onClick={() => setView({ view: 'logs' })}>
                Logs
              </button>
            </li>
          </ul>
        </nav>
        <main className="content" tabIndex={-1}>
          {view.view === 'tool' && selectedTool && <ToolPage key={selectedTool.id} tool={selectedTool} onStatus={setStatus} />}
          {view.view === 'tool' && !selectedTool && <p>This tool is no longer available.</p>}
          {view.view === 'settings' && <SettingsView tab={view.tab} onTab={(tab) => setView({ view: 'settings', tab })} onStatus={setStatus} />}
          {view.view === 'logs' && <LogsView onStatus={setStatus} />}
        </main>
      </div>
      <StatusBar status={status} />
    </div>
  )
}
