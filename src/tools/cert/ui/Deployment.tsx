import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { damagedStoreNote, type HostView, type StatusEvent } from '../../../shared/api-types'
import { Badge } from '../../../shared/ui/Badge'
import { Banner } from '../../../shared/ui/Banner'
import { CodeBlock } from '../../../shared/ui/CodeBlock'
import { Dialog } from '../../../shared/ui/Dialog'
import { HostsPanel, type HostExtension } from '../../../shared/ui/HostsPanel'
import { Icon } from '../../../shared/ui/Icon'
import { call } from '../../../shared/ui/api'
import { deploymentState, warningsOf } from './deploy-state'
import { warningLabel } from './labels'
import type { HostTarget, ServiceConfig, ServiceKind } from './types'
import type { ConfigView } from './view'

const P = 'tool:cert:'

const DEFAULTS: Record<ServiceKind, Omit<ServiceConfig, 'kind'>> = {
  nginx: { precheck: 'nginx -t', reload: 'systemctl reload nginx', status: 'systemctl is-active nginx' },
  shadowsocks: { reload: 'systemctl restart shadowsocks-libev', status: 'systemctl is-active shadowsocks-libev' },
  trojan: { reload: 'systemctl restart trojan', status: 'systemctl is-active trojan' },
  v2ray: { reload: 'systemctl restart v2ray', status: 'systemctl is-active v2ray' }
}

const message = (e: unknown) => (e instanceof Error ? e.message : String(e))

/** The commands as they were shown when the popup opened: the confirmation is for exactly this text. */
interface Popup {
  host: HostView
  text: string
  digest: string
  confirmed: boolean
  error?: string
}

