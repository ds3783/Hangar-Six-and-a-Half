import { domainToASCII } from 'node:url'

/**
 * One function for the name of a domain, used for new folder identifiers and for old folder names during migration, so
 * one domain has exactly one folder: trim, lower case, remove one trailing dot; a leading `*.` is kept as written and the
 * rest is converted to ASCII (internationalized names); when the conversion gives nothing, the lower-cased text is kept.
 */
export function normalizeDomain(raw: string): string {
  let text = raw.trim().toLowerCase()
  if (text.endsWith('.')) text = text.slice(0, -1)
  const wildcard = text.startsWith('*.')
  const rest = wildcard ? text.slice(2) : text
  const ascii = domainToASCII(rest)
  return (wildcard ? '*.' : '') + (ascii === '' ? rest : ascii)
}
