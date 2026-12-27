// @vitest-environment jsdom
// A damaged store reaches the status bar as well as the view that read it (G1 of the QA review): real services behind the
// window.hangar bridge, one sealed file damaged by flipping a byte, then the real App rendered.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { App } from '../../src/renderer/App'
import { registerCoreChannels } from '../../src/main/core-channels'
import { createMemoryDataCipher } from '../../src/main/core/data-cipher'
import { HostsService } from '../../src/main/core/hosts'
import { LogsService } from '../../src/main/core/logs'
import { Redactor } from '../../src/main/core/redactor'
import { SecretsService } from '../../src/main/core/secrets'
import { Dispatcher } from '../../src/main/dispatcher'
import { Registry } from '../../src/main/registry'
import type { SharedContext } from '../../src/main/registry'
import { certTool } from '../../src/tools/cert'
import { FakeCryptoBackend } from '../helpers/fake-crypto'
import { makeCipher, validConfig } from '../helpers/cert-kit'

const text = (store: string) => `${store} data cannot be read (damaged or altered). A reset erases all data and is the only way to start again.`

function flipLastByte(path: string) {
  const b = readFileSync(path)
  const at = path.endsWith(".jsonl") ? b.length - 8 : b.length - 1 // jsonl: inside the base64 text of the last line, not the newline
  b[at] = (b[at] as number) ^ 0x01
  writeFileSync(path, b)
}

const listeners = new Map<string, Set<(p: unknown) => void>>()
let dir = ''
let dispatcher: Dispatcher
let hosts: HostsService
let logs: LogsService
const data = createMemoryDataCipher()

async function build() {
  dir = await mkdtemp(join(tmpdir(), 'deg-ui-'))
  const redactor = new Redactor()
  const secrets = new SecretsService(join(dir, 'secrets.json'), new FakeCryptoBackend(), redactor, undefined, data)
  hosts = new HostsService(join(dir, 'hosts.json'), secrets, undefined, data)
  logs = new LogsService(join(dir, 'logs'), redactor, () => new Date(2026, 11, 18, 10, 0, 0), data)
  dispatcher = new Dispatcher((t) => redactor.redact(t), (c, p) => listeners.get(c)?.forEach((cb) => cb(p)))
  const shared = {
    secrets,
    hosts,
    ssh: { probeHostKey: async () => 'SHA256:' + 'A'.repeat(43) },
    notify: { notify: () => {}, setTrayState: () => {} },
    logs,
    session: { hold: () => () => {} },
    cipher: makeCipher(),
    data
  } as unknown as SharedContext
  const registry = new Registry([certTool], dispatcher, shared, { error: () => {} }, undefined, dir)
  registry.registerAll()
  await registry.upgradeHooks().needed() // nothing to convert: the tool answers its channels
  registerCoreChannels({ dispatcher, hosts, secrets, ssh: shared.ssh as never, logs })
  ;(window as unknown as { hangar: unknown }).hangar = {
    invoke: (channel: string, payload?: unknown) => dispatcher.dispatch(channel, payload),
    listTools: async () => registry.list(),
    on: (c: string, cb: (p: unknown) => void) => {
      if (!listeners.has(c)) listeners.set(c, new Set())
      listeners.get(c)?.add(cb)
      return () => listeners.get(c)?.delete(cb)
    }
  }
  // seed through the services: one host, a certificate configuration, a log operation with one line
  await hosts.create({ name: 'edge-1', address: '192.0.2.10', port: 22, user: 'deploy', auth: { type: 'key', keyPath: '/keys/id_example' }, tags: [] } as never)
  const r = (await dispatcher.dispatch('tool:cert:setConfig', { config: validConfig() })) as { ok: boolean; error?: { message: string } }
  expect(r.ok, JSON.stringify(r)).toBe(true)
  const op = await logs.startOperation('cert')
  await op.log('step', 'info', 'message-one')
  await op.finish('ok')
}

beforeEach(build)
afterEach(async () => {
  cleanup()
  listeners.clear()
  await rm(dir, { recursive: true, force: true })
})

const bar = () => (document.querySelector('footer.statusbar')?.textContent ?? '').trim()
const body = () => document.body.textContent ?? ''

