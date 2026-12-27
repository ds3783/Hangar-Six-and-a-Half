import { createHash } from 'node:crypto'
import { stat } from 'node:fs/promises'
import { isAbsolute } from 'node:path/posix'
import { createMemoryDataCipher, type DataCipher } from '../../main/core/data-cipher'
import { JsonStore } from '../../main/core/json-store'
import { CertError } from './errors'
import { checkWildcardName } from './csr'

export type ServiceKind = 'nginx' | 'shadowsocks' | 'trojan' | 'v2ray'

export interface ServiceConfig {
  kind: ServiceKind
  /** Optional: must exit 0 before the reload. */
  precheck?: string
  /** The reload-or-restart command. */
  reload: string
  /** Must exit 0 after the reload. */
  status: string
  tlsEndpoint?: { address: string; port: number; serverName: string }
}

export interface HostTarget {
  certPath: string
  owner?: string
  group?: string
  services: ServiceConfig[]
}

/** Id of the one account each provider has in this version; an existing installation is converted to it. */
export const MAIN_ACCOUNT = 'main'

export interface NamecheapAccount {
  id: string
  baseUrl: string
  apiUser: string
  userName: string
  clientIp: string
}

export interface CloudflareAccount {
  id: string
  baseUrl: string
}

export interface CertConfig {
  version: 2
  /** `*.example.com` */
  wildcardName: string
  /** Zone name (`example.com`) used to complete a relative CNAME name. */
  zoneName: string
  zoneId: string
  namecheapAccounts: NamecheapAccount[]
  cloudflareAccounts: CloudflareAccount[]
  /** The account this certificate uses, one per provider. */
  namecheapAccountId: string
  cloudflareAccountId: string
  /** Namecheap certificate id in use; replaced when a download succeeds. */
  currentCertificateId: string
  /** Id returned by an accepted reissue that is not downloaded yet. */
  pendingCertificateId?: string
  targets: Record<string, HostTarget>
  /** SHA-256 digest of the target text the owner confirmed, per host. */
  confirmed: Record<string, string>
}

export const DEFAULT_NAMECHEAP_URL = 'https://api.namecheap.com/xml.response'
export const DEFAULT_CLOUDFLARE_URL = 'https://api.cloudflare.com/client/v4'
export const CERT_MODE = '0644'

export const emptyConfig = (): CertConfig => ({
  version: 2,
  wildcardName: '',
  zoneName: '',
  zoneId: '',
  namecheapAccounts: [{ id: MAIN_ACCOUNT, baseUrl: DEFAULT_NAMECHEAP_URL, apiUser: '', userName: '', clientIp: '' }],
  cloudflareAccounts: [{ id: MAIN_ACCOUNT, baseUrl: DEFAULT_CLOUDFLARE_URL }],
  namecheapAccountId: MAIN_ACCOUNT,
  cloudflareAccountId: MAIN_ACCOUNT,
  currentCertificateId: '',
  targets: {},
  confirmed: {}
})

/** Defaults the UI offers per service kind; the stored commands are what runs. */
export const SERVICE_DEFAULTS: Record<ServiceKind, Omit<ServiceConfig, 'kind'>> = {
  nginx: { precheck: 'nginx -t', reload: 'systemctl reload nginx', status: 'systemctl is-active nginx' },
  shadowsocks: { reload: 'systemctl restart shadowsocks-libev', status: 'systemctl is-active shadowsocks-libev' },
  trojan: { reload: 'systemctl restart trojan', status: 'systemctl is-active trojan' },
  v2ray: { reload: 'systemctl restart v2ray', status: 'systemctl is-active v2ray' }
}

const IPV4 = /^(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)$/
const ACCOUNT = /^[A-Za-z_][A-Za-z0-9_.-]*$/
/** An account id is one segment of a stored secret name: 1 to 36 characters, starts with a letter or digit. */
const ACCOUNT_ID = /^[a-z0-9][a-z0-9-]{0,35}$/
const KINDS: ServiceKind[] = ['nginx', 'shadowsocks', 'trojan', 'v2ray']

