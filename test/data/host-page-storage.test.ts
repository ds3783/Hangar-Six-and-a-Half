// Storage of the host page (`host-page-redesign`): one host's deployment settings are written by `setHostTarget`, never
// by "Save configuration"; what belongs to removed hosts goes at removal and at unlock.
import { readFile, rm, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { registerCoreChannels } from '../../src/main/core-channels'
import { removeOrphanHostSecrets } from '../../src/main/core/host-cleanup'
import { Dispatcher } from '../../src/main/dispatcher'
import { JsonStore } from '../../src/main/core/json-store'
import { ConfigStore, digestOfTarget } from '../../src/tools/cert/config'
import { target, validConfig } from '../helpers/cert-kit'
import { tmpDir } from '../helpers/tmp'
import { wire } from '../helpers/tool-wire'

const PW = 'owner-password-1'
const SECRET = 'host-password-000001'

afterEach(() => void vi.restoreAllMocks())

interface Answer {
  ok: boolean
  data?: { id: string; config: ReturnType<typeof validConfig>; targets: Record<string, { confirmed: boolean }>; warnings: Record<string, string> }
  error?: { code: string; message: string; fields?: Record<string, string> }
}

/** The real hosts service, secrets, core channels and certificate tool of a new, unlocked installation. */
async function open() {
  const dir = await tmpDir()
  const w = await wire(dir, undefined, (app) => ({ hosts: app.hosts }))
  await w.app.auth.setup(PW)
  registerCoreChannels({ dispatcher: w.dispatcher, hosts: w.app.hosts, secrets: w.app.secrets, ssh: { probeHostKey: async () => '' }, logs: w.app.logs })
  const core = (action: string, payload?: unknown) => w.dispatcher.dispatch(`core:hosts:${action}`, payload) as Promise<Answer>
  const cert = (action: string, payload?: unknown) => w.call(action, payload) as Promise<Answer>
  const configFile = join(w.app.root, 'certificate-config.json')
  const add = async (over: Record<string, unknown> = {}) => (await core('create', input(over))).data!.id
  const deploy = (hostId: string, over = {}) => cert('setHostTarget', { hostId, target: target(over) })
  const stored = async () => (await cert('getConfig')).data!.config
  const unlockAgain = async () => w.registry.unlockAll()
  const hostSecrets = async () => (await w.app.secrets.names()).filter((n) => n.startsWith('host.')).sort()
  return { ...w, dir, core, cert, configFile, add, deploy, stored, unlockAgain, hostSecrets, hostsFile: join(w.app.root, 'hosts.json') }
}

const input = (over: Record<string, unknown> = {}) => ({ name: 'web-1', address: '192.0.2.10', port: 22, user: 'deploy', auth: { type: 'password' }, tags: [], ...over })
const exists = (path: string) => stat(path).then(() => true, () => false)

describe('deployment settings of one host', () => {
  it('a host that is not deployed to creates no configuration file', async () => {
    const t = await open()
    const id = await t.add()
    expect((await t.cert('setHostTarget', { hostId: id, target: null })).ok).toBe(true)
    expect(await exists(t.configFile)).toBe(false)
  })

  it('stores values that need correction with a warning, refuses a wrong structure and an unknown host', async () => {
    const t = await open()
    const id = await t.add()
    const bad = await t.deploy(id, { certPath: 'relative' })
    expect(bad.data!.warnings[`targets.${id}.certPath`]).toBeTruthy()
    expect(bad.data!.config.targets[id]!.certPath).toBe('relative')
    expect((await t.cert('setHostTarget', { hostId: id, target: 'x' })).error?.code).toBe('VALIDATION')
    expect((await t.deploy('no-such-host')).ok).toBe(false)
    expect(Object.keys((await t.stored()).targets)).toEqual([id])
  })

  it('"Save configuration" keeps them and the confirmations, also with a form loaded before the host save', async () => {
    const t = await open()
    const id = await t.add()
    const loadedBefore = { ...validConfig(), targets: {} }
    await t.deploy(id)
    await t.cert('confirmHostCommands', { hostId: id, digest: digestOfTarget(target()) })
    const saved = await t.cert('setConfig', { config: loadedBefore })
    expect(saved.data!.targets[id]!.confirmed).toBe(true)
    expect(saved.data!.config.targets[id]).toEqual(target())
    expect(saved.data!.config.zoneName).toBe('example.com')
  })

  it('a failing write changes nothing and a retry stores them', async () => {
    const t = await open()
    const id = await t.add()
    vi.spyOn(JsonStore.prototype, 'modify').mockRejectedValueOnce(new Error('disk full'))
    expect((await t.deploy(id)).error?.message).toContain('disk full')
    expect(await exists(t.configFile)).toBe(false)
    expect((await t.deploy(id)).ok).toBe(true)
    expect((await t.core('list')).data).toHaveLength(1)
  })

  it('data written before this change keeps its settings and confirmations', async () => {
    const t = await open()
    const id = await t.add()
    // the old save path: the whole configuration with targets, then the confirmation
    await t.cert('setConfig', { config: validConfig({ targets: {} }) })
    const config = validConfig({ targets: { [id]: target() } })
    config.confirmed = { [id]: digestOfTarget(target()) }
    await new JsonStore(t.configFile, 2, () => config, {}, undefined, { cipher: t.app.data, label: 'Certificate configuration' }).write(config)
    await t.unlockAgain()
    const view = (await t.cert('getConfig')).data!
    expect(view.targets[id]!.confirmed).toBe(true)
  })
})

describe('leftovers of removed hosts', () => {
  async function two() {
    const t = await open()
    const keep = await t.add({ secret: SECRET })
    const gone = await t.add({ name: 'web-2', secret: SECRET })
    await t.deploy(keep)
    await t.deploy(gone)
    await t.cert('confirmHostCommands', { hostId: gone, digest: digestOfTarget(target()) })
    /** A removal that stopped right after the host left the list. */
    const interrupted = async () => {
      // neither the deployment settings nor the secret are cleaned up
      vi.spyOn(ConfigStore.prototype, 'removeGoneHosts').mockRejectedValueOnce(new Error('stopped'))
      vi.spyOn(t.app.secrets, 'deleteByPrefix').mockRejectedValueOnce(new Error('stopped'))
      vi.spyOn(console, 'error').mockImplementation(() => {})
      await t.core('remove', { id: gone })
      expect((await t.app.hosts.list()).map((h) => h.id)).toEqual([keep])
    }
    return { ...t, keep, gone, interrupted }
  }

  it('removal takes the connection, the secret, the settings and the confirmation', async () => {
    const t = await two()
    expect((await t.core('remove', { id: t.gone })).ok).toBe(true)
    const config = await t.stored()
    expect(Object.keys(config.targets)).toEqual([t.keep])
    expect(config.confirmed).toEqual({})
    expect(await t.hostSecrets()).toEqual([`host.${t.keep}.password`])
  })

  it('a removal succeeds when the stored secret cannot be removed, and the next unlock removes it', async () => {
    const t = await two()
    vi.spyOn(t.app.secrets, 'deleteByPrefix').mockRejectedValueOnce(new Error('secrets.json cannot be written'))
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {})
    expect((await t.core('remove', { id: t.gone })).ok).toBe(true)
    expect((await t.app.hosts.list()).map((h) => h.id)).toEqual([t.keep])
    expect(Object.keys((await t.stored()).targets)).toEqual([t.keep])
    expect(await t.app.secrets.has(`host.${t.gone}.password`)).toBe(true)
    expect(logged).toHaveBeenCalledWith(expect.stringContaining('secrets.json cannot be written'))
    await removeOrphanHostSecrets(t.app.hosts, t.app.secrets)
    expect(await t.hostSecrets()).toEqual([`host.${t.keep}.password`])
  })

  it('a refused removal changes nothing', async () => {
    const t = await two()
    t.app.hosts.addRemovalGuard(() => 'not now')
    expect((await t.core('remove', { id: t.gone })).error?.code).toBe('REFUSED')
    expect(Object.keys((await t.stored()).targets)).toEqual([t.keep, t.gone])
    expect(await t.hostSecrets()).toHaveLength(2)
  })

  it('what an interrupted removal left is removed at the next unlock', async () => {
    const t = await two()
    await t.interrupted()
    expect(Object.keys((await t.stored()).targets)).toEqual([t.keep, t.gone])
    await t.unlockAgain()
    await removeOrphanHostSecrets(t.app.hosts, t.app.secrets)
    const config = await t.stored()
    expect(Object.keys(config.targets)).toEqual([t.keep])
    expect(config.confirmed).toEqual({})
    expect(await t.hostSecrets()).toEqual([`host.${t.keep}.password`])
  })

  it('writes nothing when there is nothing to remove', async () => {
    const t = await two()
    const before = await readFile(t.configFile)
    await t.unlockAgain()
    expect(await readFile(t.configFile)).toEqual(before)
  })

  it.each([
    ['missing', (path: string) => rm(path)],
    ['damaged', (path: string) => writeFile(path, 'damaged')]
  ])('removes nothing when the host list is %s', async (_what, breakIt) => {
    const t = await two()
    await t.app.secrets.set('cert.kept', 'value-000000000001')
    const before = await readFile(t.configFile)
    const secrets = await t.app.secrets.names()
    await breakIt(t.hostsFile)
    await t.unlockAgain()
    await removeOrphanHostSecrets(t.app.hosts, t.app.secrets)
    expect(await readFile(t.configFile)).toEqual(before)
    expect(await t.app.secrets.names()).toEqual(secrets)
  })

  it('keeps other secrets, and the secret of a host that is added while the step runs', async () => {
    const t = await two()
    await t.app.secrets.set('cert.kept', 'value-000000000001')
    await t.app.secrets.set('host.removed-long-ago.passphrase', 'value-000000000002')
    let added = ''
    await removeOrphanHostSecrets(
      {
        knownIds: async () => {
          added = await t.add({ name: 'late', secret: SECRET })
          return t.app.hosts.knownIds()
        }
      },
      t.app.secrets
    )
    expect(await t.hostSecrets()).toEqual([`host.${added}.password`, `host.${t.gone}.password`, `host.${t.keep}.password`].sort())
    expect(await t.app.secrets.has('cert.kept')).toBe(true)
  })
})

