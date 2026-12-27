import { AsyncResource } from 'node:async_hooks'
import { createCipheriv, createDecipheriv, createHash, randomBytes, scryptSync } from 'node:crypto'
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { AuthError, AuthService, HOLD_LIMIT_MS, throttleDelaySeconds, type AuthState } from '../src/main/core/auth'
import { Redactor } from '../src/main/core/redactor'
import { SecretsService } from '../src/main/core/secrets'
import { readDataText } from './helpers/data'
import { FakeCryptoBackend } from './helpers/fake-crypto'
import { tmpDir } from './helpers/tmp'

const LOW = { N: 16, r: 1, p: 1 } // test-only cost
const PW = 'correct-horse-staple'
const PW2 = 'another phrase 2'

async function make(opts: { dir?: string; start?: number; idle?: () => number } = {}) {
  const dir = opts.dir ?? (await tmpDir())
  const clock = { t: opts.start ?? 1_000_000 }
  const redactor = new Redactor()
  const crypto = new FakeCryptoBackend()
  const secrets = new SecretsService(join(dir, 'secrets.json'), crypto, redactor)
  const states: AuthState[] = []
  let kdfRuns = 0
  const auth = new AuthService({
    path: join(dir, 'auth.json'),
    secrets,
    redactor,
    kdf: LOW,
    now: () => clock.t,
    getIdleSeconds: opts.idle,
    onStateChange: (s) => states.push(s),
    beforeKdf: () => kdfRuns++
  })
  secrets.setCipher(auth.cipher)
  await auth.init()
  return { dir, clock, secrets, auth, states, crypto, kdfRuns: () => kdfRuns, redactor }
}

/** A fresh service over the same files, as after an app restart. */
async function restart(dir: string, clock?: { t: number }) {
  return make({ dir, start: clock?.t })
}

/**
 * Takes a hold in a fresh async chain (hold() marks the calling async context as the holder) and returns
 * a function that runs code inside that holder context.
 */
async function startHolder(auth: AuthService, reason: string) {
  await new Promise((r) => setTimeout(r, 0))
  const release = auth.hold(reason)
  const run = AsyncResource.bind(<T>(fn: () => T): T => fn())
  return { release, run }
}

/** A context created now, before any hold exists: stands for an unrelated caller such as another IPC call. */
const unrelatedContext = () => AsyncResource.bind(<T>(fn: () => T): T => fn())

const code = async (p: Promise<unknown>) => p.then(() => 'ok', (e) => (e as AuthError).code ?? (e as Error).message)

async function allFilesText(dir: string): Promise<string> {
  let out = ''
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name)
    out += e.isDirectory() ? await allFilesText(p) : (await readFile(p)).toString('latin1') + (await readFile(p, 'utf8'))
  }
  return out
}

describe('setup and password rules', () => {
  it('starts in NO_PASSWORD, then UNLOCKED after setup, with auth.json written', async () => {
    const t = await make()
    expect((await t.auth.status()).state).toBe('NO_PASSWORD')
    await t.auth.setup(PW)
    expect(t.auth.currentState).toBe('UNLOCKED')
    const file = JSON.parse(await readFile(join(t.dir, 'auth.json'), 'utf8'))
    expect(file.kdf).toMatchObject({ name: 'scrypt', N: 16, r: 1, p: 1 })
    expect(Object.keys(file).sort()).toEqual(['kdf', 'settings', 'throttle', 'version', 'wrappedDek'])
  })

  it('counts code points after NFC: 5 and 21 rejected, 6 and 20 accepted, emoji count once', async () => {
    for (const [pw, okay] of [['a'.repeat(5), false], ['a'.repeat(21), false], ['a'.repeat(6), true], ['a'.repeat(20), true], ['😀'.repeat(6), true], ['😀'.repeat(21), false], ['e\u0301'.repeat(20), true], ['e\u0301'.repeat(21), false]] as const) {
      const t = await make()
      expect(await code(t.auth.setup(pw)), `${pw.length} units`).toBe(okay ? 'ok' : 'VALIDATION')
      if (!okay) expect(t.auth.currentState).toBe('NO_PASSWORD')
    }
  })

  it('the limit applies to setup and to the new password of a change, not to the current password', async () => {
    const t = await make()
    await t.auth.setup(PW)
    expect(await code(t.auth.changePassword(PW, 'a'.repeat(5)))).toBe('VALIDATION')
    expect(await code(t.auth.changePassword(PW, 'a'.repeat(21)))).toBe('VALIDATION')
    // the current password is only checked against the stored one, never for its length
    expect(await code(t.auth.changePassword('x'.repeat(40), 'a'.repeat(6)))).toBe('WRONG_PASSWORD')
    expect(await code(t.auth.changePassword(PW, 'a'.repeat(20)))).toBe('ok')
    expect(await code(t.auth.changePassword('a'.repeat(20), 'a'.repeat(6)))).toBe('ok')
  })

  it('a password of 40 characters stored before the 6 to 20 rule still unlocks and can be changed', async () => {
    const t = await make()
    await t.auth.setup(PW)
    t.auth.lock()
    // rewrite auth.json as the earlier version would have: the same data key, wrapped by a key derived from a long password
    const path = join(t.dir, 'auth.json')
    const file = JSON.parse(await readFile(path, 'utf8')) as { kdf: { N: number; r: number; p: number; salt: string }; wrappedDek: { nonce: string; ciphertext: string; tag: string } }
    const derive = (pw: string) => scryptSync(pw.normalize('NFC'), Buffer.from(file.kdf.salt, 'base64'), 32, { N: file.kdf.N, r: file.kdf.r, p: file.kdf.p })
    const w = file.wrappedDek
    const d = createDecipheriv('aes-256-gcm', derive(PW), Buffer.from(w.nonce, 'base64'))
    d.setAuthTag(Buffer.from(w.tag, 'base64'))
    const dek = Buffer.concat([d.update(Buffer.from(w.ciphertext, 'base64')), d.final()])
    const longPw = 'long old password of forty characters 1234'.slice(0, 40)
    expect([...longPw].length).toBe(40)
    const nonce = randomBytes(12)
    const c = createCipheriv('aes-256-gcm', derive(longPw), nonce)
    const ct = Buffer.concat([c.update(dek), c.final()])
    file.wrappedDek = { nonce: nonce.toString('base64'), ciphertext: ct.toString('base64'), tag: c.getAuthTag().toString('base64') }
    await writeFile(path, JSON.stringify(file))
    const again = await restart(t.dir)
    expect(await code(again.auth.unlock(longPw))).toBe('ok')
    expect(await code(again.auth.changePassword(longPw, PW2))).toBe('ok')
    again.auth.lock()
    expect(await code(again.auth.unlock(PW2))).toBe('ok')
  })

  it('a 6-character password is registered with the redactor while the call runs', async () => {
    const t = await make()
    const six = 'Zq9-X4'
    ;(t.secrets as unknown as { clearAll: () => Promise<void> }).clearAll = async () => {
      throw new Error(`failure with ${six}`)
    }
    const e = (await t.auth.setup(six).then(() => undefined, (x) => x as Error)) as Error
    expect(e.message).toBe('failure with [REDACTED]')
  })

  it('a non-string password is rejected', async () => {
    const t = await make()
    expect(await code(t.auth.setup(12345678901234))).toBe('VALIDATION')
    expect(await code(t.auth.setup(undefined))).toBe('VALIDATION')
  })

  it('setup after a password exists is rejected and changes nothing', async () => {
    const t = await make()
    await t.auth.setup(PW)
    const before = await readFile(join(t.dir, 'auth.json'), 'utf8')
    expect(await code(t.auth.setup(PW2))).toBe('BAD_STATE')
    t.auth.lock()
    expect(await code(t.auth.setup(PW2))).toBe('BAD_STATE')
    expect(await readFile(join(t.dir, 'auth.json'), 'utf8')).toBe(before)
    await t.auth.unlock(PW)
  })

  it('erases secrets that exist when the first password is set', async () => {
    const t = await make()
    t.auth.setup(PW).catch(() => {})
    await t.auth.setup(PW).catch(() => {})
    t.auth.lock()
    // simulate leftovers: a development-build entry stored before any password
    await writeFile(join(t.dir, 'secrets.json'), JSON.stringify({ version: 2, entries: { 'old.entry': 'AAAA' } }))
    await rm(join(t.dir, 'auth.json'))
    const again = await restart(t.dir)
    expect((await again.auth.status()).state).toBe('NO_PASSWORD')
    await again.auth.setup(PW2)
    expect(await again.secrets.names()).toEqual([])
  })
})

