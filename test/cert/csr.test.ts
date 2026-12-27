import { X509Certificate } from 'node:crypto'
import { beforeAll, describe, expect, it } from 'vitest'
import { CertError } from '../../src/tools/cert/errors'
import { CSR_MAX_BYTES, checkOwnerCsr, checkWildcardName, splitPem, verifyCertificate } from '../../src/tools/cert/csr'
import { forge, keyPair, makeAuthority, makeCsr, makeEcCsr, makeEcRequestAndLeaf } from '../helpers/pki'

const WILD = '*.example.com'
let ca: ReturnType<typeof makeAuthority>
let other: ReturnType<typeof makeAuthority>
let leafKey: ReturnType<typeof keyPair>
let leafKeyPem: string
let csrPem: string

beforeAll(() => {
  ca = makeAuthority('Alpha')
  other = makeAuthority('Beta')
  leafKey = keyPair()
  leafKeyPem = forge.pki.privateKeyToPem(leafKey.privateKey)
  csrPem = makeCsr(leafKey)
}, 120_000)

const verify = (over: Partial<Parameters<typeof verifyCertificate>[0]> & { leaf?: { pem: string } } = {}) =>
  verifyCertificate({
    certificatePem: over.leaf?.pem ?? ca.issueLeaf({ key: leafKey }).pem,
    intermediatePems: [ca.intermediate.pem],
    csrPem,
    wildcardName: WILD,
    now: new Date(),
    roots: [ca.root.pem],
    ...over
  })

const failure = (fn: () => unknown): string => {
  try {
    fn()
  } catch (e) {
    expect(e).toBeInstanceOf(CertError)
    expect((e as CertError).kind).toBe('VERIFY')
    return (e as Error).message
  }
  throw new Error('expected a verification failure')
}

describe('wildcard name', () => {
  it('must start with "*." and be a valid domain; checked before anything is sent', () => {
    expect(checkWildcardName('*.example.com')).toBe('*.example.com')
    expect(checkWildcardName(' *.Sub.Example.com ')).toBe('*.sub.example.com')
    for (const bad of ['example.com', '*example.com', '*.', '*.com', '*.*.example.com', 'foo.*.example.com', '*.exa mple.com', '*.-bad.example.com', '']) {
      expect(() => checkWildcardName(bad), bad).toThrowError(CertError)
    }
    expect(() => checkOwnerCsr('', 'example.com')).toThrowError(/must start with/)
  })
})

describe("the owner's CSR", () => {
  const refused = (input: unknown) => failure(() => checkOwnerCsr(input, WILD))

  it('takes an RSA or EC request for the configured name, under either label, unchanged apart from surrounding whitespace', () => {
    for (const pem of [csrPem, csrPem.replace(/CERTIFICATE REQUEST/g, 'NEW CERTIFICATE REQUEST'), makeEcCsr(), makeCsr(leafKey, '*.EXAMPLE.com')]) {
      expect(checkOwnerCsr(`\n  ${pem}\r\n\n`, WILD)).toBe(pem)
    }
  })

  it('refuses another common name, an empty input and a broken request', () => {
    expect(refused(makeCsr(leafKey, '*.other.org'))).toMatch(/another name/)
    expect(refused(makeCsr(leafKey, 'example.com'))).toMatch(/another name/)
    expect(refused(makeEcCsr('*.other.org'))).toMatch(/another name/)
    for (const empty of ['', '  \n ', undefined, 7]) expect(refused(empty)).toMatch(/first/)
    expect(refused('-----BEGIN CERTIFICATE REQUEST-----\nQ1NS\n-----END CERTIFICATE REQUEST-----')).toMatch(/cannot be read/)
    expect(refused(csrPem.slice(0, 200))).toMatch(/PEM form/)
    expect(refused('x'.repeat(CSR_MAX_BYTES + 1))).toMatch(/too long/)
  })

  it('refuses a private key alone or beside a request, and anything else around it, without quoting the input', () => {
    for (const input of [leafKeyPem, `${leafKeyPem}\n${csrPem}`, `${csrPem}\n${leafKeyPem}`, `${csrPem}\n${csrPem}`, `note ${csrPem}`, ca.intermediate.pem]) {
      const message = refused(input)
      expect(message).toMatch(/Never enter a private key/)
      expect(message).not.toContain('BEGIN')
      expect(message).not.toContain(input.split('\n')[1] as string)
    }
  })

  it('refuses anything typed inside the block, also after the base64 padding', () => {
    // EC signatures vary in length: take a request whose body ends in "="
    let padded = makeEcCsr()
    while (!/=\n-----END/.test(padded)) padded = makeEcCsr()
    const keyBody = leafKeyPem.replace(/-----[^-]+-----/g, '').trim()
    for (const base of [padded, csrPem]) {
      for (const extra of [keyBody, 'some text', 'QUJD', '=', 'QQ==']) {
        const input = base.replace('\n-----END', `\n${extra}\n-----END`)
        const message = refused(input)
        expect(message, extra).not.toContain(extra.split('\n')[0] as string)
      }
    }
  })

  it('refuses a body that decodes to a request followed by, or holding, further data', () => {
    const der = Buffer.from(csrPem.replace(/-----[^-]+-----|\s/g, ''), 'base64')
    const wrap = (bytes: Buffer) => `-----BEGIN CERTIFICATE REQUEST-----\n${bytes.toString('base64')}\n-----END CERTIFICATE REQUEST-----`
    expect(checkOwnerCsr(wrap(der), WILD)).toBeTruthy()
    refused(wrap(Buffer.concat([der, Buffer.from('extra')])))
    refused(wrap(Buffer.concat([der, der])))
    const outer = forge.asn1.fromDer(forge.util.createBuffer(der.toString('binary')))
    ;(outer.value as forge.asn1.Asn1[]).push(forge.asn1.create(forge.asn1.Class.UNIVERSAL, forge.asn1.Type.UTF8, false, 'extra'))
    refused(wrap(Buffer.from(forge.asn1.toDer(outer).getBytes(), 'binary')))
  })
})

