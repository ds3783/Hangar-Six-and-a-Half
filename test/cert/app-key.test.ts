import { mkdir, readdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import { NamecheapError } from '../../src/tools/cert/errors'
import { APP_KEY_ACCEPTED, APP_KEY_CERTIFICATE, APP_KEY_UNKNOWN, APP_KEY_UNSENT, KEY_UNREADABLE_RUN, type Run } from '../../src/tools/cert/workflow'
import { NEW_ID, makeHarness, ownerCsr, sharedPki, type Harness } from '../helpers/cert-harness'
import { makeCsr, makeEcRequestAndLeaf } from '../helpers/pki'

beforeAll(() => {
  sharedPki()
}, 120_000)

type Stored = { load(id: string): Promise<Run>; save(run: Run): Promise<void> }

/** Turns the unfinished run into one the earlier version wrote: no `csr` field, and a key file beside it. */
async function asEarlierRun(h: Harness, change: Partial<Run> = {}): Promise<string> {
  const wf = h.build()
  const store = wf as unknown as Stored
  const run = await store.load((await wf.activeRun())!.id)
  delete run.csr
  await store.save({ ...run, ...change })
  await mkdir(join(h.dir, 'old-private-keys'), { recursive: true })
  await writeFile(join(h.dir, 'old-private-keys', `${run.id}.runkey.enc`), 'sealed by the earlier version')
  h.events.length = 0
  return run.id
}

const keyFiles = async (h: Harness) => (await readdir(join(h.dir, 'old-private-keys'))).filter((f) => f.endsWith('.runkey.enc'))
const outside = (h: Harness) => h.events.filter((e) => e !== 'hold')

describe('input is one CSR, checked before anything is saved or sent', () => {
  it('a private key, alone or beside a request, or another name: no run, no request, nothing echoed or stored', async () => {
    const h = await makeHarness()
    const { keyPem, key } = sharedPki()
    for (const input of [keyPem, `${ownerCsr()}\n${keyPem}`, '', makeCsr(key, '*.other.org')]) {
      const err = (await h.wf.startRun(input).catch((e: unknown) => e)) as Error
      expect(err).toBeInstanceOf(Error)
      expect(err.message).not.toContain('BEGIN')
    }
    expect(outside(h)).toEqual([])
    expect(await h.wf.latestRun()).toBeUndefined()
    expect(await readdir(h.dir)).not.toContain('reissue-runs')
  })
})

describe('an EC request', () => {
  it('runs to a stored certificate and no key file is written', async () => {
    const h = await makeHarness()
    const { ca } = sharedPki()
    const { csrPem, leafPem } = makeEcRequestAndLeaf(ca.issueLeaf(), ca.intermediate)
    h.nc.certificatePem = leafPem
    h.nc.status = 'ACTIVE'
    await h.wf.startRun(csrPem)
    const run = await h.go()
    expect(run.failure).toBeUndefined()
    expect(run.state).toBe('DONE')
    expect((await h.store.newest('example.com'))?.meta.keySource).toBe('owner')
    expect(await readdir(h.dir)).not.toContain('old-private-keys')
  })
})

describe('a run of an earlier version whose request was never sent', () => {
  it('resume, retry and send are refused without any request; only abandon works', async () => {
    const h = await makeHarness()
    h.crashAt = 'state:CSR_GENERATED'
    await h.wf.startRun(ownerCsr())
    await h.wf.idle()
    const id = await asEarlierRun(h)
    const wf = h.build()
    expect(wf.view((await wf.activeRun())!).notices).toEqual([APP_KEY_UNSENT])
    await expect(wf.resumeRun(id)).rejects.toThrow(APP_KEY_UNSENT)
    await expect(wf.retryStep(id)).rejects.toThrow(APP_KEY_UNSENT)
    await expect(wf.sendReissue(id)).rejects.toThrow()
    await wf.idle()
    expect(outside(h)).toEqual([])
    expect((await wf.abandonRun(id)).state).toBe('ABANDONED')
    expect(h.nc.reissueCalls).toBe(0)
    expect(await keyFiles(h)).toEqual([])
  })
})

/** A run whose request went out without an answer, then "upgraded". */
async function unknownResult(accepted: boolean) {
  const h = await makeHarness()
  h.nc.reissueError = new NamecheapError('NETWORK', 'socket closed')
  h.nc.acceptDespiteError = accepted
  await h.wf.startRun(ownerCsr())
  await h.wf.idle()
  h.nc.reissueError = undefined
  h.nc.status = 'ACTIVE'
  return { h, id: await asEarlierRun(h) }
}

describe('a run of an earlier version with an unknown request result', () => {
  it('"send reissue" is refused; "check again" continues a run Namecheap accepted, and the key message stays', async () => {
    const { h, id } = await unknownResult(true)
    const wf = h.build()
    expect(wf.view((await wf.activeRun())!).notices).toEqual([APP_KEY_UNKNOWN])
    await expect(wf.sendReissue(id)).rejects.toThrow(APP_KEY_UNKNOWN)
    expect(outside(h)).toEqual([])
    await wf.resumeRun(id)
    await wf.idle()
    const done = wf.view((await wf.latestRun())!)
    expect(done.state).toBe('DONE')
    expect(done.notices).toEqual([APP_KEY_ACCEPTED])
    expect(h.nc.reissueCalls).toBe(1) // the first one only
    expect(await keyFiles(h)).toEqual([])
    const stored = (await h.store.newest('example.com'))!
    expect(stored.meta.certificateId).toBe(NEW_ID)
    expect(stored.meta.keySource).toBeUndefined()
    await expect(wf.deploy(stored.version, ['h1', 'h2'])).rejects.toThrow(APP_KEY_CERTIFICATE)
    expect(h.events).not.toContain('ssh')
  })

  it('when Namecheap did not accept it, the run can only be abandoned and nothing is sent again', async () => {
    const { h, id } = await unknownResult(false)
    const wf = h.build()
    await wf.resumeRun(id)
    await wf.idle()
    const view = wf.view((await wf.activeRun())!)
    expect(view.state).toBe('CSR_GENERATED')
    expect(view.waiting).toBeUndefined()
    expect(view.failure?.message).toMatch(/Abandon the run/)
    expect(view.notices).toEqual([APP_KEY_UNSENT])
    for (const again of [() => wf.resumeRun(id), () => wf.retryStep(id), () => wf.sendReissue(id)]) await expect(again()).rejects.toThrow()
    expect(h.nc.reissueCalls).toBe(1)
    expect((await wf.abandonRun(id)).state).toBe('ABANDONED')
  })

  it('a lookup that fails changes nothing: "check again" stays', async () => {
    const { h, id } = await unknownResult(false)
    h.nc.getInfo = async () => {
      throw new NamecheapError('NETWORK', 'offline')
    }
    const wf = h.build()
    await wf.resumeRun(id)
    await wf.idle()
    const view = wf.view((await wf.activeRun())!)
    expect(view.state).toBe('REISSUE_SENDING')
    expect(view.waiting).toBe('ambiguous')
    expect(view.failure?.message).toMatch(/could not be read/)
  })
})

describe('a run of an earlier version that Namecheap had accepted', () => {
  it('finishes against its stored CSR without reading the key, writes no key file, and says the key is not saved', async () => {
    const h = await makeHarness()
    h.nc.status = 'ACTIVE'
    h.crashAt = 'state:ISSUED'
    await h.wf.startRun(ownerCsr())
    await h.wf.idle()
    const id = await asEarlierRun(h)
    const wf = h.build()
    expect(wf.view((await wf.activeRun())!).notices).toEqual([APP_KEY_ACCEPTED])
    await wf.resumeRun(id)
    await wf.idle()
    const done = wf.view((await wf.latestRun())!)
    expect(done.state).toBe('DONE')
    expect(done.notices).toEqual([APP_KEY_ACCEPTED])
    expect(await keyFiles(h)).toEqual([])
    expect((await h.store.newest('example.com'))!.meta.keySource).toBeUndefined()
  })

  it('a run stopped because its key cannot be read can only be abandoned', async () => {
    const h = await makeHarness()
    h.nc.status = 'ACTIVE'
    h.crashAt = 'state:ISSUED'
    await h.wf.startRun(ownerCsr())
    await h.wf.idle()
    const id = await asEarlierRun(h, { waiting: 'key-unreadable' })
    const wf = h.build()
    await expect(wf.resumeRun(id)).rejects.toThrow(KEY_UNREADABLE_RUN)
    await expect(wf.retryStep(id)).rejects.toThrow(KEY_UNREADABLE_RUN)
    await wf.idle()
    expect(outside(h)).toEqual([])
    expect((await wf.abandonRun(id)).state).toBe('ABANDONED')
  })
})

describe('a stored certificate of an earlier version', () => {
  it('deploy, retry and forced redeploy are refused before any connection and the stored results stay', async () => {
    const h = await makeHarness()
    const leaf = h.nc.certificatePem
    const { version } = await h.store.saveVersion('example.com', NEW_ID, { certificatePem: leaf, fullchainPem: leaf, notBefore: '2026-01-01T00:00:00.000Z', notAfter: '2027-01-01T00:00:00.000Z', fingerprintSha256: 'ab', names: ['*.example.com'], warnings: [] })
    const results = { h1: { status: 'ok' as const, at: '2026-01-02T00:00:00.000Z' }, h2: { status: 'failed' as const, at: '2026-01-02T00:00:00.000Z' } }
    await h.store.updateHosts('example.com', version, results)
    for (const attempt of [() => h.wf.deploy(version, ['h1', 'h2']), () => h.wf.retryHost(version, 'h2'), () => h.wf.retryHost(version, 'h1', true)]) {
      await expect(attempt()).rejects.toThrow(APP_KEY_CERTIFICATE)
    }
    await h.wf.idle()
    expect(h.events).not.toContain('ssh')
    expect(h.holds.active).toBe(0)
    expect((await h.store.readMeta('example.com', version)).hosts).toEqual(results)
  })
})