describe('binding of secrets to the password', () => {
  it('no plaintext on disk: neither password nor secret value, even after undoing the safeStorage layer', async () => {
    const t = await make()
    await t.auth.setup(PW)
    const value = 'api-key-value-123456'
    await t.secrets.set('cert.apiKey', value)
    const text = await allFilesText(t.dir)
    expect(text).not.toContain(PW)
    expect(text).not.toContain(value)
    const stored = JSON.parse(readDataText(join(t.dir, 'secrets.json'))).entries['cert.apiKey'] as string
    const inner = await t.crypto.decrypt(Buffer.from(stored, 'base64')) // what safeStorage protects
    expect(inner.toString('latin1')).not.toContain(value)
    expect(inner.length).toBe(12 + value.length + 16) // nonce + ciphertext + tag
  })

  it('wrong password: unlock fails, secrets stay unreadable', async () => {
    const t = await make()
    await t.auth.setup(PW)
    await t.secrets.set('cert.apiKey', 'api-key-value-123456')
    t.auth.lock()
    expect(await code(t.auth.unlock('wrong password here'))).toBe('WRONG_PASSWORD')
    expect(t.auth.currentState).toBe('LOCKED')
    expect(await code(t.secrets.get('cert.apiKey'))).toBe('LOCKED')
    expect(await code(t.secrets.set('cert.apiKey', 'new-value-123456'))).toBe('LOCKED')
    await t.auth.unlock(PW)
    expect(await t.secrets.get('cert.apiKey')).toBe('api-key-value-123456')
  })

  it('a ciphertext copied under another name cannot be read', async () => {
    const t = await make()
    await t.auth.setup(PW)
    await t.secrets.set('cert.one', 'value-for-one-123')
    await t.secrets.set('cert.two', 'value-for-two-456')
    const f = JSON.parse(readDataText(join(t.dir, 'secrets.json')))
    f.entries['cert.two'] = f.entries['cert.one']
    await writeFile(join(t.dir, 'secrets.json'), JSON.stringify(f))
    expect(await t.secrets.get('cert.one')).toBe('value-for-one-123')
    await expect(t.secrets.get('cert.two')).rejects.toBeTruthy()
  })

  it('deleting auth.json and setting a new password leaves no previous secret retrievable', async () => {
    const t = await make()
    await t.auth.setup(PW)
    await t.secrets.set('cert.apiKey', 'api-key-value-123456')
    await rm(join(t.dir, 'auth.json'))
    const again = await restart(t.dir)
    await again.auth.setup(PW2)
    expect(await code(again.secrets.get('cert.apiKey'))).toBe('NOT_FOUND')
    expect(await again.secrets.names()).toEqual([])
  })

  it('a forged wrappedDek made from another password unlocks but yields no old secret', async () => {
    const t = await make()
    await t.auth.setup(PW)
    await t.secrets.set('cert.apiKey', 'api-key-value-123456')
    const other = await make()
    await other.auth.setup(PW2)
    const forged = JSON.parse(await readFile(join(other.dir, 'auth.json'), 'utf8'))
    await writeFile(join(t.dir, 'auth.json'), JSON.stringify(forged))
    const again = await restart(t.dir)
    expect(await code(again.auth.unlock(PW))).toBe('WRONG_PASSWORD')
    await again.auth.unlock(PW2)
    await expect(again.secrets.get('cert.apiKey')).rejects.toBeTruthy()
  })

  it('low-cost parameters still verify the password correctly; stored parameters are used on unlock', async () => {
    const t = await make()
    await t.auth.setup(PW)
    const again = await restart(t.dir)
    expect(await code(again.auth.unlock(PW2))).toBe('WRONG_PASSWORD')
    await again.auth.unlock(PW)
    expect(again.auth.currentState).toBe('UNLOCKED')
  })

  it('NFC: set in decomposed form, unlock in composed form', async () => {
    const t = await make()
    const decomposed = 'café-password-é'.normalize('NFD')
    const composed = decomposed.normalize('NFC')
    expect(decomposed).not.toBe(composed)
    await t.auth.setup(decomposed)
    t.auth.lock()
    await t.auth.unlock(composed)
    expect(t.auth.currentState).toBe('UNLOCKED')
  })
})