describe('certificate verification', () => {
  it('accepts a matching, valid certificate whose chain ends below a trusted root; fullchain = leaf + intermediates, without the root', () => {
    const v = verify()
    expect(v.names).toEqual(['*.example.com', 'example.com'])
    expect(v.warnings).toEqual([])
    const pems = splitPem(v.fullchainPem)
    expect(pems).toHaveLength(2)
    expect(new X509Certificate(pems[1] as string).subject).toContain('Alpha Intermediate CA')
    expect(v.fullchainPem).not.toContain(ca.root.pem.split('\n')[1] as string)
    expect(v.fingerprintSha256).toMatch(/^[0-9a-f]{64}$/)
    expect(new Date(v.notAfter).getTime()).toBeGreaterThan(Date.now())
  })

  it('accepts a certificate that holds the key of an EC request', () => {
    const { csrPem: ecCsr, leafPem } = makeEcRequestAndLeaf(ca.issueLeaf(), ca.intermediate)
    expect(checkOwnerCsr(ecCsr, WILD)).toBe(ecCsr)
    const v = verify({ certificatePem: leafPem, csrPem: ecCsr })
    expect(new X509Certificate(v.certificatePem).publicKey.asymmetricKeyType).toBe('ec')
  })

  it('rejects a certificate for another key than the request holds, RSA or EC', () => {
    for (const other of [makeCsr(keyPair()), makeEcCsr()]) {
      expect(failure(() => verify({ csrPem: other }))).toMatch(/does not match the certificate signing request/)
    }
  })

  it('rejects a certificate without the wildcard name (only the bare domain, or another name)', () => {
    expect(failure(() => verify({ leaf: ca.issueLeaf({ key: leafKey, sans: ['example.com'], cn: 'example.com' }) }))).toMatch(/does not list the name \*\.example\.com/)
    expect(failure(() => verify({ leaf: ca.issueLeaf({ key: leafKey, sans: ['*.other.org'], cn: '*.other.org' }) }))).toMatch(/does not list/)
  })

  it('a certificate without the bare domain passes with a warning', () => {
    const v = verify({ leaf: ca.issueLeaf({ key: leafKey, sans: ['*.example.com'] }) })
    expect(v.warnings).toHaveLength(1)
    expect(v.warnings[0]).toContain('example.com')
    expect(v.warnings[0]).toMatch(/bare domain/)
  })

  it('rejects an expired certificate and one that is not yet valid', () => {
    const past = ca.issueLeaf({ key: leafKey, notBefore: new Date(Date.now() - 100 * 86400_000), notAfter: new Date(Date.now() - 86400_000) })
    expect(failure(() => verify({ leaf: past }))).toMatch(/outside its validity/)
    const future = ca.issueLeaf({ key: leafKey, notBefore: new Date(Date.now() + 86400_000), notAfter: new Date(Date.now() + 90 * 86400_000) })
    expect(failure(() => verify({ leaf: future }))).toMatch(/outside its validity/)
  })

  it('validity is judged at the injected time', () => {
    const leaf = ca.issueLeaf({ key: leafKey })
    expect(() => verify({ leaf, now: new Date(Date.now() + 80 * 86400_000) })).not.toThrow()
    expect(failure(() => verify({ leaf, now: new Date(Date.now() + 120 * 86400_000) }))).toMatch(/outside its validity/)
  })

  it('rejects a chain whose signature does not verify against the next certificate, although the names match', () => {
    // issuer name says Alpha Intermediate, signature made with another key
    const forged = ca.issueLeaf({ key: leafKey, signWith: other.intermediate.key })
    expect(failure(() => verify({ leaf: forged }))).toMatch(/not signed by/)
  })

  it('rejects a chain whose issuer name does not match the next certificate', () => {
    const wrongIssuer = ca.issueLeaf({ key: leafKey, issuer: other.intermediate })
    expect(failure(() => verify({ leaf: wrongIssuer }))).toMatch(/not signed by/)
  })

  it('rejects a chain that ends in a root which is not in the trust list', () => {
    expect(failure(() => verify({ roots: [other.root.pem] }))).toMatch(/not in the trusted root list/)
    expect(failure(() => verify({ roots: [] }))).toMatch(/not in the trusted root list/)
  })

  it('accepts when the last certificate of the chain is itself in the root list (root included in the chain)', () => {
    const v = verify({ intermediatePems: [ca.intermediate.pem, ca.root.pem], roots: [ca.root.pem] })
    expect(splitPem(v.fullchainPem)).toHaveLength(2) // the root is dropped from the served chain
  })

  it('accepts when the last intermediate is itself a listed root', () => {
    expect(() => verify({ roots: [ca.intermediate.pem] })).not.toThrow()
  })

  it('a missing intermediate (leaf directly checked against roots) fails when the root did not sign the leaf', () => {
    expect(failure(() => verify({ intermediatePems: [] }))).toMatch(/not in the trusted root list/)
  })

  it('garbage input is a verification error, not a crash', () => {
    expect(failure(() => verify({ certificatePem: 'not a certificate' }))).toMatch(/not a valid certificate/)
    expect(failure(() => verify({ intermediatePems: ['nope'] }))).toMatch(/intermediate 1/)
    expect(failure(() => verify({ csrPem: 'nope' }))).toMatch(/PEM form/)
  })

  it('uses the runtime root list by default (a test CA is not in it)', () => {
    expect(failure(() => verify({ roots: undefined }))).toMatch(/not in the trusted root list/)
  })
})

