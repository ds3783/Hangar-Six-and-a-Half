import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { damagedStoreNote, type HostFormInput, type HostView, type StatusEvent } from '../api-types'
import { Badge } from './Badge'
import { Banner } from './Banner'
import { CodeBlock } from './CodeBlock'
import { Dialog } from './Dialog'
import { Icon } from './Icon'
import { SecretField } from './SecretField'
import { ApiError, call } from './api'

/** What a tool adds to the host list and to the add and edit sub-page. */
export interface HostExtension {
  columnTitle: string
  state: { kind: 'loading' } | { kind: 'failed'; message: string } | { kind: 'ready' }
  /** The extension's cell of one row. */
  cell(host: HostView): ReactNode
  /** Starts the extension's part of the sub-page: for a stored host, or for a new one. */
  open(host: HostView | undefined): void
  /** Shown above the form groups. */
  notice(hostName: string): ReactNode
  /** The form group(s) below "Connection". */
  group(): ReactNode
  /** The second step of "Save host". Throws when nothing of it was stored. */
  save(hostId: string): Promise<{ warnings: boolean }>
  /** After a successful save, once the "Host key" dialog is closed (or at once when it is not needed). */
  afterSave(host: HostView): void
  /** A host was removed: read again. */
  reload(): void
  dialogs: ReactNode
}

type AuthType = 'key' | 'password'

interface FormState {
  id?: string
  /** The name in the breadcrumb: the stored one, absent for a new host. */
  storedName?: string
  /** What is stored about the secret, for the mask. */
  stored?: { authType: AuthType; secretIsSet: boolean }
  name: string
  address: string
  port: string
  user: string
  authType: AuthType
  keyPath: string
  jumpHostId: string
  tags: string
  useSudo: boolean
  /** Typed secrets per authentication type; absent = untouched. */
  secrets: Partial<Record<AuthType, string>>
}

const EMPTY: FormState = { name: '', address: '', port: '22', user: '', authType: 'key', keyPath: '', jumpHostId: '', tags: '', useSudo: false, secrets: {} }

const storedOf = (h: HostView) => ({ id: h.id, storedName: h.name, stored: { authType: h.auth.type, secretIsSet: h.secretIsSet } })

function fromHost(h: HostView): FormState {
  return {
    ...storedOf(h),
    name: h.name,
    address: h.address,
    port: String(h.port),
    user: h.user,
    authType: h.auth.type,
    keyPath: h.auth.type === 'key' ? h.auth.keyPath : '',
    jumpHostId: h.jumpHostId ?? '',
    tags: h.tags.join(', '),
    useSudo: h.useSudo === true,
    secrets: {}
  }
}

const secretStored = (f: FormState) => !!f.id && f.stored?.authType === f.authType && f.stored.secretIsSet

function toInput(f: FormState): HostFormInput {
  const port = f.port.trim() === '' ? '' : Number(f.port)
  const typed = f.secrets[f.authType]
  return {
    name: f.name,
    address: f.address,
    port: port as number | '',
    user: f.user,
    auth: f.authType === 'key' ? { type: 'key', keyPath: f.keyPath } : { type: 'password' },
    jumpHostId: f.jumpHostId || undefined,
    tags: f.tags
      .split(',')
      .map((t) => t.trim())
      .filter((t) => t !== ''),
    useSudo: f.useSudo,
    // absent keeps the stored secret, the empty string removes it
    secret: typed === undefined || (typed === '' && !secretStored(f)) ? undefined : typed
  }
}

function Field({ label, error, children }: { label: string; error?: string; children: ReactNode }) {
  return (
    <label className={`field${error ? ' invalid' : ''}`}>
      <span>{label}</span>
      {children}
      {error && (
        <span role="alert" className="ferr field-error">
          <Icon name="err" />
          {error}
        </span>
      )}
    </label>
  )
}

type Probe =
  | { host: HostView; state: 'probing' }
  | { host: HostView; state: 'found'; fingerprint: string }
  | { host: HostView; state: 'failed'; message: string }

const message = (e: unknown) => (e instanceof Error ? e.message : String(e))

/**
 * The host list, the add and edit sub-page that replaces it, and the "Host key" and removal dialogs. A tool can add a
 * column, form groups and a second save step through `extension`.
 */
