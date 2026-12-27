import { mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises'
import { join, relative } from 'node:path'
import { AuthService } from '../../src/main/core/auth'
import { createDataCipher, type DataCipher } from '../../src/main/core/data-cipher'
import { eraseAppData } from '../../src/main/core/erase'
import { HostsService } from '../../src/main/core/hosts'
import { JsonStore } from '../../src/main/core/json-store'
import { LogsService } from '../../src/main/core/logs'
import { runDataMigration, type MigrationHooks, type UpgradeHooks } from '../../src/main/core/migration'
import { Redactor } from '../../src/main/core/redactor'
import { SecretsService } from '../../src/main/core/secrets'
import { createToolSecrets } from '../../src/main/core/tool-secrets'
import type { ToolContext } from '../../src/main/tools'
import { certTool } from '../../src/tools/cert'
import { CONFIG_FILE, DATA_PATHS, OLD_KEYS_DIR, versionKeyName } from '../../src/tools/cert/paths'
import { ConfigStore } from '../../src/tools/cert/config'
import { migrateCertData } from '../../src/tools/cert/migrate'
import { CertStore } from '../../src/tools/cert/store'
import { FakeCryptoBackend } from './fake-crypto'
import { tmpDir } from './tmp'

export const LOW = { N: 16, r: 1, p: 1 } // test-only cost
export const PW = 'correct-horse-staple'

export interface AppOptions {
  dir?: string
  /** Without it nothing is migrated (an installation of the version before this change). */
  migrate?: boolean
  hooks?: MigrationHooks
  now?: () => Date
  erase?: () => Promise<void>
  /** Without it the tools' own conversions (`tool-secrets`) are not wired, as in a build before that change. Default: wired. */
  upgrade?: boolean | UpgradeHooks
}

/** The real wiring of `src/main/index.ts` without Electron: one data cipher behind AuthService, every store on it. */
export async function makeApp(o: AppOptions = {}) {
  const root = o.dir ?? (await tmpDir())
  const data = createDataCipher(root)
  const redactor = new Redactor()
  const backend = new FakeCryptoBackend()
  const secrets = new SecretsService(join(root, 'secrets.json'), backend, redactor, undefined, data)
  const hosts = new HostsService(join(root, 'hosts.json'), secrets, undefined, data)
  const logs = new LogsService(join(root, 'logs'), redactor, o.now, data)
  const toolCtx = { dataDir: join(root, 'cert'), dataRoot: root, data, secrets: createToolSecrets('cert', secrets) } as unknown as ToolContext
  const events = { unlocked: 0, migration: [] as boolean[], states: [] as string[] }
  let current: MigrationHooks | undefined = o.hooks
  const hooks: MigrationHooks = { at: (p, path) => current?.at?.(p, path) }
  const auth: AuthService = new AuthService({
    path: join(root, 'auth.json'),
    secrets,
    redactor,
    kdf: LOW,
    onStateChange: (s) => events.states.push(s),
    migrate: o.migrate === false ? undefined : () => runDataMigration({ root, cipher: data, tools: [{ id: 'cert', migrateData: migrateCertData }], hooks }),
    migrationHooks: hooks,
    // the certificate tool's conversion to the account model, called inside the unlock exactly as `src/main/index.ts` wires it
    upgrade: o.upgrade === false ? undefined : typeof o.upgrade === 'object' ? o.upgrade : { needed: () => certTool.upgradeNeeded!(toolCtx), run: async (env) => void (await certTool.upgradeData!(toolCtx, env)) },
    erase: o.erase ?? (() => eraseAppData(root, ['cert'], DATA_PATHS)),
    waitForWrites: () => data.idle(),
    onMigrationChange: () => events.migration.push(auth.isMigrating),
    onUnlocked: () => void events.unlocked++
  })
  await auth.init()
  data.install(auth.keyring)
  secrets.setCipher(auth.cipher)
  const cert = new CertStore(root, auth.cipher, o.now, data)
  const config = new ConfigStore(join(root, CONFIG_FILE), data)
  return { root, data, secrets, hosts, logs, auth, cert, config, events, redactor, toolCtx, setHooks: (h: MigrationHooks | undefined) => void (current = h) }
}
export type App = Awaited<ReturnType<typeof makeApp>>

/** The path of a version's key file, as the earlier version stored it. */
export const versionKeyPath = (app: App, _domain: string, version: string): string => join(app.root, OLD_KEYS_DIR, versionKeyName(version))

/** Leaves a key file beside a stored version, sealed with the keystore cipher, as the earlier version did. */
export async function writeVersionKey(app: App, domain: string, version: string, pem: string): Promise<void> {
  await mkdir(join(app.root, OLD_KEYS_DIR), { recursive: true })
  await writeFile(versionKeyPath(app, domain, version), app.auth.cipher.encrypt(`cert.key.${domain}.${version}`, Buffer.from(pem, 'utf8')), { mode: 0o600 })
}

/** Decrypts that file. The app itself no longer reads it; the tests check that conversion leaves it usable. */
export async function readVersionKey(app: App, domain: string, version: string): Promise<string> {
  return app.auth.cipher.decrypt(`cert.key.${domain}.${version}`, await readFile(versionKeyPath(app, domain, version))).toString('utf8')
}

/** Reads the certificate configuration of the earlier shape (version 1) through the app's data cipher; the zone name is all the tests look at. */
export async function readLegacyConfig(app: App): Promise<{ zoneName: string }> {
  const old = join(app.root, 'cert', 'config.json')
  if (!(await exists(old))) return app.config.read()
  const store = new JsonStore<{ version: number; zoneName: string }>(old, 1, () => ({ version: 1, zoneName: '' }), {}, (c) => typeof c.zoneName === 'string', { cipher: app.data, label: 'Certificate configuration' })
  return store.read()
}

/** Every file below a folder (relative paths), and every folder. */
export async function walk(root: string): Promise<{ files: string[]; dirs: string[] }> {
  const files: string[] = []
  const dirs: string[] = []
  async function go(dir: string) {
    for (const e of await readdir(dir, { withFileTypes: true }).catch(() => [])) {
      const p = join(dir, e.name)
      if (e.isDirectory()) {
        dirs.push(relative(root, p))
        await go(p)
      } else files.push(relative(root, p))
    }
  }
  await go(root)
  return { files: files.sort(), dirs: dirs.sort() }
}

/** Forms in which a canary string could appear in a file or a name. */
export function forms(text: string): Buffer[] {
  const utf8 = Buffer.from(text, 'utf8')
  return [
    utf8,
    Buffer.from(text, 'utf16le'),
    Buffer.from(utf8.toString('base64'), 'utf8'),
    Buffer.from(JSON.stringify(text).slice(1, -1), 'utf8'),
    Buffer.from(encodeURIComponent(text), 'utf8'),
    Buffer.from(utf8.toString('hex'), 'utf8')
  ]
}

/** Which files and names contain which canary, in any of the forms. Empty means none. */
export async function findCanaries(root: string, canaries: string[]): Promise<string[]> {
  const hits: string[] = []
  const { files, dirs } = await walk(root)
  for (const c of canaries) {
    for (const f of forms(c)) {
      for (const name of [...files, ...dirs]) if (Buffer.from(name, 'utf8').includes(f) || name.includes(c)) hits.push(`name ${name} has ${c}`)
      for (const file of files) if ((await readFile(join(root, file))).includes(f)) hits.push(`file ${file} has ${c}`)
    }
  }
  return hits
}

export function entropy(bytes: Buffer): number {
  const counts = new Array<number>(256).fill(0)
  for (const b of bytes) counts[b] = (counts[b] ?? 0) + 1
  let h = 0
  for (const c of counts) if (c > 0) h -= (c / bytes.length) * Math.log2(c / bytes.length)
  return h
}

/** A plain file in the layout of the version before this change. */
export async function putPlain(root: string, rel: string, content: string | object): Promise<void> {
  const path = join(root, rel)
  await mkdir(join(path, '..'), { recursive: true })
  await writeFile(path, typeof content === 'string' ? content : JSON.stringify(content, null, 2))
}

export const exists = (path: string) => stat(path).then(() => true, () => false)

export type { DataCipher }

export const CANARY = {
  host: 'canary-host.example.com',
  address: '192.0.2.77',
  domain: 'canary-wild.example.com',
  keyPath: '/etc/canary/id_ed25519',
  certPath: '/etc/canary/tls/fullchain.pem',
  log: 'canary-log-message-xyz',
  pem: 'CANARY-CERTIFICATE-BODY',
  chain: 'CANARY-CHAIN-BODY',
  secret: 'canary-secret-value-123456'
}

export const LEGACY_HOST = {
  id: 'h-legacy-1',
  name: CANARY.host,
  address: CANARY.address,
  port: 22,
  user: 'deploy',
  hostKeyFingerprint: '',
  tags: [] as string[],
  auth: { type: 'key', keyPath: CANARY.keyPath }
}

/**
 * Writes the data of the version before this change under `root`, as plain files (a password may or may not exist):
 * hosts, certificate configuration, reminder state, a run, a certificate folder named by its domain with a marker,
 * metadata and plain certificate files, and logs with plain lines. The private key file is passed in because it needs
 * the key of the installation.
 */
export async function writeLegacyData(root: string, privkeyEnc: Buffer, domain = CANARY.domain): Promise<{ version: string; opId: string; month: string }> {
  const version = '20300101T000000Z'
  const month = '2026-12'
  const opId = `${month}-0123456789ab`
  await putPlain(root, 'hosts.json', { version: 1, hosts: [LEGACY_HOST] })
  await putPlain(root, 'cert/config.json', {
    version: 1,
    wildcardName: `*.${domain}`,
    zoneName: domain,
    zoneId: 'zone12345678',
    namecheap: {},
    cloudflare: {},
    currentCertificateId: '1001',
    targets: { [LEGACY_HOST.id]: { certPath: CANARY.certPath, keyPath: '/etc/canary/tls/key.pem', services: [] } },
    confirmed: {}
  })
  await putPlain(root, 'cert/reminder.json', { version: 1, lastNotifiedDay: '2026-12-01' })
  await putPlain(root, 'cert/runs/abcdef0123456789.json', { version: 1, run: { id: 'abcdef0123456789', state: 'DONE', note: CANARY.log, startedAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-01T00:00:00Z' } })
  const dir = `cert/certs/${domain}`
  await putPlain(root, `${dir}/current.json`, { version: 1, current: version })
  await putPlain(root, `${dir}/${version}/meta.json`, {
    version: 1,
    certificateId: '1001',
    domain,
    issuedAt: '2030-01-01T00:00:00.000Z',
    notBefore: '2030-01-01T00:00:00.000Z',
    notAfter: '2030-04-01T00:00:00.000Z',
    fingerprintSha256: 'AA:BB',
    names: [`*.${domain}`],
    warnings: [],
    hosts: {}
  })
  await putPlain(root, `${dir}/${version}/cert.pem`, `${CANARY.pem}\n`)
  await putPlain(root, `${dir}/${version}/fullchain.pem`, CANARY.chain)
  await mkdir(join(root, dir, version), { recursive: true })
  await writeFile(join(root, dir, version, 'privkey.enc'), privkeyEnc)
  await putPlain(root, `logs/${month}/index.jsonl`, [JSON.stringify({ type: 'start', id: opId, tool: 'cert', startedAt: '2026-12-01T10:00:00.000Z' }), JSON.stringify({ type: 'end', id: opId, finishedAt: '2026-12-01T10:01:00.000Z', outcome: 'done' })].join('\n') + '\n')
  await putPlain(
    root,
    `logs/${month}/${opId}.jsonl`,
    [1, 2, 3].map((n) => JSON.stringify({ ts: `2026-12-01T10:0${n}:00.000Z`, step: 's' + n, level: 'info', message: `${CANARY.log} ${n}` })).join('\n') + '\n'
  )
  return { version, opId, month }
}
