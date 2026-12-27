import { X509Certificate, createHash, createPublicKey, randomBytes, type KeyObject } from 'node:crypto'
import { rootCertificates } from 'node:tls'
import forge from 'node-forge'
import { CertError } from './errors'

const LABEL = '[a-z0-9]([a-z0-9-]*[a-z0-9])?'
const WILDCARD = new RegExp(`^\\*\\.(${LABEL}\\.)+${LABEL}$`, 'i')

/** The configured name must be `*.` followed by a domain. Throws before anything is saved or sent. */
export function checkWildcardName(name: string): string {
  const n = name.trim()
  if (!n.startsWith('*.')) throw new CertError('CONFIG', 'The certificate name must start with "*." (a wildcard)')
  if (!WILDCARD.test(n)) throw new CertError('CONFIG', 'The certificate name is not a valid wildcard domain')
  return n.toLowerCase()
}

/** Upper bound of the pasted or loaded text. */
export const CSR_MAX_BYTES = 64 * 1024

/** Exactly one request block and nothing else: the body admits no "-", so a second block cannot hide inside it. */
const CSR_BLOCK = /^-----BEGIN ((?:NEW )?CERTIFICATE REQUEST)-----\r?\n([A-Za-z0-9+/=\s]+)-----END \1-----$/
const NOT_A_CSR = 'Enter one certificate signing request (CSR) in PEM form and nothing else. Never enter a private key here.'
const UNREADABLE = 'The certificate signing request cannot be read'

/**
 * Subject common names and public key of a request. Read as plain ASN.1 because node-forge's request parser knows RSA
 * only. The request's own signature is not checked. No message quotes the input.
 */
function parseCsr(pem: string): { commonNames: string[]; publicKey: KeyObject } {
  const block = CSR_BLOCK.exec(pem)
  if (!block) throw new CertError('VERIFY', NOT_A_CSR)
  // The text is sent as entered, so all of it has to be the request. Node's decoder stops at "=" and skips the rest:
  // only a body that encodes back to itself was read completely.
  const body = (block[2] as string).replace(/\s/g, '')
  const der = Buffer.from(body, 'base64')
  if (der.toString('base64') !== body) throw new CertError('VERIFY', NOT_A_CSR)
  try {
    const children = (node: forge.asn1.Asn1) => node.value as forge.asn1.Asn1[]
    // throws when bytes remain after the first element
    const request = forge.asn1.fromDer(forge.util.createBuffer(der.toString('binary')))
    // CertificationRequest: request info (version, subject, public key, attributes), signature algorithm, signature
    if (children(request).length !== 3 || children(children(request)[0] as forge.asn1.Asn1).length !== 4) throw new Error('not one request')
    const [, subject, spki] = children(children(request)[0] as forge.asn1.Asn1) as [forge.asn1.Asn1, forge.asn1.Asn1, forge.asn1.Asn1]
    const commonNames = children(subject)
      .flatMap(children)
      .map(children)
      .filter(([oid]) => forge.asn1.derToOid((oid as forge.asn1.Asn1).value as string) === forge.pki.oids.commonName)
      .map(([, value]) => (value as forge.asn1.Asn1).value as string)
    const publicKey = createPublicKey({ key: Buffer.from(forge.asn1.toDer(spki).getBytes(), 'binary'), format: 'der', type: 'spki' })
    return { commonNames, publicKey }
  } catch {
    throw new CertError('VERIFY', UNREADABLE)
  }
}

/**
 * The owner's request as it is stored and sent: the input without surrounding whitespace. Refuses anything that is not
 * one readable request for the configured name.
 */
export function checkOwnerCsr(input: unknown, wildcardName: string): string {
  const name = checkWildcardName(wildcardName)
  if (typeof input !== 'string' || input.trim() === '') throw new CertError('VERIFY', 'Paste or load your certificate signing request (CSR) first')
  if (Buffer.byteLength(input, 'utf8') > CSR_MAX_BYTES) throw new CertError('VERIFY', 'The input is too long for a certificate signing request (at most 64 KB)')
  const pem = input.trim()
  const { commonNames } = parseCsr(pem)
  if (commonNames.length !== 1 || (commonNames[0] as string).toLowerCase() !== name) {
    throw new CertError('VERIFY', `The certificate signing request is for another name. Its common name must be ${name}`)
  }
  return pem
}

const spkiDer = (key: KeyObject): Buffer => key.export({ type: 'spki', format: 'der' })

export interface VerifyInput {
  certificatePem: string
  intermediatePems: string[]
  /** The request the reissue was sent with: the certificate must hold its public key. */
  csrPem: string
  wildcardName: string
  now: Date
  /** Trust roots (PEM). Defaults to the runtime's built-in list. */
  roots?: string[]
}

export interface VerifiedCertificate {
  certificatePem: string
  /** Leaf followed by the intermediates in order, without the root. */
  fullchainPem: string
  fingerprintSha256: string
  notBefore: string
  notAfter: string
  names: string[]
  warnings: string[]
}

const norm = (s: string) => s.replace(/\r/g, '').trim()

function parse(pem: string, what: string): X509Certificate {
  try {
    return new X509Certificate(pem)
  } catch {
    throw new CertError('VERIFY', `${what} is not a valid certificate`)
  }
}

