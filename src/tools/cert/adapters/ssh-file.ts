import { CERT_MODE, type HostTarget, type ServiceConfig } from '../config'

/** What the adapter needs from the ssh service. */
export interface SshLike {
  exec(hostId: string, command: string, opts?: { asRoot?: boolean; input?: Buffer }): Promise<{ code: number | null; stdout: string; stderr: string }>
  upload(hostId: string, data: Buffer, remotePath: string, mode: number): Promise<void>
}

export interface TlsEndpoint {
  address: string
  port: number
  serverName: string
}

export interface DeployInput {
  hostId: string
  /** Every remote operation runs as root; the file goes through standard input, because SFTP runs as the login user. */
  asRoot?: boolean
  target: HostTarget
  fullchainPem: string
  /** SHA-256 fingerprint of the new leaf certificate, lower-case hex without separators. */
  expectedFingerprint: string
  /** The host is reached through a jump host, so this computer has no direct route for a TLS handshake. */
  viaJump: boolean
  /** Returns the SHA-256 fingerprint (hex) of the certificate the endpoint presents. */
  tlsFingerprint: (endpoint: TlsEndpoint) => Promise<string>
  /** Pause between TLS attempts; the service may still be restarting. */
  sleep: (ms: number) => Promise<void>
}

/** The TLS check is retried for about 15 seconds (5 pauses of 3 seconds) before it fails. */
export const TLS_RETRY_PAUSE_MS = 3000
export const TLS_RETRIES = 5

export interface DeployStep {
  name: string
  status: 'ok' | 'failed'
  detail?: string
}

export interface DeployResult {
  ok: boolean
  /** True when the new file is in place on the host (false after a rollback or when nothing was replaced). */
  replaced: boolean
  steps: DeployStep[]
  tls: 'verified' | 'not checked' | 'mismatch'
  error?: string
}