describe('edges of the request and of the verification', () => {
  it('takes the request in other line layouts unchanged (other wrap widths, one line, blank lines, trailing spaces, CRLF)', () => {
    const body = csrPem.replace(/-----[^-]+-----|\s/g, '')
    const wrap = (width: number, nl = '\n') => `-----BEGIN CERTIFICATE REQUEST-----${nl}${body.match(new RegExp(`.{1,${width}}`, 'g'))!.join(nl)}${nl}-----END CERTIFICATE REQUEST-----`
    const trailingSpaces = wrap(64).replace(/(?<=[A-Za-z0-9+/=])\n/g, ' \n')
    for (const input of [wrap(76), wrap(100000), wrap(64, '\n\n'), trailingSpaces, wrap(64, '\r\n')]) expect(checkOwnerCsr(input, WILD)).toBe(input)
  })

  it('refuses a request with two common names, and a certificate body labelled as a request', () => {
    const two = forge.pki.createCertificationRequest()
    two.publicKey = leafKey.publicKey
    two.setSubject([{ name: 'commonName', value: WILD }, { name: 'commonName', value: WILD }])
    two.sign(leafKey.privateKey, forge.md.sha256.create())
    expect(failure(() => checkOwnerCsr(forge.pki.certificationRequestToPem(two).trim(), WILD))).toMatch(/another name/)
    expect(failure(() => checkOwnerCsr(ca.intermediate.pem.replace(/BEGIN CERTIFICATE|END CERTIFICATE/g, '$& REQUEST'), WILD))).toMatch(/cannot be read/)
  })

  it('validity is inclusive to the second at both ends', () => {
    const leaf = ca.issueLeaf({ key: leafKey })
    const cert = new X509Certificate(leaf.pem)
    const from = Date.parse(cert.validFrom)
    const to = Date.parse(cert.validTo)
    // the chain certificates were valid before the leaf and stay valid after it
    for (const at of [from + 1000, to - 1000]) expect(() => verify({ leaf, now: new Date(at) })).not.toThrow()
    for (const at of [from - 1000, to + 1000]) expect(failure(() => verify({ leaf, now: new Date(at) }))).toMatch(/the certificate is outside its validity/)
  })

  it('a listed root is matched by signature, not by name: same names with another key are rejected', () => {
    const impostor = makeAuthority('Alpha')
    expect(failure(() => verify({ roots: [impostor.root.pem] }))).toMatch(/not in the trusted root list/)
  })

  it('a signature by a listed root is not enough when the issuer name is another one', () => {
    // signed with the Alpha root key, under the Beta root's name
    const inter = ca.makeCa('Alpha Renamed CA', { ...other.root, key: ca.root.key })
    const leaf = ca.issueLeaf({ key: leafKey, issuer: inter })
    expect(failure(() => verify({ leaf, intermediatePems: [inter.pem] }))).toMatch(/not in the trusted root list/)
    const good = ca.makeCa('Alpha Renamed CA', ca.root)
    expect(() => verify({ leaf: ca.issueLeaf({ key: leafKey, issuer: good }), intermediatePems: [good.pem] })).not.toThrow()
  })
})