describe('throttling', () => {
  it('delay table', () => {
    expect([1, 2, 3, 4, 5, 12, 13, 14, 40].map(throttleDelaySeconds)).toEqual([0, 0, 0, 1, 2, 256, 300, 300, 300])
  })

  it('failures 1-3 need no wait; the 4th and later are rejected before the KDF until the delay has passed', async () => {
    const t = await make()
    await t.auth.setup(PW)
    t.auth.lock()
    for (let i = 1; i <= 3; i++) expect(await code(t.auth.unlock('bad password ' + i + 'xxxx'))).toBe('WRONG_PASSWORD')
    expect(await code(t.auth.unlock('bad password 4xxxx'))).toBe('WRONG_PASSWORD') // n=4 -> 1 s
    const runs = t.kdfRuns()
    expect(await code(t.auth.unlock(PW))).toBe('THROTTLED') // correct password during lockout
    expect(t.kdfRuns()).toBe(runs) // no KDF
    expect((await t.auth.status()).retryAfterSeconds).toBe(1)
    t.clock.t += 999
    expect(await code(t.auth.unlock(PW))).toBe('THROTTLED')
    t.clock.t += 1
    expect(await code(t.auth.unlock('bad password 5xxxx'))).toBe('WRONG_PASSWORD') // n=5 -> 2 s
    t.clock.t += 1999
    expect(await code(t.auth.unlock(PW))).toBe('THROTTLED')
    t.clock.t += 1
    await t.auth.unlock(PW)
    // the counter reset on success
    t.auth.lock()
    for (let i = 0; i < 3; i++) expect(await code(t.auth.unlock('bad password x' + i + 'xxx'))).toBe('WRONG_PASSWORD')
    expect(await code(t.auth.unlock(PW))).toBe('ok')
  })

  it('rejected attempts during a lockout do not increase the counter', async () => {
    const t = await make()
    await t.auth.setup(PW)
    t.auth.lock()
    for (let i = 0; i < 4; i++) await code(t.auth.unlock('bad password ' + i + 'xxxx'))
    for (let i = 0; i < 5; i++) expect(await code(t.auth.unlock('bad password again'))).toBe('THROTTLED')
    const file = JSON.parse(await readFile(join(t.dir, 'auth.json'), 'utf8'))
    expect(file.throttle.failedCount).toBe(4)
  })

  it('reaches the 300 s cap', async () => {
    const t = await make()
    await t.auth.setup(PW)
    t.auth.lock()
    for (let i = 1; i <= 13; i++) {
      t.clock.t += 400_000
      await code(t.auth.unlock('bad password ' + i + 'xxxx'))
    }
    expect((await t.auth.status()).retryAfterSeconds).toBe(300)
  })

  it('the lockout survives a restart', async () => {
    const t = await make()
    await t.auth.setup(PW)
    t.auth.lock()
    for (let i = 0; i < 5; i++) await code(t.auth.unlock('bad password ' + i + 'xxxx')) // n=5 -> 2 s
    const again = await restart(t.dir, t.clock)
    const runs = again.kdfRuns()
    expect(await code(again.auth.unlock(PW))).toBe('THROTTLED')
    expect(again.kdfRuns()).toBe(runs)
    again.clock.t += 2000
    await again.auth.unlock(PW)
  })

  it('unlock and change-password share one counter', async () => {
    const t = await make()
    await t.auth.setup(PW)
    for (let i = 0; i < 2; i++) expect(await code(t.auth.changePassword('wrong old password', PW2))).toBe('WRONG_PASSWORD')
    t.auth.lock()
    expect(await code(t.auth.unlock('bad password 3xxxx'))).toBe('WRONG_PASSWORD') // 3rd failure
    expect(await code(t.auth.unlock('bad password 4xxxx'))).toBe('WRONG_PASSWORD') // 4th: now locked out
    expect(await code(t.auth.unlock(PW))).toBe('THROTTLED')
  })

  it('concurrent wrong attempts are counted one by one', async () => {
    const t = await make()
    await t.auth.setup(PW)
    t.auth.lock()
    await Promise.all(Array.from({ length: 3 }, (_, i) => code(t.auth.unlock('bad password ' + i + 'xxxx'))))
    expect(JSON.parse(await readFile(join(t.dir, 'auth.json'), 'utf8')).throttle.failedCount).toBe(3)
  })
})

