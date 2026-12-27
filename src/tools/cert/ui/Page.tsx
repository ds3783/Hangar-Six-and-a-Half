import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError, call } from '../../../shared/ui/api'
import { damagedStoreNote, type HostView } from '../../../shared/api-types'
import { Badge } from '../../../shared/ui/Badge'
import { Banner } from '../../../shared/ui/Banner'
import { CopyButton } from '../../../shared/ui/CodeBlock'
import { SecretField } from '../../../shared/ui/SecretField'
import { Icon, STEP_ICON, type StepStatus } from '../../../shared/ui/Icon'
import type { ToolPageProps } from '../../../shared/ui/tool-page'
import { DeployDialog, type DeployRow } from './DeployDialog'
import { deploymentState } from './deploy-state'
import { TargetsTab } from './Deployment'
import { warningLabel } from './labels'
import type { CertConfig, CertificateView, RunView } from './types'
import type { ConfigView } from './view'

const P = 'tool:cert:'
/** The same bound the main process applies; a larger file is not even read. */
const CSR_MAX_BYTES = 64 * 1024

type Provider = 'namecheap' | 'cloudflare'

const STEP_LABELS: Record<string, string> = {
  csr: 'Take your CSR',
  reissue: 'Request reissue at Namecheap',
  cname: 'Write validation CNAME',
  poll: 'Wait for issuance',
  download: 'Download and verify certificate',
  cleanup: 'Remove validation CNAME'
}

const message = (e: unknown) => (e instanceof Error ? e.message : String(e))

export default function CertPage({ onStatus }: ToolPageProps = {}) {
  const [tab, setTab] = useState<'run' | 'config' | 'targets'>('run')
  return (
    <div>
      <div role="tablist" aria-label="Certificate views" className="tabs">
        <button role="tab" className="tab" aria-selected={tab === 'run'} onClick={() => setTab('run')}>
          Run
        </button>
        <button role="tab" className="tab" aria-selected={tab === 'config'} onClick={() => setTab('config')}>
          Configuration
        </button>
        <button role="tab" className="tab" aria-selected={tab === 'targets'} onClick={() => setTab('targets')}>
          Deployment targets
        </button>
      </div>
      {tab === 'run' && <RunPanel onStatus={onStatus} />}
      {/* one ConfigPanel element for both other tabs: it keeps the unsaved configuration while the targets are shown */}
      {tab !== 'run' && <ConfigPanel visible={tab === 'config'} onStatus={onStatus} />}
      {tab === 'targets' && <TargetsTab onStatus={onStatus} />}
    </div>
  )
}

// ---------------------------------------------------------------- run page