export function HostsPanel({ onStatus, extension }: { onStatus?: (s: StatusEvent) => void; extension?: HostExtension }) {
  const [hosts, setHosts] = useState<HostView[] | undefined>()
  const [loadError, setLoadError] = useState<string | undefined>()
  const [form, setForm] = useState<FormState | undefined>()
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | undefined>()
  const [saving, setSaving] = useState(false)
  const [probe, setProbe] = useState<Probe | undefined>()
  const [removing, setRemoving] = useState<HostView | undefined>()
  const [removeError, setRemoveError] = useState<string | undefined>()
  const top = useRef<HTMLDivElement>(null)

  const onStatusRef = useRef(onStatus)
  onStatusRef.current = onStatus
  const extensionRef = useRef(extension)
  extensionRef.current = extension
  const load = useCallback(async (): Promise<HostView[] | undefined> => {
    try {
      const list = await call<HostView[]>('core:hosts:list')
      setHosts(list)
      setLoadError(undefined)
      return list
    } catch (e) {
      const text = message(e)
      setLoadError(text)
      const note = damagedStoreNote(text)
      if (note) onStatusRef.current?.(note)
      return undefined
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  // the list and the sub-page share one scroll container: each starts at its top
  const onSubPage = !!form
  useEffect(() => {
    const scroller = top.current?.closest('.content')
    if (scroller) scroller.scrollTop = 0
  }, [onSubPage])

  // A probe that is dismissed (Escape while it is still running) must not reopen the dialog when its answer arrives.
  const probeSeq = useRef(0)
  // the host of a save whose follow-up waits for the "Host key" dialog to close
  const afterProbe = useRef<HostView | undefined>(undefined)
  const closeProbe = () => {
    probeSeq.current += 1
    setProbe(undefined)
    const host = afterProbe.current
    afterProbe.current = undefined
    if (host) extensionRef.current?.afterSave(host)
  }

  async function startProbe(host: HostView) {
    const seq = ++probeSeq.current
    setProbe({ host, state: 'probing' })
    try {
      const { fingerprint } = await call<{ fingerprint: string }>('core:hosts:probeHostKey', { id: host.id })
      if (seq === probeSeq.current) setProbe({ host, state: 'found', fingerprint })
    } catch (e) {
      // the host stays "not verified"
      if (seq === probeSeq.current) setProbe({ host, state: 'failed', message: message(e) })
    }
  }

  const stored = probe?.host.hostKeyFingerprint ?? ''

  async function confirmProbe() {
    if (probe?.state !== 'found') return
    try {
      await call('core:hosts:confirmHostKey', { id: probe.host.id, fingerprint: probe.fingerprint })
      onStatus?.({ level: 'info', text: `Host key of "${probe.host.name}" confirmed` })
      await load()
      closeProbe()
    } catch (e) {
      setProbe({ host: probe.host, state: 'failed', message: message(e) })
    }
  }

  function openForm(host: HostView | undefined) {
    setErrors({})
    setFormError(undefined)
    extensionRef.current?.open(host)
    setForm(host ? fromHost(host) : { ...EMPTY })
  }

  /** The first step of the save failed: say what is stored, and keep the id of a stored record so that no second host is made. */
  async function storingFailed(err: unknown, sent: FormState) {
    const api = err instanceof ApiError ? err : undefined
    const storedId = api?.fields?.hostId
    const secretFailed = api?.fields?.secret
    const list = await load() // the host may have changed even though saving failed
    if (storedId) {
      // the connection settings are part of the confirmed text (sudo): read the deployment states again
      extensionRef.current?.reload()
      const host = list?.find((h) => h.id === storedId)
      setForm((f) => (f ? { ...f, ...(host ? storedOf(host) : { id: storedId, storedName: sent.name }) } : f))
      setFormError(
        secretFailed
          ? `The connection settings were stored. The secret${extension ? ' and the deployment settings were' : ' was'} not stored: ${message(err)}`
          : extension
            ? `The connection settings were stored. The deployment settings were not stored: ${message(err)}`
            : `The connection settings were stored, but a later step failed: ${message(err)}`
      )
      return
    }
    if (api?.code === 'VALIDATION') {
      setErrors(api.fields ?? {})
      return
    }
    // the stored host is gone: a further save adds a new one
    if (api?.code === 'NOT_FOUND') setForm((f) => (f ? { ...f, id: undefined, storedName: undefined, stored: undefined } : f))
    if (secretFailed && !sent.id) setFormError(`The host was not created: ${message(err)}`)
    else setFormError(`Nothing was stored for this host${extension ? ', neither the connection settings nor the deployment settings' : ''}: ${message(err)}`)
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!form || saving) return
    setErrors({})
    setFormError(undefined)
    setSaving(true)
    try {
      let saved: HostView
      try {
        const input = toInput(form)
        saved = form.id ? await call<HostView>('core:hosts:update', { id: form.id, ...input }) : await call<HostView>('core:hosts:create', input)
      } catch (err) {
        await storingFailed(err, form)
        return
      }
      // the connection is stored from here on: a retry updates it, and the typed secret is dropped from the page
      setForm((f) => (f ? { ...f, ...storedOf(saved), secrets: {} } : f))
      let warnings = false
      try {
        warnings = (await extensionRef.current?.save(saved.id))?.warnings ?? false
      } catch (err) {
        extensionRef.current?.reload()
        await load()
        setFormError(`The connection settings were stored. The deployment settings were not stored: ${message(err)}`)
        return
      }
      if (warnings) setForm((f) => (f ? { ...fromHost(saved), secrets: {} } : f))
      else setForm(undefined) // closing the sub-page drops what was typed
      await load()
      if (saved.hostKeyFingerprint === '') {
        afterProbe.current = saved
        await startProbe(saved)
      } else extensionRef.current?.afterSave(saved)
    } finally {
      setSaving(false)
    }
  }

  async function confirmRemove() {
    if (!removing) return
    try {
      await call('core:hosts:remove', { id: removing.id })
      setRemoving(undefined)
      setRemoveError(undefined)
      await load()
      extensionRef.current?.reload()
    } catch (e) {
      setRemoveError(message(e))
    }
  }

  const set = (patch: Partial<FormState>) => setForm((f) => (f ? { ...f, ...patch } : f))

  const failure = loadError ?? (extension?.state.kind === 'failed' ? extension.state.message : undefined)
  const loading = !hosts || extension?.state.kind === 'loading'
  const dialogs = (
    <>
      {removing && (
        <Dialog label="Confirm removal" danger onDismiss={() => setRemoving(undefined)}>
          <p>Remove host "{removing.name}"? Its stored secrets are removed too.</p>
          {removeError && <Banner tone="error" role="alert">{removeError}</Banner>}
          <div className="row actions">
            <button type="button" onClick={() => setRemoving(undefined)}>Cancel</button>
            <button type="button" className="btn danger" onClick={confirmRemove}>Confirm remove</button>
          </div>
        </Dialog>
      )}

      {probe && (
        <Dialog label="Host key" danger={probe.state === 'found' && stored !== '' && stored !== probe.fingerprint} onDismiss={closeProbe}>
          <p>Host: {probe.host.name}</p>
          {probe.state === 'probing' && <p>Contacting the host…</p>}
          {probe.state === 'found' && (
            <>
              {stored !== '' && stored !== probe.fingerprint ? (
                <>
                  <Banner tone="error" role="alert">Warning: the server key has changed since the stored fingerprint was confirmed.</Banner>
                  <p>Stored fingerprint:</p>
                  <CodeBlock testId="stored-fingerprint" text={stored} what="stored fingerprint" />
                  <p>New fingerprint presented by the server:</p>
                </>
              ) : (
                <p>The server presented this SHA-256 host key fingerprint:</p>
              )}
              <CodeBlock testId="fingerprint" text={probe.fingerprint} what="fingerprint" />
              {stored !== '' && stored === probe.fingerprint && <p>The fingerprint matches stored fingerprint.</p>}
              <p>Compare it with the one you expect. Only a confirmed fingerprint lets the app connect.</p>
              <div className="row actions">
                <button type="button" onClick={closeProbe}>Reject</button>
                <button type="button" className={`btn ${stored !== '' && stored !== probe.fingerprint ? 'danger' : 'primary'}`} onClick={confirmProbe}>
                  {stored !== '' && stored !== probe.fingerprint ? 'Replace stored fingerprint' : 'Confirm fingerprint'}
                </button>
              </div>
            </>
          )}
          {probe.state === 'failed' && (
            <>
              <Banner tone="error" role="alert">Could not read the host key: {probe.message}</Banner>
              <p>The host stays "not verified".</p>
              <div className="row actions">
                <button type="button" onClick={closeProbe}>Close</button>
              </div>
            </>
          )}
        </Dialog>
      )}
      {extension?.dialogs}
    </>
  )

  if (form) {
    const title = form.id ? 'Edit host' : 'Add host'
    const secretLabel = form.authType === 'key' ? 'Key passphrase (optional)' : 'Password (optional)'
    return (
      <div ref={top}>
        <div className="subhead">
          <div className="muted crumb">Hosts / {form.storedName ?? 'New host'}</div>
          <h2>{title}</h2>
        </div>
        <form onSubmit={submit} aria-label={title} className="hostform" noValidate>
          {extension?.notice(form.name)}
          <div className="card">
            <h2>Connection</h2>
            <div className="formgrid">
              <Field label="Name" error={errors.name}>
                <input value={form.name} onChange={(e) => set({ name: e.target.value })} />
              </Field>
              <Field label="Tags (comma separated)" error={errors.tags}>
                <input value={form.tags} onChange={(e) => set({ tags: e.target.value })} />
              </Field>
              <div className="addressport">
                <Field label="Address" error={errors.address}>
                  <input className="mono" value={form.address} onChange={(e) => set({ address: e.target.value })} />
                </Field>
                <Field label="Port" error={errors.port}>
                  <input value={form.port} onChange={(e) => set({ port: e.target.value })} inputMode="numeric" />
                </Field>
              </div>
              <Field label="User" error={errors.user}>
                <input value={form.user} onChange={(e) => set({ user: e.target.value })} />
              </Field>
              <Field label="Authentication" error={errors.auth}>
                <select value={form.authType} onChange={(e) => set({ authType: e.target.value as AuthType })}>
                  <option value="key">Key file</option>
                  <option value="password">Password</option>
                </select>
              </Field>
              {form.authType === 'key' && (
                <Field label="Key file path" error={errors.keyPath}>
                  <input className="mono" value={form.keyPath} onChange={(e) => set({ keyPath: e.target.value })} />
                </Field>
              )}
              <SecretField
                noToggle
                key={form.authType}
                label={secretLabel}
                isSet={secretStored(form)}
                touched={form.secrets[form.authType]}
                onEdit={(text) => set({ secrets: { ...form.secrets, [form.authType]: text } })}
                error={errors.secret}
              />
              <div className={form.authType === 'password' ? 'newrow' : undefined}>
                <Field label="Jump host" error={errors.jumpHostId}>
                  <select value={form.jumpHostId} onChange={(e) => set({ jumpHostId: e.target.value })}>
                    <option value="">None</option>
                    {(hosts ?? []).filter((h) => h.id !== form.id).map((h) => (
                      <option key={h.id} value={h.id}>{h.name}</option>
                    ))}
                  </select>
                </Field>
              </div>
            </div>
            <label className="check">
              <input type="checkbox" checked={form.useSudo} onChange={(e) => set({ useSudo: e.target.checked })} /> Use sudo
            </label>
            {errors.useSudo && <Banner tone="error" role="alert">{errors.useSudo}</Banner>}
          </div>
          {extension?.group()}
          <div className="formbar">
            {formError && <Banner tone="error" role="alert">{formError}</Banner>}
            <div className="row">
              <span className="grow" />
              <button type="button" disabled={saving} onClick={() => setForm(undefined)}>Cancel</button>
              <button type="submit" className="btn primary" disabled={saving} aria-busy={saving || undefined}>Save host</button>
            </div>
          </div>
        </form>
        {dialogs}
      </div>
    )
  }

  return (
    <div ref={top}>
      <div className="row listhead">
        <h2>Hosts</h2>
        <span className="grow" />
        {!failure && !loading && (
          <button type="button" className="btn primary" onClick={() => openForm(undefined)}>
            Add host
          </button>
        )}
      </div>

      {failure ? (
        <Banner tone="error" role="alert">Cannot read the hosts: {failure}</Banner>
      ) : loading ? (
        <p>Loading…</p>
      ) : hosts.length === 0 ? (
        <div className="card empty">
          <p className="muted">No hosts yet.</p>
        </div>
      ) : (
        <table className="hosts table">
          <thead>
            <tr>
              <th>Host</th>
              <th>Login</th>
              <th>Host key</th>
              {extension && <th>{extension.columnTitle}</th>}
              <th>actions</th>
            </tr>
          </thead>
          <tbody>
            {hosts.map((h) => (
              <tr key={h.id}>
                <td>
                  <strong>{h.name}</strong>
                  <div className="mono muted">{h.address}:{h.port}</div>
                </td>
                <td>
                  <div>{h.user}</div>
                  <div className="muted sub">{h.auth.type === 'key' ? `key file${h.secretIsSet ? ' + passphrase' : ''}` : `password ${h.secretIsSet ? '(set)' : '(not set)'}`}</div>
                </td>
                <td>{h.hostKeyFingerprint ? <Badge tone="success">verified</Badge> : <Badge tone="warning">not verified</Badge>}</td>
                {extension && <td>{extension.cell(h)}</td>}
                <td className="actions-cell">
                  <button type="button" className="btn sm" aria-label={`Edit ${h.name}`} onClick={() => openForm(h)}>Edit</button>
                  <button type="button" className="btn sm" aria-label={`Verify ${h.name}`} onClick={() => startProbe(h)}>Verify</button>
                  <button type="button" className="btn sm" aria-label={`Remove ${h.name}`} onClick={() => { setRemoveError(undefined); setRemoving(h) }}>Remove</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {dialogs}
    </div>
  )
}
