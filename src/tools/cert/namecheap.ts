import { XMLParser } from 'fast-xml-parser'
import { NamecheapError } from './errors'

export interface NamecheapSettings {
  baseUrl: string
  apiUser: string
  userName: string
  clientIp: string
}

export interface DcvRecord {
  hostName: string
  target: string
}

export interface ReissueResult extends DcvRecord {
  certificateId: string
}

export interface CertificateInfo {
  status: string
  statusDescription: string
  replacedBy?: string
  certificate?: string
  intermediates?: string[]
}

/** What the workflow needs from Namecheap. */
export interface NamecheapApi {
  reissue(certificateId: string, csrPem: string): Promise<ReissueResult>
  getInfo(certificateId: string, withCertificate: boolean): Promise<CertificateInfo>
  editDcvMethod(certificateId: string): Promise<DcvRecord>
}

type Obj = Record<string, unknown>

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  removeNSPrefix: true,
  parseTagValue: false,
  parseAttributeValue: false,
  trimValues: true,
  isArray: (name) => name === 'Error' || name === 'Certificate' || name === 'DNS'
})

const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v)

/** Returns the child element or fails naming it. Never substitutes a default. */
function need(parent: unknown, name: string, where: string): unknown {
  if (!isObj(parent) || !(name in parent)) throw new NamecheapError('PARSE', `response lacks element ${where}${name}`)
  return parent[name]
}

function needText(parent: unknown, name: string, where: string): string {
  const v = need(parent, name, where)
  const text = isObj(v) ? v['#text'] : v
  if (typeof text !== 'string' || text.trim() === '') throw new NamecheapError('PARSE', `element ${where}${name} is empty`)
  return text.trim()
}

function needAttr(node: unknown, name: string, where: string): string {
  const v = isObj(node) ? node[`@_${name}`] : undefined
  if (typeof v !== 'string' || v.trim() === '') throw new NamecheapError('PARSE', `response lacks attribute ${where}@${name}`)
  return v.trim()
}

function optAttr(node: unknown, name: string): string | undefined {
  const v = isObj(node) ? node[`@_${name}`] : undefined
  return typeof v === 'string' && v.trim() !== '' ? v.trim() : undefined
}

/** Parses the envelope. Throws NamecheapError('API') for Status other than OK, 'PARSE' for unknown structure. */
export function parseEnvelope(xml: string, command: string): Obj {
  let doc: unknown
  try {
    doc = parser.parse(xml)
  } catch {
    throw new NamecheapError('PARSE', 'response is not valid XML')
  }
  const root = need(doc, 'ApiResponse', '')
  const status = needAttr(root, 'Status', 'ApiResponse')
  if (status.toUpperCase() !== 'OK') {
    const errors = isObj(root) ? root['Errors'] : undefined
    const list = isObj(errors) && Array.isArray(errors['Error']) ? (errors['Error'] as unknown[]) : []
    const first = list[0]
    const number = optAttr(first, 'Number')
    const text = isObj(first) && typeof first['#text'] === 'string' ? first['#text'] : typeof first === 'string' ? first : 'no error text'
    throw new NamecheapError('API', `Namecheap error ${number ?? '?'}: ${text}`, number)
  }
  const response = need(root, 'CommandResponse', 'ApiResponse/')
  const type = optAttr(response, 'Type')
  if (type !== undefined && type.toLowerCase() !== command.toLowerCase()) {
    throw new NamecheapError('PARSE', `response is for ${type}, expected ${command}`)
  }
  return response as Obj
}

function parseDcv(node: unknown, where: string): DcvRecord {
  const dcv = need(node, 'DNSDCValidation', where)
  if (needAttr(dcv, 'ValueAvailable', `${where}DNSDCValidation`).toLowerCase() !== 'true') {
    throw new NamecheapError('PARSE', 'Namecheap reports no CNAME validation values (ValueAvailable is not true)')
  }
  const dns = need(dcv, 'DNS', `${where}DNSDCValidation/`)
  if (!Array.isArray(dns) || dns.length === 0) throw new NamecheapError('PARSE', `response lacks element ${where}DNSDCValidation/DNS`)
  return { hostName: needText(dns[0], 'HostName', 'DNS/'), target: needText(dns[0], 'Target', 'DNS/') }
}

export function parseReissue(xml: string): ReissueResult {
  const response = parseEnvelope(xml, 'namecheap.ssl.reissue')
  const result = need(response, 'SSLReissueResult', 'CommandResponse/')
  return { certificateId: needAttr(result, 'ID', 'SSLReissueResult'), ...parseDcv(result, 'SSLReissueResult/') }
}

export function parseEditDcv(xml: string): DcvRecord {
  const response = parseEnvelope(xml, 'namecheap.ssl.editDCVMethod')
  return parseDcv(need(response, 'SSLEditDCVMethodResult', 'CommandResponse/'), 'SSLEditDCVMethodResult/')
}

