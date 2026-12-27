import { useEffect, useRef, useState } from 'react'
import { Badge } from '../../../shared/ui/Badge'
import { Banner } from '../../../shared/ui/Banner'
import { Dialog } from '../../../shared/ui/Dialog'
import { Icon } from '../../../shared/ui/Icon'
import type { DeploymentState } from './deploy-state'

/** One deployment target, as it was read when the dialog opened. */
export interface DeployRow {
  id: string
  name: string
  address: string
  port: number
  /** The last result for the shown certificate; absent when the host was never deployed to. */
  result?: 'ok' | 'failed'
  state: DeploymentState
}

const NOT_READY: Partial<Record<DeploymentState, string>> = {
  'needs-correction': 'Needs correction: correct its settings in the Deployment targets tab first.',
  'needs-confirmation': 'Needs confirmation: confirm its commands in the Deployment targets tab first.'
}

/** Chooses the hosts of one deployment. `onDeploy` rejects when the deployment is refused; the reason is shown here. */
export function DeployDialog({
  certificateId,
  rows,
  onDeploy,
  onCancel
}: {
  certificateId: string
  rows: DeployRow[]
  onDeploy: (hostIds: string[]) => Promise<void>
  onCancel: () => void
}) {
  const ready = rows.filter((r) => r.state === 'confirmed').map((r) => r.id)
  const [selected, setSelected] = useState(() => new Set(ready))
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | undefined>()
  // set at once: a second press can arrive before the page rendered again
  const sending = useRef(false)
  const list = useRef<HTMLUListElement>(null)
  const count = ready.filter((id) => selected.has(id)).length
  const all = ready.length > 0 && count === ready.length

  // every control is disabled while waiting: focus stays on the dialog, so Tab and Escape do not reach the page
  useEffect(() => {
    if (pending) list.current?.closest<HTMLElement>('[role=dialog]')?.focus()
  }, [pending])

  const toggle = (id: string) => {
    const next = new Set(selected)
    if (!next.delete(id)) next.add(id)
    setSelected(next)
  }

  async function deploy() {
    if (sending.current) return
    sending.current = true
    setPending(true)
    setError(undefined)
    try {
      await onDeploy(ready.filter((id) => selected.has(id)))
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
      sending.current = false
      setPending(false)
    }
  }

  const cancel = () => {
    if (!sending.current) onCancel()
  }

  return (
    <Dialog label="Deploy certificate" onDismiss={cancel}>
      <p>
        Select the hosts to deploy certificate id <strong>{certificateId}</strong> to.
      </p>
      {error && (
        <Banner tone="error" role="alert">
          {error}
        </Banner>
      )}
      <ul ref={list} className="hostpick" aria-label="Hosts to deploy to">
        {rows.map((r) => {
          const input = `deploy-host-${r.id}`
          const warning = NOT_READY[r.state]
          return (
            <li key={r.id}>
              <div className="pickline">
                <span className="pickname">
                  <input
                    id={input}
                    type="checkbox"
                    checked={selected.has(r.id)}
                    disabled={pending || warning !== undefined}
                    aria-describedby={warning ? `${input}-warning` : undefined}
                    onChange={() => toggle(r.id)}
                  />
                  <label htmlFor={input}>{r.name}</label>
                </span>
                <span className="mono muted">{`${r.address}:${r.port}`}</span>
                <span className="pickresult">
                  {r.result === 'ok' ? <Badge tone="success">verified</Badge> : r.result === 'failed' ? <Badge tone="error">failed</Badge> : <Badge tone="neutral">not deployed</Badge>}
                </span>
              </div>
              {warning && (
                <div className="pickwarning">
                  <span id={`${input}-warning`} className="fwarn">
                    <Icon name="warn" />
                    {warning}
                  </span>
                </div>
              )}
            </li>
          )
        })}
      </ul>
      <div className="row picktools">
        <button type="button" disabled={pending || ready.length === 0} onClick={() => setSelected(new Set(all ? [] : ready))}>
          {all ? 'Deselect all' : 'Select all'}
        </button>
        {count > 0 ? (
          <span className="muted">{`${count} of ${rows.length} hosts selected`}</span>
        ) : (
          <span className="ferr">
            <Icon name="err" />
            {ready.length === 0 ? 'No host is ready to deploy to.' : 'Select at least one host.'}
          </span>
        )}
      </div>
      <div className="row actions">
        <button type="button" disabled={pending} onClick={cancel}>
          Cancel
        </button>
        <button type="button" className="btn primary" disabled={pending || count === 0} aria-busy={pending || undefined} onClick={() => void deploy()}>
          Deploy
        </button>
      </div>
    </Dialog>
  )
}