describe('locking, holds and idle', () => {
  it('lock closes the gate and wipes the key; unlock reopens', async () => {
    const t = await make()
    await t.auth.setup(PW)
    expect(t.auth.keyLoaded).toBe(true)
    t.auth.lock()
    expect(t.auth.unlocked).toBe(false)
    expect(t.auth.keyLoaded).toBe(false)
    expect(t.states).toEqual(['UNLOCKED', 'LOCKED'])
  })

  it('idle time above the timeout locks; below does not; the timeout is configurable within 1-60', async () => {
    let idle = 0
    const t = await make({ idle: () => idle })
    await t.auth.setup(PW)
    idle = 599
    t.auth.tick()
    expect(t.auth.unlocked).toBe(true)
    // exactly the timeout does not lock (the spec says "exceeds"); one second more does (D-PW-C1)
    idle = 600
    t.auth.tick()
    expect(t.auth.unlocked).toBe(true)
    idle = 601
    t.auth.tick()
    expect(t.auth.unlocked).toBe(false)
    await t.auth.unlock(PW)
    expect(await t.auth.setIdleTimeout(1)).toBe(1)
    idle = 60
    t.auth.tick()
    expect(t.auth.unlocked).toBe(true)
    idle = 61
    t.auth.tick()
    expect(t.auth.unlocked).toBe(false)
  })

  it('timeout outside 1-60, fractions and non-numbers are rejected and the old value is kept', async () => {
    const t = await make()
    await t.auth.setup(PW)
    await t.auth.setIdleTimeout(5)
    for (const bad of [0, 61, -1, 2.5, '5', undefined, NaN]) expect(await code(t.auth.setIdleTimeout(bad))).toBe('VALIDATION')
    expect((await t.auth.status()).idleTimeoutMinutes).toBe(5)
    for (const good of [1, 60]) await t.auth.setIdleTimeout(good)
    const again = await restart(t.dir)
    expect((await again.auth.status()).idleTimeoutMinutes).toBe(60)
  })

  it('setting the timeout needs the unlocked state', async () => {
    const t = await make()
    await t.auth.setup(PW)
    t.auth.lock()
    expect(await code(t.auth.setIdleTimeout(5))).toBe('LOCKED')
  })

  it('hold: the holder keeps reading while locked, others get LOCKED, release wipes the key', async () => {
    const t = await make()
    await t.auth.setup(PW)
    await t.secrets.set('cert.apiKey', 'api-key-value-123456')
    const other = unrelatedContext()
    const h = await startHolder(t.auth, 'renewal')
    t.auth.lock()
    expect(t.auth.unlocked).toBe(false)
    expect(t.auth.keyLoaded).toBe(true) // kept alive by the hold
    expect(await other(() => code(t.secrets.get('cert.apiKey')))).toBe('LOCKED') // not the holder
    expect(await h.run(() => code(t.secrets.get('cert.apiKey')))).toBe('ok') // the holder's own context still reads
    expect(await h.run(() => code(t.secrets.set('cert.apiKey', 'api-key-value-654321')))).toBe('ok')
    h.release()
    expect(t.auth.keyLoaded).toBe(false)
    expect(await h.run(() => code(t.secrets.get('cert.apiKey')))).toBe('LOCKED')
  })

  it('a second holder cannot read through the first holder\'s hold', async () => {
    const t = await make()
    await t.auth.setup(PW)
    await t.secrets.set('cert.apiKey', 'api-key-value-123456')
    const other = unrelatedContext()
    const a = await startHolder(t.auth, 'a')
    const b = await startHolder(t.auth, 'b')
    t.auth.lock()
    a.release()
    expect(await other(() => code(t.secrets.get('cert.apiKey')))).toBe('LOCKED')
    expect(await b.run(() => code(t.secrets.get('cert.apiKey')))).toBe('ok')
    expect(await a.run(() => code(t.secrets.get('cert.apiKey')))).toBe('LOCKED') // a's own hold is gone
    b.release()
    expect(t.auth.keyLoaded).toBe(false)
  })

  it('hold limit: still readable one millisecond before 2 h, wiped at 2 h, counted from the earliest hold', async () => {
    const t = await make()
    await t.auth.setup(PW)
    await t.secrets.set('cert.apiKey', 'api-key-value-123456')
    const first = await startHolder(t.auth, 'first')
    t.clock.t += 30 * 60_000
    const second = await startHolder(t.auth, 'second') // a later hold does not extend the limit
    t.auth.lock()
    t.clock.t += HOLD_LIMIT_MS - 30 * 60_000 - 1
    t.auth.tick()
    expect(t.auth.keyLoaded).toBe(true)
    expect(await second.run(() => code(t.secrets.get('cert.apiKey')))).toBe('ok')
    t.clock.t += 1
    expect(await second.run(() => code(t.secrets.get('cert.apiKey')))).toBe('LOCKED') // the read itself notices the expiry
    expect(t.auth.keyLoaded).toBe(false)
    expect(await first.run(() => code(t.secrets.get('cert.apiKey')))).toBe('LOCKED')
    await t.auth.unlock(PW)
    expect(await t.secrets.get('cert.apiKey')).toBe('api-key-value-123456') // retryable after unlock
  })

  it('no new hold can start while locked', async () => {
    const t = await make()
    await t.auth.setup(PW)
    t.auth.lock()
    expect(() => t.auth.hold('x')).toThrowError(/locked/i)
  })

  it('a hold that is older than 2 h when the app locks wipes at once', async () => {
    const t = await make()
    await t.auth.setup(PW)
    t.auth.hold('long')
    t.clock.t += HOLD_LIMIT_MS
    t.auth.lock()
    expect(t.auth.keyLoaded).toBe(false)
  })

  it('release is idempotent', async () => {
    const t = await make()
    await t.auth.setup(PW)
    const a = t.auth.hold('a')
    t.auth.hold('b')
    a()
    a()
    expect(t.auth.activeHolds()).toEqual(['b'])
  })
})

