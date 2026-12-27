import { generateKeyPairSync } from 'node:crypto'
import { connect, type AddressInfo } from 'node:net'
import { Server, utils, type Connection } from 'ssh2'

export interface TestSshServer {
  port: number
  fingerprintKey: Buffer
  uploads: Map<string, { data: Buffer; mode?: number }>
  commands: string[]
  /** What each command received on standard input (only with `readInput`). */
  inputs: string[]
  /** Authentication methods the clients tried, in order. */
  authAttempts: string[]
  openConnections(): number
  close(): Promise<void>
}

/** In-process SSH server for tests: password auth, canned exec results, SFTP uploads kept in memory. */
export async function startSshServer(opts: {
  password?: string
  exec?: (command: string) => { code: number; stdout?: string; stderr?: string }
  /** Never answer SFTP open requests (an upload then hangs). */
  hangSftp?: boolean
  /** Reset the TCP connection as soon as a command arrives. */
  resetOnExec?: boolean
  /** Read standard input to its end before answering, as a command that consumes it does. */
  readInput?: boolean
} = {}): Promise<TestSshServer> {
  const { privateKey } = generateKeyPairSync('rsa', {
    modulusLength: 2048,
    privateKeyEncoding: { type: 'pkcs1', format: 'pem' },
    publicKeyEncoding: { type: 'spki', format: 'pem' }
  })
  const hostKey = utils.parseKey(privateKey)
  if (hostKey instanceof Error) throw hostKey
  const fingerprintKey = (hostKey as { getPublicSSH(): Buffer }).getPublicSSH()

  const uploads = new Map<string, { data: Buffer; mode?: number }>()
  const commands: string[] = []
  const inputs: string[] = []
  const authAttempts: string[] = []
  const password = opts.password ?? 'test-password'
  const connections = new Set<Connection>()

  const server = new Server({ hostKeys: [privateKey] }, (client) => {
    connections.add(client)
    client.on('close', () => connections.delete(client))
    client.on('error', () => {})
    client.on('authentication', (ctx) => {
      authAttempts.push(ctx.method)
      if (ctx.method === 'password' && ctx.password === password) ctx.accept()
      else ctx.reject(['password'])
    })
    client.on('ready', () => {
      // direct-tcpip: lets a test use this server as a jump host
      client.on('tcpip', (accept, reject, info) => {
        const upstream = connect(info.destPort, info.destIP)
        upstream.on('error', () => reject())
        upstream.on('connect', () => {
          const channel = accept()
          channel.pipe(upstream).pipe(channel)
          channel.on('close', () => upstream.destroy())
        })
      })
      client.on('session', (accept) => {
        const session = accept()
        session.on('exec', (acceptExec, _reject, info) => {
          commands.push(info.command)
          if (opts.resetOnExec) {
            ;(client as unknown as { _sock: { resetAndDestroy(): void } })._sock.resetAndDestroy()
            return
          }
          const result = opts.exec?.(info.command) ?? { code: 0, stdout: '' }
          const stream = acceptExec()
          const answer = () => {
            if (result.stdout) stream.write(result.stdout)
            if (result.stderr) stream.stderr.write(result.stderr)
            stream.exit(result.code)
            stream.end()
          }
          if (!opts.readInput) return answer()
          const chunks: Buffer[] = []
          stream.on('data', (d: Buffer) => chunks.push(d))
          stream.on('end', () => {
            inputs.push(Buffer.concat(chunks).toString('utf8'))
            answer()
          })
        })
        session.on('sftp', (acceptSftp) => {
          const sftp = acceptSftp()
          const handles = new Map<string, string>()
          let n = 0
          sftp.on('OPEN', (reqid, filename) => {
            if (opts.hangSftp) return
            const handle = Buffer.from(String(++n))
            handles.set(handle.toString(), filename)
            uploads.set(filename, { data: Buffer.alloc(0) })
            sftp.handle(reqid, handle)
          })
          sftp.on('WRITE', (reqid, handle, offset, data) => {
            const name = handles.get(handle.toString())
            const entry = name ? uploads.get(name) : undefined
            if (!entry) return sftp.status(reqid, 4)
            const merged = Buffer.alloc(Math.max(entry.data.length, offset + data.length))
            entry.data.copy(merged)
            data.copy(merged, offset)
            entry.data = merged
            sftp.status(reqid, 0)
          })
          const setMode = (reqid: number, name: string | undefined, attrs: { mode?: number }) => {
            const entry = name ? uploads.get(name) : undefined
            if (entry && attrs.mode !== undefined) entry.mode = attrs.mode & 0o7777
            sftp.status(reqid, 0)
          }
          sftp.on('SETSTAT', (reqid, path, attrs) => setMode(reqid, path, attrs))
          sftp.on('FSETSTAT', (reqid, handle, attrs) => setMode(reqid, handles.get(handle.toString()), attrs))
          sftp.on('CLOSE', (reqid) => sftp.status(reqid, 0))
        })
      })
    })
  })

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const port = (server.address() as AddressInfo).port
  return {
    port,
    fingerprintKey,
    uploads,
    commands,
    inputs,
    authAttempts,
    openConnections: () => connections.size,
    close: () =>
      new Promise<void>((resolve) => {
        for (const c of connections) c.end()
        server.close(() => resolve())
      })
  }
}
