import { generateKeyPairSync, sign } from 'node:crypto'
import forge from 'node-forge'

export interface Cert {
  cert: forge.pki.Certificate
  key: forge.pki.rsa.PrivateKey
  pem: string
  keyPem: string
}

const pem = (c: forge.pki.Certificate) => forge.pki.certificateToPem(c).trim()

let serial = 1
function make(opts: {
  cn: string
  issuer?: Cert
  sans?: string[]
  isCa?: boolean
  notBefore?: Date
  notAfter?: Date
  key?: forge.pki.rsa.KeyPair
  /** sign with this key instead of the issuer's (produces a broken signature) */
  signWith?: forge.pki.rsa.PrivateKey
  issuerCn?: string
}): Cert {
  const keys = opts.key ?? forge.pki.rsa.generateKeyPair({ bits: 2048, e: 0x10001 })
  const cert = forge.pki.createCertificate()
  cert.publicKey = keys.publicKey
  cert.serialNumber = String(serial++).padStart(4, '0')
  cert.validity.notBefore = opts.notBefore ?? new Date(Date.now() - 24 * 3600_000)
  cert.validity.notAfter = opts.notAfter ?? new Date(Date.now() + 90 * 24 * 3600_000)
  cert.setSubject([{ name: 'commonName', value: opts.cn }])
  cert.setIssuer(opts.issuer ? opts.issuer.cert.subject.attributes : [{ name: 'commonName', value: opts.issuerCn ?? opts.cn }])
  const ext: object[] = [{ name: 'basicConstraints', cA: !!opts.isCa }]
  if (opts.sans) ext.push({ name: 'subjectAltName', altNames: opts.sans.map((v) => ({ type: 2, value: v })) })
  cert.setExtensions(ext)
  cert.sign(opts.signWith ?? opts.issuer?.key ?? keys.privateKey, forge.md.sha256.create())
  return { cert, key: keys.privateKey, pem: pem(cert), keyPem: forge.pki.privateKeyToPem(keys.privateKey) }
}

/** A throw-away three-level PKI for tests. Key generation is slow, so root and intermediate are shared. */
export function makeAuthority(prefix = 'Test') {
  const root = make({ cn: `${prefix} Root CA`, isCa: true, notAfter: new Date(Date.now() + 3650 * 24 * 3600_000) })
  const intermediate = make({ cn: `${prefix} Intermediate CA`, issuer: root, isCa: true, notAfter: new Date(Date.now() + 1800 * 24 * 3600_000) })
  const issueLeaf = (o: { sans?: string[]; cn?: string; notBefore?: Date; notAfter?: Date; key?: forge.pki.rsa.KeyPair; issuer?: Cert; signWith?: forge.pki.rsa.PrivateKey } = {}) =>
    make({
      cn: o.cn ?? '*.example.com',
      sans: o.sans ?? ['*.example.com', 'example.com'],
      issuer: o.issuer ?? intermediate,
      notBefore: o.notBefore,
      notAfter: o.notAfter,
      key: o.key,
      signWith: o.signWith
    })
  return { root, intermediate, issueLeaf, makeCa: (cn: string, issuer?: Cert) => make({ cn, issuer, isCa: true }) }
}

/** A PKCS#10 request for `key`, as the owner would bring it. */
export function makeCsr(key: forge.pki.rsa.KeyPair, cn = '*.example.com'): string {
  const csr = forge.pki.createCertificationRequest()
  csr.publicKey = key.publicKey
  csr.setSubject([{ name: 'commonName', value: cn }])
  csr.sign(key.privateKey, forge.md.sha256.create())
  return forge.pki.certificationRequestToPem(csr).trim()
}

/** An EC P-256 request. node-forge cannot make one, so its ASN.1 is assembled here and signed with Node. */
export function makeEcCsr(cn = '*.example.com', { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' })): string {
  const { Class, Type } = forge.asn1
  const node = (type: number, value: string | forge.asn1.Asn1[], tagClass: number = Class.UNIVERSAL) => forge.asn1.create(tagClass, type, Array.isArray(value), value)
  const fromDer = (der: Buffer) => forge.asn1.fromDer(forge.util.createBuffer(der.toString('binary')))
  const toDer = (n: forge.asn1.Asn1) => Buffer.from(forge.asn1.toDer(n).getBytes(), 'binary')
  const oid = (id: string) => node(Type.OID, forge.asn1.oidToDer(id).getBytes())
  const name = node(Type.SEQUENCE, [node(Type.SET, [node(Type.SEQUENCE, [oid(forge.pki.oids.commonName as string), node(Type.UTF8, cn)])])])
  const info = node(Type.SEQUENCE, [node(Type.INTEGER, '\x00'), name, fromDer(publicKey.export({ type: 'spki', format: 'der' })), node(0, [], Class.CONTEXT_SPECIFIC)])
  const signature = sign('sha256', toDer(info), privateKey)
  const csr = node(Type.SEQUENCE, [info, node(Type.SEQUENCE, [oid('1.2.840.10045.4.3.2')]), node(Type.BITSTRING, '\x00' + signature.toString('binary'))])
  const body = toDer(csr).toString('base64').replace(/.{64}/g, '$&\n').trimEnd()
  return `-----BEGIN CERTIFICATE REQUEST-----\n${body}\n-----END CERTIFICATE REQUEST-----`
}

/** An EC request and a certificate for its key: `template` with the public key replaced, signed again by `issuer`. */
export function makeEcRequestAndLeaf(template: Cert, issuer: Cert): { csrPem: string; leafPem: string } {
  const keys = generateKeyPairSync('ec', { namedCurve: 'prime256v1' })
  const fromDer = (der: Buffer) => forge.asn1.fromDer(forge.util.createBuffer(der.toString('binary')))
  const toDer = (n: forge.asn1.Asn1) => Buffer.from(forge.asn1.toDer(n).getBytes(), 'binary')
  const certificate = forge.pki.certificateToAsn1(template.cert)
  const [tbs, , signature] = certificate.value as [forge.asn1.Asn1, forge.asn1.Asn1, forge.asn1.Asn1]
  // version, serial, signature algorithm, issuer, validity, subject, public key, extensions
  ;(tbs.value as forge.asn1.Asn1[])[6] = fromDer(keys.publicKey.export({ type: 'spki', format: 'der' }))
  signature.value = '\x00' + sign('sha256', toDer(tbs), issuer.keyPem).toString('binary')
  const body = toDer(certificate).toString('base64').replace(/.{64}/g, '$&\n').trimEnd()
  return { csrPem: makeEcCsr('*.example.com', keys), leafPem: `-----BEGIN CERTIFICATE-----\n${body}\n-----END CERTIFICATE-----` }
}

export function keyPair() {
  return forge.pki.rsa.generateKeyPair({ bits: 2048, e: 0x10001 })
}
export { forge }