describe('change password', () => {
  it('re-wraps the same key: new password unlocks, old does not, secrets stay readable', async () => {
    const t = await make()
    await t.auth.setup(PW)
    await t.secrets.set('cert.apiKey', 'api-key-value-123456')
    const entriesBefore = await readFile(join(t.dir, 'secrets.json'), 'utf8')
    await t.auth.changePassword(PW, PW2)
    expect(await readFile(join(t.dir, 'secrets.json'), 'utf8')).toBe(entriesBefore) // secrets not rewritten
    expect(await t.secrets.get('cert.apiKey')).toBe('api-key-value-123456')
    const again = await restart(t.dir)
    expect(await code(again.auth.unlock(PW))).toBe('WRONG_PASSWORD')
    await again.auth.unlock(PW2)
    expect(await again.secrets.get('cert.apiKey')).toBe('api-key-value-123456')
  })

  it('a wrong old password is rejected, counts as a failure and changes nothing', async () => {
    const t = await make()
    await t.auth.setup(PW)
    const before = JSON.parse(await readFile(join(t.dir, 'auth.json'), 'utf8'))
    expect(await code(t.auth.changePassword('wrong old password', PW2))).toBe('WRONG_PASSWORD')
    const after = JSON.parse(await readFile(join(t.dir, 'auth.json'), 'utf8'))
    expect(after.wrappedDek).toEqual(before.wrappedDek)
    expect(after.throttle.failedCount).toBe(1)
  })

  it('an invalid new password is rejected without counting a failure', async () => {
    const t = await make()
    await t.auth.setup(PW)
    expect(await code(t.auth.changePassword(PW, 'short'))).toBe('VALIDATION')
    expect(JSON.parse(await readFile(join(t.dir, 'auth.json'), 'utf8')).throttle.failedCount).toBe(0)
  })

  it('needs the unlocked state', async () => {
    const t = await make()
    await t.auth.setup(PW)
    t.auth.lock()
    expect(await code(t.auth.changePassword(PW, PW2))).toBe('LOCKED')
  })

  it('uses a new salt and does not keep the live key zeroed', async () => {
    const t = await make()
    await t.auth.setup(PW)
    await t.secrets.set('cert.apiKey', 'api-key-value-123456')
    const salt1 = JSON.parse(await readFile(join(t.dir, 'auth.json'), 'utf8')).kdf.salt
    await t.auth.changePassword(PW, PW2)
    expect(JSON.parse(await readFile(join(t.dir, 'auth.json'), 'utf8')).kdf.salt).not.toBe(salt1)
    expect(await t.secrets.get('cert.apiKey')).toBe('api-key-value-123456') // still readable in this session
  })
})

describe('reset', () => {
  it('RESET erases all secrets and auth.json and returns to NO_PASSWORD; hosts file untouched', async () => {
    const t = await make()
    await t.auth.setup(PW)
    await t.secrets.set('cert.apiKey', 'api-key-value-123456')
    await writeFile(join(t.dir, 'hosts.json'), '{"version":1,"hosts":[]}')
    t.auth.lock()
    await t.auth.reset('RESET')
    expect(t.auth.currentState).toBe('NO_PASSWORD')
    await expect(readFile(join(t.dir, 'auth.json'))).rejects.toBeTruthy()
    expect(await t.secrets.names()).toEqual([])
    expect(await readFile(join(t.dir, 'hosts.json'), 'utf8')).toBe('{"version":1,"hosts":[]}')
    await t.auth.setup(PW2)
  })

  it('any other phrase erases nothing: lowercase, padded, empty, non-string', async () => {
    const t = await make()
    await t.auth.setup(PW)
    await t.secrets.set('cert.apiKey', 'api-key-value-123456')
    t.auth.lock()
    for (const bad of ['reset', 'RESET ', ' RESET', '', 'RESE', undefined, 5]) expect(await code(t.auth.reset(bad))).toBe('BAD_PHRASE')
    await t.auth.unlock(PW)
    expect(await t.secrets.get('cert.apiKey')).toBe('api-key-value-123456')
  })

  it('works during a lockout, sets the failure count to zero and needs no password', async () => {
    const t = await make()
    await t.auth.setup(PW)
    t.auth.lock()
    for (let i = 0; i < 5; i++) await code(t.auth.unlock('bad password ' + i + 'xxxx'))
    expect(await code(t.auth.unlock(PW))).toBe('THROTTLED')
    await t.auth.reset('RESET')
    await t.auth.setup(PW2)
    t.auth.lock()
    expect(await code(t.auth.unlock('bad password again!'))).toBe('WRONG_PASSWORD') // counter starts at 1 again
    expect(JSON.parse(await readFile(join(t.dir, 'auth.json'), 'utf8')).throttle.failedCount).toBe(1)
  })

  it('is not available while unlocked', async () => {
    const t = await make()
    await t.auth.setup(PW)
    expect(await code(t.auth.reset('RESET'))).toBe('BAD_STATE')
    expect(t.auth.unlocked).toBe(true)
  })

  it('wipes a key that a hold was keeping alive', async () => {
    const t = await make()
    await t.auth.setup(PW)
    t.auth.hold('op')
    t.auth.lock()
    expect(t.auth.keyLoaded).toBe(true)
    await t.auth.reset('RESET')
    expect(t.auth.keyLoaded).toBe(false)
    expect(t.auth.activeHolds()).toEqual([])
  })
})

