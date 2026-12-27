import { readdir, rm, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { createMemoryDataCipher, GateError, type DataCipher } from '../../main/core/data-cipher'
import { JsonStore, JsonStoreError } from '../../main/core/json-store'
import type { CipherApi } from '../../main/tools'
import { normalizeDomain } from './domain'
import { CertError } from './errors'
import type { VerifiedCertificate } from './csr'
import { CERT_SUFFIX, certFileName, CERTIFICATES_DIR, OLD_KEYS_DIR, STATE_FILE, VERSION_NAME, versionKeyName } from './paths'

/** A folder of the old `cert/certs/` named by the keyed identifier of its domain. */
export const DOMAIN_ID = /^[0-9a-f]{32}$/

export interface HostDeployMeta {
  status: 'ok' | 'failed'
  at: string
  /** `verified`, `not checked` (jump host or none configured) or `mismatch`. */
  tls?: string
  /** What the deploy step did on the host, and why it failed. Absent in entries written before these were stored. */
  steps?: { name: string; status: 'ok' | 'failed'; detail?: string }[]
  error?: string
}

/** Readable while the app is locked; holds no secret. */
export interface CertMeta {
  certificateId: string
  domain: string
  issuedAt: string
  notBefore: string
  notAfter: string
  fingerprintSha256: string
  names: string[]
  warnings: string[]
  hosts: Record<string, HostDeployMeta>
  /** The owner holds the key. Absent: the app generated it (an earlier version), and such a certificate is not deployed. */
  keySource?: 'owner'
}

/** The content of one certificate file. Written once and never rewritten; deployment results are in the state file. */
export interface CertRecord extends Omit<CertMeta, 'hosts'> {
  version: 1
  certificatePem: string
  fullchainPem: string
}

export interface CertState {
  version: 1
  /**
   * Keyed by normalized domain. A marker whose file is not there counts as absent. `removedCurrent` is the expiry date of
   * a current version that was removed because a newer one was stored and not yet deployed; `setCurrent` drops it.
   */
  domains: Record<string, { current?: string; removedCurrent?: { notAfter: string } }>
  /** Keyed by version name. */
  hosts: Record<string, Record<string, HostDeployMeta>>
}

const isObject = (v: unknown): boolean => typeof v === 'object' && v !== null && !Array.isArray(v)

const missing = (): never => {
  throw Object.assign(new Error('the certificate is not stored'), { code: 'ENOENT' })
}

/** The store of one certificate file. Reading a file that is not there is an error, never an empty record. */
export function certFile(data: DataCipher, path: string): JsonStore<CertRecord> {
  return new JsonStore<CertRecord>(path, 1, missing, {}, (r) => typeof r.domain === 'string' && typeof r.fullchainPem === 'string', { cipher: data, label: 'Certificate' })
}

export function stateStore(data: DataCipher, root: string): JsonStore<CertState> {
  return new JsonStore<CertState>(
    join(root, STATE_FILE),
    1,
    () => ({ version: 1, domains: {}, hosts: {} }),
    {},
    (s) => isObject(s.domains) && isObject(s.hosts),
    { cipher: data, label: 'Certificate state' }
  )
}

const ver = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z')

const fileExists = (path: string): Promise<boolean> =>
  stat(path).then(
    () => true,
    (e: NodeJS.ErrnoException) => {
      if (e.code === 'ENOENT') return false
      throw e
    }
  )

/**
 * Local certificate versions (`certificates/<version>.cert.enc`, one sealed file each) and their state file. No private
 * key is written or read: key files left by an earlier version are only removed (with their run, or with their removed
 * version). Names carry no domain; the domain is read from the content.
 */
export class CertStore {
  /** One long-lived object: its serialized read-modify-write only holds within one object. */
  private readonly state: JsonStore<CertState>

  constructor(
    /** The app data folder. */
    private readonly dir: string,
    /** Unused: it sealed private keys, which are no longer stored. Kept so that the constructor is unchanged. */
    _cipher: CipherApi,
    private readonly now: () => Date = () => new Date(),
    /** Seals every file with the data key. Production passes the shared object. */
    private readonly data: DataCipher = createMemoryDataCipher()
  ) {
    this.state = stateStore(data, dir)
  }

  private certPath(version: string): string {
    return join(this.dir, CERTIFICATES_DIR, certFileName(version))
  }

  /**
   * Refuses while the key may not be used, and while a folder named by a domain is left from a failed encryption
   * migration of the old layout: new versions must not be written beside certificates that are not converted.
   */
  private async guard(): Promise<void> {
    this.data.check()
    // Only directories count, and only while plain files may still exist (data format 1).
    if (!this.data.plainAccepted()) return
    const entries = await readdir(join(this.dir, 'cert', 'certs'), { withFileTypes: true }).catch(() => [])
    if (entries.some((n) => n.isDirectory() && !DOMAIN_ID.test(n.name))) {
      throw new GateError('MIGRATING', 'Older certificate data has not been converted yet. It is converted at the next unlock.')
    }
  }

  // ---- key file of a run started by an earlier version ----

  async removeRunKey(runId: string): Promise<void> {
    const dir = join(this.dir, OLD_KEYS_DIR)
    const names = await readdir(dir).catch((e: NodeJS.ErrnoException) => {
      if (e.code === 'ENOENT') return [] as string[]
      throw e
    })
    // a restored backup with another file of the same run is stored with `x` appended to the run id
    const own = new RegExp(`^${runId.replace(/[^0-9A-Za-z-]/g, '')}x*\\.runkey\\.enc$`)
    for (const n of names.filter((n) => own.test(n))) await rm(join(dir, n), { force: true })
  }

  // ---- versions ----

  /** Stores a verified certificate as a new version. It does not become current until `setCurrent`. */
  async saveVersion(domain: string, certificateId: string, v: VerifiedCertificate, keySource?: 'owner'): Promise<{ version: string; meta: CertMeta }> {
    await this.guard()
    const issued = this.now()
    let version = ver(issued)
    // versions are never overwritten
    while (await fileExists(this.certPath(version))) version += 'x'
    // results left over from a deleted file of this name do not belong to the new one
    await this.state.modify((s) => {
      const had = version in s.hosts
      delete s.hosts[version]
      return { result: undefined, write: had }
    })
    const meta = {
      certificateId,
      domain,
      issuedAt: issued.toISOString(),
      notBefore: v.notBefore,
      notAfter: v.notAfter,
      fingerprintSha256: v.fingerprintSha256,
      names: v.names,
      warnings: v.warnings,
      ...(keySource ? { keySource } : {})
    }
    await certFile(this.data, this.certPath(version)).write({ version: 1, ...meta, certificatePem: v.certificatePem + '\n', fullchainPem: v.fullchainPem })
    return { version, meta: { ...meta, hosts: {} } }
  }

  private async record(version: string): Promise<CertRecord> {
    await this.guard()
    return certFile(this.data, this.certPath(version)).read()
  }

  async readMeta(domain: string, version: string): Promise<CertMeta> {
    const { version: _v, certificatePem: _c, fullchainPem: _f, ...meta } = await this.record(version)
    void _v
    void _c
    void _f
    if (normalizeDomain(meta.domain) !== normalizeDomain(domain)) return missing()
    const hosts = (await this.state.read()).hosts[version] ?? {}
    return { ...meta, hosts }
  }

  async updateHosts(domain: string, version: string, hosts: Record<string, HostDeployMeta>): Promise<void> {
    await this.readMeta(domain, version)
    await this.state.modify((s) => {
      s.hosts[version] = { ...s.hosts[version], ...hosts }
      return { result: undefined, write: true }
    })
  }

  /** Removes, in one write, the stored results of a version for which `cleared` answers true. */
  async clearHosts(domain: string, version: string, cleared: (hostId: string) => boolean): Promise<void> {
    await this.readMeta(domain, version)
    await this.state.modify((s) => {
      // the entry stays, also when empty: a restored backup must not bring back results that were cleared
      const entry = Object.fromEntries(Object.entries(s.hosts[version] ?? {}).filter(([id]) => !cleared(id)))
      s.hosts[version] = entry
      return { result: undefined, write: true }
    })
  }

  /** All version names in the certificate folder, of any domain, oldest first. */
  private async names(): Promise<string[]> {
    const files = await readdir(join(this.dir, CERTIFICATES_DIR)).catch((e: NodeJS.ErrnoException) => {
      if (e.code === 'ENOENT') return [] as string[]
      throw e
    })
    return files
      .filter((n) => n.endsWith(CERT_SUFFIX))
      .map((n) => n.slice(0, -CERT_SUFFIX.length))
      .filter((n) => VERSION_NAME.test(n))
      .sort()
  }

  /**
   * The newest version of the domain. A file that has to be read for this and cannot be opened is an error: nothing
   * older is offered in its place.
   */
  async newest(domain: string): Promise<{ version: string; meta: CertMeta } | undefined> {
    await this.guard()
    for (const version of (await this.names()).reverse()) {
      const record = await this.record(version)
      if (normalizeDomain(record.domain) === normalizeDomain(domain)) return { version, meta: await this.readMeta(domain, version) }
    }
    return undefined
  }

  async readFullchain(domain: string, version: string): Promise<string> {
    try {
      const record = await this.record(version)
      if (normalizeDomain(record.domain) !== normalizeDomain(domain)) return missing()
      return record.fullchainPem
    } catch (e) {
      if (!(e instanceof JsonStoreError)) throw e
      throw new CertError('KEY_UNREADABLE', 'Certificate data cannot be read (damaged or altered). A reset erases all data and is the only way to start again.')
    }
  }

  /** The versions of the domain. A file that cannot be opened is left out: its domain is unknown, and it is never removed. */
  async versions(domain: string): Promise<string[]> {
    await this.guard()
    const own: string[] = []
    for (const version of await this.names()) {
      const record = await this.record(version).catch((e: unknown) => {
        if (e instanceof JsonStoreError) return undefined
        throw e
      })
      if (record && normalizeDomain(record.domain) === normalizeDomain(domain)) own.push(version)
    }
    return own
  }

  /** The markers of the domain that point to a file that is there. */
  /** Makes a version current. */
  async setCurrent(domain: string, version: string): Promise<void> {
    await this.guard()
    await this.state.modify((s) => {
      s.domains[normalizeDomain(domain)] = { current: version }
      return { result: undefined, write: true }
    })
  }

  /** The current version, when its file is there. */
  async currentVersion(domain: string): Promise<string | undefined> {
    await this.guard()
    const v = (await this.state.read()).domains[normalizeDomain(domain)]?.current
    return v && (await fileExists(this.certPath(v))) ? v : undefined
  }

  /** The current version's metadata of any domain (one domain is configured). Needs the key: it is read from sealed files. */
  async currentMeta(): Promise<{ domain: string; version: string; meta: CertMeta } | undefined> {
    await this.guard()
    for (const domain of Object.keys((await this.state.read()).domains)) {
      const version = await this.currentVersion(domain)
      if (version) return { domain, version, meta: await this.readMeta(domain, version) }
    }
    return undefined
  }

  /**
   * Removes every version of the domain except the ones named. "Except", not "older than": a clock that moved backwards
   * must not remove the new certificate. A version that cannot be removed does not stop the others. A file that cannot be
   * opened is left: its domain is unknown.
   */
  async removeExcept(domain: string, keep: string[]): Promise<{ removed: string[]; failed: { version: string; error: unknown }[] }> {
    const key = normalizeDomain(domain)
    const removed: string[] = []
    const failed: { version: string; error: unknown }[] = []
    for (const version of (await this.versions(domain)).filter((v) => !keep.includes(v))) {
      try {
        const { notAfter } = await this.record(version)
        await this.state.modify((s) => {
          let write = version in s.hosts
          delete s.hosts[version]
          const entry = s.domains[key]
          // the marker goes with the file (a version name can occur again); the expiry date stays for the reminder
          if (entry?.current === version) {
            delete entry.current
            entry.removedCurrent = { notAfter }
            write = true
          }
          return { result: undefined, write }
        })
        await rm(join(this.dir, OLD_KEYS_DIR, versionKeyName(version)), { force: true })
        await rm(this.certPath(version), { force: true })
        removed.push(version)
      } catch (error) {
        failed.push({ version, error })
      }
    }
    return { removed, failed }
  }

  /**
   * What the expiry reminder follows: the certificate on the hosts. That is the current version, or the expiry date kept
   * when it was removed, as long as a certificate of the domain is stored. `pending`: the newest stored one is another.
   */
  async expirySubject(): Promise<{ domain: string; notAfter: string; pending: boolean } | undefined> {
    await this.guard()
    for (const [domain, entry] of Object.entries((await this.state.read()).domains)) {
      const current = await this.currentVersion(domain)
      // a damaged newer file must not silence the reminder of a current version that can be read
      const newest = await this.newest(domain).catch((e: unknown) => {
        if (current && e instanceof JsonStoreError) return undefined
        throw e
      })
      const notAfter = current ? (await this.readMeta(domain, current)).notAfter : newest && entry.removedCurrent?.notAfter
      if (notAfter) return { domain, notAfter, pending: !!newest && newest.version !== current }
    }
    return undefined
  }
}
