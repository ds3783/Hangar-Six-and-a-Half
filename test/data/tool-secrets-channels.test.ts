// The credentials travel with the configuration save (ui-adjustments-6), with the real services behind the channels: the
// request form, the per-credential answer, the shared length rule, the removed channels, the canary scan, and the
// credential reaching the workflow. Replaces the credential-only channel tests of `tool-secrets`.
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { createToolSecrets } from '../../src/main/core/tool-secrets'
import type { ToolContext } from '../../src/main/tools'
import { buildCert } from '../../src/tools/cert'
import { namecheapKeyName, cloudflareTokenName } from '../../src/tools/cert/config'
import { makeHarness, ownerCsr } from '../helpers/cert-harness'
import { validConfig } from '../helpers/cert-kit'
import { PW, findCanaries, walk } from '../helpers/data-app'
import { tmpDir } from '../helpers/tmp'
import { wire, type Wired } from '../helpers/tool-wire'

const NC = 'nc-canary-VALUE-0123456789'
const CF = 'cf-canary-VALUE-0123456789'
const MASK = '******'

interface Answer {
  ok: boolean
  data?: { config: { zoneName: string }; warnings: Record<string, string>; credentials: Record<string, Record<string, unknown>>; result: { kept: string[]; credentials: Record<string, { outcome: string; message?: string }> } }
  error?: { code: string; message: string }
}

/** A new installation: password set, unlocked, nothing to convert, a valid configuration stored. */
async function ready(): Promise<{ w: Wired; dir: string }> {
  const dir = await tmpDir()
  const w = await wire(dir)
  await w.app.auth.setup(PW)
  expect(w.app.auth.currentState).toBe('UNLOCKED')
  const saved = await save(w, {})
  expect(saved.ok, JSON.stringify(saved)).toBe(true)
  return { w, dir }
}

const save = (w: Wired, request: { config?: unknown; credentials?: unknown; loadedCertificateId?: string }): Promise<Answer> =>
  w.call('setConfig', { config: validConfig(), ...request }) as Promise<Answer>

const set = (accountId: string, value: unknown) => ({ accountId, action: 'set', value })
const remove = (accountId: string) => ({ accountId, action: 'remove' })

