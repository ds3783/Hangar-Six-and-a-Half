// The recorded data version (change `env-data-folder`).
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { UpgradeHooks } from '../../src/main/core/migration'
import { writeSealedFile } from '../../src/main/core/sealed-file'
import { certTool } from '../../src/tools/cert'
import { exists, makeApp, PW } from '../helpers/data-app'
import { tmpDir } from '../helpers/tmp'
import { wire } from '../helpers/tool-wire'

const authFile = async (dir: string) => JSON.parse(await readFile(join(dir, 'auth.json'), 'utf8')) as Record<string, unknown>
const version = async (dir: string) => (await authFile(dir)).dataVersion

/** An installation from before the version was recorded. */
async function installation(): Promise<string> {
  const dir = await tmpDir()
  const app = await makeApp({ dir, upgrade: false })
  await app.auth.setup(PW)
  app.auth.lock()
  expect(await version(dir)).toBeUndefined()
  return dir
}

const nothing: UpgradeHooks = { needed: async () => false, run: async () => {} }
const work = (fail: boolean): UpgradeHooks => ({
  needed: async () => true,
  run: async (env) => {
    await env.attempt('item', async () => {
      if (fail) throw new Error('broken')
    })
  }
})

async function unlockWith(dir: string, hooks: UpgradeHooks) {
  const app = await makeApp({ dir, upgrade: hooks })
  await app.auth.unlock(PW)
  return app
}

describe('data version', () => {
  afterEach(() => void vi.restoreAllMocks())

  it('is recorded at setup and at the first unlock of current data, which runs no step', async () => {
    const fresh = await tmpDir()
    await (await makeApp({ dir: fresh })).auth.setup(PW)
    expect(await version(fresh)).toBe(1)

    const dir = await installation()
    const run = vi.fn(async () => {})
    await unlockWith(dir, { needed: async () => false, run })
    expect(await version(dir)).toBe(1)
    expect(run).not.toHaveBeenCalled()
  })

  it('a failed item records nothing; the next successful unlock does', async () => {
    const dir = await installation()
    ;(await unlockWith(dir, work(true))).auth.lock()
    expect(await version(dir)).toBeUndefined()
    await unlockWith(dir, work(false))
    expect(await version(dir)).toBe(1)
  })

  it('a check that throws records nothing, in the core and inside a tool', async () => {
    const dir = await installation()
    ;(
      await unlockWith(dir, {
        needed: async () => {
          throw new Error('cannot look')
        },
        run: async () => {}
      })
    ).auth.lock()
    expect(await version(dir)).toBeUndefined()

    vi.spyOn(certTool, 'upgradeNeeded').mockRejectedValue(new Error('cannot look'))
    const w = await wire(dir)
    await w.app.auth.unlock(PW)
    expect(await version(dir)).toBeUndefined()
  })

  it('a tool that failed to load records nothing', async () => {
    const dir = await installation()
    const w = await wire(dir)
    w.registry.reportLoadFailure('other', 'Other', 'cannot be imported')
    await w.app.auth.unlock(PW)
    expect(await version(dir)).toBeUndefined()
  })

  it('an unlock during a hold with work pending records nothing', async () => {
    const dir = await installation()
    let pending = false
    const run = vi.fn(async () => {})
    const app = await unlockWith(dir, {
      needed: async () => {
        if (!pending) throw new Error('not yet')
        return true
      },
      run
    })
    const release = app.auth.hold('test')
    app.auth.lock()
    pending = true
    await app.auth.unlock(PW)
    expect(run).not.toHaveBeenCalled()
    expect(await version(dir)).toBeUndefined()
    release()
  })

  it('stays through a password change; a higher value is left; an invalid one does not lock the owner out', async () => {
    const dir = await installation()
    const app = await unlockWith(dir, nothing)
    const next = PW.toUpperCase()
    await app.auth.changePassword(PW, next)
    expect(await version(dir)).toBe(1)
    app.auth.lock()

    for (const [stored, after] of [
      [7, 7],
      ['seven', 1]
    ]) {
      await writeFile(join(dir, 'auth.json'), JSON.stringify({ ...(await authFile(dir)), dataVersion: stored }))
      const again = await makeApp({ dir, upgrade: nothing })
      await again.auth.unlock(next)
      expect(await version(dir)).toBe(after)
      again.auth.lock()
    }
  })

  it('an old folder restored into a folder with a recorded version is still converted', async () => {
    const dir = await installation()
    const first = await wire(dir)
    await first.app.auth.unlock(PW)
    expect(await version(dir)).toBe(1)
    await writeSealedFile(first.app.data, join(dir, 'cert', 'reminder.json'), Buffer.from(JSON.stringify({ version: 1, lastNotifiedDay: '2030-01-01' })))
    first.app.auth.lock()
    const second = await wire(dir)
    await second.app.auth.unlock(PW)
    expect(await exists(join(dir, 'cert', 'reminder.json'))).toBe(false)
    expect(await exists(join(dir, 'certificate-reminder.json'))).toBe(true)
  })
})
