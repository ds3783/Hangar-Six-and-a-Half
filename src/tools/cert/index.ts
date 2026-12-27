import { join } from 'node:path'
import { REDACTED, secretForms } from '../../main/core/redactor'
import { IpcFailure } from '../../main/dispatcher'
import { SecretsError } from '../../main/core/secrets'
import { JsonStoreError } from '../../main/core/json-store'
import type { ToolContext, ToolModule } from '../../main/tools'
import { CloudflareClient } from './cloudflare'
import { cloudflareTokenName, ConfigStore, configWarnings, ConfigValidationError, describeTarget, digestOfTarget, isConfirmed, namecheapKeyName, type CertConfig, type HostTarget } from './config'
import { CertError, CloudflareError, NamecheapError } from './errors'
import { NamecheapClient } from './namecheap'
import { checkExpiry } from './reminder'
import { migrateCertData } from './migrate'
import { oldSourcesLeft } from './convert'
import { CONFIG_FILE } from './paths'
import { CertStore } from './store'
import { probeFingerprint } from './tls-probe'
import { certUpgradeData, certUpgradeNeeded } from './upgrade'
import { NOT_CONVERTED_TEXT } from '../../shared/api-types'
import { HOST_PROTECTED, Workflow, type WorkflowDeps } from './workflow'

const DAY_MS = 24 * 3600_000

export interface CertParts {
  workflow: Workflow
  store: CertStore
  config: ConfigStore
  makeNamecheap: WorkflowDeps['makeNamecheap']
}

type Overrides = Partial<{ fetch: typeof fetch }> & Partial<Pick<WorkflowDeps, 'now' | 'sleep' | 'retrySleep' | 'roots' | 'tlsFingerprint' | 'crash' | 'makeNamecheap' | 'makeCloudflare'>>

/** Builds the tool's objects from the context. Tests pass overrides (clock, fake services). */
/**
 * One configuration store per tool context: a store serializes its changes only with itself, so the channels, the
 * removal listener and the clean-up at unlock must share it.
 */
const configs = new WeakMap<ToolContext, ConfigStore>()
function configOf(ctx: ToolContext): ConfigStore {
  let config = configs.get(ctx)
  if (!config) configs.set(ctx, (config = new ConfigStore(join(ctx.dataRoot, CONFIG_FILE), ctx.data)))
  return config
}

export function buildCert(ctx: ToolContext, o: Overrides = {}): CertParts {
  const config = configOf(ctx)
  // every secret this tool reads is remembered so that error text can be cleaned before it is stored
  const known = new Set<string>()
  const read = async (name: string): Promise<string> => {
    const v = await ctx.secrets.get(name)
    known.add(v)
    return v
  }
  const redact = (text: string): string => [...known].filter((v) => v.length >= 6).flatMap(secretForms).sort((a, b) => b.length - a.length).reduce((t, v) => t.split(v).join(REDACTED), text)
  const store = new CertStore(ctx.dataRoot, ctx.cipher, o.now, ctx.data)
  // the client logs only the command, the certificate id and the outcome; the workflow routes the lines to the run's log
  const makeNamecheap: WorkflowDeps['makeNamecheap'] =
    o.makeNamecheap ?? ((a, log) => new NamecheapClient({ settings: a, getApiKey: () => read(namecheapKeyName(a.id)), log, fetch: o.fetch }))
  const workflow = new Workflow({
    dataRoot: ctx.dataRoot,
    data: ctx.data,
    config,
    store,
    makeNamecheap,
    makeCloudflare: o.makeCloudflare ?? ((a, zoneId) => new CloudflareClient({ baseUrl: a.baseUrl, zoneId, getToken: () => read(cloudflareTokenName(a.id)) })),
    ssh: ctx.ssh,
    listHostIds: async () => (await ctx.hosts.list()).map((h) => h.id),
    knownHostIds: () => ctx.hosts.knownIds(),
    hostInfo: async (id) => {
      const h = await ctx.hosts.get(id)
      return { viaJump: h.jumpHostId !== undefined && h.jumpHostId !== '', useSudo: h.useSudo === true }
    },
    hasSecret: (name) => ctx.secrets.has(name),
    session: ctx.session,
    startLog: () => ctx.logs.startOperation('cert'),
    emit: (view) => ctx.ipc.emit('runProgress', view),
    emitDeploy: (view) => ctx.ipc.emit('deployProgress', view),
    onDone: () => void reminder().catch(() => undefined),
    redact,
    now: o.now,
    sleep: o.sleep,
    roots: o.roots,
    tlsFingerprint: o.tlsFingerprint ?? probeFingerprint,
    crash: o.crash
  })
  const reminder = () =>
    checkExpiry({
      store,
      dataRoot: ctx.dataRoot,
      data: ctx.data,
      now: o.now ?? (() => new Date()),
      notify: (t, b) => ctx.notify.notify(t, b),
      setTray: (s) => ctx.notify.setTrayState(s)
    })
  return { workflow, store, config, makeNamecheap }
}

