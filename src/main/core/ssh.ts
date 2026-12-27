import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import type { Duplex } from 'node:stream'
import { Client, type ConnectConfig, type SFTPWrapper } from 'ssh2'
import type { Host } from '../../shared/ipc'
import type { Redactor } from './redactor'

export interface ExecResult {
  code: number | null
  stdout: string
  stderr: string
}

export interface ExecOptions {
  /** Run the whole command as root through `sudo`, which must not ask for a password. */
  asRoot?: boolean
  /** Written to the command's standard input, which is then closed. */
  input?: Buffer
}

/** `-n`: `sudo` fails at once instead of waiting for a password. The command is one quoted argument of `sh -c`. */
const asRootCommand = (command: string): string => `sudo -n sh -c '${command.replace(/'/g, `'\\''`)}'`

export class SshError extends Error {
  constructor(
    public readonly code:
      | 'NO_FINGERPRINT'
      | 'FINGERPRINT_MISMATCH'
      | 'JUMP_CHAIN_TOO_LONG'
      | 'AUTH_MATERIAL'
      | 'CONNECT'
      | 'TIMEOUT'
      | 'COMMAND'
      | 'SFTP',
    message: string
  ) {
    super(message)
    this.name = 'SshError'
  }
}

/** What the ssh service needs from the rest of the app. */
export interface SshDeps {
  getHost(id: string): Promise<Host>
  getSecret(name: string): Promise<string>
  hasSecret(name: string): Promise<boolean>
  redactor: Redactor
  connectTimeoutMs?: number
  commandTimeoutMs?: number
}

/** OpenSSH-style fingerprint: `SHA256:` plus the unpadded base64 SHA-256 of the host key blob. */
export function fingerprintOf(key: Buffer): string {
  return 'SHA256:' + createHash('sha256').update(key).digest('base64').replace(/=+$/, '')
}

interface Session {
  client: Client
  close(): void
}

export class SshService {
  private readonly connectTimeout: number
  private readonly commandTimeout: number

  constructor(private readonly deps: SshDeps) {
    this.connectTimeout = deps.connectTimeoutMs ?? 15_000
    this.commandTimeout = deps.commandTimeoutMs ?? 120_000
  }

  /** The only operation exempt from the stored-fingerprint check: no authentication, no commands. */
  async probeHostKey(hostId: string): Promise<string> {
    const host = await this.deps.getHost(hostId)
    const closers: Array<() => void> = []
    try {
      const sock = host.jumpHostId ? await this.openViaJump(host, closers) : undefined
      return await new Promise<string>((resolve, reject) => {
        const client = new Client()
        closers.push(() => client.end())
        let seen: string | undefined
        const timer = setTimeout(() => reject(new SshError('TIMEOUT', 'host key probe timed out')), this.connectTimeout)
        client.on('error', (err) => {
          clearTimeout(timer)
          // Declining the key after reading it ends the handshake with an error; that is expected.
          if (seen) resolve(seen)
          else reject(new SshError('CONNECT', this.deps.redactor.redact(err.message)))
        })
        client.on('close', () => {
          clearTimeout(timer)
          if (seen) resolve(seen)
        })
        const config: ConnectConfig = {
          host: host.address,
          port: host.port,
          username: host.user,
          readyTimeout: this.connectTimeout,
          hostVerifier: (key: Buffer) => {
            seen = fingerprintOf(key)
            return false
          }
        }
        if (sock) config.sock = sock
        client.connect(config)
      })
    } finally {
      for (const close of closers.reverse()) close()
    }
  }

  async exec(hostId: string, command: string, opts: ExecOptions = {}): Promise<ExecResult> {
    const host = await this.deps.getHost(hostId)
    const session = await this.connect(host)
    try {
      return await this.run(session.client, opts.asRoot ? asRootCommand(command) : command, opts.input)
    } finally {
      session.close()
    }
  }

  /** Uploads `data` to `remotePath` over SFTP with file mode `mode` (for example 0o600). */
  async upload(hostId: string, data: Buffer, remotePath: string, mode: number): Promise<void> {
    const host = await this.deps.getHost(hostId)
    const session = await this.connect(host)
    try {
      await this.withTimeout(
        (async () => {
          const sftp = await new Promise<SFTPWrapper>((resolve, reject) => {
            session.client.sftp((err, s) => (err ? reject(new SshError('SFTP', err.message)) : resolve(s)))
          })
          await new Promise<void>((resolve, reject) => {
            const stream = sftp.createWriteStream(remotePath, { mode, flags: 'w' })
            stream.on('error', (err: Error) => reject(new SshError('SFTP', this.deps.redactor.redact(err.message))))
            stream.on('close', () => resolve())
            stream.end(data)
          })
          await new Promise<void>((resolve, reject) => {
            sftp.chmod(remotePath, mode, (err) => (err ? reject(new SshError('SFTP', err.message)) : resolve()))
          })
        })(),
        'upload timed out'
      )
    } finally {
      session.close()
    }
  }

  /** Rejects with a TIMEOUT error when `work` takes longer than the command timeout. */
  private withTimeout<T>(work: Promise<T>, message: string): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => reject(new SshError('TIMEOUT', message)), this.commandTimeout)
      work.then(
        (v) => {
          clearTimeout(timer)
          resolve(v)
        },
        (e) => {
          clearTimeout(timer)
          reject(e)
        }
      )
    })
  }

  private run(client: Client, command: string, input?: Buffer): Promise<ExecResult> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new SshError('TIMEOUT', 'command timed out')), this.commandTimeout)
      client.exec(command, (err, stream) => {
        if (err) {
          clearTimeout(timer)
          return reject(new SshError('COMMAND', this.deps.redactor.redact(err.message)))
        }
        let stdout = ''
        let stderr = ''
        let code: number | null = null
        stream.on('data', (d: Buffer) => (stdout += d.toString('utf8')))
        stream.stderr.on('data', (d: Buffer) => (stderr += d.toString('utf8')))
        stream.on('exit', (c: number | null) => (code = c))
        if (input) {
          // a command may end without reading its input (a refused sudo): the exit status and error output are the result
          stream.on('error', () => {})
          stream.end(input)
        }
        stream.on('close', () => {
          clearTimeout(timer)
          resolve({
            code,
            stdout: this.deps.redactor.redact(stdout),
            stderr: this.deps.redactor.redact(stderr)
          })
        })
      })
    })
  }

  /** Connects, verifies the stored fingerprint and authenticates. Closes everything on failure. */
  private async connect(host: Host): Promise<Session> {
    const closers: Array<() => void> = []
    const close = () => {
      for (const c of closers.reverse()) c()
    }
    try {
      const sock = host.jumpHostId ? await this.openViaJump(host, closers) : undefined
      const client = await this.open(host, sock)
      closers.push(() => client.end())
      return { client, close }
    } catch (e) {
      close()
      throw e
    }
  }

  private async openViaJump(host: Host, closers: Array<() => void>): Promise<Duplex> {
    const jump = await this.deps.getHost(host.jumpHostId as string)
    if (jump.jumpHostId) throw new SshError('JUMP_CHAIN_TOO_LONG', 'only one jump host level is supported')
    const jumpClient = await this.open(jump)
    closers.push(() => jumpClient.end())
    return new Promise<Duplex>((resolve, reject) => {
      jumpClient.forwardOut('127.0.0.1', 0, host.address, host.port, (err, stream) =>
        err ? reject(new SshError('CONNECT', this.deps.redactor.redact(err.message))) : resolve(stream)
      )
    })
  }

  private async open(host: Host, sock?: Duplex): Promise<Client> {
    if (!host.hostKeyFingerprint) {
      throw new SshError('NO_FINGERPRINT', `host "${host.name}" has no confirmed host key fingerprint`)
    }
    const config: ConnectConfig = {
      host: host.address,
      port: host.port,
      username: host.user,
      readyTimeout: this.connectTimeout,
      hostVerifier: (key: Buffer) => fingerprintOf(key) === host.hostKeyFingerprint
    }
    if (sock) config.sock = sock
    if (host.auth.type === 'key') {
      try {
        config.privateKey = await readFile(host.auth.keyPath)
      } catch {
        throw new SshError('AUTH_MATERIAL', `cannot read the key file of host "${host.name}"`)
      }
      if (await this.deps.hasSecret(`host.${host.id}.passphrase`)) {
        config.passphrase = await this.deps.getSecret(`host.${host.id}.passphrase`)
      }
    } else {
      config.password = await this.deps.getSecret(`host.${host.id}.password`)
    }

    const client = new Client()
    // A permanent listener: an 'error' event with no listener would crash the main process,
    // and connections can fail at any time after they were ready.
    let ready = false
    client.on('error', () => {})
    return new Promise<Client>((resolve, reject) => {
      let mismatch = false
      const verify = config.hostVerifier as (key: Buffer) => boolean
      config.hostVerifier = (key: Buffer) => {
        const accepted = verify(key)
        if (!accepted) mismatch = true
        return accepted
      }
      client.once('ready', () => {
        ready = true
        resolve(client)
      })
      client.on('error', (err) => {
        if (ready) return // a failure after ready surfaces through the running operation
        client.end()
        if (mismatch) {
          reject(new SshError('FINGERPRINT_MISMATCH', `host key of "${host.name}" differs from the confirmed fingerprint`))
        } else {
          reject(new SshError('CONNECT', this.deps.redactor.redact(err.message)))
        }
      })
      client.connect(config)
    })
  }
}
