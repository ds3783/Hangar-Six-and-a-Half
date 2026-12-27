import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { NamecheapError } from '../../src/tools/cert/errors'
import { NamecheapClient, parseEditDcv, parseGetInfo, parseReissue } from '../../src/tools/cert/namecheap'
import { Redactor } from '../../src/main/core/redactor'
import { startMock } from '../helpers/http-mock'

const fx = (name: string) => readFileSync(join(process.cwd(), 'test/fixtures/namecheap', name), 'utf8')
const PEM = '-----BEGIN CERTIFICATE-----\nAAAA\n-----END CERTIFICATE-----'
const active = () => fx('getinfo-active.xml').replace('{{CERT}}', PEM).replace('{{CA1}}', PEM.replace('AAAA', 'BBBB')).replace('{{CA2}}', PEM.replace('AAAA', 'CCCC'))

describe('fixtures are marked as not real responses', () => {
  // listed from the folder, so a new fixture is checked without being named here
  const fixtures = readdirSync(join(process.cwd(), 'test/fixtures/namecheap'))

  it('every hand-built fixture says "unverified, not a real response"', () => {
    // The test report must list these as: unverified, not a real response.
    expect(fixtures.length).toBeGreaterThanOrEqual(8)
    for (const f of fixtures) expect(fx(f), f).toContain('unverified, not a real response')
  })

  it('every fixture names only example domains and documentation addresses', () => {
    for (const f of fixtures) {
      // the XML namespace is a schema name and the command names are API words, neither is fixture data
      const text = fx(f).replace(/<!--[\s\S]*?-->/g, '').replace(/xmlns="[^"]*"/g, '').replace(/namecheap\.ssl\.\w+/gi, '')
      for (const [domain] of text.matchAll(/\b(?:[a-z0-9_*-]+\.)+[a-z]{2,}\b/gi)) expect(domain, f).toMatch(/(^|\.)example\.(com|net|org)$/i)
      for (const [ip] of text.matchAll(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g)) expect(ip, f).toMatch(/^(192\.0\.2|198\.51\.100|203\.0\.113)\./)
    }
  })
})