function RunPanel({ onStatus }: { onStatus?: ToolPageProps['onStatus'] }) {
  const [run, setRun] = useState<RunView | null | undefined>(undefined)
  const [error, setError] = useState<string | undefined>()
  const onStatusRef = useRef(onStatus)
  onStatusRef.current = onStatus
  // an error is shown in the page; a damaged store is also shown in the status bar
  const fail = useCallback((e: unknown) => {
    setError(message(e))
    const note = damagedStoreNote(message(e))
    if (note) onStatusRef.current?.(note)
  }, [])
  const [busy, setBusy] = useState(false)
  const [confirmAbandon, setConfirmAbandon] = useState(false)
  const [ids, setIds] = useState<{ current: string; pending?: string } | undefined>()
  const [hostNames, setHostNames] = useState<Record<string, string>>({})
  const abandonButton = useRef<HTMLButtonElement>(null)
  const refocusAbandon = useRef(false)

  // Escape and "Keep run" close the confirmation; focus then goes to the "Abandon run" button that appears again.
  useEffect(() => {
    if (!confirmAbandon && refocusAbandon.current) {
      refocusAbandon.current = false
      abandonButton.current?.focus()
    }
  }, [confirmAbandon])
  const keepRun = () => {
    refocusAbandon.current = true
    setConfirmAbandon(false)
  }

  const [certificate, setCertificate] = useState<CertificateView | null>(null)
  const [deployBusy, setDeployBusy] = useState(false)
  // counts the progress events: an answer that is older than an event received meanwhile is not applied
  const deployEvents = useRef(0)
  const loadCertificate = useCallback(() => call<CertificateView | null>(`${P}getCertificate`).then(setCertificate, fail), [fail])
  // the list is read again when a reissue finishes: that is when a newer certificate appears
  const runState = run?.state
  useEffect(() => void loadCertificate(), [loadCertificate, runState])
  useEffect(
    () =>
      window.hangar.on(`${P}deployProgress`, (p) => {
        deployEvents.current++
        setCertificate(p as CertificateView)
      }),
    []
  )
  /** Sends one deployment request and shows the answered view; throws when it is refused. */
  const send = async (action: 'deploy' | 'retryHost', extra: Record<string, unknown>) => {
    setError(undefined)
    setDeployBusy(true)
    const seen = deployEvents.current
    try {
      const v = await call<CertificateView>(`${P}${action}`, extra)
      if (deployEvents.current === seen) setCertificate(v)
    } catch (e) {
      // a refusal can mean that a newer certificate is stored: show what is there now
      void call<CertificateView | null>(`${P}getCertificate`).then(setCertificate, () => undefined)
      throw e
    } finally {
      setDeployBusy(false)
    }
  }
  const deploy = (action: 'deploy' | 'retryHost', extra: Record<string, unknown>) => send(action, extra).catch(fail)

  // what the open "Deploy certificate" dialog was opened with; it keeps it until it closes
  const [choosing, setChoosing] = useState<{ version: string; certificateId: string; rows: DeployRow[] } | undefined>()
  const [reading, setReading] = useState(false)
  const readingNow = useRef(false)
  const choose = async ({ version, certificateId, hosts: results }: CertificateView) => {
    if (readingNow.current) return
    readingNow.current = true
    setReading(true)
    setError(undefined)
    try {
      const [hosts, view] = await Promise.all([call<HostView[]>('core:hosts:list'), call<ConfigView>(`${P}getConfig`)])
      const rows = Object.keys(view.config.targets).flatMap((id): DeployRow[] => {
        const host = hosts.find((h) => h.id === id)
        return host ? [{ id, name: host.name, address: host.address, port: host.port, result: results[id]?.status, state: deploymentState(view, id) }] : []
      })
      // without a target there is nothing to choose: the main process says so
      if (rows.length === 0) await deploy('deploy', { version, hostIds: [] })
      else setChoosing({ version, certificateId, rows })
    } catch (e) {
      fail(e)
    } finally {
      readingNow.current = false
      setReading(false)
    }
  }
  const deployChosen = async (version: string, hostIds: string[]) => {
    try {
      await send('deploy', { version, hostIds })
    } catch (e) {
      // the dialog shows the refusal; a damaged store is also shown in the status bar
      const note = damagedStoreNote(message(e))
      if (note) onStatusRef.current?.(note)
      throw e
    }
    setChoosing(undefined)
  }

  useEffect(() => {
    // host names for the host cards; the id is shown when the list cannot be read or does not know the id
    call<HostView[]>('core:hosts:list').then(
      (list) => setHostNames(Object.fromEntries(list.map((h) => [h.id, h.name]))),
      () => undefined
    )
    call<ConfigView>(`${P}getConfig`).then(
      (v) => setIds({ current: v.config.currentCertificateId, pending: v.config.pendingCertificateId }),
      () => undefined
    )
    call<RunView | null>(`${P}getRun`).then(setRun, fail)
    return window.hangar.on(`${P}runProgress`, (p) => setRun(p as RunView))
  }, [])

  const [csr, setCsr] = useState('')
  const loadCsr = async (input: HTMLInputElement) => {
    const file = input.files?.[0]
    // cleared so that choosing the same file again is noticed
    input.value = ''
    if (!file) return
    setError(undefined)
    if (file.size > CSR_MAX_BYTES) return setError('The file is too large for a certificate signing request (at most 64 KB)')
    setCsr(await file.text())
  }
  const start = async () => {
    setError(undefined)
    setBusy(true)
    try {
      setRun(await call<RunView>(`${P}startRun`, { csrPem: csr }))
    } catch (e) {
      fail(e)
    } finally {
      // the input does not stay on the page: after a refusal it may hold a private key pasted by mistake
      setCsr('')
      setBusy(false)
    }
  }

  const act = useCallback(async (action: string, extra: Record<string, unknown> = {}) => {
    setError(undefined)
    setBusy(true)
    try {
      setRun(await call<RunView>(`${P}${action}`, extra))
    } catch (e) {
      fail(e)
    } finally {
      setBusy(false)
      setConfirmAbandon(false)
    }
  }, [fail])

  if (run === undefined) return <p>{error ?? 'Loading…'}</p>
  const finished = run === null || run.state === 'DONE' || run.state === 'ABANDONED'
  const id = run?.id
  // started by an earlier version, which generated the key: its request is never sent again
  const appKey = !!run && run.csr !== 'owner'

  return (
    <div>
      {error && <Banner tone="error" role="alert">{error}</Banner>}
      {finished && (
        <div className="card">
          {run && <p>Last run: {run.state === 'DONE' ? 'finished, certificate stored' : 'abandoned'}.</p>}
          {ids && (ids.pending || ids.current) && (
            <p>
              The reissue will be sent for certificate id <strong>{ids.pending ?? ids.current}</strong>
              {ids.pending ? ' (the pending id of an earlier run: Namecheap has already replaced the current one)' : ''}.
            </p>
          )}
          <label className="field wide">
            <span>Certificate signing request (CSR), PEM. You keep the private key; never paste it here.</span>
            <textarea className="mono" rows={8} spellCheck={false} value={csr} onChange={(e) => setCsr(e.target.value)} />
          </label>
          <label className="field">
            <span>Load CSR from a file</span>
            <input type="file" accept=".csr,.pem,.txt" onChange={(e) => void loadCsr(e.target)} />
          </label>
          <button className="btn primary" disabled={busy} aria-busy={busy || undefined} onClick={() => void start()}>
            Start reissue
          </button>
        </div>
      )}
      {certificate && <CertificateCard certificate={certificate} busy={deployBusy} reading={reading} choose={choose} deploy={deploy} names={hostNames} />}
      {choosing && (
        <DeployDialog certificateId={choosing.certificateId} rows={choosing.rows} onDeploy={(hostIds) => deployChosen(choosing.version, hostIds)} onCancel={() => setChoosing(undefined)} />
      )}
      {run && (
        <div>
          <div className="card">
            <p>
              Reissue for certificate id <strong>{run.oldCertificateId}</strong>
              {run.reissueSource === 'pending' ? ' (pending id of an earlier run)' : ''}.
            </p>
          </div>
          <div className="two">
            <div>
              <h2>Steps</h2>
              <ol aria-label="Steps" className="steps">
                {run.steps.map((s, i) => (
                  <li key={s.name} data-status={s.status} className={`step ${s.status}`}>
                    <span className="n">{i + 1}</span>
                    <Icon name={STEP_ICON[s.status as StepStatus] ?? 'dash'} className="s" />
                    {STEP_LABELS[s.name] ?? s.name}: <strong className="w">{s.status}</strong>
                  </li>
                ))}
              </ol>
            </div>
            <div>
          {run.failure && <Banner tone="error" role="alert">{run.failure.message}</Banner>}
          {run.waiting === 'key-unreadable' && (
            <Banner tone="error" role="alert">The stored key of this run cannot be read (probably after a password reset). The run cannot continue; abandon it and start a new one.</Banner>
          )}
          {run.dcv && (
            <p className="cname">
              Validation CNAME: <span className="inline-code"><code className="chip">{run.dcv.fullName}</code><CopyButton text={run.dcv.fullName} what="CNAME name" /></span> →{' '}
              <span className="inline-code"><code className="chip">{run.dcv.target}</code><CopyButton text={run.dcv.target} what="CNAME target" /></span>
              {run.dcv.createdByRun === false ? ' (existing record, reused)' : ''}
            </p>
          )}
          {run.certStatus && (
            <p>
              Namecheap status: {run.certStatus.status} ({run.certStatus.description})
            </p>
          )}
          {run.notices.map((n) => (
            <Banner key={n} tone="neutral" role="status">
              {n}
            </Banner>
          ))}
          {run.warnings.map((w) => (
            <Banner key={w} tone="warning">Warning: {w}</Banner>
          ))}
          {run.dcv?.cleanupError && (
            <Banner tone="error" role="alert">
              {/* one flex item: the message wraps at the full width and the button follows it */}
              <span>
                {run.dcv.cleanupError}{' '}
                <button disabled={busy} onClick={() => void act('retryCleanup', { id })}>
                  Retry cleanup
                </button>
              </span>
            </Banner>
          )}
            </div>
          </div>

          {!finished && id && (
            <div className="card actionbar">
              {run.executing && (
                <span className="row">
                  <Icon name="spin" />
                  Running…
                </span>
              )}
              {!run.executing && run.waiting === 'ambiguous' && (
                <>
                  <button className="btn primary" disabled={busy} onClick={() => void act('resumeRun', { id })}>
                    Check again
                  </button>
                  {!appKey && (
                    <button disabled={busy} onClick={() => void act('sendReissue', { id })}>
                      Send reissue
                    </button>
                  )}
                </>
              )}
              {!run.executing && (run.waiting === 'timeout' || run.waiting === 'unexpected-status') && (
                <>
                  <button className="btn primary" disabled={busy} onClick={() => void act('keepWaiting', { id })}>
                    Keep waiting
                  </button>
                  <button disabled={busy} onClick={() => void act('retriggerValidation', { id })}>
                    Re-trigger validation
                  </button>
                </>
              )}
              {!run.executing && !run.waiting && run.failure && !(appKey && run.state === 'CSR_GENERATED') && (
                <button className="btn primary" disabled={busy} onClick={() => void act('retryStep', { id })}>
                  Retry step
                </button>
              )}
              {!run.executing && !run.waiting && !run.failure && !(appKey && run.state === 'CSR_GENERATED') && (
                <button className="btn primary" disabled={busy} onClick={() => void act('resumeRun', { id })}>
                  Resume
                </button>
              )}
              <span className="grow" />
              {confirmAbandon ? (
                <div
                  className="dialog inline danger"
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      e.stopPropagation()
                      keepRun()
                    }
                  }}
                >
                  <p>Abandon this run? The validation record this run created is deleted.</p>
                  <div className="row actions">
                    <button autoFocus onClick={keepRun}>Keep run</button>
                    <button className="btn danger" disabled={busy} onClick={() => void act('abandonRun', { id })}>
                      Yes, abandon
                    </button>
                  </div>
                </div>
              ) : (
                <button ref={abandonButton} disabled={busy} onClick={() => setConfirmAbandon(true)}>
                  Abandon run
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

/** The newest stored certificate, the Deploy action and the result of each host. */
function CertificateCard({
  certificate,
  busy,
  reading,
  choose,
  deploy,
  names
}: {
  certificate: CertificateView
  busy: boolean
  /** The hosts are being read for the dialog: the button shows it and stays enabled, so it keeps the focus. */
  reading: boolean
  choose: (certificate: CertificateView) => Promise<void>
  deploy: (action: 'deploy' | 'retryHost', extra: Record<string, unknown>) => Promise<void>
  names: Record<string, string>
}) {
  const { version, hosts, executing } = certificate
  // the hosts whose steps are shown; kept by host id, so a progress event or a new result does not close them
  const [opened, setOpened] = useState<ReadonlySet<string>>(new Set<string>())
  const toggle = (hostId: string) =>
    setOpened((before) => {
      const next = new Set(before)
      if (!next.delete(hostId)) next.add(hostId)
      return next
    })
  // every configured target, and any other host that has a result
  const ids = [...new Set([...certificate.targets, ...Object.keys(hosts)])]
  return (
    <div className="card" aria-label="Stored certificate" role="region">
      <h2>Stored certificate</h2>
      <dl className="details">
        <dt>Domain names</dt>
        <dd>{certificate.names.join(', ')}</dd>
        <dt>Issued</dt>
        <dd>{certificate.notBefore.slice(0, 10)}</dd>
        <dt>Expires</dt>
        <dd>{certificate.notAfter.slice(0, 10)}</dd>
        <dt>Stored</dt>
        <dd>{certificate.issuedAt.slice(0, 10)}</dd>
        <dt>Certificate id</dt>
        <dd>
          <strong>{certificate.certificateId}</strong>
        </dd>
      </dl>
      <div className="row">
        <button className="btn primary" disabled={busy || executing} aria-busy={busy || reading || undefined} onClick={() => void choose(certificate)}>
          Deploy
        </button>
        {executing && (
          <span className="row">
            <Icon name="spin" />
            Deploying…
          </span>
        )}
      </div>
      {certificate.error && <Banner tone="error" role="alert">{certificate.error}</Banner>}
      {ids.length > 0 && (
        <>
          <h3>Hosts</h3>
          <ul aria-label="Hosts" className="plain">
            {ids.map((hostId) => {
              const r = hosts[hostId]
              const steps = r?.steps ?? []
              const expanded = opened.has(hostId)
              const summary = (
                <>
                  <span className="hostarrow">{steps.length > 0 && <Icon name="down" />}</span>
                  <span>
                    <strong className="hostname">{names[hostId] ?? hostId}</strong>:
                  </span>{' '}
                  {!r ? <Badge tone="neutral">not deployed</Badge> : r.status === 'ok' ? <Badge tone="success">verified</Badge> : <Badge tone="error">failed</Badge>}
                  {r?.tls === 'not checked' && (
                    <>
                      {' '}
                      <span>(TLS not checked)</span>
                    </>
                  )}
                </>
              )
              return (
                <li key={hostId} className="card hostcard">
                  <div className="hostline">
                    {steps.length > 0 ? (
                      <button type="button" className="hostsummary" aria-expanded={expanded} onClick={() => toggle(hostId)}>
                        {summary}
                      </button>
                    ) : (
                      <div className="hostsummary">{summary}</div>
                    )}
                    {r && !executing && (
                      <button type="button" disabled={busy} onClick={() => void deploy('retryHost', { version, hostId, force: r.status === 'ok' })}>
                        {r.status === 'ok' ? 'Force redeploy' : 'Retry host'}
                      </button>
                    )}
                  </div>
                  {r?.error && <p className="hosterror">{r.error}</p>}
                  {expanded && steps.length > 0 && (
                    <ul className="substeps mono">
                      {steps.map((s, i) => (
                        <li key={i}>
                          {s.name}: {s.status}
                          {s.detail ? ` (${s.detail})` : ''}
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              )
            })}
          </ul>
        </>
      )}
    </div>
  )
}

// ----------------------------------------------------------- configuration

function setPath<T>(obj: T, path: (string | number)[], value: unknown): T {
  const copy = structuredClone(obj) as Record<string | number, unknown>
  let cur = copy
  for (const key of path.slice(0, -1)) cur = cur[key] as Record<string | number, unknown>
  cur[path[path.length - 1] as string | number] = value
  return copy as T
}

/** What the owner did to one credential: the typed text (empty text after an edit means remove). Absent = untouched. */
type Touched = Record<string, string>

/** Mounted also while the "Deployment targets" tab is shown (then it renders nothing), so that the unsaved form stays. */
function ConfigPanel({ visible, onStatus }: { visible: boolean; onStatus?: ToolPageProps['onStatus'] }) {
  const [view, setView] = useState<ConfigView | undefined>()
  // host names for the warning entries
  const [hosts, setHosts] = useState<HostView[]>([])
  const [draft, setDraft] = useState<CertConfig | undefined>()
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | undefined>()
  const onStatusRef = useRef(onStatus)
  onStatusRef.current = onStatus
  const [saved, setSaved] = useState(false)
  const [stale, setStale] = useState(false)
  // Panel state of the Namecheap section, not part of the draft: whether a separate "Command user name" is used, and its
  // text. Both are set only when the configuration is read from the store (first load and "Reload configuration").
  const [differentUser, setDifferentUser] = useState(false)
  const [commandUser, setCommandUser] = useState('')
  // typed credential texts by "provider:accountId"; absent = untouched. Dropped by a reload.
  const [touched, setTouched] = useState<Touched>({})
  const [credErrors, setCredErrors] = useState<Record<string, string>>({})

  const load = useCallback(async () => {
    try {
      const v = await call<ConfigView>(`${P}getConfig`)
      setTouched({})
      setCredErrors({})
      setView(v)
      setDraft(v.config)
      const account = v.config.namecheapAccounts.find((a) => a.id === v.config.namecheapAccountId)
      setDifferentUser((account?.apiUser ?? '') !== (account?.userName ?? ''))
      setCommandUser(account?.userName ?? '')
      setHosts(await call<HostView[]>('core:hosts:list'))
    } catch (e) {
      setError(message(e))
      const note = damagedStoreNote(message(e))
      if (note) onStatusRef.current?.(note)
    }
  }, [])
  useEffect(() => void load(), [load])

  // A host save may have changed the warnings (the first one also creates the stored configuration). Only they and the
  // host names are read again: the form and the values it was loaded with stay.
  const wasHidden = useRef(!visible)
  useEffect(() => {
    if (!visible) {
      wasHidden.current = true
      return
    }
    if (!wasHidden.current) return
    wasHidden.current = false
    call<ConfigView>(`${P}getConfig`).then(
      (v) => setView((old) => (old ? { ...old, warnings: v.warnings, targets: v.targets } : old)),
      (e: unknown) => setError(message(e))
    )
    call<HostView[]>('core:hosts:list').then(setHosts, () => undefined)
  }, [visible])

  if (!visible) return null
  if (!draft || !view) return <p>{error ?? 'Loading…'}</p>
  // the one account of each provider the certificate uses: the page has no account selector in this version
  const ncId = draft.namecheapAccountId
  const cfId = draft.cloudflareAccountId
  const ncAt = (f: string): (string | number)[] => ['namecheapAccounts', draft.namecheapAccounts.findIndex((a) => a.id === ncId), f]
  const cfAt = (f: string): (string | number)[] => ['cloudflareAccounts', draft.cloudflareAccounts.findIndex((a) => a.id === cfId), f]
  const credKey = (provider: Provider) => `${provider}:${provider === 'namecheap' ? ncId : cfId}`
  const credentialField = (label: string, provider: Provider) => {
    const id = provider === 'namecheap' ? ncId : cfId
    const k = credKey(provider)
    return (
      <SecretField
        label={label}
        isSet={!!view.credentials[provider][id]?.isSet}
        touched={touched[k]}
        onEdit={(text) => setTouched((t) => ({ ...t, [k]: text }))}
        error={credErrors[k]}
      />
    )
  }

  /** A text field of the draft. `own` replaces the draft as the place of the value (the "Command user name" state). */
  const field = (label: string, path: (string | number)[], key: string, opts: { help?: string; own?: { value: string; set: (v: string) => void } } = {}) => {
    let v: unknown = draft
    for (const p of path) v = (v as Record<string | number, unknown> | undefined)?.[p]
    const helpId = opts.help ? `help-${key}` : undefined
    return (
      <div className={`fieldgroup${view.warnings[key] && !errors[key] ? ' warned' : ''}`}>
        <label className="field">
          <span>{label}</span>
          <input
            type="text"
            value={opts.own ? opts.own.value : ((v as string | undefined) ?? '')}
            onChange={(e) => (opts.own ? opts.own.set(e.target.value) : setDraft(setPath(draft, path, e.target.value)))}
            aria-invalid={errors[key] ? true : undefined}
            aria-describedby={helpId}
          />
        </label>
        {opts.help && (
          <span id={helpId} className="muted">
            {opts.help}
          </span>
        )}
        {errors[key] && (
          <span role="alert" className="ferr">
            <Icon name="err" />
            {errors[key]}
          </span>
        )}
        {!errors[key] && view.warnings[key] && (
          <span className="fwarn">
            <Icon name="warn" />
            {view.warnings[key]}
          </span>
        )}
      </div>
    )
  }

  async function save() {
    setError(undefined)
    setErrors({})
    setSaved(false)
    setStale(false)
    setCredErrors({})
    try {
      // the certificate id the form was loaded with: a different stored id means a run changed it meanwhile
      // the second user name is chosen here: without the checkbox both stored values are the username field
      const current = draft as CertConfig
      const config = {
        ...current,
        namecheapAccounts: current.namecheapAccounts.map((a) => (a.id === current.namecheapAccountId ? { ...a, userName: differentUser ? commandUser : a.apiUser } : a))
      }
      // credentials: an untouched one is not in the request at all; a touched one is a value, or a removal when its text is empty
      const credentials: Partial<Record<Provider, { accountId: string; action: 'set'; value: string } | { accountId: string; action: 'remove' }>> = {}
      for (const [provider, accountId] of [['namecheap', current.namecheapAccountId], ['cloudflare', current.cloudflareAccountId]] as [Provider, string][]) {
        const text = touched[`${provider}:${accountId}`]
        if (text !== undefined) credentials[provider] = text === '' ? { accountId, action: 'remove' } : { accountId, action: 'set', value: text }
      }
      const request: Record<string, unknown> = { config, loadedCertificateId: view?.config.currentCertificateId }
      if (Object.keys(credentials).length > 0) request.credentials = credentials
      const v = await call<ConfigView>(`${P}setConfig`, request)
      // a stored or removed credential shows the mask (or nothing) again; a failed one keeps its text and shows the reason
      const nextTouched = { ...touched }
      const nextErrors: Record<string, string> = {}
      for (const provider of ['namecheap', 'cloudflare'] as Provider[]) {
        const o = v.result?.credentials[provider]
        const k = `${provider}:${provider === 'namecheap' ? current.namecheapAccountId : current.cloudflareAccountId}`
        if (!o) continue
        if (o.outcome === 'failed') nextErrors[k] = o.message ?? 'The credential could not be stored.'
        else delete nextTouched[k]
      }
      setTouched(nextTouched)
      setCredErrors(nextErrors)
      setView(v)
      setDraft(v.config)
      setSaved(true)
    } catch (e) {
      if (e instanceof ApiError && e.fields) setErrors(e.fields)
      if (e instanceof ApiError && e.code === 'STALE_CONFIG') setStale(true)
      setError(message(e))
    }
  }

  // the command user name is not a field of its own while the checkbox is off: its warning is the one of the user name field
  const warningKeys = Object.keys(view.warnings).filter((k) => differentUser || k !== `namecheap.${ncId}.userName`)
  const warningOnTargets = warningKeys.some((k) => k.startsWith('targets.'))

  return (
    <div className="configform">
      {error && <Banner tone="error" role="alert">{error}</Banner>}
      {stale && (
        <button
          className="btn primary"
          onClick={() => {
            setError(undefined)
            setStale(false)
            void load()
          }}
        >
          Reload configuration
        </button>
      )}
      {saved && <Banner tone="success">Configuration saved. Hosts whose paths or commands changed need a new confirmation.</Banner>}
      {saved && warningKeys.length > 0 && (
        <Banner tone="warning" role="status">
          <div>
            Saved with values that need correction before a run:
            <ul>
              {warningKeys.map((k) => (
                <li key={k}>{`${warningLabel(k, (id) => hosts.find((h) => h.id === id)?.name ?? id)}: ${view.warnings[k]}`}</li>
              ))}
            </ul>
            {warningOnTargets && ' Some fields on the Deployment targets tab show warnings.'}
          </div>
        </Banner>
      )}
      <h2>Certificate</h2>
      <p className="muted">While a run is not finished, the wildcard name and certificate id are kept as they are when you save.</p>
      <div className="grid2">
        {field('Wildcard name (for example *.example.com)', ['wildcardName'], 'wildcardName')}
        {field('Current Namecheap certificate id', ['currentCertificateId'], 'currentCertificateId')}
      </div>
      <h2>Namecheap</h2>
      <div className="grid2">
        {field('Namecheap username', ncAt('apiUser'), `namecheap.${ncId}.apiUser`, { help: 'Your Namecheap account user name. It is also sent as the API user.' })}
      </div>
      <p>
        <label className="check">
          <input type="checkbox" checked={differentUser} onChange={(e) => setDifferentUser(e.target.checked)} /> Use a different user name for commands
        </label>
      </p>
      {differentUser && (
        <div className="grid2">
          {field('Command user name', ncAt('userName'), `namecheap.${ncId}.userName`, {
            help: 'Only if the user name for commands differs from your account user name.',
            own: { value: commandUser, set: setCommandUser }
          })}
        </div>
      )}
      <div className="grid2">
        {field('Allowlisted public IPv4 of this computer', ncAt('clientIp'), `namecheap.${ncId}.clientIp`, {
          help: 'The IPv4 address listed under Profile > Tools > Namecheap API Access > Whitelisted IPs. Namecheap accepts IPv4 only.'
        })}
        {field('Namecheap API URL', ncAt('baseUrl'), `namecheap.${ncId}.baseUrl`)}
      </div>
      {credentialField('Namecheap API key', 'namecheap')}
      <h2>Cloudflare</h2>
      <p className="muted">While a run is not finished, the zone name is kept as it is when you save.</p>
      <div className="grid2">
        {field('Cloudflare zone name', ['zoneName'], 'zoneName')}
        {field('Cloudflare zone id', ['zoneId'], 'zoneId')}
        {field('Cloudflare API URL', cfAt('baseUrl'), `cloudflare.${cfId}.baseUrl`)}
      </div>
      {credentialField('Cloudflare token', 'cloudflare')}
      <p>
        <button className="btn primary" onClick={() => void save()}>Save configuration</button>
      </p>
    </div>
  )
}
