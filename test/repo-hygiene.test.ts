import { execFileSync, spawnSync } from 'node:child_process'
import { chmodSync, copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { tmpDir } from './helpers/tmp'

const root = process.cwd()
const config = join(root, '.gitleaks.toml')

function gitleaks(source: string) {
  return spawnSync('gitleaks', ['detect', '--source', source, '--config', config, '--no-git', '--redact', '--exit-code', '2'], {
    encoding: 'utf8'
  })
}

// The same rules as .gitleaks.toml, for the tracked-file check below.
const IPV6 = /(?:\b(?:[0-9a-f]{1,4}:){7}[0-9a-f]{1,4}\b|\b(?:[0-9a-f]{1,4}:){1,7}:(?:[0-9a-f]{1,4}\b)?|(?:^|[^:\w]):{2}[0-9a-f]{1,4}\b)/gi
const HOSTNAME_FIELD = /\b(?:address|host|hostname)["']?\s*[:=]\s*["']((?:[a-z0-9-]+\.)+[a-z]{2,})["']/gi

/** Documentation-range and loopback IPv6 matches are fine. */
const okIpv6 = (m: string) => /^[^0-9a-f:]?2001:0*db8:/i.test(m) || /^[^0-9a-f:]?::1$/.test(m)
const okHostname = (h: string) => /(^|\.)example\.com$/i.test(h)

/** The address and host rules applied to the text of one file. */
function addressProblems(f: string, text: string): string[] {
  const allowedHosts = /(^|\.)(example\.com|localhost)$|^(127\.0\.0\.1|www\.w3\.org|api\.namecheap\.com|api\.sandbox\.namecheap\.com|api\.cloudflare\.com)$/
  const problems: string[] = []
  for (const m of text.matchAll(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g)) {
    const ip = m[0]
    // version strings such as "version": "10.20.30.40" are not addresses
    if (/\bversion["']?\s*[:=]\s*["']?v?$/i.test(text.slice(Math.max(0, (m.index ?? 0) - 24), m.index))) continue
    if (!/^192\.0\.2\.\d{1,3}$/.test(ip) && ip !== '127.0.0.1' && ip !== '0.0.0.0') problems.push(`${f}: ${ip}`)
  }
  for (const m of text.matchAll(IPV6)) if (!okIpv6(m[0])) problems.push(`${f}: IPv6 ${m[0]}`)
  for (const m of text.matchAll(HOSTNAME_FIELD)) if (!okHostname(m[1] as string)) problems.push(`${f}: host name ${m[1]}`)
  for (const m of text.matchAll(/https?:\/\/(?:[^/@\s'"]*@)?([A-Za-z0-9.-]+)/g)) {
    if (!allowedHosts.test(m[1] as string)) problems.push(`${f}: ${m[0]}`)
  }
  return problems
}

describe('repository hygiene', () => {
  it('gitleaks is installed (a missing scanner must fail, not pass silently)', () => {
    const r = spawnSync('gitleaks', ['version'], { encoding: 'utf8' })
    expect(r.error, 'install gitleaks: brew install gitleaks').toBeUndefined()
    expect(r.status).toBe(0)
  })

  it('the repository is clean', () => {
    const r = gitleaks(root)
    expect(r.status, r.stdout + r.stderr).toBe(0)
  })

  it('the scan is effective: a fake token in a temp copy is found', async () => {
    const dir = await tmpDir()
    // assembled at run time so this file itself does not contain a token-looking literal
    const fake = ['gh', 'p_', 'A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q7r8'].join('')
    writeFileSync(join(dir, 'leak.txt'), `token = "${fake}"\n`)
    const r = gitleaks(dir)
    expect(r.status).toBe(2)
  })

  it('the scan flags an IP outside 192.0.2.0/24 and accepts 192.0.2.x (code, tests and fixtures)', async () => {
    const bad = await tmpDir()
    // assembled at run time: the literals would otherwise fail this very scan
    const foreign = [[198, 51, 100, 7], [192, 0, 1, 255], [192, 0, 3, 0], [10, 20, 30, 40]].map((o) => o.join('.'))
    for (const ip of foreign) {
      writeFileSync(join(bad, 'fixture.json'), JSON.stringify({ address: ip }))
      expect(gitleaks(bad).status, ip).toBe(2)
    }
    const good = await tmpDir()
    writeFileSync(join(good, 'fixture.json'), JSON.stringify({ address: '192.0.2.77', local: '127.0.0.1' }))
    expect(gitleaks(good).status).toBe(0)
  })

  it('.gitignore lists the files that must never be committed', () => {
    const lines = readFileSync(join(root, '.gitignore'), 'utf8').split('\n').map((l) => l.trim())
    for (const entry of ['*.pem', '*.key', '*.csr', '*.p12', '.env*', 'userData/', 'certs/', 'logs/']) {
      expect(lines, entry).toContain(entry)
    }
  })

  it('git really ignores such files (the ignore rules work, not just exist)', () => {
    for (const path of ['a.pem', 'x/b.key', 'c.csr', 'd.p12', '.env', '.env.dev', 'userData/s.json', 'certs/x/cert.pem', 'logs/x.jsonl']) {
      const r = spawnSync('git', ['check-ignore', '-q', path], { cwd: root })
      expect(r.status, path).toBe(0)
    }
  })

  it('code, tests and fixtures hold only documentation IPs and hosts: example.com, 192.0.2.0/24', () => {
    const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], { cwd: root, encoding: 'utf8' })
      .split('\n')
      .filter((f) => /^(src|test|scripts|\.githooks)\//.test(f) || f === 'hosts.example.json')
      // binary assets (the app icon) are not text; the text patterns below would only match noise in them
      .filter((f) => !/\.png$/.test(f))
    expect(files.length).toBeGreaterThan(10)
    const problems = files.flatMap((f) => addressProblems(f, readFileSync(join(root, f), 'utf8')))
    expect(problems).toEqual([])
  })
})

describe('pre-commit hook', () => {
  async function tempRepo() {
    const dir = await tmpDir()
    const run = (args: string[], env: NodeJS.ProcessEnv = process.env) =>
      spawnSync('git', args, { cwd: dir, encoding: 'utf8', env: { ...env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@example.com', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@example.com' } })
    run(['init', '-q'])
    mkdirSync(join(dir, '.githooks'))
    copyFileSync(join(root, '.githooks/pre-commit'), join(dir, '.githooks/pre-commit'))
    chmodSync(join(dir, '.githooks/pre-commit'), 0o755)
    copyFileSync(config, join(dir, '.gitleaks.toml'))
    run(['config', 'core.hooksPath', '.githooks'])
    return { dir, run }
  }

  it('blocks a commit that stages a secret, and allows a clean one', async () => {
    const { dir, run } = await tempRepo()
    writeFileSync(join(dir, 'ok.txt'), 'hello\n')
    run(['add', 'ok.txt'])
    expect(run(['commit', '-q', '-m', 'clean']).status).toBe(0)

    writeFileSync(join(dir, 'leak.txt'), `token = "${['gh', 'p_', 'A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q7r8'].join('')}"\n`)
    run(['add', 'leak.txt'])
    const blocked = run(['commit', '-q', '-m', 'leak'])
    expect(blocked.status).not.toBe(0)
  })

  it('fails with an install hint when gitleaks is missing instead of passing silently', async () => {
    const { dir, run } = await tempRepo()
    writeFileSync(join(dir, 'ok.txt'), 'hello\n')
    run(['add', 'ok.txt'])
    const git = execFileSync('which', ['git'], { encoding: 'utf8' }).trim()
    const noGitleaksPath = ['/usr/bin', '/bin', join(git, '..')].join(':')
    const r = run(['commit', '-q', '-m', 'x'], { ...process.env, PATH: noGitleaksPath })
    expect(r.status).not.toBe(0)
    expect(r.stderr).toContain('gitleaks is not installed')
  })
})

describe('version strings are not addresses (AS-TC-157)', () => {
  it('gitleaks accepts "version": "x.x.x.x" but still flags the same digits as an address', async () => {
    const versionLike = [10, 20, 30, 40].join('.') // assembled so this file stays clean
    const okDir = await tmpDir()
    writeFileSync(join(okDir, 'a.json'), `{ "version": "${versionLike}" }\n`)
    writeFileSync(join(okDir, 'b.yaml'), `version: ${versionLike}\nVERSION = v${versionLike}\n`)
    expect(gitleaks(okDir).status).toBe(0)
    const badDir = await tmpDir()
    writeFileSync(join(badDir, 'a.json'), `{ "host": "${versionLike}" }\n`)
    expect(gitleaks(badDir).status).toBe(2)
    const sneaky = await tmpDir()
    // a version string on the line must not hide a real address on the same line
    writeFileSync(join(sneaky, 'a.json'), `{ "version": "1.2.3.4", "host": "${versionLike}" }\n`)
    expect(gitleaks(sneaky).status, 'second address on a version line').toBe(2)
  })
})

describe('IPv6 addresses and host names in fixtures (UI-TC-144, UI-TC-145)', () => {
  // addresses are assembled so this file does not contain them literally
  const v6 = (...groups: string[]) => groups.join(':')

  it('gitleaks flags IPv6 outside 2001:db8::/32 in every common form and accepts the documentation range and ::1', async () => {
    const bad = [v6('2001', 'db9', '', '1'), v6('fe80', '', '1'), v6('2606', '4700', '4700', '', '1111'), v6('2001', '4860', '4860', '', '8888'), v6('2a00', '1450', '4001', '081a', '0000', '0000', '0000', '200e'), v6('', '', 'ffff'), v6('fd00', '', '1')]
    for (const ip of bad) {
      const d = await tmpDir()
      writeFileSync(join(d, 'fixture.json'), JSON.stringify({ address: ip }))
      expect(gitleaks(d).status, ip).toBe(2)
    }
    const good = [v6('2001', 'db8', '', '1'), v6('2001', '0db8', '0', '0', '0', '0', '0', '5'), v6('2001', 'DB8', '', '7'), v6('', '', '1'), '[' + v6('', '', '1') + ']:2222']
    for (const ip of good) {
      const d = await tmpDir()
      writeFileSync(join(d, 'fixture.json'), JSON.stringify({ address: ip }))
      expect(gitleaks(d).status, ip).toBe(0)
    }
  })

  it('gitleaks does not trip over ordinary code (times, CSS pseudo elements, ternaries, MAC-like text)', async () => {
    const d = await tmpDir()
    writeFileSync(join(d, 'code.ts'), "const t = '12:30:45'\nconst a = x ? y : z\n// ::before ::after\nconst h = { 'a': 1 }\nlabel: 'ab:cd'\n")
    expect(gitleaks(d).status).toBe(0)
  })

  it('gitleaks flags a host name field outside example.com and accepts example.com and its subdomains', async () => {
    for (const name of ['example.org', 'host.example.org', 'notexample.com', 'example.com.evil.net', 'web.corp.net']) {
      for (const field of ['address', 'host', 'hostname']) {
        const d = await tmpDir()
        writeFileSync(join(d, 'fixture.json'), JSON.stringify({ [field]: name }))
        expect(gitleaks(d).status, `${field}=${name}`).toBe(2)
      }
    }
    const d = await tmpDir()
    writeFileSync(join(d, 'fixture.json'), JSON.stringify({ address: 'example.com', host: 'web-1.example.com', hostname: 'a.b.example.com' }))
    writeFileSync(join(d, 'plain.json'), JSON.stringify({ address: 'localhost', host: 'web-1', name: 'x.example.org' }))
    expect(gitleaks(d).status).toBe(0)
  })

  it('the tracked-file patterns agree with the scanner on the same samples', () => {
    for (const ip of [v6('2001', 'db9', '', '1'), v6('fe80', '', '1'), v6('2606', '4700', '4700', '', '1111')]) {
      expect([...ip.matchAll(IPV6)].some((m) => !okIpv6(m[0])), ip).toBe(true)
    }
    for (const ip of [v6('2001', 'db8', '', '1'), v6('', '', '1')]) expect([...ip.matchAll(IPV6)].every((m) => okIpv6(m[0])), ip).toBe(true)
    const field = (name: string) => [...`{"address":"${name}"}`.matchAll(HOSTNAME_FIELD)].map((m) => m[1] as string)
    expect(field('example.org').every(okHostname)).toBe(false)
    expect(field('host.example.com').every(okHostname)).toBe(true)
    expect(field('notexample.com').every(okHostname)).toBe(false)
  })
})

describe('pinned toolchain', () => {
  it('package.json allows only Node 22 and names one exact Electron version (AS-TC-056, 057)', () => {
    const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { engines: { node: string }; dependencies?: Record<string, string>; devDependencies?: Record<string, string> }
    expect(pkg.engines.node).toBe('>=22 <23')
    expect(pkg.dependencies?.electron ?? pkg.devDependencies?.electron).toMatch(/^\d+\.\d+\.\d+$/)
  })
})

describe('private keys and cloud keys (AS part1 gitleaks fixture)', () => {
  it('the scan finds an AWS access key id and a PEM private key', async () => {
    // both are assembled at run time so that this file stays clean; an AWS id uses only A-Z and 2-7 after the prefix
    const key = ['AKIA', 'QX7RT2LM4PB3', 'VNHD'].join('')
    const body = Array.from({ length: 6 }, (_, i) => ['MIIEv', 'QIBADANBgkqhkiG9w0BAQEFAASC', `BKcwggSjAgEAAoIBAQC${i}q7Zr1xT9mLk2Pw8Yv`].join('')).join('\n')
    const pem = ['-----BEGIN ', 'PRIVATE KEY-----\n', body, '\n-----END ', 'PRIVATE KEY-----\n'].join('')
    for (const [name, content] of [['aws.ts', `export const k = "${key}"\n`], ['key.txt', pem]] as const) {
      const dir = await tmpDir()
      writeFileSync(join(dir, name), content)
      expect(gitleaks(dir).status, name).toBe(2)
    }
  })
})

describe('foreign addresses in the tracked files (AS-TC-090, 156, 157, 160)', () => {
  // assembled so that this file stays clean
  const url = (host: string) => ['https:', '', host, 'x'].join('/')

  it('the tracked-file rules flag URLs outside example.com and accept example.com and version strings', () => {
    for (const host of ['corp.realcompany.org', 'notexample.com', 'example.com.evil.org', 'example.org']) {
      expect(addressProblems('f', `"${url(host)}"`), host).toHaveLength(1)
    }
    expect(addressProblems('f', `"${url('a.b.example.com')}"`)).toEqual([])
    const dotted = [10, 20, 30, 40].join('.')
    expect(addressProblems('f', `{ "version": "${dotted}" }`)).toEqual([])
    expect(addressProblems('f', `host=${dotted}`)).toHaveLength(1)
  })

  it('the scan flags a foreign address in source, in a test and in a document outside the exempt folders', async () => {
    const ip = [198, 51, 100, 7].join('.')
    for (const rel of ['src/main/x.ts', 'src/tools/cert/y.test.ts', 'docs/z.md']) {
      const dir = await tmpDir()
      mkdirSync(join(dir, rel, '..'), { recursive: true })
      writeFileSync(join(dir, rel), `const a = "${ip}"\n`)
      expect(gitleaks(dir).status, rel).toBe(2)
    }
  })
})