describe('credentials with the configuration save', () => {
  it('stores a new value for one provider; the other provider is untouched and has no outcome', async () => {
    const { w } = await ready()
    await w.app.secrets.set('cert.cloudflare.main.token', CF)
    const r = await save(w, { credentials: { namecheap: set('main', NC) } })
    expect(r.ok).toBe(true)
    expect(r.data?.result.credentials).toEqual({ namecheap: { outcome: 'stored' } })
    expect(await w.app.secrets.get('cert.namecheap.main.apiKey')).toBe(NC)
    expect(await w.app.secrets.get('cert.cloudflare.main.token')).toBe(CF)
    expect(r.data?.credentials).toEqual({ namecheap: { main: { isSet: true } }, cloudflare: { main: { isSet: true } } })
  })

  it('a save without a credentials part leaves every stored credential as it is', async () => {
    const { w } = await ready()
    await w.app.secrets.set('cert.namecheap.main.apiKey', NC)
    const r = await save(w, {})
    expect(r.data?.result.credentials).toEqual({})
    expect(await w.app.secrets.get('cert.namecheap.main.apiKey')).toBe(NC)
  })

  it('replaces a stored value, and removes one; removing a credential that is not stored is "removed" and changes nothing', async () => {
    const { w } = await ready()
    await w.app.secrets.set('cert.namecheap.main.apiKey', 'old-value-1234')
    expect((await save(w, { credentials: { namecheap: set('main', NC) } })).data?.result.credentials.namecheap).toEqual({ outcome: 'stored' })
    expect(await w.app.secrets.get('cert.namecheap.main.apiKey')).toBe(NC)
    const removed = await save(w, { credentials: { namecheap: remove('main'), cloudflare: remove('main') } })
    expect(removed.data?.result.credentials).toEqual({ namecheap: { outcome: 'removed' }, cloudflare: { outcome: 'removed' } })
    expect(await w.app.secrets.has('cert.namecheap.main.apiKey')).toBe(false)
    expect(removed.data?.credentials).toEqual({ namecheap: { main: { isSet: false } }, cloudflare: { main: { isSet: false } } })
  })

  it('the six characters of the mask and six spaces are stored as typed (the form, not the text, tells the three states apart)', async () => {
    const { w } = await ready()
    await save(w, { credentials: { namecheap: set('main', MASK), cloudflare: set('main', '      ') } })
    expect(await w.app.secrets.get('cert.namecheap.main.apiKey')).toBe(MASK)
    expect(await w.app.secrets.get('cert.cloudflare.main.token')).toBe('      ')
  })

  it('one value too short while the other is valid: the configuration and the valid credential are stored, the short one is reported and the old value stays', async () => {
    const { w } = await ready()
    await w.app.secrets.set('cert.namecheap.main.apiKey', 'old-value-1234')
    const r = await save(w, { config: { ...validConfig(), zoneName: 'changed.example.com', wildcardName: '*.changed.example.com' }, credentials: { namecheap: set('main', 'abc'), cloudflare: set('main', CF) } })
    expect(r.ok).toBe(true)
    expect(r.data?.result.credentials.namecheap).toEqual({ outcome: 'failed', message: 'a secret needs at least 6 characters' })
    expect(r.data?.result.credentials.cloudflare).toEqual({ outcome: 'stored' })
    expect(r.data?.config.zoneName).toBe('changed.example.com')
    expect(await w.app.secrets.get('cert.namecheap.main.apiKey')).toBe('old-value-1234')
    const tooLong = await save(w, { credentials: { namecheap: set('main', 'v'.repeat(4097)) } })
    expect(tooLong.data?.result.credentials.namecheap?.outcome).toBe('failed')
    expect(tooLong.data?.result.credentials.namecheap?.message).not.toContain('vvvv')
    expect((await save(w, { credentials: { namecheap: set('main', 'v'.repeat(4096)) } })).data?.result.credentials.namecheap?.outcome).toBe('stored')
  })

  it('an account that does not exist is a failed credential, not an error of the save', async () => {
    const { w } = await ready()
    const r = await save(w, { credentials: { namecheap: set('second', NC) } })
    expect(r.ok).toBe(true)
    expect(r.data?.result.credentials.namecheap).toEqual({ outcome: 'failed', message: 'The account does not exist.' })
    expect(await w.app.secrets.names()).toEqual([])
  })

  it('a configuration save that fails writes no credential: structure, stale id', async () => {
    const { w } = await ready()
    const bad = await save(w, { config: { ...validConfig(), namecheapAccounts: 'x' }, credentials: { namecheap: set('main', NC) } })
    expect(bad.ok).toBe(false)
    expect(bad.error).toMatchObject({ code: 'VALIDATION', message: 'The configuration is not valid: namecheapAccounts' })
    const stale = await save(w, { loadedCertificateId: '9999', credentials: { namecheap: set('main', NC) } })
    expect(stale.error?.code).toBe('STALE_CONFIG')
    expect(await w.app.secrets.names()).toEqual([])
  })

  it('refuses a malformed credentials part before anything is written', async () => {
    const { w } = await ready()
    for (const credentials of [
      'x',
      { godaddy: set('main', NC) },
      { namecheap: { accountId: 'main', action: 'set' } },
      { namecheap: { accountId: 'main', action: 'set', value: 5 } },
      { namecheap: { accountId: '', action: 'set', value: NC } },
      { namecheap: { accountId: 'main', action: 'wipe' } },
      { namecheap: { accountId: 'main', action: 'remove', value: NC } }
    ]) {
      const r = await save(w, { config: { ...validConfig(), zoneName: 'never.example.com' }, credentials })
      expect(r.error?.code, JSON.stringify(credentials)).toBe('BAD_REQUEST')
    }
    expect(await w.app.secrets.names()).toEqual([])
    expect(((await w.call('getConfig')) as Answer).data?.config.zoneName).toBe('example.com')
  })

  it('a locked app answers LOCKED and keeps the stored value', async () => {
    const { w } = await ready()
    await save(w, { credentials: { namecheap: set('main', NC) } })
    w.app.auth.lock()
    const r = await save(w, { credentials: { namecheap: set('main', 'another-value-1') } })
    expect(r.error?.code).toBe('LOCKED')
    await w.app.auth.unlock(PW)
    expect(await w.app.secrets.get('cert.namecheap.main.apiKey')).toBe(NC)
  })

  it('the two credential-only channels are gone', async () => {
    const { w } = await ready()
    for (const a of ['setCredential', 'clearCredential']) {
      const r = await w.call(a, { provider: 'namecheap', accountId: 'main', value: NC })
      expect(r.error?.code, a).toBe('UNKNOWN_CHANNEL')
    }
  })
})

