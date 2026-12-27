import { spawnSync } from 'node:child_process'
import { mkdirSync, readFileSync, statSync, symlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { deployToHost, type DeployInput } from '../../src/tools/cert/adapters/ssh-file'
import { SERVICE_DEFAULTS, type HostTarget, type ServiceConfig } from '../../src/tools/cert/config'
import { FakeRemote } from '../helpers/fake-remote'
import { tmpDir } from '../helpers/tmp'

const CERT = '/etc/ssl/site/fullchain.pem'
const KEY = '/etc/ssl/site/privkey.pem'
const FP = 'ab'.repeat(32)
const nginx: ServiceConfig = { kind: 'nginx', precheck: 'nginx -t', reload: 'systemctl reload nginx', status: 'systemctl is-active nginx' }
const ss: ServiceConfig = { kind: 'shadowsocks', reload: 'systemctl restart ss', status: 'systemctl is-active ss', tlsEndpoint: { address: '192.0.2.10', port: 443, serverName: 'a.example.com' } }

let remote: FakeRemote
const input = (target: Partial<HostTarget> = {}, over: Partial<DeployInput> = {}): DeployInput => ({
  hostId: 'h1',
  target: { certPath: CERT, services: [], ...target },
  fullchainPem: 'NEW-CHAIN',
  expectedFingerprint: FP,
  viaJump: false,
  tlsFingerprint: async () => FP,
  sleep: async () => {},
  ...over
})

beforeEach(() => {
  remote = new FakeRemote()
  remote.seed(CERT, 'OLD-CHAIN')
  remote.seed(KEY, 'OLD-KEY', 0o600)
})

const text = (p: string) => remote.files.get(p)?.data

// every case, rollbacks included: the host's key file is never named in a command or upload, and stays as it was
// the one command that may mention a key: it only searches the certificate path or its backup for the marker
const CHECK = /^test ! -e ('.*') && exit 1; grep -q -e 'PRIVATE KEY-----' \1$/

afterEach(() => {
  expect(remote.log.filter((l) => l.includes(KEY) || (/key/i.test(l) && !CHECK.test(l)))).toEqual([])
  expect([...remote.files.keys()].filter((k) => /key/i.test(k) && k !== KEY)).toEqual([])
  if (remote.files.size > 0) expect(remote.files.get(KEY)).toEqual({ data: 'OLD-KEY', mode: 0o600 })
})

describe('files', () => {
  it('replaces the certificate with the right mode and leaves a backup; the temp file is gone', async () => {
    const r = await deployToHost(remote, input())
    expect(r.ok).toBe(true)
    expect(text(CERT)).toBe('NEW-CHAIN')
    expect(remote.files.get(CERT)?.mode).toBe(0o644)
    expect(text(`${CERT}.hangar-bak`)).toBe('OLD-CHAIN')
    expect(remote.files.has(`${CERT}.hangar-new`)).toBe(false)
    expect(remote.log.filter((l) => l.startsWith('upload'))).toEqual([`upload ${CERT}.hangar-new`])
  })

  it('upload fails: temp file removed, the target is not touched', async () => {
    remote.failUpload = (p) => p.endsWith('.hangar-new')
    const r = await deployToHost(remote, input())
    expect(r.ok).toBe(false)
    expect(r.replaced).toBe(false)
    expect(text(CERT)).toBe('OLD-CHAIN')
    expect([...remote.files.keys()].some((k) => k.endsWith('.hangar-new'))).toBe(false)
  })

  it('chown failure: host fails before anything is replaced', async () => {
    remote.failIf = (c) => (c.startsWith('chown') ? 1 : undefined)
    const r = await deployToHost(remote, input({ owner: 'www-data', group: 'ssl' }))
    expect(r.ok).toBe(false)
    expect(r.steps.map((s) => s.name)).toEqual(['upload', 'ownership'])
    expect(text(CERT)).toBe('OLD-CHAIN')
    expect(remote.files.has(`${CERT}.hangar-bak`)).toBe(false)
    expect([...remote.files.keys()].some((k) => k.endsWith('.hangar-new'))).toBe(false)
  })

  it('applies owner and group to the temporary file before the swap', async () => {
    await deployToHost(remote, input({ owner: 'www-data', group: 'ssl' }))
    expect(remote.log.some((l) => l.startsWith("chown 'www-data:ssl'"))).toBe(true)
  })

  it('the rename fails: the old certificate stays and no service command runs', async () => {
    remote.failIf = (c) => (c.startsWith('mv -f') ? 1 : undefined)
    const r = await deployToHost(remote, input({ services: [nginx] }))
    expect(r.ok).toBe(false)
    expect(text(CERT)).toBe('OLD-CHAIN')
    expect(remote.log.some((l) => l.includes('nginx'))).toBe(false)
    expect([...remote.files.keys()].some((k) => k.endsWith('.hangar-new'))).toBe(false)
  })

  it('first deployment: nothing to back up; a failure removes the new certificate and sends no second reload', async () => {
    remote.files.delete(CERT)
    remote.failIf = (c) => (c.includes('is-active') ? 3 : undefined)
    const r = await deployToHost(remote, input({ services: [nginx] }))
    expect(r.ok).toBe(false)
    expect([...remote.files.keys()]).toEqual([KEY])
    expect(remote.log.filter((l) => l.includes('reload'))).toEqual(["systemctl reload nginx"])
  })

  it('paths with a single quote are escaped', async () => {
    const odd = "/etc/ssl/it's/fullchain.pem"
    remote.seed(odd, 'x')
    const r = await deployToHost(remote, input({ certPath: odd }))
    expect(r.ok).toBe(true)
    expect(text(odd)).toBe('NEW-CHAIN')
  })
})

describe('a private key at the certificate path or in its backup', () => {
  const BAK = `${CERT}.hangar-bak`
  // built from parts so that secret scanners do not take it for a key
  const combined = ['-----BEGIN ', 'PRIVATE KEY-----\nx\nOLD-CHAIN'].join('')
  const checkOf = (p: string) => `test ! -e '${p}' && exit 1; grep -q -e 'PRIVATE KEY-----' '${p}'`
  const run = () => deployToHost(remote, input({ owner: 'www-data', services: [nginx] }))
  const refused = async (commands: string[], message: RegExp) => {
    const before = structuredClone([...remote.files])
    const r = await run()
    expect(r).toMatchObject({ ok: false, replaced: false, tls: 'not checked' })
    expect(r.steps).toHaveLength(1)
    expect(r.steps[0]).toMatchObject({ status: 'failed' })
    expect(r.error).toMatch(message)
    expect(remote.log).toEqual(commands)
    expect([...remote.files]).toEqual(before)
  }

  it('the certificate path holds a key: only the check runs', async () => {
    remote.seed(CERT, combined, 0o600)
    await refused([checkOf(CERT)], /fullchain\.pem also holds a private key.*only the certificate chain/)
  })

  it('only the backup holds a key: only the two checks run', async () => {
    remote.seed(BAK, combined, 0o600)
    await refused([checkOf(CERT), checkOf(BAK)], /hangar-bak holds a private key.*[Mm]ove it elsewhere/)
  })

  it('the check cannot run: another status, no status, or a failed command', async () => {
    for (const answer of [2, 127, null, new Error('connection lost')]) {
      remote.log = []
      const exec = remote.exec.bind(remote)
      remote.exec = async (_h, command) => {
        remote.log.push(command)
        if (answer instanceof Error) throw answer
        return { code: answer as number, stdout: '', stderr: '' }
      }
      await refused([checkOf(CERT)], /could not be checked/)
      remote.exec = exec
    }
  })

  it('a missing file and a certificate-only file deploy normally, after both were checked', async () => {
    for (const first of [false, true]) {
      if (first) remote.files.delete(CERT)
      remote.log = []
      const r = await run()
      expect(r.ok).toBe(true)
      expect(r.steps[0]?.name).toBe('upload')
      expect(remote.log.slice(0, 3)).toEqual([checkOf(CERT), checkOf(`${CERT}.hangar-bak`), `upload ${CERT}.hangar-new`])
      remote.files.delete(`${CERT}.hangar-bak`)
    }
  })
})

describe('services', () => {
  it('a host without services only receives the certificate and runs no service command', async () => {
    const r = await deployToHost(remote, input({ services: [] }))
    expect(r.ok).toBe(true)
    expect(remote.log.some((l) => /systemctl|nginx/.test(l))).toBe(false)
  })

  it('only configured services are touched: no shadowsocks command for a host with nginx only', async () => {
    await deployToHost(remote, input({ services: [nginx] }))
    expect(remote.log.some((l) => l.includes('restart ss'))).toBe(false)
    expect(remote.log).toContain('nginx -t')
    expect(remote.log).toContain('systemctl reload nginx')
  })

  it('pre-check failure restores the old files and sends no reload', async () => {
    remote.failIf = (c) => (c === 'nginx -t' ? 1 : undefined)
    const r = await deployToHost(remote, input({ services: [nginx] }))
    expect(r.ok).toBe(false)
    expect(text(CERT)).toBe('OLD-CHAIN')
    expect(remote.log).not.toContain('systemctl reload nginx')
  })

  it('service down after reload: certificate restored and the reload is run again', async () => {
    let calls = 0
    remote.failIf = (c) => (c === 'systemctl is-active nginx' && calls++ === 0 ? 3 : undefined)
    const r = await deployToHost(remote, input({ services: [nginx] }))
    expect(r.ok).toBe(false)
    expect(r.replaced).toBe(false)
    expect(text(CERT)).toBe('OLD-CHAIN')
    expect(remote.log.filter((l) => l === 'systemctl reload nginx')).toHaveLength(2)
  })

  it('a later service failing restores the certificate and re-runs the reload of the earlier service', async () => {
    remote.failIf = (c) => (c === 'systemctl is-active ss' ? 3 : undefined)
    const r = await deployToHost(remote, input({ services: [nginx, { ...ss, tlsEndpoint: undefined }] }))
    expect(r.ok).toBe(false)
    expect(text(CERT)).toBe('OLD-CHAIN')
    expect(remote.log.filter((l) => l === 'systemctl reload nginx')).toHaveLength(2)
    expect(remote.log.filter((l) => l === 'systemctl restart ss')).toHaveLength(2)
  })
})

describe('TLS check', () => {
  it('matching fingerprint: verified', async () => {
    const r = await deployToHost(remote, input({ services: [ss] }, { tlsFingerprint: async () => FP.toUpperCase().replace(/(..)/g, '$1:').slice(0, -1) }))
    expect(r.ok).toBe(true)
    expect(r.tls).toBe('verified')
  })

  it('wrong served fingerprint: host failed, files restored', async () => {
    const r = await deployToHost(remote, input({ services: [ss] }, { tlsFingerprint: async () => 'cd'.repeat(32) }))
    expect(r.ok).toBe(false)
    expect(r.tls).toBe('mismatch')
    expect(text(CERT)).toBe('OLD-CHAIN')
  })

  it('jump host: no handshake is attempted and the result says "TLS not checked"', async () => {
    let probed = 0
    const r = await deployToHost(remote, input({ services: [ss] }, { viaJump: true, tlsFingerprint: async () => { probed++; return FP } }))
    expect(r.ok).toBe(true)
    expect(probed).toBe(0)
    expect(r.tls).toBe('not checked')
    expect(r.steps.some((s) => /TLS not checked/.test(s.detail ?? ''))).toBe(true)
  })

  it('a failing handshake is a failure, not a pass', async () => {
    const r = await deployToHost(remote, input({ services: [ss] }, { tlsFingerprint: async () => { throw new Error('refused') } }))
    expect(r.ok).toBe(false)
    expect(text(CERT)).toBe('OLD-CHAIN')
  })
})

describe('C6: TLS check retries', () => {
  it('retries while the service is not listening yet and passes once it serves the new certificate', async () => {
    let calls = 0
    const pauses: number[] = []
    const r = await deployToHost(remote, input({ services: [ss] }, {
      tlsFingerprint: async () => {
        if (calls++ < 2) throw new Error('connection refused')
        return FP
      },
      sleep: async (ms) => void pauses.push(ms)
    }))
    expect(r.ok).toBe(true)
    expect(r.tls).toBe('verified')
    expect(calls).toBe(3)
    expect(pauses).toEqual([3000, 3000])
  })

  it('an old certificate still served for a while is retried too', async () => {
    let calls = 0
    const r = await deployToHost(remote, input({ services: [ss] }, { tlsFingerprint: async () => (calls++ < 1 ? 'cd'.repeat(32) : FP) }))
    expect(r.ok).toBe(true)
  })

  it('gives up after about 15 seconds of pauses, then restores the files', async () => {
    const pauses: number[] = []
    let calls = 0
    const r = await deployToHost(remote, input({ services: [ss] }, { tlsFingerprint: async () => { calls++; throw new Error('refused') }, sleep: async (ms) => void pauses.push(ms) }))
    expect(r.ok).toBe(false)
    expect(pauses.reduce((a, b) => a + b, 0)).toBe(15_000)
    expect(calls).toBe(6)
    expect(text(CERT)).toBe('OLD-CHAIN')
  })

  it('a wrong fingerprint all the way is reported as a mismatch', async () => {
    const r = await deployToHost(remote, input({ services: [ss] }, { tlsFingerprint: async () => 'cd'.repeat(32) }))
    expect(r.tls).toBe('mismatch')
  })
})

describe('order, modes and repeated runs', () => {
  it('the certificate ends up 0644 also when the old one was 0600', async () => {
    remote.seed(CERT, 'OLD-CHAIN', 0o600)
    await deployToHost(remote, input())
    expect(remote.files.get(CERT)?.mode).toBe(0o644)
  })

  it('a second deployment replaces the backup with what was there before it', async () => {
    await deployToHost(remote, input())
    await deployToHost(remote, input({}, { fullchainPem: 'NEWER-CHAIN' }))
    expect([text(CERT), text(`${CERT}.hangar-bak`)]).toEqual(['NEWER-CHAIN', 'NEW-CHAIN'])
  })

  it('new file in place, then pre-check, reload, status, and the TLS handshake last', async () => {
    let seen: string[] = []
    await deployToHost(remote, input({ services: [{ ...nginx, tlsEndpoint: ss.tlsEndpoint }] }, { tlsFingerprint: async () => ((seen = [...remote.log]), FP) }))
    expect(seen.slice(-4)).toEqual([expect.stringContaining('mv -f'), 'nginx -t', 'systemctl reload nginx', 'systemctl is-active nginx'])
  })

  it('a service without a TLS endpoint is verified by its status command alone', async () => {
    let probed = 0
    const r = await deployToHost(remote, input({ services: [nginx] }, { tlsFingerprint: async () => (probed++, FP) }))
    expect(r).toMatchObject({ ok: true, tls: 'not checked' })
    expect(probed).toBe(0)
  })

  // the afterEach above checks for every run of this loop that the key file is never named and stays as it was
  it('every command that can fail, once or from then on, leaves the key file alone and names only certificate files', async () => {
    const target = { owner: 'www-data', services: [nginx] }
    await deployToHost(remote, input(target))
    const commands = remote.log.length
    const allowed = [CERT, `${CERT}.hangar-new`, `${CERT}.hangar-bak`]
    for (let k = 0; k < commands; k++) {
      for (const sticky of [false, true]) {
        remote.seed(CERT, 'OLD-CHAIN')
        let n = 0
        const hit = () => (sticky ? n++ >= k : n++ === k)
        remote.failIf = () => (hit() ? 1 : undefined)
        remote.failUpload = () => hit()
        await deployToHost(remote, input(target))
      }
    }
    for (const line of remote.log) for (const [, path] of line.matchAll(/'(\/[^']*)'/g)) expect(allowed, line).toContain(path)
  })
})

describe('the private key check in a real shell', () => {
  // the marker is assembled so that secret scanners do not take these files for keys
  const marker = (kind: string) => `-----BEGIN ${kind}${'PRIVATE'} KEY-----\nZmljdGlvbmFs\n`
  const CHAIN = '-----BEGIN CERTIFICATE-----\nb2xk\n-----END CERTIFICATE-----\n'

  async function local(certPath: string) {
    const commands: string[] = []
    const ssh = {
      exec: async (_h: string, command: string) => {
        commands.push(command)
        const r = spawnSync('/bin/sh', ['-c', command], { encoding: 'utf8' })
        return { code: r.status, stdout: r.stdout, stderr: r.stderr }
      },
      upload: async (_h: string, data: Buffer, path: string, mode: number) => {
        commands.push(`upload ${path}`)
        writeFileSync(path, data, { mode })
      }
    }
    const result = await deployToHost(ssh, { hostId: 'h1', target: { certPath, services: [] }, fullchainPem: 'NEW-CHAIN\n', expectedFingerprint: FP, viaJump: false, tlsFingerprint: async () => FP, sleep: async () => {} })
    return { result, commands }
  }

  it.each(['chain.pem', 'with space.pem', "quo'te.pem", 'semi;colon $(touch PWNED).pem'])('%s: refused while it or its backup holds a key, deployed otherwise', async (name) => {
    const path = join(await tmpDir(), name)
    for (const kind of ['', 'RSA ', 'ENCRYPTED ', 'OPENSSH ']) {
      for (const [file, other] of [[path, `${path}.hangar-bak`], [`${path}.hangar-bak`, path]] as const) {
        writeFileSync(file, CHAIN + marker(kind))
        writeFileSync(other, CHAIN)
        const { result, commands } = await local(path)
        expect(result, `${kind}${file}`).toMatchObject({ ok: false, replaced: false })
        expect(commands.every((c) => c.startsWith('test ! -e '))).toBe(true)
        expect(readFileSync(file, 'utf8')).toBe(CHAIN + marker(kind))
      }
    }
    writeFileSync(path, CHAIN)
    writeFileSync(`${path}.hangar-bak`, CHAIN)
    expect((await local(path)).result.ok).toBe(true)
    expect([readFileSync(path, 'utf8'), readFileSync(`${path}.hangar-bak`, 'utf8')]).toEqual(['NEW-CHAIN\n', CHAIN])
  })

  it('a missing file is deployed; a folder at the certificate path is refused', async () => {
    const dir = await tmpDir()
    expect((await local(join(dir, 'new.pem'))).result.ok).toBe(true)
    mkdirSync(join(dir, 'folder.pem'))
    expect((await local(join(dir, 'folder.pem'))).result.error).toMatch(/could not be checked/)
  })
})

describe('backup modes', () => {
  it('the certificate backup keeps its original mode', async () => {
    remote.seed(CERT, 'OLD-CHAIN', 0o640)
    await deployToHost(remote, input())
    expect(remote.files.get(`${CERT}.hangar-bak`)?.mode).toBe(0o640)
  })
})

describe('deployment as root', () => {
  const root = (target: Partial<HostTarget> = {}) => input(target, { asRoot: true })
  const NEW = `${CERT}.hangar-new`

  it('checks for root first, runs every command as root and writes the file from standard input', async () => {
    const r = await deployToHost(remote, root({ owner: 'www-data', services: [nginx] }))
    expect(r.ok).toBe(true)
    expect(r.steps[0]).toEqual({ name: 'become root', status: 'ok' })
    expect(remote.log[0]).toBe('test "$(id -u)" = 0')
    expect(remote.rootLog).toEqual(remote.log)
    expect(remote.log.some((l) => l.startsWith('upload'))).toBe(false)
    expect(remote.log).toContain(`rm -f '${NEW}' && (set -C; cat > '${NEW}') && chmod 0644 '${NEW}'`)
    expect(remote.log).toContain(`rm -f '${CERT}.hangar-bak' && cp -p '${CERT}' '${CERT}.hangar-bak'`)
    expect(text(CERT)).toBe('NEW-CHAIN')
    expect(remote.files.get(CERT)?.mode).toBe(0o644)
  })

  it.each(['nginx -t', 'systemctl reload nginx', 'systemctl is-active nginx'])('the rollback after a failed "%s" runs as root as well', async (failing) => {
    remote.failIf = (c) => (c === failing ? 1 : undefined)
    const r = await deployToHost(remote, root({ services: [nginx] }))
    expect(r.ok).toBe(false)
    expect(text(CERT)).toBe('OLD-CHAIN')
    expect(remote.rootLog).toEqual(remote.log)
  })

  it('a refused sudo sends that one command and shows the whole message', async () => {
    remote.root = { code: 1, stderr: 'sudo: unable to resolve host web-1\nsudo: a password is required\n' }
    const r = await deployToHost(remote, root({ services: [nginx] }))
    expect(remote.log).toEqual(['test "$(id -u)" = 0'])
    expect(r).toMatchObject({ ok: false, replaced: false })
    expect(r.steps).toEqual([{ name: 'become root', status: 'failed', detail: r.error }])
    expect(r.error).toContain('a password is required')
    expect(text(CERT)).toBe('OLD-CHAIN')
  })

  it('without the option the commands are those of a plain deployment', async () => {
    await deployToHost(remote, input({ services: [nginx] }))
    expect(remote.rootLog).toEqual([])
    expect(remote.log).not.toContain('test "$(id -u)" = 0')
    expect(remote.log).toContain(`upload ${NEW}`)
    expect(remote.log).toContain(`cp -p '${CERT}' '${CERT}.hangar-bak'`)
  })

  it('nginx and v2ray: the file is written once and both sets of commands run', async () => {
    const v2ray: ServiceConfig = { kind: 'v2ray', ...SERVICE_DEFAULTS.v2ray }
    const r = await deployToHost(remote, root({ services: [nginx, v2ray] }))
    expect(r.ok).toBe(true)
    expect(remote.log.filter((l) => l.includes('cat > '))).toHaveLength(1)
    for (const c of [nginx.reload, nginx.status, 'systemctl restart v2ray', 'systemctl is-active v2ray']) expect(remote.log).toContain(c)
  })

  it('the commands do their work in a real shell, and a link at the temporary name is not followed', async () => {
    const dir = await tmpDir()
    const cert = join(dir, "it's chain.pem")
    const other = join(dir, 'other')
    writeFileSync(cert, 'OLD-CHAIN')
    writeFileSync(other, 'untouched')
    symlinkSync(other, `${cert}.hangar-new`)
    const shell = {
      // the "become root" check is answered here, because the test does not run as root
      exec: async (_h: string, command: string, opts?: { input?: Buffer }) => {
        if (command === 'test "$(id -u)" = 0') return { code: 0, stdout: '', stderr: '' }
        const r = spawnSync('/bin/sh', ['-c', command], { input: opts?.input, encoding: 'utf8' })
        return { code: r.status, stdout: r.stdout, stderr: r.stderr }
      },
      upload: async () => {
        throw new Error('not used as root')
      }
    }
    const r = await deployToHost(shell, input({ certPath: cert }, { asRoot: true }))
    expect(r.ok).toBe(true)
    expect(readFileSync(cert, 'utf8')).toBe('NEW-CHAIN')
    expect(readFileSync(`${cert}.hangar-bak`, 'utf8')).toBe('OLD-CHAIN')
    expect(readFileSync(other, 'utf8')).toBe('untouched')
    expect(statSync(cert).mode & 0o777).toBe(0o644)
  })
})
