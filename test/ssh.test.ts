import { spawnSync } from 'node:child_process'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Host } from '../src/shared/ipc'
import { Redactor } from '../src/main/core/redactor'
import { SshError, SshService, fingerprintOf } from '../src/main/core/ssh'
import { startSshServer, type TestSshServer } from './helpers/ssh-server'

const servers: TestSshServer[] = []
afterEach(async () => {
  while (servers.length) await servers.pop()!.close()
})

async function setup(opts: Parameters<typeof startSshServer>[0] = {}, hostOver: Partial<Host> = {}) {
  const server = await startSshServer(opts)
  servers.push(server)
  const host: Host = {
    id: 'h1',
    name: 'test',
    address: '127.0.0.1',
    port: server.port,
    user: 'deploy',
    auth: { type: 'password' },
    hostKeyFingerprint: fingerprintOf(server.fingerprintKey),
    tags: [],
    ...hostOver
  }
  const hosts = new Map<string, Host>([[host.id, host]])
  const secrets = new Map<string, string>([['host.h1.password', opts.password ?? 'test-password']])
  const redactor = new Redactor()
  const ssh = new SshService({
    getHost: async (id) => hosts.get(id) as Host,
    getSecret: async (n) => secrets.get(n) as string,
    hasSecret: async (n) => secrets.has(n),
    redactor,
    connectTimeoutMs: 5000,
    commandTimeoutMs: 5000
  })
  return { server, host, hosts, secrets, ssh, redactor }
}

describe('SshService (in-process ssh2 server)', () => {
  it('connects when the stored fingerprint matches and runs a command', async () => {
    const { ssh, server } = await setup({ exec: () => ({ code: 3, stdout: 'out', stderr: 'err' }) })
    expect(await ssh.exec('h1', 'echo hi')).toEqual({ code: 3, stdout: 'out', stderr: 'err' })
    expect(server.commands).toEqual(['echo hi'])
  })

  it('refuses to connect when no fingerprint is stored, and sends nothing', async () => {
    const { ssh, server } = await setup({}, { hostKeyFingerprint: '' })
    await expect(ssh.exec('h1', 'echo hi')).rejects.toMatchObject({ code: 'NO_FINGERPRINT' })
    await expect(ssh.upload('h1', Buffer.from('x'), '/tmp/x', 0o600)).rejects.toMatchObject({ code: 'NO_FINGERPRINT' })
    expect(server.commands).toEqual([])
    expect(server.uploads.size).toBe(0)
  })

  it('refuses to connect when the server presents a different fingerprint', async () => {
    const { ssh, server } = await setup({}, { hostKeyFingerprint: 'SHA256:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA' })
    await expect(ssh.exec('h1', 'echo hi')).rejects.toMatchObject({ code: 'FINGERPRINT_MISMATCH' })
    expect(server.commands).toEqual([])
  })

  it('probeHostKey returns the presented fingerprint without a stored one, and runs no command or upload', async () => {
    const { ssh, server } = await setup({}, { hostKeyFingerprint: '' })
    expect(await ssh.probeHostKey('h1')).toBe(fingerprintOf(server.fingerprintKey))
    expect(server.commands).toEqual([])
    expect(server.uploads.size).toBe(0)
  })

  it('the fingerprint has the form SHA256:<base64> and is compared exactly', async () => {
    const { server } = await setup()
    expect(fingerprintOf(server.fingerprintKey)).toMatch(/^SHA256:[A-Za-z0-9+/]{43}$/)
  })

  it('a failed probe is an error, not an empty fingerprint', async () => {
    const { ssh, hosts } = await setup()
    hosts.set('h1', { ...hosts.get('h1')!, port: 1 })
    await expect(ssh.probeHostKey('h1')).rejects.toBeInstanceOf(SshError)
  })

  it('uploads a buffer over SFTP with the requested mode', async () => {
    const { ssh, server } = await setup()
    await ssh.upload('h1', Buffer.from('file-content'), '/etc/x/cert.pem', 0o600)
    const entry = server.uploads.get('/etc/x/cert.pem')
    expect(entry?.data.toString()).toBe('file-content')
    expect(entry?.mode).toBe(0o600)
  })

  it('redacts a registered secret from command output', async () => {
    const { ssh, redactor } = await setup({ exec: () => ({ code: 0, stdout: 'token is topsecretvalue1' }) })
    redactor.register('topsecretvalue1')
    expect((await ssh.exec('h1', 'cat x')).stdout).toBe('token is [REDACTED]')
  })

  it('reaches the target through a jump host and runs the command on the target only', async () => {
    const jump = await setup()
    const target = await startSshServer({ exec: () => ({ code: 0, stdout: 'on-target' }) })
    servers.push(target)
    jump.hosts.set('t', {
      ...jump.host,
      id: 't',
      name: 'target',
      port: target.port,
      hostKeyFingerprint: fingerprintOf(target.fingerprintKey),
      jumpHostId: 'h1'
    })
    jump.secrets.set('host.t.password', 'test-password')
    expect((await jump.ssh.exec('t', 'whoami')).stdout).toBe('on-target')
    expect(target.commands).toEqual(['whoami'])
    expect(jump.server.commands).toEqual([])
  })

  it('checks the target fingerprint through the jump host too', async () => {
    const jump = await setup()
    const target = await startSshServer()
    servers.push(target)
    jump.hosts.set('t', { ...jump.host, id: 't', name: 'target', port: target.port, hostKeyFingerprint: 'SHA256:wrong', jumpHostId: 'h1' })
    jump.secrets.set('host.t.password', 'test-password')
    await expect(jump.ssh.exec('t', 'whoami')).rejects.toMatchObject({ code: 'FINGERPRINT_MISMATCH' })
    expect(target.commands).toEqual([])
  })

  it('refuses a jump chain deeper than one level', async () => {
    const s = await setup()
    s.hosts.set('a', { ...s.host, id: 'a', name: 'a', jumpHostId: 'h1' })
    s.hosts.set('h1', { ...s.host, jumpHostId: 'zzz' })
    s.hosts.set('zzz', { ...s.host, id: 'zzz', name: 'z' })
    s.hosts.set('t', { ...s.host, id: 't', name: 't', jumpHostId: 'h1' })
    await expect(s.ssh.exec('t', 'echo')).rejects.toMatchObject({ code: 'JUMP_CHAIN_TOO_LONG' })
  })
})