describe('warnings in the answers', () => {
  it('a configuration that was never saved shows no warnings; a partial save shows them again when the page is loaded', async () => {
    const dir = await tmpDir()
    const w = await wire(dir)
    await w.app.auth.setup(PW)
    const first = (await w.call('getConfig')) as Answer
    expect(first.data?.warnings).toEqual({})
    const partial = await save(w, { config: { ...validConfig(), wildcardName: '', zoneId: '' } })
    expect(partial.ok).toBe(true)
    expect(Object.keys(partial.data?.warnings ?? {})).toEqual(expect.arrayContaining(['wildcardName', 'zoneId']))
    const again = (await w.call('getConfig')) as Answer
    expect(again.data?.warnings).toEqual(partial.data?.warnings)
  })
})

describe('the credential reaches the workflow', () => {
  it('a value stored through the save is the value the default clients read; the run start needs both', async () => {
    const { w, dir } = await ready()
    const own = {
      dataDir: join(dir, 'cert'),
      dataRoot: dir,
      cipher: w.app.auth.cipher,
      data: w.app.data,
      secrets: createToolSecrets('cert', w.app.secrets),
      hosts: { list: async () => [{ id: 'h1' }, { id: 'h2' }], get: async () => ({ id: 'h1' }) },
      logs: { startOperation: async () => ({ log: async () => {}, finish: async () => {} }) },
      ssh: {},
      notify: { notify: () => {}, setTrayState: () => {} },
      session: { hold: () => () => {} },
      ipc: { handle: () => {}, emit: () => {} }
    } as unknown as ToolContext
    const bodies: string[] = []
    const xml = '<?xml version="1.0"?><ApiResponse Status="OK" xmlns="http://api.namecheap.com/xml.response"><Errors/><CommandResponse Type="namecheap.ssl.getInfo"><SSLGetInfoResult ID="2002" Status="PURCHASED" StatusDescription="pending"/></CommandResponse></ApiResponse>'
    const h = await makeHarness()
    const parts = buildCert(own, {
      fetch: (async (_url: unknown, init?: { body?: unknown }) => {
        bodies.push(String(init?.body ?? ''))
        return new Response(xml, { status: 200 })
      }) as typeof fetch,
      makeCloudflare: () => h.cf,
      sleep: async () => {}
    })
    await save(w, { credentials: { namecheap: set('main', NC) } })
    const client = parts.makeNamecheap(validConfig().namecheapAccounts[0]!)
    await client.getInfo('2002', false)
    expect(new URLSearchParams(bodies[0]).get('ApiKey')).toBe(NC)
    await parts.config.save(validConfig())
    await expect(parts.workflow.startRun(ownerCsr())).rejects.toThrow('The Cloudflare token is not set')
    await save(w, { credentials: { cloudflare: set('main', CF) } })
    expect(await own.secrets.get(cloudflareTokenName('main'))).toBe(CF)
    expect(await own.secrets.get(namecheapKeyName('main'))).toBe(NC)
    await save(w, { credentials: { namecheap: remove('main') } })
    await expect(parts.workflow.startRun(ownerCsr())).rejects.toThrow('The Namecheap API key is not set')
  })
})