describe('corrupt auth.json', () => {
  async function corrupted(content: string) {
    const t = await make()
    await t.auth.setup(PW)
    await t.secrets.set('cert.apiKey', 'api-key-value-123456')
    await writeFile(join(t.dir, 'auth.json'), content)
    return restart(t.dir)
  }

  it.each([
    ['truncated JSON', '{"version":1,"kdf":{"na'],
    ['missing wrappedDek', JSON.stringify({ version: 1, kdf: { name: 'scrypt', N: 16, r: 1, p: 1, salt: 'AAAA' }, throttle: { failedCount: 0, nextAllowedAt: 0 } })],
    ['unknown version', JSON.stringify({ version: 9 })],
    ['absurd scrypt cost', JSON.stringify({ version: 1, kdf: { name: 'scrypt', N: 2 ** 30, r: 8, p: 1, salt: 'AAAA' }, wrappedDek: { nonce: 'AAAAAAAAAAAAAAAA', ciphertext: 'A'.repeat(44), tag: 'A'.repeat(24) }, throttle: { failedCount: 0, nextAllowedAt: 0 } })]
  ])('%s: state LOCKED with an error; unlock and setup fail; reset works; file untouched until then', async (_name, content) => {
    const t = await corrupted(content)
    const s = await t.auth.status()
    expect(s.state).toBe('LOCKED')
    expect(s.error).toBeTruthy()
    expect(await code(t.auth.unlock(PW))).toBe('CORRUPT_AUTH')
    expect(await code(t.auth.setup(PW2))).toBe('BAD_STATE')
    expect(await readFile(join(t.dir, 'auth.json'), 'utf8')).toBe(content)
    await t.auth.reset('RESET')
    expect((await t.auth.status()).state).toBe('NO_PASSWORD')
    expect((await t.auth.status()).error).toBeUndefined()
    await t.auth.setup(PW2)
  })
})

describe('the password never leaks', () => {
  it('appears in no file and in no error message after setup, failed and successful unlock, and change', async () => {
    const t = await make()
    const secretPw = 'unique-pw-leak-test'
    const wrong = 'unique-pw-leak-bad'
    const next = 'unique-pw-leak-new'
    const messages: string[] = []
    const note = async (p: Promise<unknown>) => {
      try {
        await p
      } catch (e) {
        messages.push((e as Error).message)
      }
    }
    await t.auth.setup(secretPw)
    t.auth.lock()
    await note(t.auth.unlock(wrong))
    await note(t.auth.unlock(secretPw))
    await note(t.auth.changePassword(wrong, next))
    await note(t.auth.changePassword(secretPw, next))
    await note(t.auth.changePassword(next, 'short'))
    await t.secrets.set('cert.apiKey', 'api-key-value-123456')
    await mkdir(join(t.dir, 'logs'), { recursive: true })
    const text = await allFilesText(t.dir)
    for (const p of [secretPw, wrong, next]) {
      expect(text).not.toContain(p)
      expect(messages.join('\n')).not.toContain(p)
      // since review fix P1 the password is masked only while a call runs; afterwards ordinary text is not altered
      expect(t.redactor.redact(`x ${p} y`)).toBe(`x ${p} y`)
    }
  })
})

describe('review fixes P1-P4', () => {
  it('P1: a wrong password is no longer masked after the call, a registered stored secret of the same value still is', async () => {
    const t = await make()
    await t.auth.setup(PW)
    t.auth.lock()
    const guess = 'typed wrong guess 99'
    await code(t.auth.unlock(guess))
    expect(t.redactor.redact(`log ${guess} end`)).toBe(`log ${guess} end`)
    await t.auth.unlock(PW)
    expect(t.redactor.redact(`log ${PW} end`)).toBe(`log ${PW} end`)
    await t.auth.changePassword(PW, PW2)
    expect(t.redactor.redact(`${PW} ${PW2}`)).toBe(`${PW} ${PW2}`)
    // a stored secret that happens to have the same value keeps being masked
    await t.secrets.set('cert.apiKey', PW2)
    t.auth.lock()
    await t.auth.unlock(PW2)
    expect(t.redactor.redact(`x ${PW2} y`)).toBe('x [REDACTED] y')
  })

  it('P1: an error thrown while the call runs is already masked when it leaves', async () => {
    const t = await make()
    const leaky = 'leaky password 1'
    ;(t.secrets as unknown as { clearAll: () => Promise<void> }).clearAll = async () => {
      throw new Error(`disk failure while handling ${leaky}`)
    }
    const e = (await t.auth.setup(leaky).then(() => undefined, (x) => x as Error)) as Error
    expect(e.message).toBe('disk failure while handling [REDACTED]')
    expect(e.stack ?? '').not.toContain(leaky)
    // ... and after the call the value is no longer registered
    expect(t.redactor.redact(`later ${leaky}`)).toBe(`later ${leaky}`)
  })

  it('P1: the redactor counts registrations', () => {
    const r = new Redactor()
    r.register('shared-value-1')
    r.register('shared-value-1')
    r.unregister('shared-value-1')
    expect(r.redact('a shared-value-1 b')).toBe('a [REDACTED] b')
    r.unregister('shared-value-1')
    expect(r.redact('a shared-value-1 b')).toBe('a shared-value-1 b')
    r.unregister('never-registered') // no effect, no error
  })

  it('P2: a slow status read cannot overwrite the state of an unlock that finished meanwhile', async () => {
    const dir = await tmpDir()
    const first = await make({ dir })
    await first.auth.setup(PW)
    let stall: (() => void) | undefined
    let stalledOnce = false
    const redactor = new Redactor()
    const secrets = new SecretsService(join(dir, 'secrets.json'), new FakeCryptoBackend(), redactor)
    const auth = new AuthService({
      path: join(dir, 'auth.json'), secrets, redactor, kdf: LOW,
      beforeRead: async () => {
        if (stalledOnce) return
        stalledOnce = true
        await new Promise<void>((r) => (stall = r))
      }
    })
    const status = auth.status() // first read stalls here
    const unlock = auth.unlock(PW)
    await new Promise((r) => setTimeout(r, 20))
    stall?.()
    await Promise.all([status, unlock])
    expect(auth.currentState).toBe('UNLOCKED')
    expect((await auth.status()).state).toBe('UNLOCKED')
  })

  it('P2: the same for setup: a stalled status read does not turn a finished setup back into NO_PASSWORD', async () => {
    const dir = await tmpDir()
    let stall: (() => void) | undefined
    let stalledOnce = false
    const redactor = new Redactor()
    const secrets = new SecretsService(join(dir, 'secrets.json'), new FakeCryptoBackend(), redactor)
    const auth = new AuthService({
      path: join(dir, 'auth.json'), secrets, redactor, kdf: LOW,
      beforeRead: async () => {
        if (stalledOnce) return
        stalledOnce = true
        await new Promise<void>((r) => (stall = r))
      }
    })
    const status = auth.status()
    const setup = auth.setup(PW)
    await new Promise((r) => setTimeout(r, 20))
    stall?.()
    await Promise.all([status, setup])
    expect(auth.currentState).toBe('UNLOCKED')
  })

  it('P3: a hold that is 2 h old is dropped by the periodic check even while unlocked', async () => {
    const t = await make()
    await t.auth.setup(PW)
    t.auth.hold('forgotten')
    t.clock.t += HOLD_LIMIT_MS - 1
    t.auth.tick()
    expect(t.auth.activeHolds()).toEqual(['forgotten'])
    t.clock.t += 1
    t.auth.tick()
    expect(t.auth.activeHolds()).toEqual([])
    t.auth.lock()
    expect(t.auth.keyLoaded).toBe(false) // nothing keeps the key alive any more
  })

  it('P4: a stored wait longer than 300 s is treated as 300 s', async () => {
    const t = await make()
    await t.auth.setup(PW)
    t.auth.lock()
    const file = JSON.parse(await readFile(join(t.dir, 'auth.json'), 'utf8'))
    file.throttle = { failedCount: 20, nextAllowedAt: t.clock.t + 10 * 24 * 3600_000 }
    await writeFile(join(t.dir, 'auth.json'), JSON.stringify(file))
    const again = await restart(t.dir, t.clock)
    expect((await again.auth.status()).retryAfterSeconds).toBe(300)
    expect(await code(again.auth.unlock(PW))).toBe('THROTTLED')
    again.clock.t += 300_000
    await again.auth.unlock(PW)
    expect(again.auth.unlocked).toBe(true)
  })
})

