const FIELD_LABELS: Record<string, string> = {
  wildcardName: 'Wildcard name',
  currentCertificateId: 'Current Namecheap certificate id',
  zoneName: 'Cloudflare zone name',
  zoneId: 'Cloudflare zone id'
}
const ACCOUNT_LABELS: Record<string, string> = {
  apiUser: 'Namecheap username',
  userName: 'Command user name',
  clientIp: 'Allowlisted public IPv4 of this computer',
  baseUrl: 'API URL'
}
const TARGET_LABELS: Record<string, string> = {
  certPath: 'Certificate path',
  owner: 'Owner',
  group: 'Group'
}
const SERVICE_LABELS: Record<string, string> = { precheck: 'Pre-check command', reload: 'Reload or restart command', status: 'Status command', tlsEndpoint: 'TLS endpoint', kind: 'Service kind' }

/** The words a warning entry starts with: the label of the field the owner sees, and the host name for a deployment target value. Unknown keys stay as they are. */
export function warningLabel(key: string, hostName: (id: string) => string): string {
  if (FIELD_LABELS[key]) return FIELD_LABELS[key] as string
  const p = key.split('.')
  if (p[0] === 'namecheap' && p.length === 3 && ACCOUNT_LABELS[p[2] as string]) return p[2] === 'baseUrl' ? 'Namecheap API URL' : (ACCOUNT_LABELS[p[2] as string] as string)
  if (p[0] === 'cloudflare' && p.length === 3 && p[2] === 'baseUrl') return 'Cloudflare API URL'
  if (p[0] === 'targets' && p.length === 3 && TARGET_LABELS[p[2] as string]) return `${TARGET_LABELS[p[2] as string]} (host ${hostName(p[1] as string)})`
  if (p[0] === 'targets' && p.length === 5 && p[3] !== undefined && SERVICE_LABELS[p[4] as string]) return `${SERVICE_LABELS[p[4] as string]}, service ${Number(p[3]) + 1} (host ${hostName(p[1] as string)})`
  return key
}