export function parseGetInfo(xml: string, withCertificate: boolean): CertificateInfo {
  const response = parseEnvelope(xml, 'namecheap.ssl.getInfo')
  const result = need(response, 'SSLGetInfoResult', 'CommandResponse/')
  const info: CertificateInfo = {
    status: needAttr(result, 'Status', 'SSLGetInfoResult'),
    statusDescription: optAttr(result, 'StatusDescription') ?? '',
    replacedBy: optAttr(result, 'ReplacedBy')
  }
  if (withCertificate) {
    const details = need(result, 'CertificateDetails', 'SSLGetInfoResult/')
    const leaf = need(details, 'Certificates', 'CertificateDetails/')
    const leafList = need(leaf, 'Certificate', 'Certificates/')
    if (!Array.isArray(leafList) || leafList.length !== 1) throw new NamecheapError('PARSE', 'expected exactly one element Certificates/Certificate')
    info.certificate = textOf(leafList[0], 'Certificates/Certificate')
    info.intermediates = parseIntermediates(details, leaf)
  }
  return info
}

/** Element names only: responses are not logged, so an unknown shape must be recognisable from the message alone. */
const childNames = (node: unknown) => (isObj(node) ? Object.keys(node).filter((k) => !k.startsWith('@_') && k !== '#text') : []).join(', ') || 'none'

/**
 * The response shape is not verified against Namecheap's documentation, so the container is read inside `Certificates`
 * or beside it, and an entry is either the PEM text or holds it in a child `Certificate`.
 */
function parseIntermediates(details: unknown, certificates: unknown): string[] {
  const path = 'CertificateDetails/Certificates/CaCertificates'
  const missing = (what: string) =>
    new NamecheapError('PARSE', `response lacks element ${what} (under CertificateDetails: ${childNames(details)}; under Certificates: ${childNames(certificates)})`)
  const holder = [certificates, details].find((n): n is Obj => isObj(n) && 'CaCertificates' in n)
  if (!holder) throw missing(path)
  const container = holder['CaCertificates']
  const entries = isObj(container) ? container['Certificate'] : undefined
  if (!Array.isArray(entries) || entries.length === 0) throw missing(`${path}/Certificate`)
  return entries.map((entry: unknown) => {
    const inner = isObj(entry) ? entry['Certificate'] : undefined
    const node: unknown = Array.isArray(inner) && inner.length === 1 ? inner[0] : entry
    const text = isObj(node) ? node['#text'] : node
    // spaces before the last step: the log redactor masks any run of 64 or more base64 characters, and `/` is one
    if (typeof text !== 'string' || !text.includes('BEGIN CERTIFICATE')) throw missing(`${path}/Certificate > Certificate`)
    return text.trim()
  })
}

function textOf(node: unknown, where: string): string {
  const t = isObj(node) ? node['#text'] : node
  if (typeof t !== 'string' || !t.includes('BEGIN CERTIFICATE')) throw new NamecheapError('PARSE', `element ${where} holds no certificate`)
  return t.trim()
}

export interface NamecheapDeps {
  settings: NamecheapSettings
  getApiKey: () => Promise<string>
  fetch?: typeof fetch
  /** Registers the key with the redactor so errors and logs mask it. */
  onKey?: (key: string) => void
  timeoutMs?: number
  /** Only the command name, certificate id and outcome are reported here; never the URL or body. */
  log?: (message: string) => void
}

/**
 * Namecheap client. Parameters go in a POST form body (assumption U7), so the key is not in a URL.
 * Nothing about the request (URL, body) is logged or placed in an error message.
 */
export class NamecheapClient implements NamecheapApi {
  constructor(private readonly d: NamecheapDeps) {}

  private async call(command: string, certificateId: string, params: Record<string, string>): Promise<string> {
    const key = await this.d.getApiKey()
    this.d.onKey?.(key)
    const body = new URLSearchParams({
      ApiUser: this.d.settings.apiUser,
      ApiKey: key,
      UserName: this.d.settings.userName,
      ClientIp: this.d.settings.clientIp,
      Command: command,
      CertificateID: certificateId,
      ...params
    })
    const doFetch = this.d.fetch ?? fetch
    let res: Response
    try {
      res = await doFetch(this.d.settings.baseUrl, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: body.toString(),
        signal: AbortSignal.timeout(this.d.timeoutMs ?? 30_000)
      })
    } catch {
      this.d.log?.(`${command} certificate=${certificateId} outcome=network-error`)
      throw new NamecheapError('NETWORK', 'the request to Namecheap failed (network or timeout)')
    }
    const text = await res.text()
    if (!res.ok) {
      this.d.log?.(`${command} certificate=${certificateId} outcome=http-${res.status}`)
      throw new NamecheapError('HTTP', `Namecheap answered HTTP ${res.status}`)
    }
    this.d.log?.(`${command} certificate=${certificateId} outcome=received`)
    return text
  }

  async reissue(certificateId: string, csrPem: string): Promise<ReissueResult> {
    const xml = await this.call('namecheap.ssl.reissue', certificateId, { CSR: csrPem, DNSDCValidation: 'true' })
    return parseReissue(xml)
  }

  async getInfo(certificateId: string, withCertificate: boolean): Promise<CertificateInfo> {
    const params: Record<string, string> = withCertificate ? { Returncertificate: 'true', Returntype: 'Individual' } : {}
    return parseGetInfo(await this.call('namecheap.ssl.getInfo', certificateId, params), withCertificate)
  }

  async editDcvMethod(certificateId: string): Promise<DcvRecord> {
    return parseEditDcv(await this.call('namecheap.ssl.editDCVMethod', certificateId, { DCVMethod: 'CNAME_CSR_HASH' }))
  }
}
