import type { CipherApi } from '../../src/main/tools'
import { emptyConfig, type CertConfig, type HostTarget } from '../../src/tools/cert/config'

/** A cipher that binds data to a key and a name; another key or name cannot decrypt (stands in for a password reset). */
export function makeCipher(keyId = 'k1'): CipherApi {
  return {
    encrypt: (name, data) => Buffer.concat([Buffer.from(`${keyId}|${name}|`), data.map((b) => b ^ 0x21)]),
    decrypt: (name, data) => {
      const prefix = Buffer.from(`${keyId}|${name}|`)
      if (!data.subarray(0, prefix.length).equals(prefix)) throw new Error('cannot decrypt')
      return Buffer.from(data.subarray(prefix.length).map((b) => b ^ 0x21))
    }
  }
}

export const target = (over: Partial<HostTarget> = {}): HostTarget => ({
  certPath: '/etc/ssl/site/fullchain.pem',
  services: [],
  ...over
})

export function validConfig(over: Partial<CertConfig> = {}): CertConfig {
  return {
    ...emptyConfig(),
    wildcardName: '*.example.com',
    zoneName: 'example.com',
    zoneId: 'zone12345678',
    namecheapAccounts: [{ id: 'main', baseUrl: 'https://api.namecheap.com/xml.response', apiUser: 'apiuser', userName: 'owner', clientIp: '192.0.2.5' }],
    currentCertificateId: '1001',
    targets: { h1: target() },
    ...over
  }
}

/**
 * The configuration as the versions before `tool-secrets` stored it (version 1: one `namecheap` and one `cloudflare` object).
 * For the conversion tests only; nothing reads this shape any more.
 */
export function validConfigV1(over: Record<string, unknown> = {}): Record<string, unknown> {
  const v2 = validConfig() as unknown as Record<string, unknown>
  const { namecheapAccounts, cloudflareAccounts, namecheapAccountId, cloudflareAccountId, ...rest } = v2
  void namecheapAccounts
  void cloudflareAccounts
  void namecheapAccountId
  void cloudflareAccountId
  return {
    ...rest,
    version: 1,
    namecheap: { baseUrl: 'https://api.namecheap.com/xml.response', apiUser: 'apiuser', userName: 'owner', clientIp: '192.0.2.5' },
    cloudflare: { baseUrl: 'https://api.cloudflare.com/client/v4' },
    ...over
  }
}
