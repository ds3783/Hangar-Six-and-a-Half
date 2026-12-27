export const REDACTED = '[REDACTED]'

const PEM_BLOCK = /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z0-9 ]*PRIVATE KEY-----|$)/g
const URL_CREDENTIALS = /([a-z][a-z0-9+.-]*:\/\/)[^\s/@:]+:[^\s/@]+@/gi
const QUERY_PARAM = /([?&;\s]|^)((?:api[_-]?key|token|password)=)[^&\s"'#]*/gi
// The whole header value: to the closing quote inside JSON, otherwise to the end of the line.
const AUTH_HEADER_JSON = /("authorization"\s*:\s*")[^"]*(")/gi
const AUTH_HEADER = /(authorization\s*[:=]\s*)[^\r\n]*/gi

/**
 * The forms in which one secret can appear in text: as it is, and URL-encoded (upper- and lower-case percent escapes,
 * and with "+" for a space), for example inside a request URL echoed by a server.
 */
export function secretForms(value: string): string[] {
  const encoded = encodeURIComponent(value)
  const forms = new Set([value])
  if (encoded !== value) {
    forms.add(encoded)
    forms.add(encoded.replace(/%[0-9A-F]{2}/g, (m) => m.toLowerCase()))
    forms.add(encoded.replace(/%20/g, '+'))
  }
  return [...forms]
}

/**
 * Removes secrets from text before it is logged or leaves the main process.
 * Order: exact registered values first, then pattern rules.
 */
export class Redactor {
  /** Registered value -> how many registrations hold it (a value can be registered by several owners). */
  private readonly values = new Map<string, number>()

  /** Register a secret value; shorter values are ignored to avoid damaging unrelated text. */
  register(value: string): void {
    if (value.length < 6) return
    for (const v of secretForms(value)) this.values.set(v, (this.values.get(v) ?? 0) + 1)
  }

  /** Drops one registration of a value; it stays masked while any other registration of the same value remains. */
  unregister(value: string): void {
    if (value.length < 6) return
    for (const v of secretForms(value)) {
      const n = this.values.get(v)
      if (n === undefined) continue
      if (n <= 1) this.values.delete(v)
      else this.values.set(v, n - 1)
    }
  }

  redact(input: string): string {
    let out = input
    // Longest first so a value that contains another is replaced whole.
    for (const v of [...this.values.keys()].sort((a, b) => b.length - a.length)) {
      out = out.split(v).join(REDACTED)
    }
    out = out.replace(PEM_BLOCK, REDACTED)
    out = out.replace(URL_CREDENTIALS, `$1${REDACTED}@`)
    out = out.replace(QUERY_PARAM, `$1$2${REDACTED}`)
    out = out.replace(AUTH_HEADER_JSON, `$1${REDACTED}$2`)
    out = out.replace(AUTH_HEADER, (match, prefix: string) =>
      match.slice(prefix.length).startsWith(REDACTED) ? match : `${prefix}${REDACTED}`
    )
    return out
  }
}