export interface FieldErrors {
  [field: string]: string
}

const isHttpUrl = (v: string) => {
  try {
    const u = new URL(v)
    return u.protocol === 'https:' || (u.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(u.hostname))
  } catch {
    return false
  }
}

/** Validates a configuration. Returns a message per field; empty when valid. Secrets are never part of it. */
export function validateConfig(c: CertConfig): FieldErrors {
  const e: FieldErrors = {}
  try {
    checkWildcardName(c.wildcardName)
  } catch (err) {
    e.wildcardName = (err as Error).message
  }
  if (!/^[a-z0-9]([a-z0-9.-]*[a-z0-9])?\.[a-z]{2,}$/i.test(c.zoneName)) e.zoneName = 'Enter the zone name, for example example.com'
  else if (!e.wildcardName && !c.wildcardName.toLowerCase().endsWith(`.${c.zoneName.toLowerCase()}`) && c.wildcardName.toLowerCase().slice(2) !== c.zoneName.toLowerCase()) {
    e.zoneName = 'The wildcard name must belong to this zone'
  }
  if (!/^[A-Za-z0-9]{8,64}$/.test(c.zoneId)) e.zoneId = 'The zone id is 8 to 64 letters and digits'
  validateAccounts(c, e)
  if (!/^\d*$/.test(c.currentCertificateId)) e.currentCertificateId = 'The certificate id is a number'
  for (const [id, t] of Object.entries(c.targets)) {
    const p = `targets.${id}`
    if (!isAbsolute(t.certPath)) e[`${p}.certPath`] = 'The path must be absolute'
    if (/[\0\n\r]/.test(t.certPath)) e[`${p}.certPath`] = 'The path contains control characters'
    if (t.owner !== undefined && t.owner !== '' && !ACCOUNT.test(t.owner)) e[`${p}.owner`] = 'Not a valid account name'
    if (t.group !== undefined && t.group !== '' && !ACCOUNT.test(t.group)) e[`${p}.group`] = 'Not a valid group name'
    for (const [i, s] of t.services.entries()) {
      const q = `${p}.services.${i}`
      if (!KINDS.includes(s.kind)) e[`${q}.kind`] = 'Unknown service kind'
      if (!s.reload.trim()) e[`${q}.reload`] = 'Required'
      if (!s.status.trim()) e[`${q}.status`] = 'Required'
      if (s.tlsEndpoint) {
        if (!s.tlsEndpoint.address.trim() || !s.tlsEndpoint.serverName.trim()) e[`${q}.tlsEndpoint`] = 'Address and server name are required'
        if (!Number.isInteger(s.tlsEndpoint.port) || s.tlsEndpoint.port < 1 || s.tlsEndpoint.port > 65535) e[`${q}.tlsEndpoint`] = 'Port must be 1-65535'
      }
    }
  }
  return e
}

/** The account rules every stored configuration keeps: non-empty lists, well-formed unique ids, references that name an entry. */
function accountStructure(c: CertConfig, e: FieldErrors): void {
  const lists = [
    { key: 'namecheapAccounts', ref: 'namecheapAccountId', list: c.namecheapAccounts as { id: string }[] | undefined, refId: c.namecheapAccountId },
    { key: 'cloudflareAccounts', ref: 'cloudflareAccountId', list: c.cloudflareAccounts as { id: string }[] | undefined, refId: c.cloudflareAccountId }
  ]
  for (const l of lists) {
    if (!Array.isArray(l.list) || l.list.length === 0) {
      e[l.key] = 'At least one account is required'
      continue
    }
    const seen = new Set<string>()
    for (const a of l.list) {
      if (typeof a.id !== 'string' || !ACCOUNT_ID.test(a.id)) e[l.key] = 'An account id is 1 to 36 characters of a-z, 0-9 and -'
      else if (seen.has(a.id)) e[l.key] = 'Account ids must be unique'
      seen.add(a.id)
    }
    if (!seen.has(l.refId)) e[l.ref] = 'The account in use does not exist'
  }
}