describe('unlock and current password have no length rule of their own', () => {
  it('a short wrong password is a wrong password, counted; trailing spaces are not trimmed (UA2-A-132, 135)', async () => {
    const t = await make()
    await t.auth.setup('abcde ')
    t.auth.lock()
    expect(await code(t.auth.unlock('abcde'))).toBe('WRONG_PASSWORD')
    expect(await code(t.auth.unlock('x'))).toBe('WRONG_PASSWORD')
    expect(JSON.parse(await readFile(join(t.dir, 'auth.json'), 'utf8')).throttle.failedCount).toBe(2)
    expect(await code(t.auth.unlock('abcde '))).toBe('ok')
  })

  it('input over 4096 characters is refused without a key derivation and is not counted (UA2-A-123, 133)', async () => {
    const t = await make()
    await t.auth.setup(PW)
    const huge = 'x'.repeat(4097)
    const before = t.kdfRuns()
    expect(await code(t.auth.changePassword(huge, PW2))).toBe('VALIDATION')
    t.auth.lock()
    expect(await code(t.auth.unlock(huge))).toBe('VALIDATION')
    expect(t.kdfRuns()).toBe(before)
    expect(JSON.parse(await readFile(join(t.dir, 'auth.json'), 'utf8')).throttle.failedCount).toBe(0)
  })
})

describe('throttling across restart, change password and a refused reset', () => {
  const bad = (t: Awaited<ReturnType<typeof make>>) => code(t.auth.unlock('bad password xxxx'))
  const throttle = async (dir: string) => (JSON.parse(await readFile(join(dir, 'auth.json'), 'utf8')) as { throttle: { failedCount: number; nextAllowedAt: number } }).throttle

  it('the failure count continues after a restart: the next failure is the 4th and waits one second', async () => {
    const t = await make()
    await t.auth.setup(PW)
    t.auth.lock()
    for (let i = 0; i < 3; i++) await bad(t)
    const again = await restart(t.dir, t.clock)
    await bad(again)
    expect(await throttle(t.dir)).toEqual({ failedCount: 4, nextAllowedAt: t.clock.t + 1000 })
  })

  it('change password obeys the wait: after 4 wrong old passwords even the right one is refused without a key derivation', async () => {
    const t = await make()
    await t.auth.setup(PW)
    for (let i = 0; i < 4; i++) expect(await code(t.auth.changePassword('wrong old password', PW2))).toBe('WRONG_PASSWORD')
    const before = await readFile(join(t.dir, 'auth.json'), 'utf8')
    const runs = t.kdfRuns()
    t.clock.t += 500
    expect(await code(t.auth.changePassword(PW, PW2))).toBe('THROTTLED')
    expect(t.kdfRuns()).toBe(runs)
    expect(await readFile(join(t.dir, 'auth.json'), 'utf8')).toBe(before)
  })

  it('a wrong reset phrase during a wait does not end the wait', async () => {
    const t = await make()
    await t.auth.setup(PW)
    t.auth.lock()
    for (let i = 0; i < 5; i++) await bad(t)
    expect(await code(t.auth.reset('reset'))).toBe('BAD_PHRASE')
    expect(await code(t.auth.unlock(PW))).toBe('THROTTLED')
    expect((await throttle(t.dir)).failedCount).toBe(4) // the 5th attempt was refused and not counted
  })
})