function mapError(e: unknown): never {
  if (e instanceof IpcFailure) throw e
  if (e instanceof ConfigValidationError) throw new IpcFailure('VALIDATION', e.message, e.fields)
  if (e instanceof CertError) throw new IpcFailure(e.kind, e.message)
  if (e instanceof SecretsError) throw new IpcFailure(e.code, e.message)
  if (e instanceof NamecheapError || e instanceof CloudflareError) throw new IpcFailure(e.kind, e.message)
  throw e
}

const wrap =
  <T>(fn: (payload: unknown) => Promise<T> | T) =>
  async (payload: unknown): Promise<T> => {
    try {
      return await fn(payload)
    } catch (e) {
      return mapError(e)
    }
  }

const obj = (p: unknown): Record<string, unknown> => (typeof p === 'object' && p !== null ? (p as Record<string, unknown>) : {})
const str = (p: unknown, key: string): string => {
  const v = obj(p)[key]
  if (typeof v !== 'string' || v === '') throw new IpcFailure('BAD_REQUEST', `${key} is required`)
  return v
}

const strings = (p: unknown, key: string): string[] => {
  const v = obj(p)[key]
  if (!Array.isArray(v) || !v.every((x): x is string => typeof x === 'string' && x !== '')) throw new IpcFailure('BAD_REQUEST', `${key} must be a list of ids`)
  return v
}

/** What the page shows of the configuration: the command text per host and whether it is confirmed. */
/** What the page needs of one credential: whether it is set. Never the value and no part of it. */
const status = async (ctx: ToolContext, name: string) => ({ isSet: (await ctx.secrets.describe(name, 'passphrase')).isSet })

type Provider = 'namecheap' | 'cloudflare'
interface CredentialChange {
  provider: Provider
  accountId: string
  action: 'set' | 'remove'
  value?: string
}
export interface CredentialOutcome {
  outcome: 'stored' | 'removed' | 'failed'
  message?: string
}
export const REMOVE_DURING_RUN = 'A run is not finished. This credential can be removed after the run is finished or abandoned.'

/** The credential part of a save request. A provider that is absent is untouched: nothing is read, written or compared for it. */
function credentialChanges(p: unknown): CredentialChange[] {
  const raw = obj(p).credentials
  if (raw === undefined) return []
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new IpcFailure('BAD_REQUEST', 'credentials must be an object')
  const out: CredentialChange[] = []
  for (const [provider, change] of Object.entries(raw)) {
    if (provider !== 'namecheap' && provider !== 'cloudflare') throw new IpcFailure('BAD_REQUEST', 'unknown provider')
    const c = obj(change)
    if (typeof c.accountId !== 'string' || c.accountId === '') throw new IpcFailure('BAD_REQUEST', 'accountId is required')
    if (c.action === 'set') {
      if (typeof c.value !== 'string') throw new IpcFailure('BAD_REQUEST', 'value is required')
      out.push({ provider, accountId: c.accountId, action: 'set', value: c.value })
    } else if (c.action === 'remove') {
      if ('value' in c) throw new IpcFailure('BAD_REQUEST', 'a removal carries no value')
      out.push({ provider, accountId: c.accountId, action: 'remove' })
    } else throw new IpcFailure('BAD_REQUEST', 'unknown action')
  }
  return out
}

async function applyCredential(ctx: ToolContext, saved: CertConfig, change: CredentialChange, running: boolean): Promise<CredentialOutcome> {
  const list = change.provider === 'namecheap' ? saved.namecheapAccounts : saved.cloudflareAccounts
  if (!list.some((a) => a.id === change.accountId)) return { outcome: 'failed', message: 'The account does not exist.' }
  const name = change.provider === 'namecheap' ? namecheapKeyName(change.accountId) : cloudflareTokenName(change.accountId)
  try {
    if (change.action === 'set') {
      await ctx.secrets.write(name, change.value as string, 'passphrase')
      return { outcome: 'stored' }
    }
    if (running) return { outcome: 'failed', message: REMOVE_DURING_RUN }
    await ctx.secrets.clear(name, 'passphrase')
    return { outcome: 'removed' }
  } catch (e) {
    if (e instanceof SecretsError) return { outcome: 'failed', message: e.message }
    throw e
  }
}