/** Account lists, references and the fields of every account. Field keys are `namecheap.<id>.<field>` and `cloudflare.<id>.<field>`. */
function validateAccounts(c: CertConfig, e: FieldErrors): void {
  accountStructure(c, e)
  for (const a of Array.isArray(c.namecheapAccounts) ? c.namecheapAccounts : []) {
    const p = `namecheap.${a.id}`
    if (!String(a.apiUser ?? '').trim()) e[`${p}.apiUser`] = 'Required'
    if (!String(a.userName ?? '').trim()) e[`${p}.userName`] = 'Required'
    if (!IPV4.test(String(a.clientIp ?? ''))) e[`${p}.clientIp`] = 'Enter the allowlisted public IPv4 address'
    if (!isHttpUrl(String(a.baseUrl ?? ''))) e[`${p}.baseUrl`] = 'Enter an https URL'
  }
  for (const a of Array.isArray(c.cloudflareAccounts) ? c.cloudflareAccounts : []) {
    if (!isHttpUrl(String(a.baseUrl ?? ''))) e[`cloudflare.${a.id}.baseUrl`] = 'Enter an https URL'
  }
}

const isText = (v: unknown): v is string => typeof v === 'string'
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

/**
 * What a save refuses: a request that is not structurally a configuration (wrong types, the shape the store checks on read and
 * `describeTarget` walks) and a violation of the account rules. Values are never judged here: empty and invalid values are stored
 * and come back as warnings (`validateConfig`). Returns the offending part and its message, or undefined.
 */
export function structureProblem(c: unknown): { part: string; message: string } | undefined {
  const bad = (part: string, message = 'Wrong type') => ({ part, message })
  if (!isObject(c)) return bad('configuration', 'Not an object')
  for (const k of ['wildcardName', 'zoneName', 'zoneId', 'currentCertificateId', 'namecheapAccountId', 'cloudflareAccountId']) if (!isText(c[k])) return bad(k)
  if (c.pendingCertificateId !== undefined && !isText(c.pendingCertificateId)) return bad('pendingCertificateId')
  for (const [key, fields] of [['namecheapAccounts', ['id', 'baseUrl', 'apiUser', 'userName', 'clientIp']], ['cloudflareAccounts', ['id', 'baseUrl']]] as const) {
    const list = c[key]
    if (!Array.isArray(list)) return bad(key, 'Not a list')
    for (const a of list) {
      if (!isObject(a)) return bad(key)
      for (const f of fields) if (!isText(a[f])) return bad(key)
    }
  }
  if (!isObject(c.targets)) return bad('targets')
  for (const [id, t] of Object.entries(c.targets)) {
    const part = `targets.${id}`
    if (!isObject(t) || !isText(t.certPath)) return bad(part)
    for (const k of ['owner', 'group']) if (t[k] !== undefined && !isText(t[k])) return bad(part)
    if (!Array.isArray(t.services)) return bad(part, 'Services are not a list')
    for (const sv of t.services) {
      if (!isObject(sv) || !isText(sv.kind) || !isText(sv.reload) || !isText(sv.status)) return bad(part)
      if (sv.precheck !== undefined && !isText(sv.precheck)) return bad(part)
      if (sv.tlsEndpoint !== undefined) {
        const te = sv.tlsEndpoint
        if (!isObject(te) || !isText(te.address) || !isText(te.serverName) || typeof te.port !== 'number') return bad(part)
      }
    }
  }
  const accounts: FieldErrors = {}
  accountStructure(c as unknown as CertConfig, accounts)
  const first = Object.entries(accounts)[0]
  if (first) return { part: first[0], message: first[1] }
  return undefined
}

/** Names of the stored credentials of an account, local to the tool (`design.md` 3.1). */
export const namecheapKeyName = (accountId: string): string => `namecheap.${accountId}.apiKey`
export const cloudflareTokenName = (accountId: string): string => `cloudflare.${accountId}.token`