describe('what a failed host save tells the page', () => {
  it('a storage error that quotes the typed secret leaves it nowhere in the answer', async () => {
    const t = await open()
    const id = await t.add()
    // the production dispatcher redacts; the failure happens after the secrets service has registered the value
    const dispatcher = new Dispatcher((text) => t.app.redactor.redact(text))
    registerCoreChannels({ dispatcher, hosts: t.app.hosts, secrets: t.app.secrets, ssh: { probeHostKey: async () => '' }, logs: t.app.logs })
    t.app.secrets.setCipher({
      encrypt: (_name, data) => {
        throw new Error(`cannot store ${data.toString('utf8')}`)
      },
      decrypt: (_name, data) => data
    })
    const calls: [string, Record<string, unknown>, Record<string, string>][] = [
      ['create', input({ name: 'web-2', secret: SECRET }), {}],
      ['update', { id, ...input({ secret: SECRET }) }, { hostId: id }]
    ]
    for (const [action, payload, other] of calls) {
      const r = (await dispatcher.dispatch(`core:hosts:${action}`, payload)) as Answer
      expect(r.error?.fields).toEqual({ secret: 'cannot store [REDACTED]', ...other })
      expect(JSON.stringify(r)).not.toContain(SECRET)
    }
  })

  it('a new host whose secret cannot be stored is not created', async () => {
    const t = await open()
    vi.spyOn(t.app.secrets, 'set').mockRejectedValueOnce(new Error('disk full'))
    const r = await t.core('create', input({ secret: SECRET }))
    expect(r.error?.fields).toEqual({ secret: 'disk full' })
    expect((await t.core('list')).data).toEqual([])
  })

  it('names the stored record when the new host cannot be removed again', async () => {
    const t = await open()
    vi.spyOn(t.app.secrets, 'set').mockRejectedValueOnce(new Error('disk full'))
    vi.spyOn(t.app.hosts, 'remove').mockRejectedValueOnce(new Error('still failing'))
    const r = await t.core('create', input({ secret: SECRET }))
    const [host] = await t.app.hosts.list()
    expect(r.error?.fields).toEqual({ secret: 'disk full', hostId: host!.id })
    expect(r.error?.message).toBe('disk full')
  })

  it('names no record when the removal failed only after the host had left the list', async () => {
    const t = await open()
    vi.spyOn(t.app.secrets, 'set').mockRejectedValueOnce(new Error('disk full'))
    vi.spyOn(t.app.secrets, 'deleteByPrefix').mockRejectedValueOnce(new Error('still failing'))
    const r = await t.core('create', input({ secret: SECRET }))
    expect(r.error?.fields).toEqual({ secret: 'disk full' })
    expect((await t.core('list')).data).toEqual([])
  })

  it('an update names the stored record; a refused length names none', async () => {
    const t = await open()
    const id = await t.add()
    vi.spyOn(t.app.secrets, 'set').mockRejectedValueOnce(new Error('disk full'))
    const failed = await t.core('update', { id, ...input({ name: 'renamed', secret: SECRET }) })
    expect(failed.error?.fields).toEqual({ hostId: id, secret: 'disk full' })
    expect((await t.app.hosts.list())[0]!.name).toBe('renamed')
    const short = await t.core('update', { id, ...input({ secret: 'ab' }) })
    expect(short.error?.code).toBe('VALIDATION')
    expect(short.error?.fields?.hostId).toBeUndefined()
  })

  it('an absent secret keeps the stored one, an empty one removes it, another replaces it', async () => {
    const t = await open()
    const id = await t.add({ secret: SECRET })
    const name = `host.${id}.password`
    await t.core('update', { id, ...input() })
    expect(await t.app.secrets.get(name)).toBe(SECRET)
    await t.core('update', { id, ...input({ secret: 'host-password-000002' }) })
    expect(await t.app.secrets.get(name)).toBe('host-password-000002')
    await t.core('update', { id, ...input({ secret: '' }) })
    expect(await t.app.secrets.has(name)).toBe(false)
  })
})