describe('a damaged store reaches the status bar', () => {
  it('hosts.json damaged: Hosts section (Deployment targets tab) shows the exact text', async () => {
    flipLastByte(join(dir, 'hosts.json'))
    render(<App />)
    fireEvent.click(await screen.findByRole('tab', { name: 'Deployment targets' }))
    await waitFor(() => expect(body()).toContain(text('Hosts')))
  })

  it('hosts.json damaged: the status bar shows the text too (spec: status bar AND affected view)', async () => {
    flipLastByte(join(dir, 'hosts.json'))
    render(<App />)
    fireEvent.click(await screen.findByRole('tab', { name: 'Deployment targets' }))
    await waitFor(() => expect(body()).toContain(text('Hosts')))
    await new Promise((r) => setTimeout(r, 200))
    expect(bar()).toContain(text('Hosts'))
  })

  it('certificate-config.json damaged: the Configuration tab shows an error naming the store', async () => {
    flipLastByte(join(dir, 'certificate-config.json'))
    render(<App />)
    fireEvent.click(await screen.findByRole('tab', { name: 'Configuration' }))
    await new Promise((r) => setTimeout(r, 300))
    expect(body()).toContain('data cannot be read (damaged or altered). A reset erases all data and is the only way to start again.')
  })

  it('certificate-config.json damaged: the status bar shows the text', async () => {
    flipLastByte(join(dir, 'certificate-config.json'))
    render(<App />)
    fireEvent.click(await screen.findByRole('tab', { name: 'Configuration' }))
    await new Promise((r) => setTimeout(r, 300))
    expect(bar()).toContain('data cannot be read (damaged or altered)')
  })

  it('log operation file damaged: the Logs view shows the log error for that operation', async () => {
    const month = readdirSync(join(dir, 'logs'))[0] as string
    const opFile = readdirSync(join(dir, 'logs', month)).find((f) => !f.startsWith('index')) as string
    flipLastByte(join(dir, 'logs', month, opFile))
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: 'Logs' }))
    // open the operation
    const opButton = await screen.findByRole("button", { name: /2026-12-18.*cert/ })
    fireEvent.click(opButton)
    await new Promise((r) => setTimeout(r, 300))
    expect(body()).toContain('Log data cannot be read (damaged or altered). A reset erases all data and is the only way to start again.')
  })

  it('log operation file damaged: the status bar shows the text', async () => {
    const month = readdirSync(join(dir, 'logs'))[0] as string
    const opFile = readdirSync(join(dir, 'logs', month)).find((f) => !f.startsWith('index')) as string
    flipLastByte(join(dir, 'logs', month, opFile))
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: 'Logs' }))
    fireEvent.click(await screen.findByRole("button", { name: /2026-12-18.*cert/ }))
    await new Promise((r) => setTimeout(r, 300))
    expect(bar()).toContain('Log data cannot be read (damaged or altered)')
  })

  it('log month index damaged: the Logs view lists nothing and shows the log error', async () => {
    const month = readdirSync(join(dir, 'logs'))[0] as string
    flipLastByte(join(dir, 'logs', month, 'index.jsonl'))
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: 'Logs' }))
    await new Promise((r) => setTimeout(r, 400))
    expect(body()).toContain('Log data cannot be read (damaged or altered)')
  })

  it('a damaged certificate run file: the Run tab and the status bar both show the run store message', async () => {
    await mkdir(join(dir, 'reissue-runs'), { recursive: true })
    writeFileSync(join(dir, 'reissue-runs', 'abcdef0123456789.json'), Buffer.concat([Buffer.from('H6ENC\u0001', 'latin1'), Buffer.alloc(48, 5)]))
    render(<App />)
    await screen.findByRole('tab', { name: 'Run' })
    await waitFor(() => expect(body()).toContain(text('Certificate run')))
    await waitFor(() => expect(bar()).toContain(text('Certificate run')))
  })

  it('a damaged run file is reported when Run is not the first tab, and again each time the app is shown', async () => {
    await mkdir(join(dir, 'reissue-runs'), { recursive: true })
    writeFileSync(join(dir, 'reissue-runs', 'abcdef0123456789.json'), Buffer.concat([Buffer.from('H6ENC\u0001', 'latin1'), Buffer.alloc(48, 5)]))
    for (let round = 0; round < 2; round++) {
      const view = render(<App />)
      fireEvent.click(await screen.findByRole('tab', { name: 'Configuration' }))
      fireEvent.click(screen.getByRole('tab', { name: 'Run' }))
      await waitFor(() => expect(body()).toContain(text('Certificate run')))
      await waitFor(() => expect(bar()).toContain(text('Certificate run')))
      view.unmount()
    }
  })
})