/** The prefix under which every credential of one account is stored; it ends with a dot. */
export const accountPrefix = (provider: 'namecheap' | 'cloudflare', accountId: string): string => `${provider}.${accountId}.`

/** Service-level: the credential names of one account. */
export function credentialNames(provider: 'namecheap' | 'cloudflare', accountId: string): string[] {
  return [provider === 'namecheap' ? namecheapKeyName(accountId) : cloudflareTokenName(accountId)]
}

/** Service-level: removes every credential of one account without touching another account. */
export function removeAccountCredentials(secrets: { deleteByPrefix(localPrefix: string): Promise<void> }, provider: 'namecheap' | 'cloudflare', accountId: string): Promise<void> {
  return secrets.deleteByPrefix(accountPrefix(provider, accountId))
}

export const ACCOUNT_GONE = 'The account of this run no longer exists.'

/** The Namecheap account with this id (default: the one the configuration uses). Every reader goes through here. */
export function namecheapAccount(c: CertConfig, id: string = c.namecheapAccountId): NamecheapAccount {
  const a = c.namecheapAccounts?.find((x) => x.id === id)
  if (!a) throw new CertError('RUN', ACCOUNT_GONE)
  return a
}

export function cloudflareAccount(c: CertConfig, id: string = c.cloudflareAccountId): CloudflareAccount {
  const a = c.cloudflareAccounts?.find((x) => x.id === id)
  if (!a) throw new CertError('RUN', ACCOUNT_GONE)
  return a
}

/**
 * The exact text the owner confirms for one host: paths, ownership and every command. The digest of this text is what
 * is stored; any change to it needs a new confirmation.
 */
export function describeTarget(t: HostTarget, useSudo = false): string {
  const lines = [
    ...(useSudo ? ['runs as root (sudo)'] : []),
    `certificate (full chain): ${t.certPath}`,
    `owner: ${t.owner || '(unchanged)'}`,
    `group: ${t.group || '(unchanged)'}`
  ]
  for (const s of t.services) {
    lines.push(`service ${s.kind}:`)
    if (s.precheck) lines.push(`  pre-check: ${s.precheck}`)
    lines.push(`  reload or restart: ${s.reload}`)
    lines.push(`  status: ${s.status}`)
    lines.push(s.tlsEndpoint ? `  TLS check: ${s.tlsEndpoint.address}:${s.tlsEndpoint.port} (server name ${s.tlsEndpoint.serverName})` : '  TLS check: none')
  }
  if (t.services.length === 0) lines.push('services: none (files only, no command runs)')
  return lines.join('\n')
}

export function digestOfTarget(t: HostTarget, useSudo = false): string {
  return createHash('sha256').update(describeTarget(t, useSudo)).digest('hex')
}

/** The warnings the page shows: the rules of the run start. A stored file of a wrong shape (only a hand edit can make one) answers one message instead of failing. */
export function configWarnings(c: CertConfig): FieldErrors {
  const problem = structureProblem(c)
  return problem ? { [problem.part]: problem.message } : validateConfig(c)
}

/** The messages of one deployment target, keyed as `validateConfig` keys them (`targets.<id>.<field>`). Empty when the target is valid. */
export function targetWarnings(c: CertConfig, hostId: string): FieldErrors {
  const prefix = `targets.${hostId}.`
  return Object.fromEntries(Object.entries(validateConfig(c)).filter(([k]) => k.startsWith(prefix)))
}

/** The messages of one provider account (and, for Cloudflare, the zone id the client needs). Empty when a client may be built for it. */
export function accountWarnings(c: CertConfig, provider: 'namecheap' | 'cloudflare', accountId: string): FieldErrors {
  const prefix = `${provider}.${accountId}.`
  return Object.fromEntries(Object.entries(validateConfig(c)).filter(([k]) => k.startsWith(prefix) || (provider === 'cloudflare' && k === 'zoneId')))
}

export const CONFIRM_BLOCKED = 'Correct the values of this host before confirming.'

