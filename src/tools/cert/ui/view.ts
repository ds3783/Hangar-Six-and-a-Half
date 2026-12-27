import type { CertConfig } from './types'

export interface CredentialStatus {
  isSet: boolean
}

export interface CredentialOutcome {
  outcome: 'stored' | 'removed' | 'failed'
  message?: string
}

/** What `getConfig` and the writing channels of the configuration answer. */
export interface ConfigView {
  config: CertConfig
  targets: Record<string, { text: string; digest: string; confirmed: boolean }>
  /** Per provider and account id: only whether the credential is set. */
  credentials: { namecheap: Record<string, CredentialStatus>; cloudflare: Record<string, CredentialStatus> }
  /** Warnings from the tool, by the key of the field; none for a configuration that was never saved. */
  warnings: Record<string, string>
  /** Only in the answer to a save. */
  result?: { kept: string[]; credentials: { namecheap?: CredentialOutcome; cloudflare?: CredentialOutcome } }
}