describe('canary scan (write-only rule, request form of ui-adjustments-6)', () => {
  it('no answer, status text, error text or unsealed file holds a credential value, the last four characters or the mask text', async () => {
    const { w, dir } = await ready()
    const replies: string[] = []
    const seen = async (p: Promise<unknown>) => void replies.push(JSON.stringify(await p))
    await seen(save(w, { credentials: { namecheap: set('main', NC), cloudflare: set('main', CF) } }))
    await seen(save(w, { credentials: { namecheap: set('main', 'abc') } }))
    await seen(save(w, { credentials: { namecheap: set('second', NC) } }))
    await seen(save(w, { credentials: { godaddy: set('main', CF) } }))
    await seen(save(w, { config: { ...validConfig(), namecheapAccounts: 'x' }, credentials: { namecheap: set('main', NC) } }))
    await seen(save(w, { loadedCertificateId: '9999', credentials: { cloudflare: set('main', CF) } }))
    await seen(w.call('getConfig'))
    await seen(w.call('getRun'))
    await seen(save(w, { credentials: { namecheap: remove('main') } }))
    replies.push(JSON.stringify(await w.app.auth.status()))
    w.app.auth.lock()
    await seen(save(w, { credentials: { namecheap: set('main', NC) } }))
    await w.app.auth.unlock(PW)
    const text = replies.join('\n')
    for (const c of [NC, CF, NC.slice(-4), CF.slice(-4), MASK]) expect(text, c).not.toContain(c)
    expect(await findCanaries(dir, [NC, CF, MASK])).toEqual([])
    const raw = (await readFile(join(dir, 'secrets.json'))).toString('latin1')
    expect(raw).not.toContain(NC)
    expect((await walk(dir)).files.some((f) => f.endsWith('.tmp'))).toBe(false)
  })
})

describe('the stored credential is what the providers receive', () => {
  it('sends the key and the token of the account the configuration references, and a replaced key from the next request on', async () => {
    const { w, dir } = await ready()
    const config = validConfig({
      namecheapAccounts: [...validConfig().namecheapAccounts, { ...validConfig().namecheapAccounts[0]!, id: 'second', apiUser: 'apiuser2' }],
      namecheapAccountId: 'second'
    })
    expect((await save(w, { config, credentials: { namecheap: set('main', NC), cloudflare: set('main', CF) } })).ok).toBe(true)
    expect((await save(w, { config, credentials: { namecheap: set('second', 'nc-second-VALUE-1') } })).ok).toBe(true)

    const own = {
      dataDir: join(dir, 'cert'),
      dataRoot: dir,
      cipher: w.app.auth.cipher,
      data: w.app.data,
      secrets: createToolSecrets('cert', w.app.secrets),
      hosts: { list: async () => [{ id: 'h1' }], get: async () => ({ id: 'h1' }) },
      logs: { startOperation: async () => ({ log: async () => {}, finish: async () => {} }) },
      ssh: {},
      notify: { notify: () => {}, setTrayState: () => {} },
      session: { hold: () => () => {} },
      ipc: { handle: () => {}, emit: () => {} }
    } as unknown as ToolContext
    const xml = await readFile(join(process.cwd(), 'test/fixtures/namecheap/reissue-ok.xml'), 'utf8')
    const bodies: URLSearchParams[] = []
    const bearer: (string | undefined)[] = []
    // the Cloudflare client uses the global fetch
    vi.stubGlobal('fetch', async (_url: unknown, init?: { headers?: Record<string, string> }) => {
      bearer.push(init?.headers?.Authorization ?? init?.headers?.authorization)
      return new Response(JSON.stringify({ success: true, result: [] }), { status: 200 })
    })
    try {
      const parts = buildCert(own, {
        fetch: (async (_url: unknown, init?: { body?: unknown }) => {
          bodies.push(new URLSearchParams(String(init?.body ?? '')))
          return new Response(xml, { status: 200 })
        }) as typeof fetch,
        sleep: async () => {}
      })
      await parts.workflow.startRun(ownerCsr())
      await parts.workflow.idle()
      expect(bodies[0]?.get('ApiUser')).toBe('apiuser2')
      expect(bodies[0]?.get('ApiKey')).toBe('nc-second-VALUE-1')
      expect(bearer.length).toBeGreaterThan(0)
      expect(new Set(bearer)).toEqual(new Set([`Bearer ${CF}`]))

      await w.app.secrets.set('cert.namecheap.second.apiKey', 'nc-replaced-VALUE-2')
      bodies.length = 0
      await parts.makeNamecheap(config.namecheapAccounts[1]!).getInfo('2002', false).catch(() => undefined)
      expect(bodies[0]?.get('ApiKey')).toBe('nc-replaced-VALUE-2')
    } finally {
      vi.unstubAllGlobals()
    }
  })
})