/** Confirmed: the stored digest equals the target text, and the target has no warning (a target with invalid values is never confirmed). */
export function isConfirmed(c: CertConfig, hostId: string, useSudo = false): boolean {
  const t = c.targets[hostId]
  return !!t && c.confirmed[hostId] === digestOfTarget(t, useSudo) && Object.keys(targetWarnings(c, hostId)).length === 0
}

/** Config on disk: `<dataDir>/config.json`, one atomic JSON file. */
export class ConfigStore {
  private readonly store: JsonStore<CertConfig>
  private readonly path: string

  constructor(path: string, /** Seals the file with the data key. Production passes the shared object. */ data: DataCipher = createMemoryDataCipher()) {
    this.path = path
    this.store = new JsonStore<CertConfig>(
      path,
      2,
      emptyConfig,
      {},
      (c) =>
        typeof c.targets === 'object' &&
        c.targets !== null &&
        typeof c.confirmed === 'object' &&
        c.confirmed !== null &&
        Array.isArray(c.namecheapAccounts) &&
        Array.isArray(c.cloudflareAccounts),
      { cipher: data, label: 'Certificate configuration' }
    )
  }

  read(): Promise<CertConfig> {
    return this.store.read()
  }

  /** Whether a configuration was ever saved (or converted): a page that was never saved shows no warnings. */
  exists(): Promise<boolean> {
    return stat(this.path).then(
      () => true,
      (e: NodeJS.ErrnoException) => {
        if (e.code === 'ENOENT') return false
        throw e
      }
    )
  }

  /**
   * Replaces the editable parts; confirmations survive only for hosts whose confirmed text is unchanged.
   * While a run is not finished (`runInProgress`) the wildcard name, zone name and certificate id keep their
   * stored values, whatever the form sends: the run depends on them. The zone id is stored, so a wrong one can be corrected.
   */
  async save(next: CertConfig, runInProgress = false, loadedCertificateId?: string): Promise<CertConfig> {
    return (await this.saveDetailed(next, runInProgress, loadedCertificateId)).config
  }

  /**
   * Stores every value as entered; refuses only a wrong structure (`structureProblem`) and a stale certificate id. `kept` names the
   * fields whose sent value was not stored because a run is not finished.
   */
  async saveDetailed(next: CertConfig, runInProgress = false, loadedCertificateId?: string, keepTargets = false): Promise<{ config: CertConfig; kept: string[] }> {
    // with `keepTargets` the request's targets and confirmations are ignored (the stored ones stay)
    const first = structureProblem(keepTargets && isObject(next) ? { ...next, targets: {} } : next)
    if (first) throw new ConfigValidationError({ [first.part]: first.message }, `The configuration is not valid: ${first.part}`)
    return this.store.modify((current) => {
      // the form was loaded with another certificate id than the stored one (a run changed it meanwhile): do not overwrite
      if (loadedCertificateId !== undefined && loadedCertificateId !== current.currentCertificateId) {
        throw new CertError('STALE_CONFIG', 'The certificate id changed since this page was loaded. Reload the page and enter your changes again.')
      }
      const locked = runInProgress
        ? {
            wildcardName: current.wildcardName,
            zoneName: current.zoneName,
            currentCertificateId: current.currentCertificateId,
            namecheapAccountId: current.namecheapAccountId,
            cloudflareAccountId: current.cloudflareAccountId
          }
        : {}
      const kept = Object.keys(locked).filter((k) => (next as unknown as Record<string, unknown>)[k] !== (current as unknown as Record<string, unknown>)[k])
      const stored = keepTargets ? { targets: current.targets, confirmed: current.confirmed } : {}
      const candidate: CertConfig = { ...next, ...locked, ...stored }
      if (runInProgress) {
        // the entries the run uses stay in the lists; their other fields may still change
        const nc = namecheapAccount(current)
        const cf = cloudflareAccount(current)
        const ncList = Array.isArray(candidate.namecheapAccounts) ? candidate.namecheapAccounts : []
        if (!ncList.some((a) => a.id === nc.id)) candidate.namecheapAccounts = [...ncList, nc]
        const cfList = Array.isArray(candidate.cloudflareAccounts) ? candidate.cloudflareAccounts : []
        if (!cfList.some((a) => a.id === cf.id)) candidate.cloudflareAccounts = [...cfList, cf]
      }
      const problem = structureProblem(candidate)
      if (problem) throw new ConfigValidationError({ [problem.part]: problem.message }, `The configuration is not valid: ${problem.part}`)
      const merged: CertConfig = {
        ...candidate,
        version: 2,
        // the pending id is maintained by the workflow, never by the form
        pendingCertificateId: current.pendingCertificateId,
        confirmed: Object.fromEntries(Object.entries(current.confirmed).filter(([id]) => candidate.targets[id])),
        wildcardName: normalizedWildcard(candidate.wildcardName)
      }
      Object.assign(current, merged)
      return { result: { config: current, kept }, write: true }
    })
  }