describe('SshService failure handling', () => {
  it('a connection reset after the session is ready fails the operation and does not crash the process', async () => {
    const uncaught: unknown[] = []
    const onUncaught = (e: unknown) => uncaught.push(e)
    process.on('uncaughtException', onUncaught)
    try {
      const { ssh } = await setup({ resetOnExec: true })
      await ssh.exec('h1', 'echo hi').then(
        (r) => expect(r.code).toBeNull(), // the stream closed without an exit status
        (e) => expect(e).toBeInstanceOf(SshError)
      )
      await new Promise((r) => setTimeout(r, 200)) // let a late 'error' event arrive
      expect(uncaught).toEqual([])
    } finally {
      process.off('uncaughtException', onUncaught)
    }
  })

  it('an upload that never completes fails with TIMEOUT instead of hanging', async () => {
    const s = await setup({ hangSftp: true })
    const ssh = new SshService({
      getHost: async () => s.host,
      getSecret: async () => 'test-password',
      hasSecret: async () => true,
      redactor: s.redactor,
      connectTimeoutMs: 5000,
      commandTimeoutMs: 300
    })
    const started = Date.now()
    await expect(ssh.upload('h1', Buffer.from('x'), '/tmp/x', 0o600)).rejects.toMatchObject({ code: 'TIMEOUT' })
    expect(Date.now() - started).toBeLessThan(3000)
  })
})

describe('SshService fingerprint comparison and probe', () => {
  it('a stored value that only resembles the presented fingerprint is refused before authentication (AS-TC-108, 138, 139)', async () => {
    const { server, hosts, ssh } = await setup()
    const real = fingerprintOf(server.fingerprintKey)
    const letter = 7 + real.slice(7).search(/[A-Za-z]/)
    const c = real[letter] as string
    const variants = {
      lastCharacter: real.slice(0, -1) + (real.endsWith('A') ? 'B' : 'A'),
      letterCase: real.slice(0, letter) + (c === c.toUpperCase() ? c.toLowerCase() : c.toUpperCase()) + real.slice(letter + 1),
      hexDigest: Buffer.from(real.slice(7) + '=', 'base64').toString('hex'),
      noPrefix: real.slice(7),
      padded: real + '='
    }
    for (const [name, stored] of Object.entries(variants)) {
      hosts.set('h1', { ...hosts.get('h1')!, hostKeyFingerprint: stored })
      await expect(ssh.exec('h1', 'echo hi'), name).rejects.toMatchObject({ code: 'FINGERPRINT_MISMATCH' })
    }
    expect(server.authAttempts).toEqual([])
    expect(server.commands).toEqual([])
  })

  it('a probe returns the presented fingerprint whatever is stored, never authenticates and closes the connection (AS-TC-115, 117)', async () => {
    const { server, ssh } = await setup({}, { hostKeyFingerprint: 'SHA256:' + 'A'.repeat(43) })
    expect(await ssh.probeHostKey('h1')).toBe(fingerprintOf(server.fingerprintKey))
    expect(server.authAttempts).toEqual([])
    await vi.waitFor(() => expect(server.openConnections()).toBe(0))
  })
})

describe('SshService running as root', () => {
  const command = `grep -q 'a b' '/srv/it'\\''s' && echo "$HOME"`

  it('sends the whole command as one argument of sudo -n sh -c, and it arrives unchanged in that shell', async () => {
    const { ssh, server } = await setup()
    await ssh.exec('h1', command, { asRoot: true })
    const sent = server.commands[0]!
    expect(sent.startsWith("sudo -n sh -c '")).toBe(true)
    // a shell reads what was sent; a sudo stand-in prints the argument that sh -c would get
    const r = spawnSync('/bin/sh', ['-c', `sudo() { printf %s "$4"; }; ${sent}`], { encoding: 'utf8' })
    expect(r.stdout).toBe(command)
  })

  it('without the option the command is sent as it is', async () => {
    const { ssh, server } = await setup()
    await ssh.exec('h1', command)
    expect(server.commands).toEqual([command])
  })

  it('writes the input to standard input and closes it', async () => {
    const { ssh, server } = await setup({ readInput: true })
    expect((await ssh.exec('h1', 'cat > /tmp/x', { asRoot: true, input: Buffer.from('CHAIN') })).code).toBe(0)
    expect(server.inputs).toEqual(['CHAIN'])
  })

  it('a command that ends without reading its input is answered with its status and message', async () => {
    const { ssh } = await setup({ exec: () => ({ code: 1, stderr: 'sudo: a password is required' }) })
    const r = await ssh.exec('h1', 'cat > /tmp/x', { asRoot: true, input: Buffer.alloc(8 * 1024 * 1024, 'a') })
    expect(r).toMatchObject({ code: 1, stderr: 'sudo: a password is required' })
    // a write error that nothing handles would surface now and fail the run
    await new Promise((resolve) => setTimeout(resolve, 100))
  })
})