/** Single-quotes a value for a remote shell command. */
export const sq = (s: string): string => `'${s.replace(/'/g, `'\\''`)}'`

const firstLine = (s: string): string => s.trim().split('\n')[0]?.slice(0, 200) ?? ''

/** Error output, bounded but whole: a `sudo` warning can come before the real message. */
const reasonOf = (s: string): string => s.trim().slice(0, 500)

class StepFailure extends Error {}

const normFp = (s: string) => s.replace(/[:\s]/g, '').toLowerCase()

/**
 * The one deployment adapter: upload the certificate to a temporary name next to the target, back up, swap, run the
 * services' commands, verify, and restore on any failure after the swap. No key file is written: a certificate path or
 * backup that holds a private key is refused first. Never throws; the result lists every step.
 */
export async function deployToHost(ssh: SshLike, i: DeployInput): Promise<DeployResult> {
  const { hostId, target: t } = i
  const steps: DeployStep[] = []
  const tmpCert = `${t.certPath}.hangar-new`
  const bakCert = `${t.certPath}.hangar-bak`
  const reloaded: ServiceConfig[] = []
  let hadCert = false
  let replaced = false
  let tlsChecked = 0
  let tlsSkipped = 0
  let tlsMismatch = false

  const asRoot = i.asRoot === true
  const run = (command: string, input?: Buffer) => (asRoot ? ssh.exec(hostId, command, { asRoot, ...(input ? { input } : {}) }) : ssh.exec(hostId, command))
  const errorText = (stderr: string): string => (asRoot ? reasonOf(stderr) : firstLine(stderr))

  const sh = async (command: string, what: string, input?: Buffer): Promise<void> => {
    const r = await run(command, input)
    if (r.code !== 0) throw new StepFailure(`${what} failed (exit ${r.code ?? 'none'})${r.stderr.trim() ? `: ${errorText(r.stderr)}` : ''}`)
  }

  const step = async (name: string, work: () => Promise<string | void>): Promise<void> => {
    try {
      const detail = await work()
      steps.push({ name, status: 'ok', ...(detail ? { detail } : {}) })
    } catch (e) {
      const message = (e as Error).message
      steps.push({ name, status: 'failed', detail: message })
      throw e instanceof StepFailure ? e : new StepFailure(message)
    }
  }

  /**
   * Why `file` must not be written: it holds a private key (the deployment would destroy it), or that cannot be ruled
   * out. Only the exit status is read, so no file content leaves the host.
   */
  const keyRefusal = async (file: string, holdsKey: string): Promise<string | undefined> => {
    let reason: string
    try {
      const r = await run(`test ! -e ${sq(file)} && exit 1; grep -q -e 'PRIVATE KEY-----' ${sq(file)}`)
      if (r.code === 1) return undefined
      if (r.code === 0) return holdsKey
      reason = `exit ${r.code ?? 'none'}${r.stderr.trim() ? `: ${errorText(r.stderr)}` : ''}`
    } catch (e) {
      reason = (e as Error).message
    }
    return `${file} could not be checked for a private key, so nothing was changed (${reason})`
  }

  const removeTemp = async (): Promise<void> => {
    await run(`rm -f ${sq(tmpCert)}`).catch(() => undefined)
  }

  const restoreFile = async (): Promise<void> => {
    await step('restore', async () => {
      await sh(hadCert ? `cp -p ${sq(bakCert)} ${sq(t.certPath)}` : `rm -f ${sq(t.certPath)}`, 'restoring the certificate')
      replaced = false
    }).catch(() => undefined)
  }

  /** Restores the certificate and, on a host that had one before, re-runs the reload of services already reloaded. */
  const rollback = async (): Promise<void> => {
    await restoreFile()
    if (!hadCert) return
    for (const s of reloaded) {
      await step(`rollback ${s.kind} reload`, () => sh(s.reload, `${s.kind} reload`)).catch(() => undefined)
    }
  }

  // first: a refused sudo exits with 1, which the private key check would read as "no key"
  if (asRoot) {
    let reason: string | undefined
    try {
      const r = await run('test "$(id -u)" = 0')
      if (r.code !== 0) reason = reasonOf(r.stderr) || `exit ${r.code ?? 'none'}`
    } catch (e) {
      reason = (e as Error).message
    }
    if (reason !== undefined) {
      const error = `could not become root: ${reason}`
      return { ok: false, replaced: false, steps: [{ name: 'become root', status: 'failed', detail: error }], tls: 'not checked', error }
    }
    steps.push({ name: 'become root', status: 'ok' })
  }

  // before anything is written; a refusal returns here so that no other command runs on the host
  const refusal =
    (await keyRefusal(t.certPath, `${t.certPath} also holds a private key, so nothing was changed. Use a certificate path that holds only the certificate chain and point the service at it.`)) ??
    (await keyRefusal(bakCert, `${bakCert} holds a private key, so nothing was changed. Move it elsewhere first.`))
  if (refusal) return { ok: false, replaced: false, steps: [...steps, { name: 'private key check', status: 'failed', detail: refusal }], tls: 'not checked', error: refusal }

  try {
    await step('upload', async () => {
      try {
        const data = Buffer.from(i.fullchainPem, 'utf8')
        // `set -C` does not follow a link somebody else placed at the temporary name
        if (asRoot) await sh(`rm -f ${sq(tmpCert)} && (set -C; cat > ${sq(tmpCert)}) && chmod ${CERT_MODE} ${sq(tmpCert)}`, 'writing the certificate', data)
        else await ssh.upload(hostId, data, tmpCert, parseInt(CERT_MODE, 8))
      } catch (e) {
        await removeTemp()
        throw e
      }
    })

    if (t.owner || t.group) {
      const spec = `${t.owner ?? ''}${t.group ? `:${t.group}` : ''}`
      await step('ownership', async () => {
        try {
          await sh(`chown ${sq(spec)} ${sq(tmpCert)}`, 'setting owner and group')
        } catch (e) {
          await removeTemp()
          throw e
        }
      })
    }

    await step('backup', async () => {
      try {
        hadCert = (await run(`test -f ${sq(t.certPath)}`)).code === 0
        if (!hadCert) return 'first deployment: nothing to back up'
        const copy = `cp -p ${sq(t.certPath)} ${sq(bakCert)}`
        await sh(asRoot ? `rm -f ${sq(bakCert)} && ${copy}` : copy, 'backing up the certificate')
      } catch (e) {
        await removeTemp()
        throw e
      }
    })

    await step('swap', async () => {
      try {
        await sh(`mv -f ${sq(tmpCert)} ${sq(t.certPath)}`, 'replacing the certificate')
      } catch (e) {
        await removeTemp()
        throw e
      }
      replaced = true
    })

    for (const s of t.services) {
      if (s.precheck) await step(`${s.kind} pre-check`, () => sh(s.precheck as string, `${s.kind} pre-check`)).catch(async (e) => {
        await rollback()
        throw e
      })
      reloaded.push(s)
      await step(`${s.kind} reload`, () => sh(s.reload, `${s.kind} reload`)).catch(async (e) => {
        await rollback()
        throw e
      })
      await step(`${s.kind} status`, () => sh(s.status, `${s.kind} status`)).catch(async (e) => {
        await rollback()
        throw e
      })
      if (s.tlsEndpoint) {
        const endpoint = s.tlsEndpoint
        if (i.viaJump) {
          tlsSkipped++
          steps.push({ name: `${s.kind} TLS check`, status: 'ok', detail: 'TLS not checked (host is reached through a jump host)' })
        } else {
          await step(`${s.kind} TLS check`, async () => {
            let failure: StepFailure | undefined
            for (let attempt = 0; attempt <= TLS_RETRIES; attempt++) {
              if (attempt > 0) await i.sleep(TLS_RETRY_PAUSE_MS)
              try {
                const served = normFp(await i.tlsFingerprint(endpoint))
                if (served === normFp(i.expectedFingerprint)) {
                  tlsChecked++
                  tlsMismatch = false
                  return attempt === 0 ? 'fingerprint matches' : `fingerprint matches (attempt ${attempt + 1})`
                }
                tlsMismatch = true
                failure = new StepFailure('the endpoint serves a different certificate than the new one')
              } catch (e) {
                tlsMismatch = false
                failure = new StepFailure((e as Error).message)
              }
            }
            throw failure
          }).catch(async (e) => {
            await rollback()
            throw e
          })
        }
      } else {
        tlsSkipped++
      }
    }
  } catch (e) {
    await removeTemp()
    return { ok: false, replaced, steps, tls: tlsMismatch ? 'mismatch' : 'not checked', error: (e as Error).message }
  }

  return { ok: true, replaced: true, steps, tls: tlsSkipped === 0 && tlsChecked > 0 ? 'verified' : 'not checked' }
}
