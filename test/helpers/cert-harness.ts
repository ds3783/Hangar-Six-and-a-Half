import { X509Certificate } from 'node:crypto'
import { createMemoryDataCipher } from '../../src/main/core/data-cipher'
import { join } from 'node:path'
import { Redactor } from '../../src/main/core/redactor'
import { LogsService } from '../../src/main/core/logs'
import { type SshLike } from '../../src/tools/cert/adapters/ssh-file'
import type { CloudflareApi, DnsRecord } from '../../src/tools/cert/cloudflare'
import { ConfigStore, SERVICE_DEFAULTS, digestOfTarget, type CertConfig } from '../../src/tools/cert/config'
import { NamecheapError } from '../../src/tools/cert/errors'
import type { CertificateInfo, DcvRecord, NamecheapApi, ReissueResult } from '../../src/tools/cert/namecheap'
import { CertStore } from '../../src/tools/cert/store'
import { SimulatedCrash, Workflow, type RunView, type WorkflowDeps } from '../../src/tools/cert/workflow'
import { makeCipher, target, validConfig } from './cert-kit'
import { FakeRemote } from './fake-remote'
import { forge, keyPair, makeAuthority, makeCsr } from './pki'
import { tmpDir } from './tmp'

export const OLD_ID = '1001'
export const NEW_ID = '2002'
const piece = (...p: string[]) => p.join('')
export const API_KEY = piece('nc', '-', 'A1B2', 'C3D4', 'E5F6')
export const CF_TOKEN = piece('cf', '-', 'Z9Y8', 'X7W6', 'V5U4')

let pki: { ca: ReturnType<typeof makeAuthority>; other: ReturnType<typeof makeAuthority>; key: ReturnType<typeof keyPair>; keyPem: string } | undefined
export function sharedPki() {
  if (!pki) {
    const key = keyPair()
    pki = { ca: makeAuthority('Flow'), other: makeAuthority('Other'), key, keyPem: forge.pki.privateKeyToPem(key.privateKey) }
  }
  return pki
}

let csr: string | undefined
/** The owner's request for the shared key: the certificates the fake Namecheap issues hold its public key. */
export function ownerCsr(): string {
  return (csr ??= makeCsr(sharedPki().key))
}

export class FakeNamecheap implements NamecheapApi {
  reissueCalls = 0
  editCalls = 0
  getInfoCalls: { id: string; withCertificate: boolean; at: number }[] = []
  /** What the new certificate reports. A function is called with the number of polls so far. */
  status: string | ((poll: number) => string) = 'PURCHASED'
  record: DcvRecord = { hostName: '_abc123.example.com', target: 'dcv-one.example.net.' }
  /** Whether the old certificate shows `ReplacedBy` once a reissue was accepted (assumption U4). */
  showsReplacedBy = true
  accepted = false
  reissueError?: Error
  /** Holds the reissue answer until resolved (for concurrency tests). */
  gate: Promise<void> = Promise.resolve()
  /** The request reaches Namecheap but the answer is lost. */
  acceptDespiteError = false
  certificatePem = ''
  intermediates: string[] = []
  events?: string[]
  /** Set by the workflow: the sink the real client writes its command lines to. */
  log?: (line: string) => void
  private polls = 0
  constructor(private readonly now: () => number) {}

  reissuedFor: string[] = []
  async reissue(old = ''): Promise<ReissueResult> {
    this.reissuedFor.push(old)
    this.events?.push('namecheap')
    this.log?.('namecheap.ssl.reissue certificate=fake outcome=received')
    await this.gate
    this.reissueCalls++
    if (this.reissueError) {
      if (this.acceptDespiteError) this.accepted = true
      throw this.reissueError
    }
    this.accepted = true
    return { certificateId: NEW_ID, ...this.record }
  }

  async getInfo(id: string, withCertificate: boolean): Promise<CertificateInfo> {
    this.events?.push('namecheap')
    this.getInfoCalls.push({ id, withCertificate, at: this.now() })
    if (id === OLD_ID) return { status: 'ACTIVE', statusDescription: 'Issued', replacedBy: this.accepted && this.showsReplacedBy ? NEW_ID : undefined }
    const status = typeof this.status === 'function' ? this.status(this.polls++) : this.status
    return { status, statusDescription: `description of ${status}`, ...(withCertificate ? { certificate: this.certificatePem, intermediates: this.intermediates } : {}) }
  }

  async editDcvMethod(): Promise<DcvRecord> {
    this.events?.push('namecheap')
    this.editCalls++
    return { ...this.record }
  }

  pollsOf(id: string): number[] {
    return this.getInfoCalls.filter((c) => c.id === id && !c.withCertificate).map((c) => c.at)
  }
}

export class FakeCloudflare implements CloudflareApi {
  records = new Map<string, DnsRecord>()
  created: string[] = []
  deleted: string[] = []
  failDelete = false
  events?: string[]
  private n = 0

  async findCname(name: string) {
    this.events?.push('cloudflare')
    return [...this.records.values()].find((r) => r.name === name)
  }

  async createCname(name: string, content: string) {
    this.events?.push('cloudflare')
    const r = { id: `rec${++this.n}`, name, content }
    this.records.set(r.id, r)
    this.created.push(r.id)
    return r
  }

