import type { SshLike } from '../../src/tools/cert/adapters/ssh-file'

interface RemoteFile {
  data: string
  mode: number
}

/**
 * An in-memory remote host for adapter tests. It understands exactly the commands the ssh-file adapter sends
 * (test, cp -p, mv -f, rm -f, chown, chmod); every other command is a service command answered by `service`.
 */
export class FakeRemote implements SshLike {
  files = new Map<string, RemoteFile>()
  log: string[] = []
  connections = 0
  /** Return an exit code to make a command fail. */
  failIf?: (command: string) => number | undefined
  /** Make an upload to this path fail. */
  failUpload?: (path: string) => boolean
  /** Answers for non-file commands; default exit 0. */
  service: (command: string) => number = () => 0
  owners = new Map<string, string>()
  /** The commands that were asked to run as root, in order. */
  rootLog: string[] = []
  /** Exit code and error output of the "become root" check. */
  root: { code: number; stderr: string } = { code: 0, stderr: '' }

  private args(command: string): string[] {
    return [...command.matchAll(/'((?:[^']|'\\'')*)'/g)].map((m) => (m[1] as string).replace(/'\\''/g, "'"))
  }

  async exec(_hostId: string, command: string, opts?: { asRoot?: boolean; input?: Buffer }) {
    this.connections++
    this.log.push(command)
    if (opts?.asRoot) this.rootLog.push(command)
    const forced = this.failIf?.(command)
    if (forced !== undefined) return { code: forced, stdout: '', stderr: 'forced failure' }
    // the private key check before an upload: 1 for a missing file or one without the marker, 0 when it holds it
    if (command.startsWith('test ! -e ')) {
      const holdsKey = this.files.get(this.args(command)[0] as string)?.data.includes('PRIVATE KEY-----')
      return { code: holdsKey ? 0 : 1, stdout: '', stderr: '' }
    }
    if (command === 'test "$(id -u)" = 0') return { code: this.root.code, stdout: '', stderr: this.root.stderr }
    for (const part of command.split(' && ')) {
      const a = this.args(part)
      const word = part.split(' ')[0]
      let code = 0
      if (part.startsWith('(set -C; cat > ')) this.files.set(a[0] as string, { data: opts?.input?.toString('utf8') ?? '', mode: 0o600 })
      else if (part.startsWith('chmod 0644 ')) {
        const f = this.files.get(a[0] as string)
        if (f) f.mode = 0o644
      } else if (part.startsWith('test -f ')) code = this.files.has(a[0] as string) ? 0 : 1
      else if (part.startsWith('cp -p ')) {
        const f = this.files.get(a[0] as string)
        if (!f) code = 1
        else this.files.set(a[1] as string, { ...f })
      } else if (part.startsWith('mv -f ')) {
        const f = this.files.get(a[0] as string)
        if (!f) code = 1
        else {
          this.files.delete(a[0] as string)
          this.files.set(a[1] as string, f)
        }
      } else if (part.startsWith('rm -f ')) for (const p of a) this.files.delete(p)
      else if (part.startsWith('chmod 600 ')) {
        const f = this.files.get(a[0] as string)
        if (f) f.mode = 0o600
      } else if (part.startsWith('chown ')) for (const p of a.slice(1)) this.owners.set(p, a[0] as string)
      else if (word === 'systemctl' || true) code = this.service(part)
      if (code !== 0) return { code, stdout: '', stderr: `failed: ${part}` }
    }
    return { code: 0, stdout: '', stderr: '' }
  }

  async upload(_hostId: string, data: Buffer, remotePath: string, mode: number) {
    this.connections++
    this.log.push(`upload ${remotePath}`)
    if (this.failUpload?.(remotePath)) throw new Error('upload failed')
    this.files.set(remotePath, { data: data.toString('utf8'), mode })
  }

  seed(path: string, data: string, mode = 0o644) {
    this.files.set(path, { data, mode })
  }
}
