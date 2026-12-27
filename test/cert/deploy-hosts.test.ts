// Deploying to chosen hosts (change `deploy-host-selection`).
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { checkExpiry } from '../../src/tools/cert/reminder'
import { NO_HOST_SELECTED, NO_TARGET, type CertificateView, type Workflow } from '../../src/tools/cert/workflow'
import { FakeRemote } from '../helpers/fake-remote'
import { makeHarness, ownerCsr, sharedPki, type Harness } from '../helpers/cert-harness'

beforeAll(() => {
  sharedPki()
}, 120_000)

const NOT_A_TARGET = 'This host is not a deployment target'

async function reissue(h: Harness, wf: Workflow = h.wf): Promise<CertificateView> {
  h.nc.status = 'ACTIVE'
  h.nc.accepted = false
  await wf.startRun(ownerCsr())
  await wf.idle()
  return (await wf.certificate())!
}

async function deployTo(h: Harness, ids: string[], wf: Workflow = h.wf): Promise<CertificateView> {
  await wf.deploy((await wf.certificate())!.version, ids)
  await wf.idle()
  return (await wf.certificate())!
}

const connections = (h: Harness, id: string) => h.remotes.byHost[id]!.connections
const all = (h: Harness) => Object.values(h.remotes.byHost).reduce((n, r) => n + r.connections, 0)

/** A third target, with the settings of `h2`. */
async function three(h: Harness, over: Parameters<Harness['build']>[0] = {}): Promise<Workflow> {
  h.remotes.byHost.h3 = new FakeRemote()
  const c = await h.config.read()
  await h.config.save({ ...c, targets: { ...c.targets, h3: c.targets.h2! }, confirmed: { ...c.confirmed, h3: c.confirmed.h2! } })
  return h.build({ listHostIds: async () => ['h1', 'h2', 'h3'], ...over })
}

async function breakSettings(h: Harness, id: string): Promise<void> {
  const c = await h.config.read()
  await h.config.save({ ...c, targets: { ...c.targets, [id]: { ...c.targets[id]!, certPath: 'rel' } } })
}