describe('the data key, holds and stored parameters', () => {
  it('neither the data key nor a password hash is on disk, and lock zeroes the key buffer in place', async () => {
    const t = await make()
    await t.auth.setup(PW)
    await t.secrets.set('cert.apiKey', 'api-key-value-123456')
    const dek = (t.auth as unknown as { dek: Buffer }).dek
    const copy = Buffer.from(dek)
    expect(copy.some((b) => b !== 0)).toBe(true)
    const text = await allFilesText(t.dir)
    const hash = createHash('sha256').update(PW).digest()
    for (const b of [copy, hash]) for (const form of [b.toString('latin1'), b.toString('hex'), b.toString('base64')]) expect(text).not.toContain(form)
    t.auth.lock()
    expect(dek.every((b) => b === 0)).toBe(true)
  })

  it.each(['ciphertext', 'tag', 'nonce'] as const)('one flipped byte in the wrapped key %s: the right password no longer unlocks', async (field) => {
    const t = await make()
    await t.auth.setup(PW)
    t.auth.lock()
    const path = join(t.dir, 'auth.json')
    const file = JSON.parse(await readFile(path, 'utf8')) as { wrappedDek: Record<typeof field, string> }
    const b = Buffer.from(file.wrappedDek[field], 'base64')
    b[0] = (b[0] as number) ^ 1
    file.wrappedDek[field] = b.toString('base64')
    await writeFile(path, JSON.stringify(file))
    expect(await code(t.auth.unlock(PW))).toBe('WRONG_PASSWORD')
    expect(t.auth.currentState).toBe('LOCKED')
  })

  it.each<[string, string[] | string]>([
    ['without kdf', ['kdf']], ['without wrappedDek', ['wrappedDek']], ['without throttle', ['throttle']],
    ['without kdf.salt', ['kdf', 'salt']], ['without wrappedDek.tag', ['wrappedDek', 'tag']],
    ['empty file', ''], ['not JSON', 'not json'], ['empty object', '{}']
  ])(
    'auth.json damaged (%s): treated as corrupt, not as "no password", and left untouched',
    async (_name, damage) => {
      const t = await make()
      await t.auth.setup(PW)
      const path = join(t.dir, 'auth.json')
      let content: string
      if (typeof damage === 'string') content = damage
      else {
        const file = JSON.parse(await readFile(path, 'utf8')) as Record<string, Record<string, unknown>>
        const [field, inner] = damage as [string, string?]
        if (inner) delete file[field]![inner]
        else delete file[field]
        content = JSON.stringify(file)
      }
      await writeFile(path, content)
      const again = await restart(t.dir)
      expect(await again.auth.status()).toMatchObject({ state: 'LOCKED', error: expect.any(String) })
      expect(await code(again.auth.unlock(PW))).toBe('CORRUPT_AUTH')
      expect(await code(again.auth.setup(PW2))).toBe('BAD_STATE')
      expect(await readFile(path, 'utf8')).toBe(content)
    }
  )

  it('without a test override the production cost is written, and stored parameters win over it on unlock', async () => {
    const low = await make()
    await low.auth.setup(PW)
    const production = async (dir: string) => {
      const redactor = new Redactor()
      const secrets = new SecretsService(join(dir, 'secrets.json'), new FakeCryptoBackend(), redactor)
      const auth = new AuthService({ path: join(dir, 'auth.json'), secrets, redactor })
      secrets.setCipher(auth.cipher)
      await auth.init()
      return auth
    }
    expect(await code((await production(low.dir)).unlock(PW))).toBe('ok')
    const dir = await tmpDir()
    await (await production(dir)).setup(PW)
    expect(JSON.parse(await readFile(join(dir, 'auth.json'), 'utf8')).kdf).toMatchObject({ name: 'scrypt', N: 131072, r: 8, p: 1 })
  })

  it('the periodic check alone removes an expired hold while locked, and keeps a younger one', async () => {
    const t = await make()
    await t.auth.setup(PW)
    t.auth.hold('old')
    t.clock.t += HOLD_LIMIT_MS / 2
    const young = t.auth.hold('young')
    t.clock.t += HOLD_LIMIT_MS / 2
    t.auth.tick()
    expect(t.auth.activeHolds()).toEqual(['young'])
    young()
    t.auth.hold('only')
    t.auth.lock()
    t.clock.t += HOLD_LIMIT_MS
    t.auth.tick()
    expect(t.auth.keyLoaded).toBe(false)
    expect(t.auth.activeHolds()).toEqual([])
  })

  it('the password is compared after NFC only: a ligature does not equal its letters', async () => {
    const t = await make()
    await t.auth.setup('o\uFB01ce-door-1')
    t.auth.lock()
    expect(await code(t.auth.unlock('ofice-door-1'))).toBe('WRONG_PASSWORD')
  })
})

describe('the password is masked only while its call runs', () => {
  it('masked during unlock and change (old and new), plain again after success, wrong password, wait and bad length', async () => {
    const dir = await tmpDir()
    const redactor = new Redactor()
    const secrets = new SecretsService(join(dir, 'secrets.json'), new FakeCryptoBackend(), redactor)
    const clock = { t: 1_000_000 }
    const wrong = 'typed wrong guess 99'
    const during: string[] = []
    const auth: AuthService = new AuthService({
      path: join(dir, 'auth.json'), secrets, redactor, kdf: LOW, now: () => clock.t,
      beforeKdf: () => void during.push(redactor.redact(`${wrong}|${PW}|${PW2}`))
    })
    secrets.setCipher(auth.cipher)
    await auth.init()
    await auth.setup(PW)
    const plain = () => expect(redactor.redact(`${wrong}|${PW}|${PW2}|short`)).toBe(`${wrong}|${PW}|${PW2}|short`)
    auth.lock()
    during.length = 0
    await code(auth.unlock(wrong))
    expect(during.pop()).toBe(`[REDACTED]|${PW}|${PW2}`)
    plain()
    await auth.unlock(PW)
    expect(during.pop()).toBe(`${wrong}|[REDACTED]|${PW2}`)
    plain()
    await code(auth.changePassword(wrong, PW2))
    plain()
    await auth.changePassword(PW, PW2)
    expect(during.pop()).toBe(`${wrong}|[REDACTED]|[REDACTED]`)
    plain()
    auth.lock()
    for (let i = 0; i < 4; i++) await code(auth.unlock(wrong))
    expect(await code(auth.unlock(wrong))).toBe('THROTTLED')
    plain()
    expect(await code(auth.unlock('x'.repeat(4097)))).toBe('VALIDATION')
    plain()
  })
})
