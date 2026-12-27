import { describe, expect, it } from 'vitest'
import { CloudflareClient, fullRecordName } from '../../src/tools/cert/cloudflare'
import { startMock, type MockRequest, type MockResponse } from '../helpers/http-mock'

const TOKEN = ['cf', 'token', 'ABCDEFGH', '12345678'].join('-')
const ok = (result: unknown) => ({ body: JSON.stringify({ success: true, errors: [], result }), contentType: 'application/json' })
const bad = (code: number, message: string, status = 200) => ({ status, body: JSON.stringify({ success: false, errors: [{ code, message }], result: null }), contentType: 'application/json' })

async function client(handler: (r: MockRequest) => MockResponse) {
  const mock = await startMock(handler)
  const seen: string[] = []
  return { mock, c: new CloudflareClient({ baseUrl: mock.url, zoneId: 'zone-1', getToken: async () => TOKEN, onToken: (t) => seen.push(t) }), seen }
}

describe('fullRecordName', () => {
  it('appends the zone to a relative name, keeps a full name, removes a trailing dot, ignores case', () => {
    expect(fullRecordName('_abc', 'example.com')).toBe('_abc.example.com')
    expect(fullRecordName('_abc.example.com', 'example.com')).toBe('_abc.example.com')
    expect(fullRecordName('_abc.example.com.', 'example.com')).toBe('_abc.example.com')
    expect(fullRecordName('_ABC.Example.com', 'example.com.')).toBe('_abc.example.com')
    expect(fullRecordName('_abc.sub', 'example.com')).toBe('_abc.sub.example.com')
    expect(fullRecordName('notexample.com', 'example.com')).toBe('notexample.com.example.com') // not the zone itself
  })
})

describe('Cloudflare client', () => {
  it('find: exact-name CNAME query with a Bearer token in the configured zone', async () => {
    const { mock, c } = await client(() => ok([{ id: 'r1', name: '_abc.example.com', content: 'target.example.net' }]))
    expect(await c.findCname('_abc.example.com')).toEqual({ id: 'r1', name: '_abc.example.com', content: 'target.example.net' })
    const r = mock.requests[0]!
    expect(r.method).toBe('GET')
    expect(r.url).toBe('/zones/zone-1/dns_records?type=CNAME&name.exact=_abc.example.com')
    expect(r.headers.authorization).toBe(`Bearer ${TOKEN}`)
    await mock.close()
  })

  it('find: none → undefined', async () => {
    const { mock, c } = await client(() => ok([]))
    expect(await c.findCname('_abc.example.com')).toBeUndefined()
    await mock.close()
  })

  it('create: CNAME, proxied=false, ttl 60, the target exactly as given', async () => {
    const { mock, c } = await client(() => ok({ id: 'r2', name: '_abc.example.com', content: 'Target.Example.net.' }))
    const rec = await c.createCname('_abc.example.com', 'Target.Example.net.')
    expect(rec.id).toBe('r2')
    const body = JSON.parse(mock.requests[0]!.body)
    expect(body).toMatchObject({ type: 'CNAME', name: '_abc.example.com', content: 'Target.Example.net.', ttl: 60, proxied: false })
    expect(body.comment).toContain('Hangar')
    await mock.close()
  })

  it('delete: by the stored id', async () => {
    const { mock, c } = await client(() => ok({ id: 'r2' }))
    await c.deleteRecord('r2')
    expect(mock.requests[0]).toMatchObject({ method: 'DELETE', url: '/zones/zone-1/dns_records/r2' })
    await mock.close()
  })

  it('success:false maps to a typed error with Cloudflare\'s code and message (bad token, unknown zone)', async () => {
    const { mock, c } = await client(() => bad(10000, 'Authentication error', 403))
    await expect(c.findCname('x')).rejects.toMatchObject({ kind: 'API', code: 10000, message: expect.stringContaining('Authentication error') })
    await mock.close()
    const z = await client(() => bad(7003, 'Could not route to /zones/zone-1/dns_records', 404))
    await expect(z.c.createCname('a', 'b')).rejects.toMatchObject({ kind: 'API', code: 7003 })
    await z.mock.close()
  })

  it('HTTP 429 is a retryable error; the message has no token', async () => {
    const { mock, c } = await client(() => ({ status: 429, body: '{}' }))
    const e = await c.findCname('x').catch((x) => x as Error)
    expect(e).toMatchObject({ kind: 'HTTP', code: 429, retryable: true })
    expect((e as Error).message).not.toContain(TOKEN)
    await mock.close()
  })

  it('a non-JSON answer is a parse error; a network failure is retryable and has no token', async () => {
    const { mock, c } = await client(() => ({ body: 'not json' }))
    await expect(c.findCname('x')).rejects.toMatchObject({ kind: 'PARSE' })
    await mock.close()
    const dead = new CloudflareClient({ baseUrl: 'http://127.0.0.1:1', zoneId: 'z', getToken: async () => TOKEN, timeoutMs: 2000 })
    const e = await dead.findCname('x').catch((x) => x as Error)
    expect(e).toMatchObject({ kind: 'NETWORK', retryable: true })
    expect((e as Error).message).not.toContain(TOKEN)
  })

  it('the token is handed to the redactor', async () => {
    const { mock, c, seen } = await client(() => ok([]))
    await c.findCname('x')
    expect(seen).toEqual([TOKEN])
    await mock.close()
  })

  it('sameContent ignores case and a trailing dot', () => {
    expect(CloudflareClient.sameContent('A.b.', 'a.b')).toBe(true)
    expect(CloudflareClient.sameContent('a.b', 'a.c')).toBe(false)
  })
})
