/**
 * The shapes the page reads from the main process. They mirror the types of `config.ts` and `workflow.ts`, which the
 * page may not import; `test/cert/ui-types.test.ts` fails to compile if the two sides drift apart.
 */
export type ServiceKind = 'nginx' | 'shadowsocks' | 'trojan' | 'v2ray'

export interface ServiceConfig {
  kind: ServiceKind
  precheck?: string
  reload: string
  status: string
  tlsEndpoint?: { address: string; port: number; serverName: string }
}

export interface HostTarget {
  certPath: string
  owner?: string
  group?: string
  services: ServiceConfig[]
}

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
  wildcardName: string
  zoneName: string
  zoneId: string
  namecheapAccounts: NamecheapAccount[]
  cloudflareAccounts: CloudflareAccount[]
  namecheapAccountId: string
  cloudflareAccountId: string
  currentCertificateId: string
  pendingCertificateId?: string
  targets: Record<string, HostTarget>
  confirmed: Record<string, string>
}

export interface HostResult {
  status: 'ok' | 'failed'
  at: string
  tls?: 'verified' | 'not checked' | 'mismatch'
  steps: { name: string; status: 'ok' | 'failed'; detail?: string }[]
  error?: string
}

export interface CertificateView {
  version: string
  certificateId: string
  names: string[]
  notBefore: string
  issuedAt: string
  notAfter: string
  targets: string[]
  hosts: Record<string, { status: 'ok' | 'failed'; at: string; tls?: string; steps?: { name: string; status: 'ok' | 'failed'; detail?: string }[]; error?: string }>
  executing: boolean
  current: boolean
  error?: string
}

export interface RunView {
  id: string
  state: 'CSR_GENERATED' | 'REISSUE_SENDING' | 'REISSUE_REQUESTED' | 'DCV_WRITTEN' | 'ISSUED' | 'DOWNLOADED' | 'DCV_CLEANED' | 'DEPLOYING' | 'DONE' | 'ABANDONED'
  startedAt: string
  updatedAt: string
  oldCertificateId: string
  reissueSource: 'current' | 'pending'
  newCertificateId?: string
  csr?: 'owner'
  dcv?: { hostName: string; target: string; fullName: string; recordId?: string; createdByRun?: boolean; creating?: boolean; cleanupError?: string; zoneId?: string }
  waiting?: 'ambiguous' | 'timeout' | 'unexpected-status' | 'key-unreadable'
  certStatus?: { status: string; description: string }
  pollWindowStart?: string
  version?: string
  warnings: string[]
  notices: string[]
  failure?: { step: string; message: string }
  executing: boolean
  steps: { name: string; status: 'ok' | 'running' | 'failed' | 'waiting' | 'pending' }[]
}
