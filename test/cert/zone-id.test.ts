// Correcting the Cloudflare zone id during an unfinished run (change `zone-id-editable`).
import { beforeAll, describe, expect, it } from 'vitest'
import { CloudflareError } from '../../src/tools/cert/errors'
import type { Workflow } from '../../src/tools/cert/workflow'
import { CF_TOKEN, FakeCloudflare, makeHarness, sharedPki, type Harness, ownerCsr } from '../helpers/cert-harness'

beforeAll(() => {
  sharedPki()
}, 120_000)

const ZONE_A = 'zone12345678'
const ZONE_B = 'zoneBBBBBBBB'

async function twoZones(sleep?: (h: Harness, ms: number) => Promise<void>) {
  const h = await makeHarness()
  const a = new FakeCloudflare()
  const b = new FakeCloudflare()
  const byZone: Record<string, FakeCloudflare> = { [ZONE_A]: a, [ZONE_B]: b }
  const wf = h.build({
    ...(sleep ? { sleep: (ms: number) => sleep(h, ms) } : {}),
    makeCloudflare: (_account, zoneId) => {
      const zone = byZone[zoneId]
      if (!zone) throw new CloudflareError('API', `no zone ${zoneId}`)
      return zone
    }
  })
  return { h, wf, a, b }
}

const useZone = async (h: Harness, zoneId: string) => h.config.save({ ...(await h.config.read()), zoneId })

/** A run whose record is written and whose validation wait has ended. */
async function waiting(h: Harness, wf: Workflow) {
  h.nc.status = 'PURCHASED'
  await wf.startRun(ownerCsr())
  const run = await h.go(wf)
  expect(run.waiting).toBe('timeout')
  return run
}

/** The run file as an earlier version wrote it: no zone on the record. */
async function dropZone(wf: Workflow) {
  const inner = wf as unknown as { load(id: string): Promise<{ dcv?: { zoneId?: string } }>; save(run: unknown): Promise<void> }
  const run = await inner.load((await wf.latestRun())!.id)
  delete run.dcv!.zoneId
  await inner.save(run)
}

/** A run file of an earlier version whose create was never confirmed: `creating`, no record id, no zone. */
async function unconfirmed(created: boolean) {
  const zones = await twoZones()
  const { h, wf, a } = zones
  const create = a.createCname.bind(a)
  a.createCname = async (name, content) => {
    if (created) await create(name, content)
    throw new CloudflareError('NETWORK', 'lost')
  }
  h.nc.status = 'ACTIVE'
  await wf.startRun(ownerCsr())
  const run = await h.go(wf)
  expect(run.dcv).toMatchObject({ creating: true })
  expect(run.dcv!.recordId).toBeUndefined()
  a.createCname = create
  await dropZone(wf)
  return { ...zones, run }
}

async function keepWaitingToDone(h: Harness, wf: Workflow, id: string) {
  h.nc.status = 'ACTIVE'
  await wf.keepWaiting(id)
  return h.go(wf)
}