/** The deployment part of the host list and of the add and edit sub-page. */
function useDeployment(onStatus?: (s: StatusEvent) => void): HostExtension {
  const [view, setView] = useState<ConfigView | undefined>()
  const [loadError, setLoadError] = useState<string | undefined>()
  // the host of the sub-page (absent for a new one) and the values of its deployment group
  const [editing, setEditing] = useState<string | undefined>()
  const [target, setTarget] = useState<HostTarget | undefined>()
  const [popup, setPopup] = useState<Popup | undefined>()
  // the newest view, for the steps that follow a save before the page rendered again
  const latest = useRef<ConfigView | undefined>(undefined)
  const onStatusRef = useRef(onStatus)
  onStatusRef.current = onStatus

  const apply = useCallback((v: ConfigView) => {
    latest.current = v
    setView(v)
    setLoadError(undefined)
  }, [])
  const reload = useCallback(() => {
    call<ConfigView>(`${P}getConfig`).then(apply, (e: unknown) => {
      setLoadError(message(e))
      const note = damagedStoreNote(message(e))
      if (note) onStatusRef.current?.(note)
    })
  }, [apply])
  useEffect(reload, [reload])

  const openPopup = (host: HostView) => {
    const t = latest.current?.targets[host.id]
    if (t) setPopup({ host, text: t.text, digest: t.digest, confirmed: t.confirmed })
  }

  async function confirm() {
    if (!popup) return
    try {
      apply(await call<ConfigView>(`${P}confirmHostCommands`, { hostId: popup.host.id, digest: popup.digest }))
      setPopup(undefined)
    } catch (e) {
      setPopup((p) => (p ? { ...p, error: message(e) } : p))
    }
  }

  function cell(host: HostView): ReactNode {
    const state = deploymentState(view, host.id)
    if (state === 'not-deployed') return <Badge tone="neutral">Not deployed</Badge>
    if (state === 'needs-correction') return <Badge tone="warning">Needs correction</Badge>
    const confirmed = state === 'confirmed'
    const action = confirmed ? 'View commands' : 'Review commands'
    return (
      <div className="deploycell">
        {confirmed ? <Badge tone="success">Commands confirmed</Badge> : <Badge tone="warning">Needs confirmation</Badge>}
        <button type="button" className="btn text" aria-label={`${action} of ${host.name}`} onClick={() => openPopup(host)}>
          {action}
        </button>
      </div>
    )
  }

  const warnings = view && editing ? Object.fromEntries(warningsOf(view, editing)) : {}

  function notice(hostName: string): ReactNode {
    const entries = Object.entries(warnings)
    if (entries.length === 0) return null
    return (
      <Banner tone="warning" role="status">
        <div>
          Saved with values that need correction before a run:
          <ul>
            {entries.map(([k, text]) => (
              <li key={k}>{`${warningLabel(k, () => hostName)}: ${text}`}</li>
            ))}
          </ul>
        </div>
      </Banner>
    )
  }

  function field(label: string, value: string | undefined, key: string, onChange: (v: string) => void) {
    const warning = warnings[`targets.${editing}.${key}`]
    return (
      <div className={`fieldgroup${warning ? ' warned' : ''}${key === 'owner' || key === 'group' ? ' plain' : ''}`}>
        <label className="field">
          <span>{label}</span>
          <input type="text" value={value ?? ''} onChange={(e) => onChange(e.target.value)} />
        </label>
        {warning && (
          <span className="fwarn">
            <Icon name="warn" />
            {warning}
          </span>
        )}
      </div>
    )
  }

  function group(): ReactNode {
    const set = (patch: Partial<HostTarget>) => setTarget((t) => (t ? { ...t, ...patch } : t))
    const setService = (i: number, patch: Partial<ServiceConfig>) => set({ services: (target as HostTarget).services.map((s, j) => (j === i ? { ...s, ...patch } : s)) })
    return (
      <div className="card">
        <h2>Deployment</h2>
        <label className="check">
          <input type="checkbox" checked={!!target} onChange={(e) => setTarget(e.target.checked ? { certPath: '', services: [] } : undefined)} /> Deploy to this host
        </label>
        {target && (
          <div>
            <div className="formgrid">
              <div className="full">{field('Certificate path (receives the full chain)', target.certPath, 'certPath', (certPath) => set({ certPath }))}</div>
              {field('Owner (optional)', target.owner, 'owner', (owner) => set({ owner }))}
              {field('Group (optional)', target.group, 'group', (g) => set({ group: g }))}
            </div>
            {target.services.map((s, i) => (
              <div key={i} role="group" aria-label={`Service: ${s.kind}`} className="card service">
                <div className="row">
                  <h3>Service: {s.kind}</h3>
                  <span className="grow" />
                  <button type="button" onClick={() => set({ services: target.services.filter((_, j) => j !== i) })}>
                    Remove service
                  </button>
                </div>
                <div className="formgrid">
                  <div className="full">{field('Pre-check command (optional)', s.precheck, `services.${i}.precheck`, (precheck) => setService(i, { precheck }))}</div>
                  {field('Reload or restart command', s.reload, `services.${i}.reload`, (reload) => setService(i, { reload }))}
                  {field('Status command', s.status, `services.${i}.status`, (status) => setService(i, { status }))}
                </div>
              </div>
            ))}
            <div className="row">
              {(['nginx', 'shadowsocks', 'trojan', 'v2ray'] as ServiceKind[]).map((kind) => (
                <button key={kind} type="button" onClick={() => set({ services: [...target.services, { kind, ...DEFAULTS[kind] }] })}>
                  Add {kind}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    )
  }

  const dialogs = popup && (
    <Dialog label="Confirm commands" wide onDismiss={() => setPopup(undefined)}>
      <p>
        Host: <strong>{popup.host.name}</strong>
      </p>
      {popup.host.useSudo && <Banner tone="warning">These commands run as root (sudo).</Banner>}
      <p>The tool runs exactly the text shown here on the host. Confirm each host before its first deployment; any later change needs a new confirmation.</p>
      <div className="commands">
        <CodeBlock pre text={popup.text} what={`commands for ${popup.host.name}`} ariaLabel={`Commands for ${popup.host.name}`} />
      </div>
      {popup.error && <Banner tone="error" role="alert">{popup.error}</Banner>}
      <div className="row actions">
        {popup.confirmed && (
          <>
            <Badge tone="success">Confirmed.</Badge>
            <span className="grow" />
          </>
        )}
        <button type="button" onClick={() => setPopup(undefined)}>Close</button>
        {!popup.confirmed && (
          <button type="button" className="btn primary" onClick={() => void confirm()}>
            Confirm these commands
          </button>
        )}
      </div>
    </Dialog>
  )

  return {
    columnTitle: 'Deployment',
    state: view ? { kind: 'ready' } : loadError ? { kind: 'failed', message: loadError } : { kind: 'loading' },
    cell,
    open(host) {
      setEditing(host?.id)
      const stored = host && latest.current?.config.targets[host.id]
      setTarget(stored ? structuredClone(stored) : undefined)
    },
    notice,
    group,
    async save(hostId) {
      const v = await call<ConfigView>(`${P}setHostTarget`, { hostId, target: target ?? null })
      apply(v)
      setEditing(hostId)
      setTarget(v.config.targets[hostId] ? structuredClone(v.config.targets[hostId]) : undefined)
      return { warnings: warningsOf(v, hostId).length > 0 }
    },
    afterSave(host) {
      const v = latest.current
      if (v?.targets[host.id] && !v.targets[host.id]?.confirmed && warningsOf(v, host.id).length === 0) openPopup(host)
    },
    reload,
    dialogs
  }
}

/** The "Deployment targets" tab. */
export function TargetsTab({ onStatus }: { onStatus?: (s: StatusEvent) => void }) {
  const extension = useDeployment(onStatus)
  return <HostsPanel onStatus={onStatus} extension={extension} />
}