describe('chain trust anchor', () => {
  /** The listed root's name and key, signed by a root that is not listed. */
  const crossSigned = (notAfter = new Date(Date.now() + 90 * 24 * 3600_000)) => {
    const cert = forge.pki.createCertificate()
    cert.publicKey = ca.root.cert.publicKey
    cert.serialNumber = '7001'
    cert.validity.notBefore = new Date(Date.now() - 48 * 3600_000)
    cert.validity.notAfter = notAfter
    cert.setSubject(ca.root.cert.subject.attributes)
    cert.setIssuer(other.root.cert.subject.attributes)
    cert.setExtensions([{ name: 'basicConstraints', cA: true }])
    cert.sign(other.root.key, forge.md.sha256.create())
    return forge.pki.certificateToPem(cert).trim()
  }

  it('a chain ending in a certificate signed by an unlisted root is accepted, and the full chain keeps it', () => {
    const v = verify({ intermediatePems: [ca.intermediate.pem, crossSigned()] })
    expect(splitPem(v.fullchainPem)).toHaveLength(3)
  })

  it('without a certificate anchored in the list it is rejected', () => {
    expect(failure(() => verify({ intermediatePems: [ca.intermediate.pem, crossSigned()], roots: [makeAuthority('Gamma').root.pem] }))).toMatch(/not in the trusted root list/)
  })

  it('a certificate after the anchor must still link and be within its validity period', () => {
    expect(failure(() => verify({ intermediatePems: [ca.intermediate.pem, other.intermediate.pem] }))).toMatch(/not signed by/)
    expect(failure(() => verify({ intermediatePems: [ca.intermediate.pem, crossSigned(new Date(Date.now() - 3600_000))] }))).toMatch(/intermediate 2 is outside its validity period/)
  })
})

describe('C7: intermediates are put in order', () => {
  it('a chain whose intermediates arrive in the wrong order verifies, and the full chain is stored in order', () => {
    const sub = ca.makeCa('Alpha Sub CA', ca.intermediate)
    const leaf = ca.issueLeaf({ key: leafKey, issuer: sub })
    const wrongOrder = [ca.intermediate.pem, sub.pem]
    const v = verifyCertificate({ certificatePem: leaf.pem, intermediatePems: wrongOrder, csrPem, wildcardName: WILD, now: new Date(), roots: [ca.root.pem] })
    const certs = splitPem(v.fullchainPem).map((p) => new X509Certificate(p))
    expect(certs.map((c) => c.subject)).toEqual([new X509Certificate(leaf.pem).subject, new X509Certificate(sub.pem).subject, new X509Certificate(ca.intermediate.pem).subject])
  })

  it('intermediates that do not link are still refused', () => {
    const sub = ca.makeCa('Alpha Sub CA 2', ca.intermediate)
    const leaf = ca.issueLeaf({ key: leafKey, issuer: sub })
    expect(failure(() => verify({ leaf, intermediatePems: [other.intermediate.pem, sub.pem] }))).toMatch(/./)
  })
})
