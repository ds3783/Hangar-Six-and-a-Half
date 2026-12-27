import { createHash } from 'node:crypto'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { ConfigStore, ConfigValidationError, SERVICE_DEFAULTS, configWarnings, describeTarget, digestOfTarget, isConfirmed, validateConfig } from '../../src/tools/cert/config'
import type { HostTarget } from '../../src/tools/cert/config'
import { target, validConfig } from '../helpers/cert-kit'
import { tmpDir } from '../helpers/tmp'

describe('validation', () => {
  it('a complete configuration has no errors', () => {
    expect(validateConfig(validConfig())).toEqual({})
  })

  it('a relative path is rejected', () => {
    const e = validateConfig(validConfig({ targets: { h1: target({ certPath: 'relative/fullchain.pem' }) } }))
    expect(e['targets.h1.certPath']).toMatch(/absolute/)
  })

  it('control characters and bad account names are rejected', () => {
    const e = validateConfig(validConfig({ targets: { h1: target({ owner: 'a b' }), h2: target({ certPath: '/a\nb' }) } }))
    expect(e['targets.h1.owner']).toBeDefined()
    expect(e['targets.h2.certPath']).toMatch(/control/)
  })

  it('wildcard name, zone, client address and URLs are checked', () => {
    const c = validConfig()
    expect(validateConfig({ ...c, wildcardName: 'example.com' }).wildcardName).toBeDefined()
    expect(validateConfig({ ...c, zoneName: 'other.org' }).zoneName).toMatch(/belong/)
    const nc = c.namecheapAccounts[0]!
    expect(validateConfig({ ...c, namecheapAccounts: [{ ...nc, clientIp: ['999', '1', '1', '1'].join('.') }] })['namecheap.main.clientIp']).toBeDefined()
    expect(validateConfig({ ...c, cloudflareAccounts: [{ id: 'main', baseUrl: 'http://api.example.com' }] })['cloudflare.main.baseUrl']).toBeDefined()
    expect(validateConfig({ ...c, cloudflareAccounts: [{ id: 'main', baseUrl: 'http://127.0.0.1:8080' }] })['cloudflare.main.baseUrl']).toBeUndefined()
  })

  it('a service needs reload and status commands; a TLS endpoint needs a valid port', () => {
    const e = validateConfig(validConfig({ targets: { h1: target({ services: [{ kind: 'nginx', reload: '', status: '', tlsEndpoint: { address: 'a', port: 70000, serverName: 'x' } }] }) } }))
    expect(e['targets.h1.services.0.reload']).toBeDefined()
    expect(e['targets.h1.services.0.status']).toBeDefined()
    expect(e['targets.h1.services.0.tlsEndpoint']).toMatch(/Port/)
  })

  it('offers defaults per service kind, with a pre-check only for nginx', () => {
    expect(SERVICE_DEFAULTS.nginx.precheck).toBe('nginx -t')
    expect(SERVICE_DEFAULTS.shadowsocks.precheck).toBeUndefined()
    expect(SERVICE_DEFAULTS.trojan.reload).toMatch(/restart/)
  })
})

describe('certificate path', () => {
  it.each(['', '~/certs/a.pem', 'a.pem'])('"%s" is not an absolute path', (certPath) => {
    expect(validateConfig(validConfig({ targets: { h1: target({ certPath }) } }))['targets.h1.certPath']).toMatch(/absolute/)
  })
})

describe('confirmation', () => {
  it('the confirmed text contains every path and command', () => {
    const t = target({ owner: 'www-data', services: [{ kind: 'nginx', ...SERVICE_DEFAULTS.nginx }] })
    const text = describeTarget(t)
    for (const part of [t.certPath, 'www-data', 'nginx -t', 'systemctl reload nginx', 'systemctl is-active nginx']) expect(text).toContain(part)
  })

  it('any change of the text changes the digest', () => {
    const a = target({ services: [{ kind: 'nginx', ...SERVICE_DEFAULTS.nginx }] })
    const b = target({ services: [{ kind: 'nginx', ...SERVICE_DEFAULTS.nginx, reload: 'systemctl reload nginx; id' }] })
    expect(digestOfTarget(a)).not.toBe(digestOfTarget(b))
    expect(digestOfTarget(a)).toBe(digestOfTarget(structuredClone(a)))
  })

  it('confirm stores the digest; a stale digest is refused; editing a host drops its confirmation, others keep theirs', async () => {
    const store = new ConfigStore(join(await tmpDir(), 'config.json'))
    const c = validConfig({ targets: { h1: target(), h2: target({ certPath: '/srv/a.pem' }) } })
    await store.save(c)
    await store.confirm('h1', digestOfTarget(c.targets.h1!))
    await store.confirm('h2', digestOfTarget(c.targets.h2!))
    await expect(store.confirm('h1', 'deadbeef')).rejects.toMatchObject({ kind: 'CONFIRMATION' })
    expect(isConfirmed(await store.read(), 'h1')).toBe(true)

    const edited = structuredClone(c)
    edited.targets.h1!.services = [{ kind: 'nginx', ...SERVICE_DEFAULTS.nginx }]
    await store.save(edited)
    const after = await store.read()
    expect(isConfirmed(after, 'h1')).toBe(false)
    expect(isConfirmed(after, 'h2')).toBe(true)
  })

  it('removing a target removes its confirmation', async () => {
    const store = new ConfigStore(join(await tmpDir(), 'config.json'))
    const c = validConfig()
    await store.save(c)
    await store.confirm('h1', digestOfTarget(c.targets.h1!))
    await store.save({ ...c, targets: {} })
    expect((await store.read()).confirmed).toEqual({})
  })

  it('invalid values are stored as entered (they come back as warnings); only a wrong structure is refused and nothing is written then', async () => {
    const store = new ConfigStore(join(await tmpDir(), 'config.json'))
    await store.save(validConfig())
    const bad = validConfig({ targets: { h1: target({ certPath: 'rel' }) } })
    await store.save(bad)
    expect((await store.read()).targets.h1?.certPath).toBe('rel')
    const wrong = { ...validConfig(), targets: 'x' } as never
    await expect(store.save(wrong)).rejects.toBeInstanceOf(ConfigValidationError)
    expect((await store.read()).targets.h1?.certPath).toBe('rel')
  })

  it('save keeps the pending certificate id the workflow set', async () => {
    const store = new ConfigStore(join(await tmpDir(), 'config.json'))
    await store.save(validConfig())
    await store.update((c) => {
      c.pendingCertificateId = '2002'
    })
    await store.save(validConfig({ currentCertificateId: '1001' }))
    expect((await store.read()).pendingCertificateId).toBe('2002')
  })
})