async function configView(ctx: ToolContext, config: ConfigStore) {
  const c = await config.read()
  // an inventory that cannot be read reports itself in the host list; no host can be deployed to then
  const sudo = new Set((await ctx.hosts.list().catch(() => [])).filter((h) => h.useSudo).map((h) => h.id))
  return {
    config: c,
    // never saved: no warnings (a page that was never saved shows none); saved: the rules of the run start
    warnings: (await config.exists()) ? configWarnings(c) : {},
    targets: Object.fromEntries(
      Object.entries(c.targets).map(([id, t]) => [id, { text: describeTarget(t, sudo.has(id)), digest: digestOfTarget(t, sudo.has(id)), confirmed: isConfirmed(c, id, sudo.has(id)) }])
    ),
    // only whether the credential is set, per provider and account id (the account id rule keeps it a plain key)
    credentials: {
      namecheap: Object.fromEntries(await Promise.all(c.namecheapAccounts.map(async (a) => [a.id, await status(ctx, namecheapKeyName(a.id))] as const))),
      cloudflare: Object.fromEntries(await Promise.all(c.cloudflareAccounts.map(async (a) => [a.id, await status(ctx, cloudflareTokenName(a.id))] as const)))
    }
  }
}

export const certTool: ToolModule = {
  id: 'cert',
  title: 'Certificates',
  register(ctx) {
    const { workflow, config } = buildCert(ctx)
    const id = (p: unknown) => str(p, 'id')

    // a host that a deployment still needs cannot be removed
    ctx.hosts.addRemovalGuard(async (hostId) => {
      // unconverted runs and results are not where they are looked for: nothing can be judged yet
      if (convertedState(ctx).layoutPending) return NOT_CONVERTED_TEXT
      return (await workflow.protectedHostIds()).includes(hostId) ? HOST_PROTECTED : undefined
    })

    ctx.hosts.addRemovalListener(async () => {
      if (convertedState(ctx).notConverted) return
      await config.removeGoneHosts(() => ctx.hosts.knownIds())
    })

    // while the data of an older shape is not converted every channel answers NOT_CONVERTED (design `tool-secrets` 3.5)
    const h = (action: string, fn: (p: unknown) => unknown) =>
      ctx.ipc.handle(
        action,
        wrap((p) => {
          if (convertedState(ctx).notConverted) throw new IpcFailure('NOT_CONVERTED', NOT_CONVERTED_TEXT)
          return fn(p)
        })
      )
    h('getConfig', () => configView(ctx, config))
    h('setConfig', async (p) => {
      // the whole request is judged before anything is written
      const changes = credentialChanges(p)
      // while a run is not finished the ids and names it depends on are not changed by the form
      const loaded = obj(p).loadedCertificateId
      const running = !!(await workflow.activeRun())
      // deployment settings and confirmations are written per host (`setHostTarget`), never by this save
      const { config: saved, kept } = await config.saveDetailed(obj(p).config as CertConfig, running, typeof loaded === 'string' ? loaded : undefined, true)
      // the configuration is stored first; a credential that cannot be stored does not undo it and does not stop the other one
      // every change is asked for before any is waited for: a later request must not get between two of them
      const applied = await Promise.allSettled(changes.map((change) => applyCredential(ctx, saved, change, running)))
      const credentials: Partial<Record<Provider, CredentialOutcome>> = {}
      for (const [i, r] of applied.entries()) {
        if (r.status === 'rejected') throw r.reason
        credentials[(changes[i] as CredentialChange).provider] = r.value
      }
      return { ...(await configView(ctx, config)), result: { kept, credentials } }
    })
    h('setHostTarget', async (p) => {
      const hostId = str(p, 'hostId')
      const target = obj(p).target
      if (target === undefined) throw new IpcFailure('BAD_REQUEST', 'target is required')
      await config.setTarget(hostId, target as HostTarget | null, async () => (await ctx.hosts.list()).some((x) => x.id === hostId))
      return configView(ctx, config)
    })
    h('confirmHostCommands', async (p) => {
      const hostId = str(p, 'hostId')
      const host = (await ctx.hosts.list()).find((h) => h.id === hostId)
      await config.confirm(hostId, str(p, 'digest'), host?.useSudo === true)
      return configView(ctx, config)
    })
    h('getRun', async () => {
      const run = (await workflow.activeRun()) ?? (await workflow.latestRun())
      return run ? workflow.view(run) : null
    })
    h('startRun', (p) => workflow.startRun(obj(p).csrPem))
    h('resumeRun', (p) => workflow.resumeRun(id(p)))
    h('retryStep', (p) => workflow.retryStep(id(p)))
    h('retryCleanup', (p) => workflow.retryCleanup(id(p)))
    h('getCertificate', async () => (await workflow.certificate()) ?? null)
    h('deploy', (p) => workflow.deploy(str(p, 'version'), strings(p, 'hostIds')))
    h('retryHost', (p) => workflow.retryHost(str(p, 'version'), str(p, 'hostId'), obj(p).force === true))
    h('sendReissue', (p) => workflow.sendReissue(id(p)))
    h('keepWaiting', (p) => workflow.keepWaiting(id(p)))
    h('retriggerValidation', (p) => workflow.retriggerValidation(id(p)))
    h('abandonRun', (p) => workflow.abandonRun(id(p)))
  },
  onAppStart(ctx) {
    // reads no data: the app is locked at start. The daily tick works only while the key may be used; a tick while
    // locked or during a migration fails at the gate and is skipped.
    const { store } = buildCert(ctx)
    setInterval(() => void runReminder(ctx, store, reported(ctx)), DAY_MS).unref()
  },
  /** The first expiry check, right after an unlock (and after setup), when the data can be read. */
  async onUnlock(ctx) {
    const { store } = buildCert(ctx)
    const seen = reported(ctx)
    seen.done = false
    // leftovers of a removal that did not finish; only on converted data
    if (!convertedState(ctx).notConverted) {
      await configOf(ctx)
        .removeGoneHosts(() => ctx.hosts.knownIds())
        .catch((e: unknown) => {
          // the next unlock tries again; the reminder below must still run
          console.error(`deployment settings of removed hosts were not removed: ${e instanceof Error ? e.message : String(e)}`)
        })
    }
    await runReminder(ctx, store, seen)
  },
  async migrateData(env) {
    await migrateCertData(env)
  },
  async upgradeNeeded(ctx) {
    const state = convertedState(ctx)
    state.notConverted = true
    state.layoutPending = true
    state.layoutPending = await oldSourcesLeft(ctx.dataDir)
    const needed = await certUpgradeNeeded(ctx)
    if (!needed) state.notConverted = false
    return needed
  },
  async upgradeData(ctx, env) {
    const state = convertedState(ctx)
    if (await certUpgradeData(ctx, env)) state.notConverted = false
    state.layoutPending = await oldSourcesLeft(ctx.dataDir)
  }
}

