import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { REMINDER_FILE } from './paths'
import { createMemoryDataCipher, isGateError, type DataCipher } from '../../main/core/data-cipher'
import { JsonStore } from '../../main/core/json-store'
import type { CertStore } from './store'

export const REMIND_WITHIN_DAYS = 30
const DAY_MS = 24 * 3600_000

export interface ReminderDeps {
  store: CertStore
  /** The app data folder. */
  dataRoot: string
  now: () => Date
  notify: (title: string, body: string) => void
  setTray: (state: 'normal' | 'warning') => void
  /** Seals the reminder state with the data key. Production passes the shared object. */
  data?: DataCipher
}

/** floor((notAfter - now) / 24 h); 0 or less means expired. */
export function daysRemaining(notAfter: string, now: Date): number {
  return Math.floor((new Date(notAfter).getTime() - now.getTime()) / DAY_MS)
}

const localDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

export type ReminderOutcome = 'none' | 'quiet' | 'notified' | 'already-notified'

/**
 * Reads the expiry date of the certificate on the hosts (no secret; it is sealed, so it needs the key). With 30 days or
 * fewer left, and after
 * expiry, sends one notification per local day and sets the tray to warning.
 */
export async function checkExpiry(d: ReminderDeps): Promise<ReminderOutcome> {
  // a locked app or a migration (gate error) skips the check; a damaged store is an error for the caller to report
  const subject = await d.store.expirySubject().catch((e: unknown) => {
    if (isGateError(e)) return undefined
    throw e
  })
  if (!subject) return 'none'
  const now = d.now()
  const days = daysRemaining(subject.notAfter, now)
  if (days > REMIND_WITHIN_DAYS) {
    d.setTray('normal')
    return 'quiet'
  }
  d.setTray('warning')
  await mkdir(d.dataRoot, { recursive: true })
  const state = new JsonStore<{ version: number; lastNotifiedDay: string }>(join(d.dataRoot, REMINDER_FILE), 1, () => ({ version: 1, lastNotifiedDay: '' }), {}, undefined, {
    cipher: d.data ?? createMemoryDataCipher(),
    label: 'Reminder'
  })
  // a damaged state file is an error state: it is not overwritten (the caller ignores the error; the tray stays on warning)
  const last = await state.read()
  const today = localDay(now)
  if (last.lastNotifiedDay === today) return 'already-notified'
  // expired only once notAfter has passed; less than 24 hours left is "today"
  const expired = new Date(subject.notAfter).getTime() <= now.getTime()
  d.notify(
    expired ? 'Certificate has expired' : days === 0 ? 'Certificate expires today' : `Certificate expires in ${days} day${days === 1 ? '' : 's'}`,
    `${subject.domain}: ${expired ? 'expired' : 'valid until'} ${subject.notAfter.slice(0, 10)}. ${subject.pending ? 'Deploy the stored certificate' : 'Start a reissue'} from the Certificates tool.`
  )
  await state.write({ version: 1, lastNotifiedDay: today })
  return 'notified'
}