describe('a configuration of an earlier version', () => {
  it('with keyPath and mode in a target loads without a warning, and the host has to be confirmed again', async () => {
    const store = new ConfigStore(join(await tmpDir(), 'config.json'))
    const old = { ...target(), keyPath: '/etc/ssl/site/privkey.pem', mode: '0640' }
    // the text the earlier version showed, and so the digest it stored
    const oldText = [`certificate (full chain): ${old.certPath}`, `private key: ${old.keyPath}`, `key mode: ${old.mode}`, 'owner: (unchanged)', 'group: (unchanged)', 'services: none (files only, no command runs)'].join('\n')
    await store.save(validConfig({ targets: { h1: old }, confirmed: { h1: createHash('sha256').update(oldText).digest('hex') } }))
    const loaded = await store.read()
    expect(configWarnings(loaded)).toEqual({})
    expect(isConfirmed(loaded, 'h1')).toBe(false)
    expect(describeTarget(loaded.targets.h1!)).not.toMatch(/key|mode/i)
  })
})

describe('C5: configuration during a run', () => {
  it('the wildcard name, zone name and certificate id keep their stored values; the zone id, targets and commands may change', async () => {
    const store = new ConfigStore(join(await tmpDir(), 'config.json'))
    await store.save(validConfig())
    const edited = validConfig({
      wildcardName: '*.other.org',
      zoneName: 'other.org',
      zoneId: 'zone99999999',
      currentCertificateId: '4242',
      targets: { h1: target({ certPath: '/srv/new.pem' }) }
    })
    const saved = await store.save(edited, true)
    expect(saved.wildcardName).toBe('*.example.com')
    expect(saved.zoneName).toBe('example.com')
    expect(saved.zoneId).toBe('zone99999999')
    expect(saved.currentCertificateId).toBe('1001')
    expect(saved.targets.h1?.certPath).toBe('/srv/new.pem')
    // without a run the same save changes them
    const free = await store.save(edited, false)
    expect(free.wildcardName).toBe('*.other.org')
    expect(free.currentCertificateId).toBe('4242')
  })
})

describe('R2: stale form', () => {
  it('a save that carries another certificate id than the stored one is refused and changes nothing', async () => {
    const store = new ConfigStore(join(await tmpDir(), 'config.json'))
    await store.save(validConfig())
    // a run moved the stored id to 2002 after the form was loaded with 1001
    await store.update((c) => {
      c.currentCertificateId = '2002'
    })
    await expect(store.save(validConfig({ zoneId: 'zone99999999' }), false, '1001')).rejects.toMatchObject({ kind: 'STALE_CONFIG' })
    const after = await store.read()
    expect(after.currentCertificateId).toBe('2002')
    expect(after.zoneId).toBe('zone12345678')
    // the same save with the id it was loaded with succeeds
    expect((await store.save(validConfig({ zoneId: 'zone99999999', currentCertificateId: '2002' }), false, '2002')).zoneId).toBe('zone99999999')
  })
})

describe('shape of the stored account lists', () => {
  it.each(['namecheapAccounts', 'cloudflareAccounts'] as const)('a version 2 file without %s is refused as damaged, never read as half a configuration', async (field) => {
    const path = join(await tmpDir(), 'certificate-config.json')
    await new ConfigStore(path).update((c) => {
      delete (c as unknown as Record<string, unknown>)[field]
    })
    await expect(new ConfigStore(path).read()).rejects.toThrow(/damaged/)
  })
})

const validConfigWith = (t: HostTarget) => validConfig({ targets: { h1: t } })

describe('use sudo and v2ray in the confirmed text', () => {
  const t = { certPath: '/etc/ssl/site/chain.pem', services: [{ kind: 'v2ray' as const, ...SERVICE_DEFAULTS.v2ray }] }

  it('says that the host runs as root, and only then; the text without it is unchanged', () => {
    expect(describeTarget(t, true)).toBe(`runs as root (sudo)\n${describeTarget(t)}`)
    expect(describeTarget(t, false)).toBe(describeTarget(t))
    expect(describeTarget(t)).not.toContain('sudo')
    expect(digestOfTarget(t, true)).not.toBe(digestOfTarget(t))
  })

  it('v2ray has editable defaults without a pre-check and is a known kind', () => {
    expect(SERVICE_DEFAULTS.v2ray).toEqual({ reload: 'systemctl restart v2ray', status: 'systemctl is-active v2ray' })
    expect(Object.keys(validateConfig({ ...validConfigWith(t) })).filter((k) => k.startsWith('targets.'))).toEqual([])
  })
})