/**
 * Both flags are true from the start of the app and from the start of every check. `notConverted` (the channels) is false
 * only when the check found nothing to convert or the conversion ended without a failed item. `layoutPending` (reminder,
 * host removal) is false when no source of the old layout is left, also while a stored credential is not converted.
 */
interface ConvertedState {
  notConverted: boolean
  layoutPending: boolean
}
const convertedFor = new WeakMap<ToolContext, ConvertedState>()
function convertedState(ctx: ToolContext): ConvertedState {
  let s = convertedFor.get(ctx)
  if (!s) convertedFor.set(ctx, (s = { notConverted: true, layoutPending: true }))
  return s
}

/** Whether a damaged store was already shown in the status bar since the last unlock. */
const reportedFor = new WeakMap<ToolContext, { done: boolean }>()
function reported(ctx: ToolContext): { done: boolean } {
  let r = reportedFor.get(ctx)
  if (!r) reportedFor.set(ctx, (r = { done: false }))
  return r
}

/**
 * Runs the expiry check. A locked app, a migration or an unconverted old layout skips it silently. A damaged store (the message names which one) goes to
 * the status bar, at most once per unlock; the check itself stays stopped until a reset.
 */
function runReminder(ctx: ToolContext, store: CertStore, seen: { done: boolean }): Promise<unknown> {
  if (convertedState(ctx).layoutPending) return Promise.resolve()
  return checkExpiry({
    store,
    dataRoot: ctx.dataRoot,
    data: ctx.data,
    now: () => new Date(),
    notify: (t, b) => ctx.notify.notify(t, b),
    setTray: (s) => ctx.notify.setTrayState(s)
  }).catch((e: unknown) => {
    if (e instanceof JsonStoreError && !seen.done) {
      seen.done = true
      ctx.status('error', e.message)
    }
  })
}