describe('a corrected zone id', () => {
  it('a record step that failed with a wrong id succeeds on retry after saving the right one', async () => {
    const { h, wf, b } = await twoZones()
    await useZone(h, 'wrongwrong00')
    h.nc.status = 'ACTIVE'
    await wf.startRun(ownerCsr())
    let run = await h.go(wf)
    expect(run.failure?.step).toBe('cname')
    await useZone(h, ZONE_B)
    expect((await h.config.read()).zoneId).toBe(ZONE_B)
    await wf.retryStep(run.id)
    run = await h.go(wf)
    expect(run.state).toBe('DONE')
    expect(b.created).toHaveLength(1)
    expect(b.deleted).toEqual(b.created)
    expect(run.notices).toEqual([])
  })

  it('a record already written is deleted in the previous zone and written in the new one', async () => {
    const { h, wf, a, b } = await twoZones()
    const run = await waiting(h, wf)
    await useZone(h, ZONE_B)
    const done = await keepWaitingToDone(h, wf, run.id)
    expect(done.state).toBe('DONE')
    expect(a.deleted).toEqual(a.created)
    expect(b.created).toHaveLength(1)
    expect(b.deleted).toEqual(b.created)
    expect(done.notices).toEqual([])
  })

  it('a delete that fails in the previous zone becomes a notice and the run continues', async () => {
    const { h, wf, a, b } = await twoZones()
    const run = await waiting(h, wf)
    a.failDelete = true
    await useZone(h, ZONE_B)
    const done = await keepWaitingToDone(h, wf, run.id)
    expect(done.state).toBe('DONE')
    expect(done.notices).toEqual([expect.stringContaining(`may remain in zone ${ZONE_A}`)])
    expect(b.created).toHaveLength(1)
  })

  it('an unconfirmed create in a zone that cannot be queried is reported as possibly remaining', async () => {
    const { h, wf, a, b } = await twoZones()
    a.createCname = async () => {
      throw new CloudflareError('NETWORK', 'lost')
    }
    h.nc.status = 'ACTIVE'
    await wf.startRun(ownerCsr())
    let run = await h.go(wf)
    a.findCname = async () => {
      throw new CloudflareError('NETWORK', 'gone')
    }
    await useZone(h, ZONE_B)
    await wf.retryStep(run.id)
    run = await h.go(wf)
    expect(run.state).toBe('DONE')
    expect(run.notices).toEqual([expect.stringContaining(`may remain in zone ${ZONE_A}`)])
    expect(b.created).toHaveLength(1)
  })

  it('issued before any rewrite: nothing is written in the new zone and the record is deleted in the previous one', async () => {
    // the zone id is saved between two polls, then the certificate is issued
    const { h, wf, a, b } = await twoZones(async (h, ms) => {
      h.clock.t += ms
      await useZone(h, ZONE_B)
      h.nc.status = 'ACTIVE'
    })
    h.nc.status = 'PURCHASED'
    await wf.startRun(ownerCsr())
    const run = await h.go(wf)
    expect(run.state).toBe('DONE')
    expect((await h.config.read()).zoneId).toBe(ZONE_B)
    expect(a.deleted).toEqual(a.created)
    expect(b.created).toEqual([])
  })

  it.each([ZONE_B, '', 'bad id'])('abandon and retry cleanup delete in the recorded zone when the saved id is "%s"', async (zoneId) => {
    const { h, wf, a } = await twoZones()
    const run = await waiting(h, wf)
    await useZone(h, zoneId)
    a.failDelete = true
    const view = await wf.abandonRun(run.id)
    expect(view.state).toBe('ABANDONED')
    expect(view.dcv?.cleanupError).toContain(`${view.dcv!.fullName} in zone ${ZONE_A} could not be deleted`)
    a.failDelete = false
    await wf.retryCleanup(run.id)
    await h.go(wf)
    expect(a.records.size).toBe(0)
  })

  it('re-trigger validation: with another zone id a failed delete is a notice; with the same id it stops the step', async () => {
    const same = await twoZones()
    const first = await waiting(same.h, same.wf)
    same.a.failDelete = true
    same.h.nc.record = { hostName: '_other.example.com', target: 'dcv-two.example.net.' }
    await same.wf.retriggerValidation(first.id)
    expect((await same.h.go(same.wf)).failure?.message).toContain('could not be deleted')

    const moved = await twoZones()
    const run = await waiting(moved.h, moved.wf)
    moved.a.failDelete = true
    moved.h.nc.record = { hostName: '_other.example.com', target: 'dcv-two.example.net.' }
    moved.h.nc.status = 'ACTIVE'
    await useZone(moved.h, ZONE_B)
    await moved.wf.retriggerValidation(run.id)
    const done = await moved.h.go(moved.wf)
    expect(done.state).toBe('DONE')
    expect(done.notices).toEqual([expect.stringContaining(`may remain in zone ${ZONE_A}`)])
    expect(moved.b.created).toHaveLength(1)
  })
})