export function sanNames(cert: X509Certificate): string[] {
  const san = cert.subjectAltName
  if (san) return san.split(/,\s*/).filter((p) => p.startsWith('DNS:')).map((p) => p.slice(4).toLowerCase())
  const cn = /CN=([^\n,]+)/.exec(cert.subject)
  return cn ? [(cn[1] as string).toLowerCase()] : []
}

/** `issuer` signed `cert`: issuer name matches and the signature verifies. */
function signedBy(cert: X509Certificate, issuer: X509Certificate): boolean {
  return cert.issuer === issuer.subject && cert.verify(issuer.publicKey)
}

export interface RootCheck {
  endsInRoot: boolean
  reason?: string
}

/**
 * The chain is accepted when any of its certificates is issued by a root in the list, or is itself in it. What follows
 * that certificate (for example a cross-signed root) adds no trust and takes none away.
 */
export function checkRoot(chain: X509Certificate[], roots: string[]): RootCheck {
  const last = chain[chain.length - 1] as X509Certificate
  for (const pem of roots) {
    let root: X509Certificate
    try {
      root = new X509Certificate(pem)
    } catch {
      continue
    }
    if (chain.some((c) => root.fingerprint256 === c.fingerprint256 || signedBy(c, root))) return { endsInRoot: true }
  }
  return { endsInRoot: false, reason: `the chain ends in "${last.issuer.replace(/\n/g, ', ')}", which is not in the trusted root list` }
}

export function checkChain(chain: X509Certificate[], roots: string[]): RootCheck {
  for (let i = 0; i < chain.length - 1; i++) {
    if (!signedBy(chain[i] as X509Certificate, chain[i + 1] as X509Certificate)) {
      return { endsInRoot: false, reason: `certificate ${i + 1} of the chain is not signed by certificate ${i + 2}` }
    }
  }
  return checkRoot(chain, roots)
}

/** Runtime root list as PEM strings. */
export function builtInRoots(): string[] {
  return [...rootCertificates]
}

/** Splits a PEM bundle into its certificates. Used only by tests since the chain check was removed. */
export function splitPem(bundle: string): string[] {
  return bundle.match(/-----BEGIN CERTIFICATE-----[\s\S]+?-----END CERTIFICATE-----/g)?.map(norm) ?? []
}

/**
 * Puts the certificates after the first in order: each one follows the certificate it issued (its subject equals the
 * previous one's issuer). The order in the response is not relied on. Certificates that do not link stay at the end in
 * their given order, where the chain check rejects them.
 */
export function orderChain(chain: X509Certificate[]): X509Certificate[] {
  const [leaf, ...rest] = chain
  if (!leaf) return []
  const ordered = [leaf]
  const remaining = [...rest]
  for (;;) {
    const last = ordered[ordered.length - 1] as X509Certificate
    if (last.subject === last.issuer) break
    const idx = remaining.findIndex((c) => c.subject === last.issuer)
    if (idx < 0) break
    ordered.push(...remaining.splice(idx, 1))
  }
  return [...ordered, ...remaining]
}

/**
 * Everything that must hold before a certificate becomes the current one. Throws CertError('VERIFY') with the reason.
 * The bare domain missing from the names is only a warning.
 */
export function verifyCertificate(input: VerifyInput): VerifiedCertificate {
  const wildcard = checkWildcardName(input.wildcardName)
  const leaf = parse(input.certificatePem, 'the certificate')
  const chain = orderChain([leaf, ...input.intermediatePems.map((p, i) => parse(p, `intermediate ${i + 1}`))])

  if (!spkiDer(leaf.publicKey).equals(spkiDer(parseCsr(input.csrPem.trim()).publicKey))) {
    throw new CertError('VERIFY', 'the certificate does not match the certificate signing request')
  }

  const names = sanNames(leaf)
  if (!names.includes(wildcard)) throw new CertError('VERIFY', `the certificate does not list the name ${wildcard}`)

  const now = input.now.getTime()
  for (const [i, c] of chain.entries()) {
    if (now < new Date(c.validFrom).getTime() || now > new Date(c.validTo).getTime()) {
      throw new CertError('VERIFY', i === 0 ? 'the certificate is outside its validity period' : `intermediate ${i} is outside its validity period`)
    }
  }

  const result = checkChain(chain, input.roots ?? builtInRoots())
  if (!result.endsInRoot) throw new CertError('VERIFY', result.reason ?? 'the chain is not trusted')

  const bare = wildcard.slice(2)
  const warnings: string[] = []
  if (!names.includes(bare)) warnings.push(`The certificate does not cover the bare domain ${bare}; visits to it will show a certificate error.`)

  // a self-issued last certificate is a root: the full chain does not carry it
  const served = chain.filter((c, i) => i === 0 || !(c.issuer === c.subject))
  return {
    certificatePem: norm(leaf.toString()),
    fullchainPem: served.map((c) => norm(c.toString())).join('\n') + '\n',
    fingerprintSha256: createHash('sha256').update(leaf.raw).digest('hex'),
    notBefore: new Date(leaf.validFrom).toISOString(),
    notAfter: new Date(leaf.validTo).toISOString(),
    names,
    warnings
  }
}

/** A random hex id for runs. */
export function newId(): string {
  return randomBytes(8).toString('hex')
}