describe('canary scan of a run: provider echoes, log lines and events (UA6-W-050, 051, AS-TC-132)', () => {
  it('a provider that echoes the stored key leaves it in no log line, run record or event, and the mask text appears nowhere', async () => {
    const { w, dir } = await ready()
    const events: string[] = []
    const own = {
      dataDir: join(dir, 'cert'),
      dataRoot: dir,
      cipher: w.app.auth.cipher,
      data: w.app.data,
      secrets: createToolSecrets('cert', w.app.secrets),
      hosts: { list: async () => [{ id: 'h1' }, { id: 'h2' }], get: async () => ({ id: 'h1' }) },
      logs: w.app.logs,
      ssh: {},
      notify: { notify: (...a: unknown[]) => void events.push(JSON.stringify(a)), setTrayState: () => {} },
      session: { hold: () => () => {} },
      ipc: { handle: () => {}, emit: (...a: unknown[]) => void events.push(JSON.stringify(a)) }
    } as unknown as ToolContext
    let sent = ''
    const harness = await makeHarness()
    const parts = buildCert(own, {
      fetch: (async (_url: unknown, init?: { body?: unknown }) => {
        sent = new URLSearchParams(String(init?.body ?? '')).get('ApiKey') ?? ''
        const xml = `<?xml version="1.0"?><ApiResponse Status="ERROR" xmlns="http://api.namecheap.com/xml.response"><Errors><Error Number="1011102">API Key is invalid: ${sent}</Error></Errors><CommandResponse Type="namecheap.ssl.reissue"/></ApiResponse>`
        return new Response(xml, { status: 200 })
      }) as typeof fetch,
      makeCloudflare: () => harness.cf,
      sleep: async () => {}
    })
    await save(w, { credentials: { namecheap: set('main', NC), cloudflare: set('main', CF) } })
    await parts.config.save(validConfig())
    const started = await parts.workflow.startRun(ownerCsr())
    await parts.workflow.idle()
    expect(sent).toBe(NC) // the provider really received and echoed the stored value
    const run = parts.workflow.view(await parts.workflow.load(started.id))
    expect(run.failure?.message).toContain('[REDACTED]')

    const lines: string[] = []
    for (const month of await w.app.logs.listMonths()) {
      for (const op of (await w.app.logs.listOperations({ month })).items) lines.push(JSON.stringify(await w.app.logs.read(op.id)))
    }
    expect(lines.join('\n')).toContain('1011102')
    expect(events.length).toBeGreaterThan(0)
    const text = [...lines, ...events, JSON.stringify(run)].join('\n')
    for (const c of [NC, CF, MASK]) expect(text, c).not.toContain(c)
  })
})