describe('saving the zone id at other moments', () => {
  /** A run whose record create in zone A is held until `open` is called. */
  async function creatingHeld() {
    const zones = await twoZones()
    const { h, wf, a } = zones
    let open!: () => void
    const gate = new Promise<void>((r) => (open = r))
    let asked = false
    const create = a.createCname.bind(a)
    a.createCname = async (name, content) => {
      asked = true
      await gate
      return create(name, content)
    }
    h.nc.status = 'PURCHASED'
    await wf.startRun(ownerCsr())
    await expect.poll(() => asked).toBe(true)
    return { ...zones, open }
  }

  it('while the record is being written: that step finishes in the old zone, the next one moves it', async () => {
    const { h, wf, a, b, open } = await creatingHeld()
    await useZone(h, ZONE_B)
    expect(b.created).toEqual([])
    open()
    const run = await h.go(wf)
    expect(a.created).toHaveLength(1)
    expect(a.deleted).toEqual(a.created)
    expect(b.created).toHaveLength(1)
    expect(run.dcv?.zoneId).toBe(ZONE_B)
  })

  it.each(['', 'bad id'])('"%s" saved while the record is being written: the record is not touched until the id is corrected', async (bad) => {
    const { h, wf, a, b, open } = await creatingHeld()
    await useZone(h, bad)
    open()
    const run = await h.go(wf)
    expect(run.failure?.step).toBe('poll')
    expect(a.records.size).toBe(1)
    await useZone(h, ZONE_B)
    h.nc.status = 'ACTIVE'
    await wf.retryStep(run.id)
    expect((await h.go(wf)).state).toBe('DONE')
    expect(a.deleted).toEqual(a.created)
    expect(b.deleted).toEqual(b.created)
  })

  it('a reused record stays in the previous zone; the new zone gets its own and there is no notice', async () => {
    const { h, wf, a, b } = await twoZones()
    const pre = a.seed('_abc123.example.com', 'dcv-one.example.net.')
    const run = await waiting(h, wf)
    await useZone(h, ZONE_B)
    const done = await keepWaitingToDone(h, wf, run.id)
    expect(done.state).toBe('DONE')
    expect(a.deleted).toEqual([])
    expect([...a.records.keys()]).toEqual([pre.id])
    expect(b.created).toHaveLength(1)
    expect(done.notices).toEqual([])
  })

  it('away and back without a step in between changes nothing; with a step each time the record moves each time', async () => {
    const { h, wf, a, b } = await twoZones()
    const run = await waiting(h, wf)
    await useZone(h, ZONE_B)
    await useZone(h, ZONE_A)
    await wf.keepWaiting(run.id)
    await h.go(wf)
    expect([a.created.length, a.deleted.length, b.created.length]).toEqual([1, 0, 0])
    await useZone(h, ZONE_B)
    await wf.keepWaiting(run.id)
    await h.go(wf)
    await useZone(h, ZONE_A)
    const done = await keepWaitingToDone(h, wf, run.id)
    expect([a.created.length, a.deleted.length, b.created.length, b.deleted.length]).toEqual([2, 2, 1, 1])
    expect(done.notices).toEqual([])
  })

  it('a lost create answer, then another zone: the record found in the previous zone is deleted there, without a notice', async () => {
    const { h, wf, a, b } = await twoZones()
    const create = a.createCname.bind(a)
    a.createCname = async (name, content) => {
      await create(name, content)
      throw new CloudflareError('NETWORK', 'lost')
    }
    h.nc.status = 'ACTIVE'
    await wf.startRun(ownerCsr())
    const run = await h.go(wf)
    await useZone(h, ZONE_B)
    await wf.retryStep(run.id)
    const done = await h.go(wf)
    expect(done.state).toBe('DONE')
    expect(a.records.size).toBe(0)
    expect(b.created).toHaveLength(1)
    expect(done.notices).toEqual([])
  })

  it('abandon with an unconfirmed create while its zone cannot be queried names record and zone; the retry asks there', async () => {
    const { h, wf, a } = await twoZones()
    const create = a.createCname.bind(a)
    a.createCname = async (name, content) => {
      await create(name, content)
      throw new CloudflareError('NETWORK', 'lost')
    }
    h.nc.status = 'ACTIVE'
    await wf.startRun(ownerCsr())
    const run = await h.go(wf)
    const find = a.findCname.bind(a)
    a.findCname = async () => {
      throw new CloudflareError('NETWORK', 'gone')
    }
    await useZone(h, ZONE_B)
    const view = await wf.abandonRun(run.id)
    expect(view.dcv?.cleanupError).toContain(`${view.dcv!.fullName} in zone ${ZONE_A} could not be deleted`)
    a.findCname = find
    await wf.retryCleanup(run.id)
    expect((await h.go(wf)).dcv?.cleanupError).toBeUndefined()
    expect(a.records.size).toBe(0)
  })

  it('old record released, the new zone fails: after a restart and retry the old zone is not touched again and the notice stays', async () => {
    const { h, wf, a, b } = await twoZones()
    const run = await waiting(h, wf)
    a.failDelete = true
    const create = b.createCname.bind(b)
    b.createCname = async () => {
      throw new CloudflareError('NETWORK', 'down')
    }
    await useZone(h, ZONE_B)
    h.nc.status = 'ACTIVE'
    await wf.keepWaiting(run.id)
    expect((await h.go(wf)).failure?.step).toBe('poll')
    b.createCname = create
    let inOld = 0
    a.findCname = a.deleteRecord = (async () => void inOld++) as never
    const again = h.build({ makeCloudflare: (_account, zoneId) => (zoneId === ZONE_A ? a : b) })
    await again.retryStep(run.id)
    const done = await h.go(again)
    expect(done.state).toBe('DONE')
    expect(inOld).toBe(0)
    expect(b.created).toHaveLength(1)
    expect(done.notices).toEqual([expect.stringContaining(`may remain in zone ${ZONE_A}`)])
  })

  it('a token echoed by a failing delete is in no notice, warning or view', async () => {
    const { h, wf, a, b } = await twoZones()
    const run = await waiting(h, wf)
    a.deleteRecord = b.deleteRecord = async () => {
      throw new CloudflareError('API', `bad token ${CF_TOKEN}`)
    }
    await useZone(h, ZONE_B)
    await wf.keepWaiting(run.id)
    await h.go(wf)
    const view = await wf.abandonRun(run.id)
    expect(view.dcv?.cleanupError).toContain('[REDACTED]')
    expect(view.notices).toHaveLength(1)
    expect(JSON.stringify([view, h.views])).not.toContain(CF_TOKEN)
  })
})