describe('Namecheap parsers (fixtures: unverified, not a real response)', () => {
  it('reissue: new id, host name and target exactly as returned', () => {
    expect(parseReissue(fx('reissue-ok.xml'))).toEqual({
      certificateId: '2000002',
      hostName: '_0f1e2d3c4b5a69788796a5b4c3d2e1f0.example.com',
      target: '0123456789abcdef.fictional-dcv.example.net.'
    })
    expect(parseReissue(fx('reissue-relative.xml')).hostName).toBe('_0f1e2d3c4b5a69788796a5b4c3d2e1f0')
  })

  it('reissue without CNAME values fails visibly', () => {
    expect(() => parseReissue(fx('reissue-no-dcv.xml'))).toThrow(/no CNAME validation values/)
  })

  it('an error response maps to a typed error with the Namecheap number and text', () => {
    try {
      parseReissue(fx('error-invalid-id.xml'))
      expect.unreachable()
    } catch (e) {
      expect(e).toBeInstanceOf(NamecheapError)
      expect(e).toMatchObject({ kind: 'API', number: '2011294' })
      expect((e as Error).message).toContain('Invalid CertificateID')
    }
  })

  it('getInfo: pending, replaced, and issued with certificates', () => {
    expect(parseGetInfo(fx('getinfo-purchased.xml'), false)).toMatchObject({ status: 'PURCHASED', replacedBy: undefined })
    expect(parseGetInfo(fx('getinfo-replaced.xml'), false)).toMatchObject({ replacedBy: '2000002' })
    const info = parseGetInfo(active(), true)
    expect(info.status).toBe('ACTIVE')
    expect(info.certificate).toBe(PEM)
    expect(info.intermediates).toEqual([PEM.replace('AAAA', 'BBBB'), PEM.replace('AAAA', 'CCCC')])
  })

  it('getInfo: the container beside Certificates and entries that are the PEM text are read too', () => {
    const old = active().replace(/<CaCertificates>[\s\S]*<\/CaCertificates>\s*<\/Certificates>/, `</Certificates><CaCertificates><Certificate>${PEM}</Certificate></CaCertificates>`)
    expect(parseGetInfo(old, true).intermediates).toEqual([PEM])
  })

  it('getInfo: the message for a missing container names the path and the elements found, without their content', () => {
    const xml = active().replace(/CaCertificates/g, 'IssuerChain')
    expect(() => parseGetInfo(xml, true)).toThrow('response lacks element CertificateDetails/Certificates/CaCertificates (under CertificateDetails: Certificates; under Certificates: Certificate, IssuerChain)')
  })

  it('getInfo: certificates with CRLF line ends are read', () => {
    const crlf = PEM.replace(/\n/g, '\r\n')
    const info = parseGetInfo(fx('getinfo-active.xml').replace('{{CERT}}', crlf).replace('{{CA1}}', crlf).replace('{{CA2}}', crlf), true)
    for (const pem of [info.certificate!, ...info.intermediates!]) expect(pem.replace(/\r/g, '')).toBe(PEM)
  })

  it('editDCVMethod returns host name and target again', () => {
    expect(parseEditDcv(fx('editdcv-ok.xml'))).toEqual(parseReissue(fx('reissue-ok.xml')) && { hostName: '_0f1e2d3c4b5a69788796a5b4c3d2e1f0.example.com', target: '0123456789abcdef.fictional-dcv.example.net.' })
  })

  // Parser strictness: removing any one required element or attribute gives an explicit error that names it.
  const removals: Array<[string, () => string, (x: string) => unknown, RegExp]> = [
    ['reissue ID', () => fx('reissue-ok.xml').replace(' ID="2000002"', ''), parseReissue, /ID/],
    ['reissue HostName', () => fx('reissue-ok.xml').replace(/<HostName>.*<\/HostName>/, ''), parseReissue, /HostName/],
    ['reissue Target', () => fx('reissue-ok.xml').replace(/<Target>.*<\/Target>/, ''), parseReissue, /Target/],
    ['reissue empty HostName', () => fx('reissue-ok.xml').replace(/<HostName>.*<\/HostName>/, '<HostName></HostName>'), parseReissue, /HostName/],
    ['reissue ValueAvailable', () => fx('reissue-ok.xml').replace(' ValueAvailable="true"', ''), parseReissue, /ValueAvailable/],
    ['reissue DNSDCValidation', () => fx('reissue-ok.xml').replace(/<DNSDCValidation[\s\S]*<\/DNSDCValidation>/, ''), parseReissue, /DNSDCValidation/],
    ['reissue SSLReissueResult', () => fx('reissue-ok.xml').replace(/SSLReissueResult/g, 'Other'), parseReissue, /SSLReissueResult/],
    ['reissue CommandResponse', () => fx('reissue-ok.xml').replace(/CommandResponse/g, 'Other'), parseReissue, /CommandResponse/],
    ['reissue Status', () => fx('reissue-ok.xml').replace(' Status="OK"', ''), parseReissue, /Status/],
    ['reissue wrong command', () => fx('reissue-ok.xml').replace('Type="namecheap.ssl.reissue"', 'Type="namecheap.ssl.getInfo"'), parseReissue, /expected namecheap.ssl.reissue/],
    ['not XML', () => 'plain text, not xml', parseReissue, /ApiResponse|XML/],
    ['empty document', () => '', parseReissue, /ApiResponse|XML/],
    ['getInfo Status', () => fx('getinfo-purchased.xml').replace(' Status="PURCHASED"', ''), (x) => parseGetInfo(x, false), /Status/],
    ['getInfo result element', () => fx('getinfo-purchased.xml').replace(/SSLGetInfoResult/g, 'Other'), (x) => parseGetInfo(x, false), /SSLGetInfoResult/],
    ['getInfo CertificateDetails', () => active().replace(/<CertificateDetails>[\s\S]*<\/CertificateDetails>/, ''), (x) => parseGetInfo(x, true), /CertificateDetails/],
    ['getInfo Certificates', () => active().replace(/<Certificates [\s\S]*<\/Certificates>/, ''), (x) => parseGetInfo(x, true), /Certificates/],
    ['getInfo CaCertificates', () => active().replace(/<CaCertificates>[\s\S]*<\/CaCertificates>/, ''), (x) => parseGetInfo(x, true), /CaCertificates/],
    ['getInfo empty CaCertificates', () => active().replace(/<CaCertificates>[\s\S]*<\/CaCertificates>/, '<CaCertificates />'), (x) => parseGetInfo(x, true), /CertificateDetails\/Certificates\/CaCertificates\/Certificate \(/],
    ['getInfo entry without a certificate', () => active().replace(/<Certificate><!\[CDATA\[-----BEGIN CERTIFICATE-----\nBBBB[\s\S]*?<\/Certificate>/, '<Other />'), (x) => parseGetInfo(x, true), /CaCertificates\/Certificate > Certificate \(/],
    ['getInfo certificate text is not a certificate', () => active().replace(PEM, 'garbage'), (x) => parseGetInfo(x, true), /certificate/i],
    ['editDCV result element', () => fx('editdcv-ok.xml').replace(/SSLEditDCVMethodResult/g, 'Other'), parseEditDcv, /SSLEditDCVMethodResult/],
    ['editDCV Target', () => fx('editdcv-ok.xml').replace(/<Target>.*<\/Target>/, ''), parseEditDcv, /Target/],
    ['editDCV HostName', () => fx('editdcv-ok.xml').replace(/<HostName>.*<\/HostName>/, ''), parseEditDcv, /HostName/],
    ['reissue empty ID', () => fx('reissue-ok.xml').replace(' ID="2000002"', ' ID=""'), parseReissue, /ID/],
    ['reissue empty Target', () => fx('reissue-ok.xml').replace(/<Target>.*<\/Target>/, '<Target></Target>'), parseReissue, /Target/],
    ['reissue empty ValueAvailable', () => fx('reissue-ok.xml').replace('ValueAvailable="true"', 'ValueAvailable=""'), parseReissue, /ValueAvailable/],
    ['getInfo empty Status', () => fx('getinfo-purchased.xml').replace(' Status="PURCHASED"', ' Status=""'), (x) => parseGetInfo(x, false), /Status/],
    ['getInfo empty leaf certificate', () => active().replace(`<![CDATA[${PEM}]]>`, ''), (x) => parseGetInfo(x, true), /Certificates/],
    ['HTML page in place of XML', () => '<html><body>maintenance</body></html>', parseReissue, /ApiResponse/]
  ]
  it.each(removals)('strict: %s missing → explicit error, no default', (_name, make, parse, pattern) => {
    let error: unknown
    try {
      parse(make())
    } catch (e) {
      error = e
    }
    expect(error).toBeInstanceOf(NamecheapError)
    expect((error as NamecheapError).kind).toBe('PARSE')
    expect((error as Error).message).toMatch(pattern)
  })
})

describe('Namecheap client', () => {
  const settings = (baseUrl: string) => ({ baseUrl, apiUser: 'fictional-user', userName: 'fictional-user', clientIp: '192.0.2.50' })
  const API_KEY = ['nc', 'key', 'ABCDEFGH', '12345678'].join('-')

  it('sends a POST form with the global parameters; the key is not in the URL; only command, id and outcome are logged', async () => {
    const mock = await startMock(() => ({ body: fx('reissue-ok.xml') }))
    const logs: string[] = []
    const client = new NamecheapClient({ settings: settings(mock.url), getApiKey: async () => API_KEY, log: (m) => logs.push(m) })
    const r = await client.reissue('1000001', '-----BEGIN CERTIFICATE REQUEST-----\nQUJD\n-----END CERTIFICATE REQUEST-----')
    expect(r.certificateId).toBe('2000002')
    const req = mock.requests[0]!
    expect(req.method).toBe('POST')
    expect(req.url).toBe('/')
    const form = new URLSearchParams(req.body)
    expect(Object.fromEntries(form)).toMatchObject({
      ApiUser: 'fictional-user', UserName: 'fictional-user', ClientIp: '192.0.2.50',
      Command: 'namecheap.ssl.reissue', CertificateID: '1000001', DNSDCValidation: 'true', ApiKey: API_KEY
    })
    expect(form.get('CSR')).toContain('BEGIN CERTIFICATE REQUEST')
    expect(req.url).not.toContain(API_KEY)
    expect(logs).toEqual(['namecheap.ssl.reissue certificate=1000001 outcome=received'])
    expect(logs.join()).not.toContain(API_KEY)
    await mock.close()
  })

  it('getInfo sends Returncertificate and Returntype only when the certificate is wanted', async () => {
    const mock = await startMock(() => ({ body: fx('getinfo-purchased.xml') }))
    const client = new NamecheapClient({ settings: settings(mock.url), getApiKey: async () => API_KEY })
    await client.getInfo('2000002', false)
    expect(new URLSearchParams(mock.requests[0]!.body).has('Returncertificate')).toBe(false)
    mock.requests.length = 0
    await client.getInfo('2000002', false)
    await mock.close()
    const mock2 = await startMock(() => ({ body: active() }))
    const c2 = new NamecheapClient({ settings: settings(mock2.url), getApiKey: async () => API_KEY })
    await c2.getInfo('2000002', true)
    expect(Object.fromEntries(new URLSearchParams(mock2.requests[0]!.body))).toMatchObject({ Returncertificate: 'true', Returntype: 'Individual', Command: 'namecheap.ssl.getInfo' })
    await mock2.close()
  })

  it('editDCVMethod sends CNAME_CSR_HASH', async () => {
    const mock = await startMock(() => ({ body: fx('editdcv-ok.xml') }))
    await new NamecheapClient({ settings: settings(mock.url), getApiKey: async () => API_KEY }).editDcvMethod('2000002')
    expect(new URLSearchParams(mock.requests[0]!.body).get('DCVMethod')).toBe('CNAME_CSR_HASH')
    await mock.close()
  })

  it('HTTP errors and network errors are typed and do not echo the request', async () => {
    const mock = await startMock(() => ({ status: 403, body: 'forbidden' }))
    const client = new NamecheapClient({ settings: settings(mock.url), getApiKey: async () => API_KEY })
    await expect(client.getInfo('1', false)).rejects.toMatchObject({ kind: 'HTTP' })
    await mock.close()
    const dead = new NamecheapClient({ settings: settings('http://127.0.0.1:1'), getApiKey: async () => API_KEY, timeoutMs: 2000 })
    const e = await dead.getInfo('1', false).catch((x) => x as Error)
    expect(e).toMatchObject({ kind: 'NETWORK' })
    expect((e as Error).message).not.toContain(API_KEY)
  })

  it('calls Namecheap directly: proxy settings of the environment are not used', async () => {
    const mock = await startMock(() => ({ body: fx('getinfo-purchased.xml') }))
    // nothing listens on port 1: a request sent through the proxy would fail
    for (const k of ['HTTP_PROXY', 'HTTPS_PROXY', 'ALL_PROXY', 'http_proxy', 'https_proxy', 'all_proxy']) vi.stubEnv(k, 'http://127.0.0.1:1')
    for (const k of ['NO_PROXY', 'no_proxy']) vi.stubEnv(k, '')
    try {
      await new NamecheapClient({ settings: settings(mock.url), getApiKey: async () => API_KEY }).getInfo('1', false)
      expect(mock.requests).toHaveLength(1)
    } finally {
      vi.unstubAllEnvs()
      await mock.close()
    }
  })

  it('the API key is handed to the redactor on every call', async () => {
    const mock = await startMock(() => ({ body: fx('getinfo-purchased.xml') }))
    const redactor = new Redactor()
    const client = new NamecheapClient({ settings: settings(mock.url), getApiKey: async () => API_KEY, onKey: (k) => redactor.register(k) })
    await client.getInfo('1', false)
    expect(redactor.redact(`failed: ${API_KEY}`)).toBe('failed: [REDACTED]')
    await mock.close()
  })
})
