import { beforeAll, describe, expect, it, vi } from 'vitest'
import { verifyCertificate, type VerifiedCertificate } from '../../src/tools/cert/csr'
import { checkExpiry, daysRemaining } from '../../src/tools/cert/reminder'
import { CertStore } from '../../src/tools/cert/store'
import { makeCipher } from '../helpers/cert-kit'
import { keyPair, makeAuthority, makeCsr } from '../helpers/pki'
import { tmpDir } from '../helpers/tmp'

const DAY = 86_400_000
const NOW = new Date(2031, 5, 15, 10, 0, 0) // local time
let ca: ReturnType<typeof makeAuthority>
let k: ReturnType<typeof keyPair>

beforeAll(() => {
  ca = makeAuthority('Rem')
  k = keyPair()
}, 60_000)

async function setup(daysLeft: number | undefined) {
  const dir = await tmpDir()
  const clock = { now: NOW }
  const store = new CertStore(dir, makeCipher(), () => clock.now)
  if (daysLeft !== undefined) {
    const v: VerifiedCertificate = verifyCertificate({
      certificatePem: ca.issueLeaf({ key: k, notBefore: new Date(NOW.getTime() - 60 * DAY), notAfter: new Date(NOW.getTime() + daysLeft * DAY) }).pem,
      intermediatePems: [ca.intermediate.pem],
      csrPem: makeCsr(k),
      wildcardName: '*.example.com',
      now: new Date(NOW.getTime() - 30 * DAY),
      roots: [ca.root.pem]
    })
    const { version } = await store.saveVersion('example.com', '1', v)
    await store.setCurrent('example.com', version)
  }
  const notify = vi.fn()
  const setTray = vi.fn()
  const run = () => checkExpiry({ store, dataRoot: dir, now: () => clock.now, notify, setTray })
  return { run, notify, setTray, clock, dir }
}

describe('expiry reminder: boundaries and time zones', () => {
  it('exactly 24 hours left is "in 1 day"; exactly at notAfter it has expired', async () => {
    const day = await setup(1)
    await day.run()
    expect(day.notify.mock.calls[0]?.[0]).toBe('Certificate expires in 1 day')
    const now = await setup(0)
    await now.run()
    expect(now.notify.mock.calls[0]?.[0]).toBe('Certificate has expired')
  })

  it('days are elapsed 24-hour periods, also across a daylight-saving change', () => {
    vi.stubEnv('TZ', 'America/New_York')
    try {
      // 8 March 2031, 23:30 local; 24 hours later is 10 March on the local calendar
      const now = new Date(2031, 2, 8, 23, 30)
      const notAfter = new Date(now.getTime() + DAY)
      expect(notAfter.getDate() - now.getDate()).toBe(2)
      expect(daysRemaining(notAfter.toISOString(), now)).toBe(1)
    } finally {
      vi.unstubAllEnvs()
    }
  })

  it('the once-a-day rule uses the local day, not the UTC day', async () => {
    vi.stubEnv('TZ', 'Pacific/Kiritimati') // UTC+14
    try {
      const t = await setup(20)
      // one UTC day, two local days
      t.clock.now = new Date(Date.UTC(2031, 5, 15, 9, 59))
      await t.run()
      t.clock.now = new Date(Date.UTC(2031, 5, 15, 10, 1))
      await t.run()
      expect(t.notify).toHaveBeenCalledTimes(2)
      // the next UTC day, still the same local day
      t.clock.now = new Date(Date.UTC(2031, 5, 16, 9, 30))
      expect(await t.run()).toBe('already-notified')
    } finally {
      vi.unstubAllEnvs()
    }
  })
})

describe('expiry reminder', () => {
  it('counts whole days', () => {
    expect(daysRemaining(new Date(NOW.getTime() + 30 * DAY).toISOString(), NOW)).toBe(30)
    expect(daysRemaining(new Date(NOW.getTime() + 30 * DAY - 1).toISOString(), NOW)).toBe(29)
  })

  it('31 days left is silent and the tray stays normal', async () => {
    const t = await setup(31)
    expect(await t.run()).toBe('quiet')
    expect(t.notify).not.toHaveBeenCalled()
    expect(t.setTray).toHaveBeenLastCalledWith('normal')
  })

  it('exactly 30 days notifies and sets the tray warning', async () => {
    const t = await setup(30)
    expect(await t.run()).toBe('notified')
    expect(t.notify).toHaveBeenCalledOnce()
    expect(t.notify.mock.calls[0]?.[0]).toMatch(/30 days/)
    expect(t.setTray).toHaveBeenLastCalledWith('warning')
  })

  it('29 days notifies once per day, also after a restart; the next local day notifies again', async () => {
    const t = await setup(29)
    expect(await t.run()).toBe('notified')
    expect(await t.run()).toBe('already-notified')
    expect(t.notify).toHaveBeenCalledOnce()
    t.clock.now = new Date(NOW.getTime() + DAY)
    expect(await t.run()).toBe('notified')
    expect(t.notify).toHaveBeenCalledTimes(2)
  })

  it('a day boundary at local midnight counts as a new day', async () => {
    const t = await setup(20)
    t.clock.now = new Date(2031, 5, 15, 23, 59, 0)
    await t.run()
    t.clock.now = new Date(2031, 5, 16, 0, 1, 0)
    await t.run()
    expect(t.notify).toHaveBeenCalledTimes(2)
  })

  it('an expired certificate is labelled as expired', async () => {
    const t = await setup(5)
    t.clock.now = new Date(NOW.getTime() + 10 * DAY)
    expect(await t.run()).toBe('notified')
    expect(t.notify.mock.calls[0]?.[0]).toMatch(/expired/i)
  })

  it('C11: less than 24 hours left says "expires today", not "expired"; after notAfter it says expired', async () => {
    const t = await setup(0.5)
    expect(await t.run()).toBe('notified')
    expect(t.notify.mock.calls[0]?.[0]).toBe('Certificate expires today')
    expect(t.notify.mock.calls[0]?.[0]).not.toMatch(/expired/i)
    t.clock.now = new Date(NOW.getTime() + DAY) // another local day, and now past notAfter
    expect(await t.run()).toBe('notified')
    expect(t.notify.mock.calls[1]?.[0]).toBe('Certificate has expired')
  })

  it('no certificate: nothing is shown', async () => {
    const t = await setup(undefined)
    expect(await t.run()).toBe('none')
    expect(t.notify).not.toHaveBeenCalled()
    expect(t.setTray).not.toHaveBeenCalled()
  })

  it('works while locked: a cipher that refuses every call is never used', async () => {
    const t = await setup(10)
    const refuse = () => {
      throw Object.assign(new Error('locked'), { code: 'LOCKED' })
    }
    const locked = new CertStore(t.dir, { encrypt: refuse, decrypt: refuse }, () => NOW)
    const notify = vi.fn()
    expect(await checkExpiry({ store: locked, dataRoot: t.dir, now: () => NOW, notify, setTray: vi.fn() })).toBe('notified')
    expect(notify).toHaveBeenCalledOnce()
  })
})