describe('an earlier run file without the zone: further cases', () => {
  async function zoneless() {
    const zones = await twoZones()
    const run = await waiting(zones.h, zones.wf)
    await dropZone(zones.wf)
    return { ...zones, run }
  }
  const unknownZone = 'previously used zone (id unknown)'

  it('a record removed by hand is written again in the same zone, with the notice', async () => {
    const { h, wf, a, run } = await zoneless()
    a.records.clear()
    const done = await keepWaitingToDone(h, wf, run.id)
    expect(done.state).toBe('DONE')
    expect(a.created).toHaveLength(2)
    expect(done.notices).toEqual([expect.stringContaining(unknownZone)])
  })

  it('a failing first lookup changes nothing and is repeated by the next attempt', async () => {
    const { h, wf, b, run } = await zoneless()
    await useZone(h, ZONE_B)
    const find = b.findCname.bind(b)
    b.findCname = async () => {
      throw new CloudflareError('NETWORK', 'down')
    }
    h.nc.status = 'ACTIVE'
    await wf.keepWaiting(run.id)
    const failed = await h.go(wf)
    expect(failed.failure?.step).toBe('poll')
    expect(failed.notices).toEqual([])
    expect(failed.dcv?.recordId).toBeTruthy()
    b.findCname = find
    await wf.retryStep(run.id)
    const done = await h.go(wf)
    expect(done.state).toBe('DONE')
    expect(done.notices).toEqual([expect.stringContaining(unknownZone)])
  })

  it.each([
    [ZONE_B, `in zone ${ZONE_B} could not be deleted`],
    ['', 'in an unknown zone could not be deleted']
  ])('abandon before any lookup, saved zone "%s": the warning says "%s"', async (saved, message) => {
    const { h, wf, b, run } = await zoneless()
    await useZone(h, saved)
    b.failDelete = true
    const view = await wf.abandonRun(run.id)
    expect(view.state).toBe('ABANDONED')
    expect(view.dcv?.cleanupError).toContain(message)
  })

  it('a changed record on re-trigger with a failing delete stops the step', async () => {
    const { h, wf, a, run } = await zoneless()
    a.failDelete = true
    h.nc.record = { hostName: '_other.example.com', target: 'dcv-two.example.net.' }
    await wf.retriggerValidation(run.id)
    expect((await h.go(wf)).failure?.message).toContain(`in zone ${ZONE_A} could not be deleted`)
    expect(a.created).toHaveLength(1)
  })

  it('retry cleanup of a finished run deletes in the saved zone', async () => {
    const { h, wf, a, run } = await zoneless()
    a.failDelete = true
    const done = await keepWaitingToDone(h, wf, run.id)
    expect(done.state).toBe('DONE')
    expect(done.dcv?.cleanupError).toBeTruthy()
    await dropZone(wf)
    a.failDelete = false
    await wf.retryCleanup(run.id)
    expect((await h.go(wf)).dcv?.cleanupError).toBeUndefined()
    expect(a.records.size).toBe(0)
  })
})