  async deleteRecord(id: string) {
    this.events?.push('cloudflare')
    if (this.failDelete) throw new Error('Cloudflare is not reachable')
    this.records.delete(id)
    this.deleted.push(id)
  }

  seed(name: string, content: string): DnsRecord {
    const r = { id: `pre${++this.n}`, name, content }
    this.records.set(r.id, r)
    return r
  }
}

/** Routes calls to one FakeRemote per host id. */
export class Remotes implements SshLike {
  byHost: Record<string, FakeRemote> = { h1: new FakeRemote(), h2: new FakeRemote() }
  events?: string[]
  exec(hostId: string, command: string, opts?: { asRoot?: boolean; input?: Buffer }) {
    this.events?.push('ssh')
    return (this.byHost[hostId] as FakeRemote).exec(hostId, command, opts)
  }
  upload(hostId: string, data: Buffer, path: string, mode: number) {
    this.events?.push('ssh')
    return (this.byHost[hostId] as FakeRemote).upload(hostId, data, path, mode)
  }
}

export interface Harness {
  dir: string
  clock: { t: number }
  nc: FakeNamecheap
  cf: FakeCloudflare
  remotes: Remotes
  config: ConfigStore
  store: CertStore
  holds: { active: number; total: number; max: number }
  events: string[]
  views: RunView[]
  redactor: Redactor
  logsDir: string
  crashAt?: string
  build(over?: Partial<WorkflowDeps>): Workflow
  wf: Workflow
  /** Runs to the next stop and returns the run. */
  go(w?: Workflow): Promise<RunView>
  latest(w?: Workflow): Promise<RunView>
}

export async function makeHarness(opts: { cipherKey?: string; targets?: CertConfig['targets']; dir?: string } = {}): Promise<Harness> {
  const p = sharedPki()
  const dir = opts.dir ?? (await tmpDir())
  const clock = { t: Date.now() }
  const now = () => clock.t
  const events: string[] = []
  const nc = new FakeNamecheap(now)
  const cf = new FakeCloudflare()
  const remotes = new Remotes()
  nc.events = cf.events = remotes.events = events
  const leaf = p.ca.issueLeaf({ key: p.key })
  nc.certificatePem = leaf.pem
  nc.intermediates = [p.ca.intermediate.pem]
  const config = new ConfigStore(join(dir, 'certificate-config.json'))
  const cert = { ...target(), services: [{ kind: 'nginx' as const, ...SERVICE_DEFAULTS.nginx }] }
  const targets = opts.targets ?? { h1: cert, h2: target({ certPath: '/srv/tls/chain.pem' }) }
  if (!opts.dir) {
    await config.save(validConfig({ targets }))
    for (const [id, t] of Object.entries(targets)) await config.confirm(id, digestOfTarget(t))
  }
  const redactor = new Redactor()
  redactor.register(API_KEY)
  redactor.register(CF_TOKEN)
  const logsDir = join(dir, 'logs')
  const logs = new LogsService(logsDir, redactor)
  const holds = { active: 0, total: 0, max: 0 }
  const views: RunView[] = []
  const h = { crashAt: undefined as string | undefined } as Harness
  const store = new CertStore(dir, makeCipher(opts.cipherKey ?? 'k1'), () => new Date(clock.t))
  const build = (over: Partial<WorkflowDeps> = {}) =>
    new Workflow({
      dataRoot: dir,
      data: createMemoryDataCipher(),
      config,
      store,
      makeNamecheap: (_c, log) => {
        nc.log = log
        return nc
      },
      makeCloudflare: () => cf,
      ssh: remotes,
      listHostIds: async () => ['h1', 'h2'],
      hostInfo: async () => ({ viaJump: false, useSudo: false }),
      hasSecret: async () => true,
      session: {
        hold: () => {
          events.push('hold')
          holds.active++
          holds.total++
          holds.max = Math.max(holds.max, holds.active)
          let released = false
          return () => {
            if (!released) {
              released = true
              holds.active--
            }
          }
        }
      },
      startLog: () => logs.startOperation('cert'),
      emit: (v) => views.push(v),
      now: () => new Date(clock.t),
      sleep: async (ms) => {
        clock.t += ms
      },
      roots: [p.ca.root.pem],
      redact: (t) => redactor.redact(t),
      retrySleep: async () => {},
      tlsFingerprint: async () => new X509Certificate(leaf.pem).fingerprint256.replace(/:/g, '').toLowerCase(),
      crash: (point) => {
        if (h.crashAt === point) {
          h.crashAt = undefined
          throw new SimulatedCrash(point)
        }
      },
      ...over
    })
  Object.assign(h, {
    dir,
    clock,
    nc,
    cf,
    remotes,
    config,
    store,
    holds,
    events,
    views,
    redactor,
    logsDir,
    build,
    wf: build(),
    go: async (w?: Workflow) => {
      const wf = w ?? h.wf
      await wf.idle()
      return h.latest(wf)
    },
    latest: async (w?: Workflow) => {
      const wf = w ?? h.wf
      const r = await wf.latestRun()
      return wf.view(r as NonNullable<typeof r>)
    }
  })
  void NamecheapError
  return h
}
