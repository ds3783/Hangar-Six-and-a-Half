import { open, readdir, rename, rm, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { JsonStore } from '../../main/core/json-store'
import type { MigrationEnv } from '../../main/core/migration'
import { normalizeDomain } from './domain'
import { DOMAIN_ID } from './store'

const VERSION_DIR = /^\d{8}T\d{6}Z/

async function isDir(path: string): Promise<boolean> {
  return stat(path).then((s) => s.isDirectory(), () => false)
}

/**
 * Converts the certificate tool's plain files (data-encryption design 6.3, steps 2 and 3): configuration, reminder state,
 * run files, and every folder named by a domain (identifier in the index, sealed markers, metadata and certificate
 * files, then the folder renamed to its identifier). Private key files are already encrypted and are not touched.
 */
export async function migrateCertData(env: MigrationEnv): Promise<void> {
  const { cipher, toolDir } = env
  await env.replaceInPlace(join(toolDir, 'config.json'))
  await env.replaceInPlace(join(toolDir, 'reminder.json'))
  const runsDir = join(toolDir, 'runs')
  for (const name of (await readdir(runsDir).catch(() => [] as string[])).filter((n) => n.endsWith('.json')).sort()) {
    await env.replaceInPlace(join(runsDir, name))
  }

  const certsDir = join(toolDir, 'certs')
  const index = new JsonStore<{ version: 1; domains: Record<string, string> }>(join(certsDir, 'index.json'), 1, () => ({ version: 1, domains: {} }), {}, undefined, {
    cipher,
    label: 'Certificate index'
  })
  for (const name of (await readdir(certsDir).catch(() => [] as string[])).sort()) {
    if (name === 'index.json' || DOMAIN_ID.test(name) || !(await isDir(join(certsDir, name)))) continue
    const old = join(certsDir, name)
    const role = cipher.roleOf(old)
    await env.attempt(role, async () => {
      const domain = normalizeDomain(name)
      const id = cipher.nameId(domain)
      const fresh = join(certsDir, id)
      // 1. the index entry first: a crash leaves an entry without a folder, never a folder without an entry
      await env.at('index:before-write', role)
      await index.modify((f) => (f.domains[id] === domain ? { result: undefined, write: false } : ((f.domains[id] = domain), { result: undefined, write: true })))
      await env.at('index:after-write', role)

      // 2 and 3. markers, metadata and certificate files, sealed for the place they will have
      await env.replaceInPlace(join(old, 'current.json'), cipher.roleOf(join(fresh, 'current.json')))
      for (const v of (await readdir(old).catch(() => [] as string[])).filter((n) => VERSION_DIR.test(n)).sort()) {
        const vOld = join(old, v)
        const vNew = join(fresh, v)
        await env.replaceInPlace(join(vOld, 'meta.json'), cipher.roleOf(join(vNew, 'meta.json')))
        await env.sealIntoNewName(join(vOld, 'cert.pem'), join(vOld, 'cert.pem.enc'), cipher.roleOf(join(vNew, 'cert.pem.enc')))
        await env.sealIntoNewName(join(vOld, 'fullchain.pem'), join(vOld, 'fullchain.pem.enc'), cipher.roleOf(join(vNew, 'fullchain.pem.enc')))
      }
      // 4. the folder is renamed only when every file of it was converted; each failure is already recorded
      if (await leftoverPlain(old)) return
      await env.at('folder:before-rename', role)
      if (await isDir(fresh)) {
        // two old folders normalize to one name: move the version folders one by one
        for (const v of await readdir(old)) await rename(join(old, v), join(fresh, v))
        await rm(old, { recursive: true, force: true })
      } else {
        await rename(old, fresh)
      }
      await env.at('folder:after-rename', role)
    })
  }
}

/** Plain files of the old layout that are still in the folder (a failed file stays plain). */
async function leftoverPlain(dir: string): Promise<boolean> {
  for (const n of await readdir(dir).catch(() => [] as string[])) {
    const p = join(dir, n)
    if (n === 'cert.pem' || n === 'fullchain.pem') return true
    if (await isDir(p)) {
      if (await leftoverPlain(p)) return true
    } else if (n === 'meta.json' || n === 'current.json') {
      // sealed files start with the magic; a plain JSON file starts with a brace
      const h = await open(p, 'r')
      try {
        const b = Buffer.alloc(1)
        await h.read(b, 0, 1, 0)
        if (b[0] === 0x7b) return true
      } finally {
        await h.close()
      }
    }
  }
  return false
}