describe('Deploy to chosen hosts', () => {
  it('connects to the named hosts only; the others keep their results, during and after', async () => {
    const h = await makeHarness()
    await reissue(h)
    const first = await deployTo(h, ['h1', 'h2'])
    const before = connections(h, 'h1')
    let open!: () => void
    const gate = new Promise<void>((r) => (open = r))
    const wf = h.build({ hostInfo: async () => (await gate, { viaJump: false, useSudo: false }) })
    const started = await wf.deploy(first.version, ['h2'])
    expect(started.hosts).toEqual({ h1: first.hosts.h1 })
    open()
    await wf.idle()
    expect((await wf.certificate())!.hosts.h1).toEqual(first.hosts.h1)
    expect((await wf.certificate())!.hosts.h2?.status).toBe('ok')
    expect(connections(h, 'h1')).toBe(before)
  })

  it('two deployments complete the version; a target left out does not', async () => {
    const h = await makeHarness()
    let done = 0
    const wf = h.build({ onDone: () => void done++ })
    const remind = () => checkExpiry({ store: h.store, dataRoot: h.dir, now: () => new Date(Date.now() + 75 * 86_400_000), notify: () => {}, setTray: () => {} })
    await reissue(h, wf)
    const partial = await deployTo(h, ['h1'], wf)
    expect(partial.hosts.h1?.status).toBe('ok')
    expect(partial.current).toBe(false)
    expect(done).toBe(0)
    expect(connections(h, 'h2')).toBe(0)
    expect((await deployTo(h, ['h2'], wf)).current).toBe(true)
    expect(done).toBe(1)
    expect(await remind()).toBe('notified')
  })

  it('processes the hosts in the order of the targets and a repeated id once', async () => {
    const h = await makeHarness()
    await reissue(h)
    const seen: string[] = []
    const wf = h.build({ crash: (point) => void seen.push(point) })
    await deployTo(h, ['h2', 'h1', 'h2'], wf)
    expect(seen.filter((p) => p.startsWith('deploy:'))).toEqual(['deploy:h1', 'deploy:h2'])
  })

  it('refuses an empty list, an unknown id and a mixed list: nothing is cleared and nothing connected', async () => {
    const h = await makeHarness()
    const { version } = await reissue(h)
    const first = await deployTo(h, ['h1', 'h2'])
    const before = all(h)
    await expect(h.wf.deploy(version, [])).rejects.toThrow(NO_HOST_SELECTED)
    for (const ids of [['nope'], ['h1', 'nope'], ['constructor']]) await expect(h.wf.deploy(version, ids)).rejects.toThrow(NOT_A_TARGET)
    await expect(h.wf.retryHost(version, 'constructor')).rejects.toThrow(NOT_A_TARGET)
    expect((await h.wf.certificate())!.hosts).toEqual(first.hosts)
    expect(all(h)).toBe(before)
    expect(h.holds.active).toBe(0)
  })

  it('with no target says to add one, also for an empty list', async () => {
    const h = await makeHarness()
    const { version } = await reissue(h)
    await h.config.update((c) => {
      c.targets = {}
    })
    await expect(h.wf.deploy(version, [])).rejects.toThrow(NO_TARGET)
  })

  it('removes the results of hosts that are no longer targets; "Retry host" removes only its own', async () => {
    const h = await makeHarness()
    const { version } = await reissue(h)
    const wf = await three(h)
    await deployTo(h, ['h1', 'h2', 'h3'], wf)
    await h.config.update((c) => {
      delete c.targets.h3
    })
    await wf.retryHost(version, 'h1', true)
    await wf.idle()
    expect(Object.keys((await h.store.readMeta('example.com', version)).hosts).sort()).toEqual(['h1', 'h2', 'h3'])
    await deployTo(h, ['h1'], wf)
    expect(Object.keys((await h.store.readMeta('example.com', version)).hosts).sort()).toEqual(['h1', 'h2'])
  })

  it('after the app ends during a deployment the unselected host keeps its result and the unfinished one has none', async () => {
    const h = await makeHarness()
    await reissue(h)
    const wf = await three(h)
    const first = await deployTo(h, ['h3'], wf)
    h.crashAt = 'deploy:h2'
    await wf.deploy(first.version, ['h1', 'h2'])
    await wf.idle()
    const cert = (await h.build().certificate())!
    expect(Object.keys(cert.hosts).sort()).toEqual(['h1', 'h3'])
    expect(cert.hosts.h3).toEqual(first.hosts.h3)
    expect(cert.current).toBe(false)
  })

  it('incomplete settings of a host that is not processed refuse nothing: deploy, retry and forced redeploy', async () => {
    const h = await makeHarness()
    const { version } = await reissue(h)
    await breakSettings(h, 'h2')
    expect((await deployTo(h, ['h1'])).hosts.h1?.status).toBe('ok')
    const writes = () => h.remotes.byHost.h1!.log.filter((l) => l.startsWith('upload')).length
    const before = writes()
    await h.wf.retryHost(version, 'h1', true)
    await h.wf.idle()
    expect(writes()).toBe(before + 1)
    await h.store.updateHosts('example.com', version, { h1: { status: 'failed', at: 'x', steps: [] } })
    await h.wf.retryHost(version, 'h1')
    await h.wf.idle()
    expect((await h.wf.certificate())!.hosts.h1?.status).toBe('ok')
    expect(connections(h, 'h2')).toBe(0)
  })

  it('incomplete settings of a processed host refuse before anything is cleared or connected', async () => {
    const h = await makeHarness()
    const { version } = await reissue(h)
    const first = await deployTo(h, ['h1', 'h2'])
    await breakSettings(h, 'h2')
    const before = all(h)
    for (const attempt of [() => h.wf.deploy(version, ['h1', 'h2']), () => h.wf.retryHost(version, 'h2', true)]) {
      await expect(attempt()).rejects.toThrow('The configuration is incomplete')
    }
    expect((await h.wf.certificate())!.hosts).toEqual(first.hosts)
    expect(all(h)).toBe(before)
  })

  it('a named host with unconfirmed commands is not connected to and fails, the confirmed one is deployed to', async () => {
    const h = await makeHarness()
    await reissue(h)
    await h.config.update((c) => {
      delete c.confirmed.h2
    })
    const cert = await deployTo(h, ['h1', 'h2'])
    expect(cert.hosts.h1?.status).toBe('ok')
    expect(cert.hosts.h2?.status).toBe('failed')
    expect(connections(h, 'h2')).toBe(0)
  })

  it('clears several hosts in one write and keeps the others', async () => {
    const h = await makeHarness()
    const { version } = await reissue(h)
    const result = { status: 'ok' as const, at: 'x', steps: [] }
    await h.store.updateHosts('example.com', version, { h1: result, h2: result, h3: result })
    const state = (h.store as unknown as { state: { modify: (...a: unknown[]) => unknown } }).state
    const writes = vi.spyOn(state, 'modify')
    await h.store.clearHosts('example.com', version, (id) => id !== 'h2')
    expect(writes).toHaveBeenCalledTimes(1)
    expect((await h.store.readMeta('example.com', version)).hosts).toEqual({ h2: result })
  })
})