  /**
   * Stores (or with `null` removes) the deployment settings of one host; "Save configuration" never writes them. Values
   * are stored as entered, only a wrong structure is refused. Nothing is written when there is nothing to remove.
   */
  async setTarget(hostId: string, target: HostTarget | null, hostExists: () => Promise<boolean>): Promise<void> {
    if (target !== null) {
      const problem = structureProblem({ ...emptyConfig(), targets: { [hostId]: target } })
      if (problem) throw new ConfigValidationError({ [problem.part]: problem.message }, `The deployment settings are not valid: ${problem.message}`)
    }
    await this.store.modify(async (c) => {
      if (!(await hostExists())) throw new CertError('CONFIG', 'This host is not in the inventory')
      if (target === null) {
        const had = Object.hasOwn(c.targets, hostId) || Object.hasOwn(c.confirmed, hostId)
        delete c.targets[hostId]
        delete c.confirmed[hostId]
        return { result: undefined, write: had }
      }
      c.targets[hostId] = target
      return { result: undefined, write: true }
    })
  }

  /** Removes the settings and confirmations of hosts that do not exist. `known` answering undefined removes nothing. */
  async removeGoneHosts(known: () => Promise<string[] | undefined>): Promise<void> {
    await this.store.modify(async (c) => {
      const ids = await known()
      if (!ids) return { result: undefined, write: false }
      let write = false
      for (const map of [c.targets, c.confirmed] as Record<string, unknown>[]) {
        for (const id of Object.keys(map).filter((k) => !ids.includes(k))) {
          delete map[id]
          write = true
        }
      }
      return { result: undefined, write }
    })
  }

  update(fn: (c: CertConfig) => void): Promise<CertConfig> {
    return this.store.modify((c) => {
      fn(c)
      return { result: c, write: true }
    })
  }

  /** Records the confirmation of the text the owner saw. Fails if the configuration changed since. */
  async confirm(hostId: string, digest: string, useSudo = false): Promise<void> {
    await this.store.modify((c) => {
      const t = c.targets[hostId]
      if (!t) throw new CertError('CONFIRMATION', 'This host is not a deployment target')
      if (Object.keys(targetWarnings(c, hostId)).length > 0) throw new CertError('CONFIRMATION', CONFIRM_BLOCKED)
      if (digestOfTarget(t, useSudo) !== digest) throw new CertError('CONFIRMATION', 'The commands changed since they were shown; review them again')
      c.confirmed[hostId] = digest
      return { result: undefined, write: true }
    })
  }
}

/** The wildcard name in its normal form when it is valid; as typed otherwise (saving stores what was entered). */
function normalizedWildcard(name: string): string {
  try {
    return checkWildcardName(name)
  } catch {
    return name
  }
}

export class ConfigValidationError extends Error {
  constructor(
    public readonly fields: FieldErrors,
    message = 'The configuration is not valid'
  ) {
    super(message)
    this.name = 'ConfigValidationError'
  }
}