describe('the last progress event', () => {
  it.each([
    ['a failed step', 'wrongwrong00'],
    ['a wait for a decision', ZONE_A]
  ])('after %s says that nothing is executing', async (_what, zoneId) => {
    const { h, wf } = await twoZones()
    await useZone(h, zoneId)
    h.nc.status = 'PURCHASED'
    await wf.startRun(ownerCsr())
    const run = await h.go(wf)
    expect(run.failure ?? run.waiting).toBeTruthy()
    expect(h.views.at(-1)).toMatchObject({ executing: false, state: run.state })
  })
})

describe('a run file without the zone of its record', () => {
  it('the same record found in the saved zone is kept', async () => {
    const { h, wf, a } = await twoZones()
    const run = await waiting(h, wf)
    await dropZone(wf)
    const done = await keepWaitingToDone(h, wf, run.id)
    expect(done.state).toBe('DONE')
    expect(a.created).toHaveLength(1)
    expect(a.deleted).toEqual(a.created)
    expect(done.notices).toEqual([])
  })

  it('an unconfirmed create found with the content of this run is kept as its record, without a notice', async () => {
    const { h, wf, a, run } = await unconfirmed(true)
    await wf.retryStep(run.id)
    const done = await h.go(wf)
    expect(done.state).toBe('DONE')
    expect(done.notices).toEqual([])
    expect(a.created).toHaveLength(1)
    expect(a.deleted).toEqual(a.created)
  })

  it('an unconfirmed create that is not found in the saved zone gives the notice, which survives a failing create', async () => {
    const { h, wf, b, run } = await unconfirmed(true)
    await useZone(h, ZONE_B)
    const create = b.createCname.bind(b)
    b.createCname = async () => {
      throw new CloudflareError('NETWORK', 'lost')
    }
    await wf.retryStep(run.id)
    const failed = await h.go(wf)
    expect(failed.failure?.step).toBe('cname')
    expect(failed.notices).toEqual([expect.stringContaining('previously used zone (id unknown)')])
    b.createCname = create
    await wf.retryStep(run.id)
    const done = await h.go(wf)
    expect(done.state).toBe('DONE')
    expect(done.notices).toHaveLength(1)
    expect(b.created).toHaveLength(1)
  })

  it('otherwise the record is written in the saved zone; the notice survives a failure of the next request', async () => {
    const { h, wf, b } = await twoZones()
    const run = await waiting(h, wf)
    await dropZone(wf)
    await useZone(h, ZONE_B)
    b.seed(run.dcv!.fullName, 'someone-else.example.net')
    h.nc.status = 'ACTIVE'
    await wf.keepWaiting(run.id)
    const failed = await h.go(wf)
    expect(failed.failure?.message).toContain('already exists')
    expect(failed.notices).toEqual([expect.stringContaining('previously used zone (id unknown)')])
  })
})
