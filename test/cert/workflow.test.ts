import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { readAllLogs, readDataText, readLogFileText } from '../helpers/data'
import { readFile, readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import { digestOfTarget } from '../../src/tools/cert/config'
import { CertError, CloudflareError, NamecheapError } from '../../src/tools/cert/errors'
import { POLL_OFFSETS_S, isTerminal } from '../../src/tools/cert/workflow'
import { API_KEY, CF_TOKEN, NEW_ID, OLD_ID, makeHarness, sharedPki, type Harness, ownerCsr } from '../helpers/cert-harness'
import { target } from '../helpers/cert-kit'
import { forge, keyPair } from '../helpers/pki'
import { createMemoryDataCipher, GateError } from '../../src/main/core/data-cipher'

beforeAll(() => {
  sharedPki()
}, 120_000)

const issuedAfter = (n: number) => (poll: number) => (poll < n ? 'PURCHASED' : 'ACTIVE')

async function fullRun(h: Harness) {
  h.nc.status = issuedAfter(2)
  await h.wf.startRun(ownerCsr())
  return h.go()
}

/** Deploys the newest stored certificate and waits until the execution stops. */
async function deploy(h: Harness, wf = h.wf) {
  const stored = (await wf.certificate())!
  await wf.deploy(stored.version, stored.targets)
  await wf.idle()
  return (await wf.certificate())!
}

describe('full run', () => {
  it('reissue ends at local storage without any SSH connection; Deploy then verifies both hosts and the version becomes current', async () => {
    const h = await makeHarness()
    const run = await fullRun(h)
    expect(h.events).not.toContain('ssh')
    expect(run.steps.map((s) => s.name)).not.toContain('deploy')
    expect(await h.store.currentMeta()).toBeUndefined()
    const deployed = await deploy(h)
    expect(run.state).toBe('DONE')
    expect(run.failure).toBeUndefined()
    expect(h.nc.reissueCalls).toBe(1)
    expect(h.cf.created).toHaveLength(1)
    expect(h.cf.deleted).toEqual(h.cf.created)
    expect(h.cf.records.size).toBe(0)
    expect(run.newCertificateId).toBe(NEW_ID)
    // both hosts have the new chain and key, with backups of the old ones next to them
    for (const [id, certPath] of [['h1', '/etc/ssl/site/fullchain.pem'], ['h2', '/srv/tls/chain.pem']] as const) {
      const r = h.remotes.byHost[id]!
      expect(r.files.get(certPath)?.data).toContain('BEGIN CERTIFICATE')
      expect([...r.files.keys()]).toEqual([certPath])
      expect(deployed.hosts[id]?.status).toBe('ok')
    }
    // nginx commands only on h1
    expect(h.remotes.byHost.h1!.log).toContain('systemctl reload nginx')
    expect(h.remotes.byHost.h2!.log.some((l) => /systemctl|nginx/.test(l))).toBe(false)
    // config: the new id is current, no pending id
    const cfg = await h.config.read()
    expect(cfg.currentCertificateId).toBe(NEW_ID)
    expect(cfg.pendingCertificateId).toBeUndefined()
    // local store: current pointer moved, run key removed, progress events were emitted
    const cur = await h.store.currentMeta()
    expect(cur?.version).toBe(run.version)
    expect(deployed.current).toBe(true)
    expect(cur?.meta.hosts.h1?.status).toBe('ok')
    expect((await readdir(join(h.dir, 'old-private-keys')).catch(() => []))).toEqual([])
    expect(h.views.length).toBeGreaterThan(5)
    expect(h.views.every((v) => !('csrPem' in v))).toBe(true)
    expect(h.holds.active).toBe(0)
  })

  it('polls at 0..300 s every 30 s, then every 2 minutes, with a last attempt at exactly 60:00', async () => {
    expect(POLL_OFFSETS_S.slice(0, 12)).toEqual([0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 420])
    expect(POLL_OFFSETS_S.at(-1)).toBe(3600)
    expect(POLL_OFFSETS_S.at(-2)).toBe(3540)
    const h = await makeHarness()
    h.nc.status = 'PURCHASED'
    await h.wf.startRun(ownerCsr())
    const run = await h.go()
    expect(run.waiting).toBe('timeout')
    const polls = h.nc.pollsOf(NEW_ID)
    expect(polls.map((t) => (t - polls[0]!) / 1000)).toEqual(POLL_OFFSETS_S)
  })

  it('a second run cannot start while one is not DONE or ABANDONED', async () => {
    const h = await makeHarness()
    h.nc.status = 'PURCHASED'
    await h.wf.startRun(ownerCsr())
    await h.go()
    await expect(h.wf.startRun(ownerCsr())).rejects.toMatchObject({ kind: 'RUN' })
    await h.wf.abandonRun((await h.latest()).id)
    h.nc.status = 'ACTIVE'
    await h.wf.startRun(ownerCsr())
    expect((await h.go()).state).toBe('DONE')
  })

  it('starts without any deployment target or host, and refuses without the secrets', async () => {
    const h = await makeHarness()
    await h.config.update((c) => {
      c.targets = {}
    })
    h.nc.status = 'ACTIVE'
    const own = h.build({ listHostIds: async () => [] })
    await own.startRun(ownerCsr())
    await own.idle()
    const h2 = await makeHarness()
    await expect(h2.build({ hasSecret: async (n) => n !== 'cloudflare.main.token' }).startRun(ownerCsr())).rejects.toMatchObject({ kind: 'CONFIG', message: expect.stringMatching(/Cloudflare/) })
    expect(h2.nc.reissueCalls).toBe(0)
    expect(await h2.wf.activeRun()).toBeUndefined()
  })
})

describe('stored run in progress and the key going away', () => {
  it('the run file of a waiting run is sealed: no domain or validation value is readable', async () => {
    const h = await makeHarness()
    h.nc.status = 'PURCHASED'
    await h.wf.startRun(ownerCsr())
    await h.go()
    const runs = readdirSync(join(h.dir, 'reissue-runs'))
    expect(runs).toHaveLength(1)
    const bytes = readFileSync(join(h.dir, 'reissue-runs', runs[0] as string))
    expect(bytes.subarray(0, 5).toString()).toBe('H6ENC')
    for (const plain of ['example.com', h.nc.record.hostName, h.nc.record.target]) expect(bytes.includes(plain)).toBe(false)
  })

  it('when the key is gone mid-run (hold limit), the run stops at its saved state and resumes without a second reissue', async () => {
    const h = await makeHarness()
    const data = createMemoryDataCipher()
    const seal = data.seal.bind(data)
    let gone = false
    data.seal = (role, bytes) => {
      if (gone) throw new GateError('LOCKED')
      return seal(role, bytes)
    }
    h.nc.status = (poll) => {
      if (poll === 2) gone = true
      return poll < 4 ? 'PURCHASED' : 'ACTIVE'
    }
    const wf = h.build({ data })
    await wf.startRun(ownerCsr())
    await wf.idle()
    gone = false
    const again = h.build({ data })
    const stopped = (await again.activeRun())!
    expect(stopped.state).not.toBe('DONE')
    await again.resumeRun(stopped.id)
    expect((await h.go(again)).state).toBe('DONE')
    expect(h.nc.reissueCalls).toBe(1)
  })
})

describe('session hold', () => {
  it('the hold is taken before any connection is made, and released when the run stops', async () => {
    const h = await makeHarness()
    await fullRun(h)
    const first = h.events.findIndex((e) => e !== 'hold')
    expect(h.events[0]).toBe('hold')
    expect(first).toBeGreaterThan(0)
    expect(h.holds.active).toBe(0)
  })

  it('nothing is held while the run waits for the owner; each owner action takes a new hold', async () => {
    const h = await makeHarness()
    h.nc.status = 'PURCHASED'
    await h.wf.startRun(ownerCsr())
    const run = await h.go()
    expect(run.waiting).toBe('timeout')
    expect(h.holds.active).toBe(0)
    const before = h.holds.total
    h.nc.status = 'ACTIVE'
    await h.wf.keepWaiting(run.id)
    await h.go()
    expect(h.holds.total).toBeGreaterThan(before)
    expect(h.holds.active).toBe(0)
  })

  it('a stopped execution (kill) releases its hold too', async () => {
    const h = await makeHarness()
    h.crashAt = 'state:REISSUE_REQUESTED'
    await h.wf.startRun(ownerCsr())
    await h.wf.idle()
    expect(h.holds.active).toBe(0)
  })
})

describe('kill and resume', () => {
  const points = ['state:CSR_GENERATED', 'after-reissue-call', 'state:REISSUE_REQUESTED', 'state:DCV_WRITTEN', 'state:ISSUED', 'state:DOWNLOADED']
  for (const point of points) {
    it(`a kill at ${point} resumes to DONE with exactly one reissue request and no CNAME left`, async () => {
      const h = await makeHarness()
      h.nc.status = issuedAfter(1)
      h.crashAt = point
      await h.wf.startRun(ownerCsr())
      await h.wf.idle()
      const stopped = await h.latest()
      expect(isTerminal(stopped.state)).toBe(false)
      // a new process: new workflow object, same files
      const again = h.build()
      const id = (await again.activeRun())!.id
      await again.resumeRun(id)
      const run = await h.go(again)
      expect(run.state).toBe('DONE')
      expect(run.failure).toBeUndefined()
      expect(h.nc.reissueCalls).toBe(1)
      expect(h.cf.records.size).toBe(0)
      expect(h.holds.active).toBe(0)
    })
  }

  it('resume from REISSUE_SENDING adopts the new id found through ReplacedBy and asks for the CNAME values again', async () => {
    const h = await makeHarness()
    h.crashAt = 'after-reissue-call'
    await h.wf.startRun(ownerCsr())
    await h.wf.idle()
    expect((await h.latest()).state).toBe('REISSUE_SENDING')
    const again = h.build()
    await again.resumeRun((await again.activeRun())!.id)
    await h.go(again)
    expect(h.nc.editCalls).toBe(1)
    expect(h.nc.reissueCalls).toBe(1)
  })

  it('resume from REISSUE_SENDING without ReplacedBy never resends: it waits with the two choices; sendReissue then sends once more', async () => {
    const h = await makeHarness()
    h.nc.showsReplacedBy = false
    h.nc.status = 'ACTIVE'
    h.crashAt = 'after-reissue-call'
    await h.wf.startRun(ownerCsr())
    await h.wf.idle()
    const again = h.build()
    const id = (await again.activeRun())!.id
    await again.resumeRun(id)
    let run = await h.go(again)
    expect(run.state).toBe('REISSUE_SENDING')
    expect(run.waiting).toBe('ambiguous')
    expect(h.nc.reissueCalls).toBe(1)
    // resuming again does not resend either
    await again.resumeRun(id)
    await h.go(again)
    expect(h.nc.reissueCalls).toBe(1)
    // the owner decides
    await again.sendReissue(id)
    run = await h.go(again)
    expect(run.state).toBe('DONE')
    expect(h.nc.reissueCalls).toBe(2)
  })

  it('abandon is possible from the undetermined state and keeps the pending id rule', async () => {
    const h = await makeHarness()
    h.nc.showsReplacedBy = false
    h.crashAt = 'after-reissue-call'
    await h.wf.startRun(ownerCsr())
    await h.wf.idle()
    const again = h.build()
    const id = (await again.activeRun())!.id
    await again.resumeRun(id)
    await h.go(again)
    expect((await again.abandonRun(id)).state).toBe('ABANDONED')
    expect(h.nc.reissueCalls).toBe(1)
  })
})

describe('reissue step', () => {
  it('an error answer from Namecheap means "not accepted": back to CSR_GENERATED, retry sends again', async () => {
    const h = await makeHarness()
    h.nc.reissueError = new NamecheapError('API', 'Invalid CertificateID', '2011294')
    h.nc.status = 'ACTIVE'
    await h.wf.startRun(ownerCsr())
    let run = await h.go()
    expect(run.state).toBe('CSR_GENERATED')
    expect(run.failure?.step).toBe('reissue')
    expect(run.waiting).toBeUndefined()
    h.nc.reissueError = undefined
    await h.wf.retryStep(run.id)
    run = await h.go()
    expect(run.state).toBe('DONE')
    expect(h.nc.reissueCalls).toBe(2)
  })

  it('a network error or unreadable answer leaves the run undetermined, never resent automatically', async () => {
    for (const err of [new NamecheapError('NETWORK', 'timeout'), new NamecheapError('PARSE', 'response lacks element CommandResponse')]) {
      const h = await makeHarness()
      h.nc.reissueError = err
      h.nc.acceptDespiteError = true
      await h.wf.startRun(ownerCsr())
      const run = await h.go()
      expect(run.state).toBe('REISSUE_SENDING')
      expect(run.waiting).toBe('ambiguous')
      expect(run.failure?.message).toMatch(/not known whether/)
      h.nc.reissueError = undefined
      await h.wf.resumeRun(run.id)
      const after = await h.go()
      // ReplacedBy is visible, so the run continues on the new id without a second reissue
      expect(after.newCertificateId).toBe(NEW_ID)
      expect(h.nc.reissueCalls).toBe(1)
    }
  })

  it('the pending certificate id is stored when the reissue is accepted', async () => {
    const h = await makeHarness()
    h.nc.status = 'PURCHASED'
    await h.wf.startRun(ownerCsr())
    await h.go()
    expect((await h.config.read()).pendingCertificateId).toBe(NEW_ID)
    expect((await h.config.read()).currentCertificateId).toBe(OLD_ID)
  })
})

describe('validation CNAME', () => {
  it('writes the zone-completed name with the target exactly as returned', async () => {
    const h = await makeHarness()
    h.nc.record = { hostName: '_rel123', target: 'Dcv-One.Example.net.' }
    h.nc.status = 'PURCHASED'
    await h.wf.startRun(ownerCsr())
    await h.go()
    expect([...h.cf.records.values()]).toMatchObject([{ name: '_rel123.example.com', content: 'Dcv-One.Example.net.' }])
  })

  it('an existing record with other content fails the step showing both values and is not overwritten', async () => {
    const h = await makeHarness()
    const pre = h.cf.seed('_abc123.example.com', 'someone-else.example.org.')
    await h.wf.startRun(ownerCsr())
    const run = await h.go()
    expect(run.state).toBe('REISSUE_REQUESTED')
    expect(run.failure?.step).toBe('cname')
    expect(run.failure?.message).toContain('someone-else.example.org.')
    expect(run.failure?.message).toContain('dcv-one.example.net.')
    expect(h.cf.records.get(pre.id)?.content).toBe('someone-else.example.org.')
    expect(h.cf.created).toEqual([])
  })

  it('an identical existing record is reused and still present after cleanup', async () => {
    const h = await makeHarness()
    const pre = h.cf.seed('_abc123.example.com', 'dcv-one.example.net.')
    const run = await fullRun(h)
    expect(run.state).toBe('DONE')
    expect(run.dcv?.createdByRun).toBe(false)
    expect(h.cf.created).toEqual([])
    expect(h.cf.deleted).toEqual([])
    expect(h.cf.records.has(pre.id)).toBe(true)
  })

  it('an identical existing record is still present after abandon', async () => {
    const h = await makeHarness()
    const pre = h.cf.seed('_abc123.example.com', 'dcv-one.example.net.')
    h.nc.status = 'PURCHASED'
    await h.wf.startRun(ownerCsr())
    const run = await h.go()
    await h.wf.abandonRun(run.id)
    expect(h.cf.records.has(pre.id)).toBe(true)
    expect(h.cf.deleted).toEqual([])
  })

  it('a record created by the run is deleted by abandon, by its stored id', async () => {
    const h = await makeHarness()
    h.nc.status = 'PURCHASED'
    await h.wf.startRun(ownerCsr())
    const run = await h.go()
    expect(h.cf.records.size).toBe(1)
    const view = await h.wf.abandonRun(run.id)
    expect(view.state).toBe('ABANDONED')
    expect(h.cf.records.size).toBe(0)
    expect(h.cf.deleted).toEqual(h.cf.created)
    // the pending id stays: Namecheap already replaced the old one
    expect((await h.config.read()).pendingCertificateId).toBe(NEW_ID)
    expect(await h.wf.activeRun()).toBeUndefined()
  })

  it('a crash between creating the record and saving its id is recognised on retry: the record is still deleted at cleanup', async () => {
    const h = await makeHarness()
    const realCreate = h.cf.createCname.bind(h.cf)
    let crashed = false
    h.cf.createCname = async (n, c) => {
      const r = await realCreate(n, c)
      if (!crashed) {
        crashed = true
        throw new CloudflareError('NETWORK', 'connection lost after the record was created', undefined, true)
      }
      return r
    }
    h.nc.status = issuedAfter(0)
    await h.wf.startRun(ownerCsr())
    let run = await h.go()
    expect(run.failure?.step).toBe('cname')
    await h.wf.retryStep(run.id)
    run = await h.go()
    expect(run.state).toBe('DONE')
    expect(h.cf.created).toHaveLength(1)
    expect(h.cf.records.size).toBe(0)
  })

  it('a failed cleanup is a warning: the run is DONE, and the cleanup can be retried', async () => {
    const h = await makeHarness()
    h.cf.failDelete = true
    const run = await fullRun(h)
    expect(run.state).toBe('DONE')
    expect(run.dcv?.cleanupError).toMatch(/could not be deleted/)
    expect(h.cf.records.size).toBe(1)
    h.cf.failDelete = false
    await h.wf.retryCleanup(run.id)
    await h.go()
    expect(h.cf.records.size).toBe(0)
    expect((await h.latest()).dcv?.cleanupError).toBeUndefined()
  })

  it('abandon with a failing delete still abandons, warns, and the retry removes the record', async () => {
    const h = await makeHarness()
    h.nc.status = 'PURCHASED'
    await h.wf.startRun(ownerCsr())
    const run = await h.go()
    h.cf.failDelete = true
    const view = await h.wf.abandonRun(run.id)
    expect(view.state).toBe('ABANDONED')
    expect(view.dcv?.cleanupError).toBeDefined()
    h.cf.failDelete = false
    await h.wf.retryCleanup(run.id)
    await h.go()
    expect(h.cf.records.size).toBe(0)
  })
})

describe('polling', () => {
  it('timeout leaves the run in DCV_WRITTEN, waiting, with the CNAME in place', async () => {
    const h = await makeHarness()
    h.nc.status = 'PURCHASED'
    await h.wf.startRun(ownerCsr())
    const run = await h.go()
    expect(run.state).toBe('DCV_WRITTEN')
    expect(run.waiting).toBe('timeout')
    expect(h.cf.records.size).toBe(1)
    expect(h.holds.active).toBe(0)
    await expect(h.wf.resumeRun(run.id)).rejects.toMatchObject({ kind: 'RUN' })
  })

  it('"keep waiting" polls for another 60 minutes with the same rhythm; issuance in the second window completes', async () => {
    const h = await makeHarness()
    let calls = 0
    h.nc.status = () => (calls++ < POLL_OFFSETS_S.length + 5 ? 'PURCHASED' : 'ACTIVE')
    await h.wf.startRun(ownerCsr())
    let run = await h.go()
    expect(run.waiting).toBe('timeout')
    const firstWindow = h.nc.pollsOf(NEW_ID).length
    expect(firstWindow).toBe(POLL_OFFSETS_S.length)
    await h.wf.keepWaiting(run.id)
    run = await h.go()
    expect(run.state).toBe('DONE')
    const all = h.nc.pollsOf(NEW_ID)
    const secondStart = all[firstWindow]!
    // the second window restarts the rhythm: its first poll comes right away, the next one 30 s later
    expect(all[firstWindow + 1]! - secondStart).toBe(30_000)
    expect(secondStart - all[0]!).toBeGreaterThanOrEqual(3600_000)
  })

  it('an unexpected status stops polling and shows the raw status and description', async () => {
    const h = await makeHarness()
    h.nc.status = (n) => (n < 2 ? 'PURCHASED' : 'Rejected')
    await h.wf.startRun(ownerCsr())
    const run = await h.go()
    expect(run.waiting).toBe('unexpected-status')
    expect(run.certStatus).toEqual({ status: 'Rejected', description: 'description of Rejected' })
    expect(run.failure?.message).toContain('Rejected')
    expect(h.nc.pollsOf(NEW_ID)).toHaveLength(3)
  })

  it('status comparison ignores case', async () => {
    const h = await makeHarness()
    h.nc.status = (n) => (n < 2 ? 'purchased' : 'Active')
    await h.wf.startRun(ownerCsr())
    expect((await h.go()).state).toBe('DONE')
  })

  it('a failed poll (network) does not end the wait', async () => {
    const h = await makeHarness()
    const real = h.nc.getInfo.bind(h.nc)
    let n = 0
    h.nc.getInfo = async (id, w) => {
      if (id === NEW_ID && !w && n++ === 1) throw new NamecheapError('NETWORK', 'timeout')
      return real(id, w)
    }
    h.nc.status = (p) => (p < 2 ? 'PURCHASED' : 'ACTIVE')
    await h.wf.startRun(ownerCsr())
    expect((await h.go()).state).toBe('DONE')
  })

  it('re-trigger with an unchanged target keeps the record and starts a new window', async () => {
    const h = await makeHarness()
    h.nc.status = 'PURCHASED'
    await h.wf.startRun(ownerCsr())
    const run = await h.go()
    h.nc.status = 'ACTIVE'
    await h.wf.retriggerValidation(run.id)
    expect((await h.go()).state).toBe('DONE')
    expect(h.nc.editCalls).toBe(1)
    expect(h.cf.created).toHaveLength(1)
  })

  it('re-trigger with a changed target deletes the record this run created, writes the new one and stores its id', async () => {
    const h = await makeHarness()
    h.nc.status = 'PURCHASED'
    await h.wf.startRun(ownerCsr())
    const run = await h.go()
    const oldId = run.dcv!.recordId!
    h.nc.record = { hostName: '_abc123.example.com', target: 'dcv-two.example.net.' }
    await h.wf.retriggerValidation(run.id)
    h.nc.status = 'PURCHASED'
    const after = await h.go()
    expect(h.cf.deleted).toContain(oldId)
    expect(after.dcv?.recordId).not.toBe(oldId)
    expect(after.dcv?.target).toBe('dcv-two.example.net.')
    expect([...h.cf.records.values()].map((r) => r.content)).toEqual(['dcv-two.example.net.'])
    expect(after.waiting).toBe('timeout')
  })

  it('re-trigger with a changed target leaves a reused (not created) record untouched', async () => {
    const h = await makeHarness()
    const pre = h.cf.seed('_abc123.example.com', 'dcv-one.example.net.')
    h.nc.status = 'PURCHASED'
    await h.wf.startRun(ownerCsr())
    const run = await h.go()
    h.nc.record = { hostName: '_abc123.example.com', target: 'dcv-two.example.net.' }
    // the name is taken by the reused record with other content now: the new write fails visibly, nothing is overwritten
    await h.wf.retriggerValidation(run.id)
    const after = await h.go()
    expect(h.cf.records.get(pre.id)?.content).toBe('dcv-one.example.net.')
    expect(h.cf.deleted).toEqual([])
    expect(after.failure?.message).toMatch(/already exists/)
    // crD1: both values are shown
    expect(after.failure?.message).toContain('dcv-one.example.net.')
    expect(after.failure?.message).toContain('dcv-two.example.net.')
    expect(h.cf.created).toEqual([])
  })

  it('crD1: when the HostName also changes a new record is created and the reused one stays', async () => {
    const h = await makeHarness()
    const pre = h.cf.seed('_abc123.example.com', 'dcv-one.example.net.')
    h.nc.status = 'PURCHASED'
    await h.wf.startRun(ownerCsr())
    const run = await h.go()
    h.nc.record = { hostName: '_def456.example.com', target: 'dcv-two.example.net.' }
    await h.wf.retriggerValidation(run.id)
    const after = await h.go()
    expect(h.cf.records.get(pre.id)?.content).toBe('dcv-one.example.net.')
    expect([...h.cf.records.values()].map((r) => r.name).sort()).toEqual(['_abc123.example.com', '_def456.example.com'])
    expect(after.dcv?.createdByRun).toBe(true)
    expect(h.cf.deleted).toEqual([])
  })
})

describe('download and validation', () => {
  it('a certificate for another key is refused: nothing stored as current, the step can be retried', async () => {
    const h = await makeHarness()
    const p = sharedPki()
    const good = h.nc.certificatePem
    h.nc.certificatePem = p.ca.issueLeaf({ key: keyPair() }).pem
    h.nc.status = 'ACTIVE'
    await h.wf.startRun(ownerCsr())
    let run = await h.go()
    expect(run.state).toBe('ISSUED')
    expect(run.failure?.step).toBe('download')
    expect(run.failure?.message).toMatch(/certificate signing request/)
    expect(await h.store.currentMeta()).toBeUndefined()
    expect((await h.config.read()).currentCertificateId).toBe(OLD_ID)
    h.nc.certificatePem = good
    await h.wf.retryStep(run.id)
    run = await h.go()
    expect(run.state).toBe('DONE')
  })

  it('a chain that ends in an untrusted root is refused', async () => {
    const h = await makeHarness()
    const p = sharedPki()
    h.nc.intermediates = [p.other.intermediate.pem]
    h.nc.status = 'ACTIVE'
    await h.wf.startRun(ownerCsr())
    const run = await h.go()
    expect(run.state).toBe('ISSUED')
    expect(run.failure?.step).toBe('download')
  })

  it('stores the warning when the bare domain is missing', async () => {
    const h = await makeHarness()
    const p = sharedPki()
    h.nc.certificatePem = p.ca.issueLeaf({ key: p.key, sans: ['*.example.com'] }).pem
    h.nc.status = 'ACTIVE'
    await h.wf.startRun(ownerCsr())
    const run = await h.go()
    expect(run.state).toBe('DONE')
    expect(run.warnings.length).toBe(1)
    expect((await h.store.newest('example.com'))?.meta.warnings).toHaveLength(1)
  })
})

describe('deployment', () => {
  /** A finished reissue: the certificate is stored and nothing is deployed. */
  async function stored(h: Harness, wf = h.wf) {
    h.nc.status = 'ACTIVE'
    await wf.startRun(ownerCsr())
    await wf.idle()
    return (await wf.certificate())!.version
  }

  it('an unconfirmed host is not touched (no connection); the confirmed host is; confirming then retrying that host makes the version current', async () => {
    const h = await makeHarness()
    await h.config.update((c) => {
      delete c.confirmed.h2
    })
    const version = await stored(h)
    let cert = await deploy(h)
    expect(cert.hosts.h1?.status).toBe('ok')
    expect(cert.hosts.h2?.status).toBe('failed')
    expect(cert.hosts.h2?.error).toMatch(/not confirmed/)
    expect(cert.current).toBe(false)
    expect(h.remotes.byHost.h2!.connections).toBe(0)
    expect(h.remotes.byHost.h2!.log).toEqual([])
    const h1Connections = h.remotes.byHost.h1!.connections
    const cfg = await h.config.read()
    await h.config.confirm('h2', digestOfTarget(cfg.targets.h2!))
    await h.wf.retryHost(version, 'h2')
    await h.wf.idle()
    cert = (await h.wf.certificate())!
    expect(cert.current).toBe(true)
    expect(h.remotes.byHost.h1!.connections).toBe(h1Connections) // retrying one host does not touch the other
    expect(h.holds.active).toBe(0)
  })

  it('a host whose commands changed after confirmation is not touched', async () => {
    const h = await makeHarness()
    await h.config.update((c) => {
      c.targets.h1!.services[0]!.reload = 'systemctl reload nginx; id'
    })
    await stored(h)
    const cert = await deploy(h)
    expect(cert.hosts.h1?.status).toBe('failed')
    expect(h.remotes.byHost.h1!.connections).toBe(0)
  })

  it('one failing host: the other is verified, the current version does not move; retry of that host fixes it', async () => {
    const h = await makeHarness()
    h.remotes.byHost.h1!.failIf = (c) => (c === 'nginx -t' ? 1 : undefined)
    h.remotes.byHost.h1!.seed('/etc/ssl/site/fullchain.pem', 'OLD')
    const version = await stored(h)
    const cert = await deploy(h)
    expect(cert.hosts.h1?.status).toBe('failed')
    expect(cert.hosts.h1?.steps?.some((s) => s.name === 'nginx pre-check' && s.status === 'failed')).toBe(true)
    expect(cert.hosts.h2?.status).toBe('ok')
    expect(h.remotes.byHost.h1!.files.get('/etc/ssl/site/fullchain.pem')?.data).toBe('OLD')
    expect(h.remotes.byHost.h1!.log).not.toContain('systemctl reload nginx')
    expect(await h.store.currentMeta()).toBeUndefined() // the previous version stays the deployed reference
    h.remotes.byHost.h1!.failIf = undefined
    const h2Connections = h.remotes.byHost.h2!.connections
    await h.wf.retryHost(version, 'h1')
    await h.wf.idle()
    expect((await h.wf.certificate())!.current).toBe(true)
    expect(h.remotes.byHost.h2!.connections).toBe(h2Connections)
  })

  it('a verified host is not redeployed by a plain retry, but can be forced', async () => {
    const h = await makeHarness()
    h.remotes.byHost.h1!.failIf = (c) => (c === 'nginx -t' ? 1 : undefined)
    const version = await stored(h)
    await deploy(h)
    await expect(h.wf.retryHost(version, 'h2')).rejects.toMatchObject({ kind: 'RUN' })
    const before = h.remotes.byHost.h2!.connections
    await h.wf.retryHost(version, 'h2', true)
    await h.wf.idle()
    expect(h.remotes.byHost.h2!.connections).toBeGreaterThan(before)
  })

  it('Deploy again processes every target and replaces the previous results', async () => {
    const h = await makeHarness()
    await stored(h)
    await deploy(h)
    const [c1, c2] = [h.remotes.byHost.h1!.connections, h.remotes.byHost.h2!.connections]
    h.remotes.byHost.h2!.failIf = (c) => (c.includes('mv') ? 1 : undefined)
    const again = await deploy(h)
    expect(h.remotes.byHost.h1!.connections).toBeGreaterThan(c1)
    expect(h.remotes.byHost.h2!.connections).toBeGreaterThan(c2)
    expect(again.hosts.h2?.status).toBe('failed')
  })

  it('a host reached through a jump host reports "TLS not checked" and no handshake is attempted', async () => {
    const h = await makeHarness({
      targets: {
        h1: target({ services: [{ kind: 'shadowsocks', reload: 'systemctl restart ss', status: 'systemctl is-active ss', tlsEndpoint: { address: '192.0.2.10', port: 443, serverName: 'a.example.com' } }] }),
        h2: target({ certPath: '/srv/tls/chain.pem' })
      }
    })
    let probes = 0
    const wf = h.build({ hostInfo: async () => ({ viaJump: true, useSudo: false }), tlsFingerprint: async () => { probes++; return 'x' } })
    await stored(h, wf)
    const cert = await deploy(h, wf)
    expect(probes).toBe(0)
    expect(cert.hosts.h1?.tls).toBe('not checked')
    expect(cert.hosts.h1?.steps?.some((s) => /TLS not checked/.test(s.detail ?? ''))).toBe(true)
  })

  it('the request sent is the owner\'s, only the certificate is written and the fullchain has no root', async () => {
    const h = await makeHarness()
    const sent: string[] = []
    const reissue = h.nc.reissue.bind(h.nc)
    h.nc.reissue = (old, csr?: string) => {
      sent.push(csr as string)
      return reissue(old)
    }
    await fullRun(h)
    await deploy(h)
    expect(sent).toEqual([ownerCsr()])
    const r = h.remotes.byHost.h2!
    // apart from the two checks that search the certificate path and its backup for a key, no command mentions one
    expect(r.log.filter((l) => /key/i.test(l) && !/^test ! -e ('.*') && exit 1; grep -q -e 'PRIVATE KEY-----' \1$/.test(l))).toEqual([])
    expect(r.files.get('/srv/tls/chain.pem')?.data).not.toContain(sharedPki().ca.root.pem)
  })
})

describe('abandon', () => {
  it('abandon is offered in every non-terminal state and removes the run key', async () => {
    for (const point of ['state:REISSUE_REQUESTED', 'state:DCV_WRITTEN', 'state:ISSUED', 'state:DOWNLOADED']) {
      const h = await makeHarness()
      h.nc.status = 'ACTIVE'
      h.crashAt = point
      await h.wf.startRun(ownerCsr())
      await h.wf.idle()
      const again = h.build()
      const active = await again.activeRun()
      if (!active) continue
      const view = await again.abandonRun(active.id)
      expect(view.state).toBe('ABANDONED')
      expect(h.cf.records.size).toBe(0)
      expect((await readdir(join(h.dir, 'old-private-keys')).catch(() => []))).toEqual([])
    }
  })

  it('abandon stops a poll that is waiting', async () => {
    const h = await makeHarness()
    h.nc.status = 'PURCHASED'
    let release!: () => void
    const gate = new Promise<void>((r) => (release = r))
    const wf = h.build({
      sleep: async (_ms, signal) => {
        await new Promise<void>((resolve) => {
          signal.addEventListener('abort', () => resolve())
          gate.then(resolve)
        })
      }
    })
    const started = await wf.startRun(ownerCsr())
    await new Promise((r) => setTimeout(r, 50))
    const view = await wf.abandonRun(started.id)
    release()
    expect(view.state).toBe('ABANDONED')
    expect(h.holds.active).toBe(0)
  })

  it('a finished run cannot be abandoned', async () => {
    const h = await makeHarness()
    const run = await fullRun(h)
    await expect(h.wf.abandonRun(run.id)).rejects.toBeInstanceOf(CertError)
  })
})

describe('window edges, stops and owner actions', () => {
  const waitingRun = async (h: Harness) => {
    h.nc.status = 'PURCHASED'
    await h.wf.startRun(ownerCsr())
    return h.go()
  }

  it('an ACTIVE answer to the attempt at exactly 60:00 counts: no timeout', async () => {
    const h = await makeHarness()
    h.nc.status = issuedAfter(POLL_OFFSETS_S.length - 1)
    await h.wf.startRun(ownerCsr())
    const run = await h.go()
    expect(run.state).toBe('DONE')
    const polls = h.nc.pollsOf(NEW_ID)
    expect(polls.at(-1)! - polls[0]!).toBe(3600_000)
  })

  it('before the end of the window there is nothing to decide: still executing, "keep waiting" and re-trigger are refused', async () => {
    const h = await makeHarness()
    h.nc.status = 'PURCHASED'
    let open!: () => void
    const gate = new Promise<void>((r) => (open = r))
    const real = h.nc.getInfo.bind(h.nc)
    let polls = 0
    let held = false
    h.nc.getInfo = async (id, withCertificate) => {
      // the attempt at 59:00
      if (id === NEW_ID && ++polls === POLL_OFFSETS_S.length - 1) {
        held = true
        await gate
      }
      return real(id, withCertificate)
    }
    const { id } = await h.wf.startRun(ownerCsr())
    await expect.poll(() => held).toBe(true)
    const run = await h.latest()
    expect(run).toMatchObject({ executing: true, state: 'DCV_WRITTEN' })
    expect(run.waiting).toBeUndefined()
    await expect(h.wf.keepWaiting(id)).rejects.toMatchObject({ kind: 'RUN' })
    await expect(h.wf.retriggerValidation(id)).rejects.toMatchObject({ kind: 'RUN' })
    open()
    await h.wf.idle()
  })

  it('an unexpected status marks the poll step failed and accepts both actions', async () => {
    const h = await makeHarness()
    h.nc.status = 'FOO_BAR'
    await h.wf.startRun(ownerCsr())
    const run = await h.go()
    expect(run.steps.find((s) => s.name === 'poll')?.status).toBe('failed')
    await h.wf.retriggerValidation(run.id)
    expect((await h.go()).waiting).toBe('unexpected-status')
    await h.wf.keepWaiting(run.id)
    expect((await h.go()).waiting).toBe('unexpected-status')
  })

  it('a poll answer that cannot be read stops the run with a stored failure that can be retried', async () => {
    const h = await makeHarness()
    const message = 'response lacks attribute SSLGetInfoResult@Status'
    const real = h.nc.getInfo.bind(h.nc)
    let polls = 0
    h.nc.getInfo = async (id, withCertificate) => {
      if (id === NEW_ID && !withCertificate && ++polls === 1) throw new NamecheapError('PARSE', message)
      return real(id, withCertificate)
    }
    h.nc.status = 'ACTIVE'
    await h.wf.startRun(ownerCsr())
    const run = await h.go()
    expect(run.failure).toEqual({ step: 'poll', message })
    expect(run.state).toBe('DCV_WRITTEN')
    expect(polls).toBe(1)
    expect(h.holds.active).toBe(0)
    await h.wf.retryStep(run.id)
    expect((await h.go()).state).toBe('DONE')
  })

  it('a Cloudflare error that echoes the token is masked in the view and the log', async () => {
    const h = await makeHarness()
    h.cf.findCname = async () => {
      throw new CloudflareError('API', `Authentication error for ${CF_TOKEN}`)
    }
    await h.wf.startRun(ownerCsr())
    const run = await h.go()
    expect(run.failure).toEqual({ step: 'cname', message: 'Authentication error for [REDACTED]' })
    expect(readAllLogs(h.logsDir)).toContain('[REDACTED]')
    expect(readAllLogs(h.logsDir) + JSON.stringify(h.views)).not.toContain(CF_TOKEN)
  })

  it('re-trigger with the same target under another HostName rewrites the record', async () => {
    const h = await makeHarness()
    const run = await waitingRun(h)
    const old = run.dcv!.recordId!
    h.nc.record = { hostName: '_def456.example.com', target: h.nc.record.target }
    await h.wf.retriggerValidation(run.id)
    const after = await h.go()
    expect(h.cf.deleted).toEqual([old])
    expect([...h.cf.records.values()].map((r) => r.name)).toEqual(['_def456.example.com'])
    expect(after.dcv?.fullName).toBe('_def456.example.com')
  })

  it('a re-trigger answer that cannot be read changes neither the stored values nor Cloudflare', async () => {
    const h = await makeHarness()
    const run = await waitingRun(h)
    h.nc.editDcvMethod = async () => {
      throw new NamecheapError('PARSE', 'response lacks element DNS/HostName')
    }
    await h.wf.retriggerValidation(run.id)
    const after = await h.go()
    expect(after.failure?.message).toContain('HostName')
    expect(after.dcv).toEqual(run.dcv)
    expect(h.cf.created).toHaveLength(1)
    expect(h.cf.deleted).toEqual([])
  })

  it('when the old certificate cannot be read after a lost answer, the run waits for a choice and nothing is sent', async () => {
    const h = await makeHarness()
    h.nc.reissueError = new NamecheapError('NETWORK', 'timeout')
    await h.wf.startRun(ownerCsr())
    const run = await h.go()
    h.nc.getInfo = async () => {
      throw new NamecheapError('HTTP', 'Namecheap answered HTTP 500')
    }
    await h.wf.resumeRun(run.id)
    const after = await h.go()
    expect(after).toMatchObject({ state: 'REISSUE_SENDING', waiting: 'ambiguous' })
    expect(after.failure?.message).toContain('HTTP 500')
    expect([h.nc.reissueCalls, h.nc.editCalls, h.cf.created.length]).toEqual([1, 0, 0])
  })

  it('a reused record replaced under a new name: the finished run deletes only the record it created', async () => {
    const h = await makeHarness()
    const pre = h.cf.seed('_abc123.example.com', 'dcv-one.example.net.')
    const run = await waitingRun(h)
    h.nc.record = { hostName: '_def456.example.com', target: 'dcv-two.example.net.' }
    h.nc.status = 'ACTIVE'
    await h.wf.retriggerValidation(run.id)
    expect((await h.go()).state).toBe('DONE')
    expect(h.cf.deleted).toEqual(h.cf.created)
    expect([...h.cf.records.keys()]).toEqual([pre.id])
  })

  it('abandon before any record was written makes no Cloudflare call', async () => {
    const h = await makeHarness()
    h.crashAt = 'state:REISSUE_REQUESTED'
    await h.wf.startRun(ownerCsr())
    await h.wf.idle()
    expect((await h.wf.abandonRun((await h.latest()).id)).state).toBe('ABANDONED')
    expect(h.events).not.toContain('cloudflare')
  })

  it('a cleanup retry that fails again keeps the warning and can be repeated', async () => {
    const h = await makeHarness()
    const run = await waitingRun(h)
    h.cf.failDelete = true
    await h.wf.abandonRun(run.id)
    await h.wf.retryCleanup(run.id)
    const again = await h.go()
    expect(again.state).toBe('ABANDONED')
    expect(again.dcv?.cleanupError).toContain('could not be deleted')
    h.cf.failDelete = false
    await h.wf.retryCleanup(run.id)
    expect((await h.go()).dcv?.cleanupError).toBeUndefined()
    expect(h.cf.records.size).toBe(0)
  })

  it('a correctly linked chain whose root is not trusted fails at the download and nothing becomes current', async () => {
    const h = await makeHarness()
    const wf = h.build({ roots: [sharedPki().other.root.pem] })
    h.nc.status = 'ACTIVE'
    await wf.startRun(ownerCsr())
    const run = await h.go(wf)
    expect(run.state).toBe('ISSUED')
    expect(run.failure).toMatchObject({ step: 'download', message: expect.stringContaining('not in the trusted root list') })
    expect(await wf.certificate()).toBeUndefined()
    expect((await h.config.read()).currentCertificateId).toBe(OLD_ID)
  })
})

describe('logs', () => {
  it('a full run writes no API key, token, PEM block or credentialed URL to the logs or the run files', async () => {
    const h = await makeHarness()
    h.redactor.register(API_KEY)
    h.nc.reissueError = new NamecheapError('NETWORK', `request to https://user:${API_KEY}@api.example.com failed with key ${API_KEY} and token ${CF_TOKEN}`)
    h.nc.acceptDespiteError = true
    await h.wf.startRun(ownerCsr())
    await h.go()
    h.nc.reissueError = undefined
    h.nc.status = 'ACTIVE'
    const id = (await h.wf.activeRun())!.id
    await h.wf.resumeRun(id)
    await h.go()
    const files: string[] = []
    const walk = async (d: string) => {
      for (const e of await readdir(d, { withFileTypes: true }).catch(() => [])) {
        const p = join(d, e.name)
        if (e.isDirectory()) await walk(p)
        else files.push(p)
      }
    }
    await walk(h.logsDir)
    await walk(join(h.dir, 'reissue-runs'))
    expect(files.length).toBeGreaterThan(0)
    const text = (await Promise.all(files.map((f) => readFile(f, 'utf8')))).join('\n')
    expect(text).not.toContain(API_KEY)
    expect(text).not.toContain(CF_TOKEN)
    // the CSR in a run file is public data; no certificate or key block may appear anywhere
    expect(text).not.toMatch(/-----BEGIN (?!CERTIFICATE REQUEST)[A-Z ]+-----/)
    expect(text).not.toMatch(/https?:\/\/[^\s/@]+:[^\s/@]+@/)
    expect(text.length).toBeGreaterThan(100)
    void forge
  })
})

describe('C1: serialized entry points', () => {
  const gated = () => {
    let open!: () => void
    const gate = new Promise<void>((r) => (open = r))
    return { gate, open }
  }

  it('two simultaneous startRun calls create one run and send one reissue', async () => {
    const h = await makeHarness()
    const g = gated()
    h.nc.gate = g.gate
    h.nc.status = 'PURCHASED'
    const results = await Promise.allSettled([h.wf.startRun(ownerCsr()), h.wf.startRun(ownerCsr())])
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
    const rejected = results.find((r) => r.status === 'rejected') as PromiseRejectedResult
    expect(rejected.reason).toMatchObject({ kind: 'RUN' })
    g.open()
    await h.wf.idle()
    expect(h.nc.reissueCalls).toBe(1)
    expect(await h.wf.listRuns()).toHaveLength(1)
  })

  it('three simultaneous startRun calls on one workflow still send one reissue', async () => {
    const h = await makeHarness()
    h.nc.status = 'PURCHASED'
    await Promise.allSettled([h.wf.startRun(ownerCsr()), h.wf.startRun(ownerCsr()), h.wf.startRun(ownerCsr())])
    await h.wf.idle()
    expect(h.nc.reissueCalls).toBe(1)
    expect((await h.wf.listRuns()).length).toBe(1)
  })

  it('two simultaneous retryStep calls send one reissue', async () => {
    const h = await makeHarness()
    h.nc.reissueError = new NamecheapError('API', 'Invalid CertificateID', '2011294')
    await h.wf.startRun(ownerCsr())
    const run = await h.go()
    expect(run.state).toBe('CSR_GENERATED')
    expect(h.nc.reissueCalls).toBe(1)
    h.nc.reissueError = undefined
    const g = gated()
    h.nc.gate = g.gate
    h.nc.status = 'PURCHASED'
    const results = await Promise.allSettled([h.wf.retryStep(run.id), h.wf.retryStep(run.id)])
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
    g.open()
    await h.wf.idle()
    expect(h.nc.reissueCalls).toBe(2) // the first failed attempt plus exactly one retry
  })

  it('two simultaneous sendReissue calls send one request', async () => {
    const h = await makeHarness()
    h.nc.showsReplacedBy = false
    h.nc.status = 'PURCHASED'
    h.crashAt = 'after-reissue-call'
    await h.wf.startRun(ownerCsr())
    await h.wf.idle()
    const again = h.build()
    const id = (await again.activeRun())!.id
    await again.resumeRun(id)
    await h.go(again)
    expect((await h.latest(again)).waiting).toBe('ambiguous')
    expect(h.nc.reissueCalls).toBe(1)
    const g = gated()
    h.nc.gate = g.gate
    const results = await Promise.allSettled([again.sendReissue(id), again.sendReissue(id)])
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
    g.open()
    await again.idle()
    expect(h.nc.reissueCalls).toBe(2)
  })

  it('two simultaneous resume calls, or a resume and a retryStep, run one execution', async () => {
    const h = await makeHarness()
    h.nc.status = 'ACTIVE'
    h.crashAt = 'state:ISSUED'
    await h.wf.startRun(ownerCsr())
    await h.wf.idle()
    const again = h.build()
    const id = (await again.activeRun())!.id
    const results = await Promise.allSettled([again.resumeRun(id), again.retryStep(id)])
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
    await again.idle()
    expect((await h.latest(again)).state).toBe('DONE')
  })

  it('abandon racing a resume: one wins, the run ends consistent and nothing runs afterwards', async () => {
    const h = await makeHarness()
    h.nc.status = 'PURCHASED'
    await h.wf.startRun(ownerCsr())
    const run = await h.go()
    const results = await Promise.allSettled([h.wf.abandonRun(run.id), h.wf.abandonRun(run.id)])
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
    expect(h.cf.deleted).toHaveLength(1)
    expect(h.holds.active).toBe(0)
  })

  it('C8: the hold is taken before the run or any state is stored', async () => {
    const h = await makeHarness()
    const seen: string[][] = []
    const wf = h.build({
      session: {
        hold: () => {
          seen.push(readdirSync(join(h.dir, 'reissue-runs'), { withFileTypes: false }).map(String))
          return () => {}
        }
      }
    })
    mkdirSync(join(h.dir, 'reissue-runs'), { recursive: true })
    h.nc.status = 'PURCHASED'
    const started = await wf.startRun(ownerCsr())
    await wf.idle()
    expect(seen[0]).toEqual([]) // no run file, no key file yet
    // a resume takes its hold before the state is rewritten
    const before = readFileSync(join(h.dir, 'reissue-runs', `${started.id}.json`), 'utf8')
    let atHold = ''
    const wf2 = h.build({ session: { hold: () => { atHold = readFileSync(join(h.dir, 'reissue-runs', `${started.id}.json`), 'utf8'); return () => {} } } })
    await wf2.keepWaiting(started.id)
    await wf2.idle()
    expect(atHold).toBe(before)
  })
})

describe('C2: pending certificate id', () => {
  it('a new run after an abandoned accepted reissue reissues the pending id and says so', async () => {
    const h = await makeHarness()
    h.nc.status = 'PURCHASED'
    await h.wf.startRun(ownerCsr())
    const first = await h.go()
    await h.wf.abandonRun(first.id)
    expect((await h.config.read()).pendingCertificateId).toBe(NEW_ID)
    h.nc.status = 'ACTIVE'
    const view = await h.wf.startRun(ownerCsr())
    expect(view.oldCertificateId).toBe(NEW_ID)
    expect(view.reissueSource).toBe('pending')
    await h.wf.idle()
    expect(h.nc.reissuedFor).toEqual([OLD_ID, NEW_ID])
  })

  it('a run without a pending id uses the current id', async () => {
    const h = await makeHarness()
    const view = await h.wf.startRun(ownerCsr())
    expect(view.oldCertificateId).toBe(OLD_ID)
    expect(view.reissueSource).toBe('current')
    await h.wf.idle()
  })

  it('resuming a run whose id is missing in the configuration writes it again', async () => {
    const h = await makeHarness()
    h.nc.status = 'PURCHASED'
    h.crashAt = 'state:DCV_WRITTEN'
    await h.wf.startRun(ownerCsr())
    await h.wf.idle()
    await h.config.update((c) => {
      delete c.pendingCertificateId // the crash fell between the two writes
    })
    const again = h.build()
    await again.resumeRun((await again.activeRun())!.id)
    await h.go(again)
    expect((await h.config.read()).pendingCertificateId).toBe(NEW_ID)
  })
})

describe('C3: the record is there before polling', () => {
  it('a failed rewrite after re-trigger is repaired by the next attempt, which creates the record first', async () => {
    const h = await makeHarness()
    h.nc.status = 'PURCHASED'
    await h.wf.startRun(ownerCsr())
    const run = await h.go()
    h.nc.record = { hostName: '_abc123.example.com', target: 'dcv-two.example.net.' }
    const realCreate = h.cf.createCname.bind(h.cf)
    let fail = true
    h.cf.createCname = async (n, c) => {
      if (fail) throw new CloudflareError('API', 'Cloudflare error 9000: temporary', 9000)
      return realCreate(n, c)
    }
    await h.wf.retriggerValidation(run.id)
    let r = await h.go()
    expect(r.failure?.message).toMatch(/temporary/)
    expect(r.dcv?.recordId).toBeUndefined()
    expect(h.cf.records.size).toBe(0)
    fail = false
    h.nc.status = 'ACTIVE'
    await h.wf.retryStep(run.id) // allowed: the old record is gone, the decision is no longer pending
    r = await h.go()
    expect(r.state).toBe('DONE')
    expect(h.cf.created).toHaveLength(2)
  })

  it('polling never starts without a record id', async () => {
    const h = await makeHarness()
    h.nc.status = 'PURCHASED'
    await h.wf.startRun(ownerCsr())
    const run = await h.go()
    await h.wf.abandonRun(run.id)
    // a run in DCV_WRITTEN whose record id was lost
    const h2 = await makeHarness()
    h2.nc.status = 'ACTIVE'
    h2.crashAt = 'state:DCV_WRITTEN'
    await h2.wf.startRun(ownerCsr())
    await h2.wf.idle()
    const file = join(h2.dir, 'reissue-runs', `${(await h2.wf.activeRun())!.id}.json`)
    const doc = JSON.parse(readDataText(file))
    delete doc.run.dcv.recordId
    delete doc.run.dcv.createdByRun
    writeFileSync(file, JSON.stringify(doc))
    const again = h2.build()
    await again.resumeRun(doc.run.id)
    const r = await h2.go(again)
    expect(r.state).toBe('DONE')
    expect(h2.cf.created.length).toBeGreaterThanOrEqual(1)
  })
})

describe('C4: an expired polling window is replaced', () => {
  it('after a long stop a resume opens a new window and polls follow the schedule, no burst', async () => {
    const h = await makeHarness()
    h.nc.status = 'PURCHASED'
    h.crashAt = 'state:DCV_WRITTEN'
    await h.wf.startRun(ownerCsr())
    await h.wf.idle()
    // the app was stopped for three hours
    h.clock.t += 3 * 3600_000
    const resumedAt = h.clock.t
    const again = h.build()
    await again.resumeRun((await again.activeRun())!.id)
    const run = await h.go(again)
    expect(run.waiting).toBe('timeout')
    const polls = h.nc.pollsOf(NEW_ID)
    expect(polls[0]).toBe(resumedAt)
    expect(polls.map((t) => (t - polls[0]!) / 1000)).toEqual(POLL_OFFSETS_S)
  })

  it('R1: a resume 40 minutes into the window sends one query right away, not one per missed time point', async () => {
    const h = await makeHarness()
    h.nc.status = 'PURCHASED'
    h.crashAt = 'poll:120'
    await h.wf.startRun(ownerCsr())
    await h.wf.idle()
    // the window opened at the first poll; the process died 2 minutes in and returns at minute 40
    const run = (await h.wf.activeRun())!
    const windowStart = Date.parse(run.pollWindowStart!)
    h.clock.t = windowStart + 40 * 60_000
    const resumedAt = h.clock.t
    const again = h.build()
    await again.resumeRun(run.id)
    const done = await h.go(again)
    expect(done.waiting).toBe('timeout')
    const before = h.nc.pollsOf(NEW_ID).filter((t) => t < resumedAt).length
    expect(before).toBe(4) // offsets 0, 30, 60, 90; the process died before the one at 120 s
    const polls = h.nc.pollsOf(NEW_ID).filter((t) => t >= resumedAt).map((t) => t - resumedAt)
    expect(polls.filter((t) => t < 60_000)).toEqual([0]) // one query in the first minute
    // the rest follow the remaining schedule: every 2 minutes up to exactly 60:00 of the original window
    const expected = POLL_OFFSETS_S.filter((o) => o * 1000 > 40 * 60_000).map((o) => o * 1000 - 40 * 60_000)
    expect(polls.slice(1)).toEqual(expected)
    expect(polls.at(-1)).toBe(20 * 60_000)
  })

  it('crD2: the window is anchored at the first poll and stored; a kill right after DCV_WRITTEN and a resume 10 minutes later polls until P+3600 s', async () => {
    const h = await makeHarness()
    h.nc.status = 'PURCHASED'
    h.crashAt = 'state:DCV_WRITTEN'
    await h.wf.startRun(ownerCsr())
    await h.wf.idle()
    expect((await h.wf.activeRun())!.pollWindowStart).toBeUndefined() // no poll yet, so no window yet
    h.clock.t += 10 * 60_000
    const again = h.build()
    await again.resumeRun((await again.activeRun())!.id)
    const run = await h.go(again)
    expect(run.waiting).toBe('timeout')
    const polls = h.nc.pollsOf(NEW_ID)
    const p = polls[0]!
    expect(Date.parse(run.pollWindowStart!)).toBe(p) // stored anchor = first poll
    expect(polls.map((t) => (t - p) / 1000)).toEqual(POLL_OFFSETS_S)
    expect((polls.at(-1)! - p) / 1000).toBe(3600)
  })

  it('a window that is still open continues where it was', async () => {
    const h = await makeHarness()
    h.nc.status = (n) => (n < 3 ? 'PURCHASED' : 'ACTIVE')
    h.crashAt = 'state:DCV_WRITTEN'
    await h.wf.startRun(ownerCsr())
    await h.wf.idle()
    const started = h.clock.t
    h.clock.t += 10 * 60_000
    const again = h.build()
    await again.resumeRun((await again.activeRun())!.id)
    const run = await h.go(again)
    expect(run.state).toBe('DONE')
    // the missed polls of the first 10 minutes are not replayed: the next offsets in the schedule come first
    expect(h.nc.pollsOf(NEW_ID)[0]).toBeGreaterThanOrEqual(started + 10 * 60_000)
  })
})

describe('C9: abandon removes a record created just before a crash', () => {
  const crashAfterCreate = async (h: Harness) => {
    const realCreate = h.cf.createCname.bind(h.cf)
    h.cf.createCname = async (n, c) => {
      await realCreate(n, c)
      throw new CloudflareError('NETWORK', 'connection lost after the record was created', undefined, true)
    }
    h.nc.status = 'PURCHASED'
    await h.wf.startRun(ownerCsr())
    return h.go()
  }

  it('finds the record by name and deletes it when the content is the one this run wrote', async () => {
    const h = await makeHarness()
    const run = await crashAfterCreate(h)
    expect(run.dcv?.recordId).toBeUndefined()
    expect(run.dcv?.creating).toBe(true)
    expect(h.cf.records.size).toBe(1)
    await h.wf.abandonRun(run.id)
    expect(h.cf.records.size).toBe(0)
  })

  it('leaves a record with other content alone', async () => {
    const h = await makeHarness()
    const run = await crashAfterCreate(h)
    for (const r of h.cf.records.values()) r.content = 'someone-else.example.org.'
    const view = await h.wf.abandonRun(run.id)
    expect(view.state).toBe('ABANDONED')
    expect(h.cf.records.size).toBe(1)
    expect(h.cf.deleted).toEqual([])
  })

  it('a failing lookup is a warning that retryCleanup can repeat', async () => {
    const h = await makeHarness()
    const run = await crashAfterCreate(h)
    const realFind = h.cf.findCname.bind(h.cf)
    h.cf.findCname = async () => {
      throw new Error('offline')
    }
    const view = await h.wf.abandonRun(run.id)
    expect(view.dcv?.cleanupError).toMatch(/offline/)
    h.cf.findCname = realFind
    await h.wf.retryCleanup(run.id)
    await h.go()
    expect(h.cf.records.size).toBe(0)
  })
})

describe('C10: the Namecheap client log lines reach the run log', () => {
  it('command, certificate id and outcome are logged; the run log holds no key', async () => {
    const h = await makeHarness()
    await fullRun(h)
    const files: string[] = []
    for (const m of readdirSync(h.logsDir)) for (const f of readdirSync(join(h.logsDir, m))) if (!f.startsWith('index')) files.push(join(h.logsDir, m, f))
    const text = files.map((f) => readLogFileText(f)).join('\n')
    expect(text).toContain('namecheap.ssl.reissue certificate=fake outcome=received')
    expect(text).not.toContain(API_KEY)
  })
})

describe('crC1 / crC2: redaction of stored error text', () => {
  const fail = async (h: Harness, text: string) => {
    h.nc.reissueError = new NamecheapError('API', text, '1011102')
    h.nc.status = 'ACTIVE'
    await h.wf.startRun(ownerCsr())
    return h.go()
  }

  it('crC1: a credential echoed by Namecheap is shown as exactly [REDACTED], in the view, the run file and the log', async () => {
    const h = await makeHarness()
    const run = await fail(h, `Invalid ApiKey ${API_KEY} for this user`)
    expect(run.failure?.message).toBe('Invalid ApiKey [REDACTED] for this user')
    const files = readdirSync(join(h.dir, 'reissue-runs')).filter((f) => f.endsWith('.json'))
    expect(readDataText(join(h.dir, 'reissue-runs', files[0]!))).toContain('[REDACTED]')
    expect(readDataText(join(h.dir, 'reissue-runs', files[0]!))).not.toContain('[redacted]')
  })

  it('crC1: PEM blocks and URL credentials also use the exact marker', async () => {
    const h = await makeHarness()
    const run = await fail(h, 'x -----BEGIN PRIVATE KEY-----\nAAAA\n-----END PRIVATE KEY----- y https://user:pw@host.example.com/ z')
    expect(run.failure?.message).toBe('x [REDACTED] y https://[REDACTED]@host.example.com/ z')
  })

  it('crC2: base64 key material without BEGIN/END lines (64 or more characters) is replaced', async () => {
    const h = await makeHarness()
    const body = 'MIIEvQIBADANBgkqhkiG9w0BAQEFAASCBKcwggSjAgEAAoIBAQC7'.repeat(4)
    const run = await fail(h, `key leaked: ${body} end`)
    expect(run.failure?.message).toBe('key leaked: [REDACTED] end')
    // shorter text is left alone
    const h2 = await makeHarness()
    const run2 = await fail(h2, 'certificate id 1234567890abcdef is fine')
    expect(run2.failure?.message).toBe('certificate id 1234567890abcdef is fine')
  })

  it('ruling 2: after a poll timeout the poll step shows waiting, not failed; the two actions stay available', async () => {
    const h = await makeHarness()
    h.nc.status = 'PURCHASED'
    await h.wf.startRun(ownerCsr())
    const run = await h.go()
    expect(run.waiting).toBe('timeout')
    expect(run.steps.find((s) => s.name === 'poll')?.status).toBe('waiting')
    await expect(h.wf.keepWaiting(run.id)).resolves.toBeDefined()
    await h.wf.idle()
  })
})
