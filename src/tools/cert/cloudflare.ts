import { CloudflareError } from './errors'

export interface DnsRecord {
  id: string
  name: string
  content: string
}

/** What the workflow needs from Cloudflare. */
export interface CloudflareApi {
  findCname(fullName: string): Promise<DnsRecord | undefined>
  createCname(fullName: string, target: string): Promise<DnsRecord>
  deleteRecord(id: string): Promise<void>
}

export interface CloudflareDeps {
  baseUrl: string
  zoneId: string
  getToken: () => Promise<string>
  onToken?: (token: string) => void
  fetch?: typeof fetch
  timeoutMs?: number
}

/** The record name must be a full domain name: a relative name gets the zone appended, a trailing dot is removed. */
export function fullRecordName(hostName: string, zoneName: string): string {
  const h = hostName.trim().replace(/\.$/, '').toLowerCase()
  const z = zoneName.trim().replace(/\.$/, '').toLowerCase()
  if (h === z || h.endsWith(`.${z}`)) return h
  return `${h}.${z}`
}

const norm = (v: string) => v.trim().replace(/\.$/, '').toLowerCase()

export class CloudflareClient implements CloudflareApi {
  constructor(private readonly d: CloudflareDeps) {}

  private async call(method: string, path: string, body?: unknown): Promise<unknown> {
    const token = await this.d.getToken()
    this.d.onToken?.(token)
    let res: Response
    try {
      res = await (this.d.fetch ?? fetch)(`${this.d.baseUrl}/zones/${encodeURIComponent(this.d.zoneId)}/dns_records${path}`, {
        method,
        headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(this.d.timeoutMs ?? 30_000)
      })
    } catch {
      throw new CloudflareError('NETWORK', 'the request to Cloudflare failed (network or timeout)', undefined, true)
    }
    if (res.status === 429) throw new CloudflareError('HTTP', 'Cloudflare rate limit reached (HTTP 429); try again later', 429, true)
    let json: unknown
    try {
      json = await res.json()
    } catch {
      throw new CloudflareError('PARSE', `Cloudflare answered HTTP ${res.status} without a JSON body`)
    }
    const j = json as { success?: unknown; errors?: { code?: number; message?: string }[]; result?: unknown }
    if (j.success !== true) {
      const first = Array.isArray(j.errors) ? j.errors[0] : undefined
      throw new CloudflareError('API', `Cloudflare error ${first?.code ?? res.status}: ${first?.message ?? 'request failed'}`, first?.code)
    }
    return j.result
  }

  async findCname(fullName: string): Promise<DnsRecord | undefined> {
    const result = (await this.call('GET', `?type=CNAME&name.exact=${encodeURIComponent(fullName)}`)) as unknown
    if (!Array.isArray(result)) throw new CloudflareError('PARSE', 'Cloudflare list result is not an array')
    const rec = result.find((r) => typeof r?.name === 'string' && norm(r.name) === norm(fullName)) as DnsRecord | undefined
    return rec ? { id: String(rec.id), name: rec.name, content: rec.content } : undefined
  }

  async createCname(fullName: string, target: string): Promise<DnsRecord> {
    const r = (await this.call('POST', '', {
      type: 'CNAME',
      name: fullName,
      content: target,
      ttl: 60,
      proxied: false,
      comment: 'created by Hangar 6½ for certificate validation'
    })) as DnsRecord | undefined
    if (!r || typeof r.id !== 'string') throw new CloudflareError('PARSE', 'Cloudflare create result has no id')
    return { id: r.id, name: r.name, content: r.content }
  }

  async deleteRecord(id: string): Promise<void> {
    await this.call('DELETE', `/${encodeURIComponent(id)}`)
  }

  /** Same content (ignoring case and a trailing dot) counts as "the same record". */
  static sameContent(a: string, b: string): boolean {
    return norm(a) === norm(b)
  }
}
