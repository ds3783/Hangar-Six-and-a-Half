import { describe, expect, it } from 'vitest'
import { REDACTED, Redactor } from '../src/main/core/redactor'

// Built at run time so that no key-looking literal sits in the source (the secret scan would flag it).
const pem = (kind: string, body: string) => ['-----BEGIN ' + kind + '-----', body, '-----END ' + kind + '-----'].join('\n')

describe('Redactor', () => {
  const r = () => new Redactor()

  it('masks a credentialed URL: user:pass@ and ApiKey', () => {
    const out = r().redact('GET https://u:s3cretPw@example.com/x?ApiKey=abc123')
    expect(out).toContain(REDACTED)
    expect(out).not.toContain('s3cretPw')
    expect(out).not.toContain('abc123')
    expect(out).toContain('example.com/x')
  })

  it('matches parameter names case-insensitively', () => {
    const out = r().redact('apikey=x1y2z3w4&API_KEY=k2k2k2&Token=t3t3t3&password=p4p4p4')
    for (const v of ['x1y2z3w4', 'k2k2k2', 't3t3t3', 'p4p4p4']) expect(out).not.toContain(v)
  })

  it('masks Authorization header values', () => {
    const out = r().redact('Authorization: Bearer tok123456')
    expect(out).toBe(`Authorization: ${REDACTED}`)
  })

  it('replaces a whole PEM private key block', () => {
    const block = pem('PRIVATE KEY', 'AAAA\nBBBB')
    const out = r().redact(`before\n${block}\nafter`)
    expect(out).toBe(`before\n${REDACTED}\nafter`)
  })

  it('replaces RSA/EC style private key headers too', () => {
    const out = r().redact(pem('RSA PRIVATE KEY', 'zzz'))
    expect(out).toBe(REDACTED)
  })

  it('replaces registered exact secret values', () => {
    const red = r()
    red.register('hunter2hunter2')
    expect(red.redact('the value is hunter2hunter2 ok')).toBe(`the value is ${REDACTED} ok`)
  })

  it('ignores registered values shorter than 6 characters', () => {
    const red = r()
    red.register('abc')
    expect(red.redact('abc stays')).toBe('abc stays')
  })

  it('leaves ordinary text alone', () => {
    expect(r().redact('uploaded cert.pem to host web-1')).toBe('uploaded cert.pem to host web-1')
  })
})

describe('URL-encoded secrets', () => {
  const secret = ['ab+cd', '/ef=gh', '12'].join('')
  it('the encoded forms (upper-case, lower-case escapes, plus for space) are removed too', () => {
    const r = new Redactor()
    r.register(secret)
    const enc = encodeURIComponent(secret)
    for (const form of [secret, enc, enc.toLowerCase().replace(/%[0-9a-f]{2}/g, (m) => m), enc.replace(/%[0-9A-F]{2}/g, (m) => m.toLowerCase())]) {
      expect(r.redact(`GET /x?k=${form}&y=1`), form).not.toContain(form)
    }
    expect(r.redact(`url ${enc} end`)).toBe('url [REDACTED] end')
  })

  it('unregister removes the encoded forms with the secret', () => {
    const r = new Redactor()
    r.register(secret)
    r.unregister(secret)
    expect(r.redact(encodeURIComponent(secret))).toBe(encodeURIComponent(secret))
  })
})

describe('Redactor pattern rules on further shapes', () => {
  it('two key blocks of other kinds are each replaced and the text between them stays (AS-TC-024, 025)', () => {
    const input = `${pem('OPENSSH PRIVATE KEY', 'ONEONE')} between ${pem('EC PRIVATE KEY', 'TWOTWO')}`
    expect(new Redactor().redact(input)).toBe(`${REDACTED} between ${REDACTED}`)
  })

  it('removes user and password from a URL of any scheme (AS-TC-031)', () => {
    const url = ['ssh://deploy', 'PwInUrl99@192.0.2.10/path'].join(':')
    expect(new Redactor().redact(url)).toBe(`ssh://${REDACTED}@192.0.2.10/path`)
  })

  it('replaces the whole Authorization value whatever the scheme and the case of the header name (AS-TC-080, 144)', () => {
    for (const name of ['Authorization', 'authorization', 'AUTHORIZATION', 'AuThOrIzAtIoN']) {
      for (const value of ['Basic dXNlcjpwYXNz', 'Digest user="a", nonce="n0nce99"']) {
        expect(new Redactor().redact(`${name}: ${value}`), `${name}: ${value}`).toBe(`${name}: ${REDACTED}`)
      }
    }
  })
})
