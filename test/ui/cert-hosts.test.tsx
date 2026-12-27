// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { App } from '../../src/renderer/App'
import type { HostView } from '../../src/shared/api-types'
import type { HostTarget } from '../../src/tools/cert/ui/types'
import CertPage from '../../src/tools/cert/ui/Page'
import { validConfig } from '../helpers/cert-kit'
import { fail, installHangar } from '../helpers/fake-hangar'
import { fullHost } from '../helpers/hosts'

afterEach(cleanup)

type Config = ReturnType<typeof validConfig>
type Handlers = Record<string, (p: unknown) => unknown>

/** A host store and a stored certificate configuration behind the fake bridge. A relative certificate path warns. */
function world(opts: { hosts?: HostView[]; config?: Config; extra?: Handlers } = {}) {
  let hosts = opts.hosts ?? [fullHost('h1', 'web-1')]
  let config = opts.config ?? validConfig()
  const confirmed = new Set<string>()
  const textOf = (id: string) => `certificate: ${config.targets[id]?.certPath}${hosts.find((h) => h.id === id)?.useSudo ? ' (root)' : ''}`
  const view = () => ({
    config,
    targets: Object.fromEntries(Object.keys(config.targets).map((id) => [id, { text: textOf(id), digest: textOf(id), confirmed: confirmed.has(textOf(id)) }])),
    warnings: Object.fromEntries(
      Object.entries(config.targets)
        .filter(([, t]) => !t.certPath.startsWith('/'))
        .map(([id]) => [`targets.${id}.certPath`, 'The path must be absolute'])
    ),
    credentials: { namecheap: { main: { isSet: false } }, cloudflare: { main: { isSet: false } } }
  })
  const h = installHangar([{ id: 'cert', title: 'Certificates', status: 'ok' }], {
    'core:auth:status': () => ({ state: 'UNLOCKED', idleTimeoutMinutes: 10, secretsExist: false }),
    'tool:cert:getRun': () => null,
    'tool:cert:getConfig': view,
    'tool:cert:setConfig': (p) => {
      config = { ...(p as { config: Config }).config, targets: config.targets }
      return view()
    },
    'tool:cert:setHostTarget': (p) => {
      const { hostId, target } = p as { hostId: string; target: HostTarget | null }
      const targets = { ...config.targets }
      if (target) targets[hostId] = target as never
      else delete targets[hostId]
      config = { ...config, targets }
      return view()
    },
    'tool:cert:confirmHostCommands': (p) => {
      confirmed.add((p as { digest: string }).digest)
      return view()
    },
    'core:hosts:list': () => hosts,
    'core:hosts:create': (p) => {
      const { secret, ...rest } = p as { name: string; secret?: string }
      const created = fullHost(`h${hosts.length + 1}`, rest.name, { ...(rest as object), hostKeyFingerprint: '', secretIsSet: !!secret })
      hosts = [...hosts, created]
      return created
    },
    'core:hosts:update': (p) => {
      const { id, secret, ...rest } = p as { id: string; secret?: string }
      hosts = hosts.map((x) => (x.id === id ? { ...x, ...rest, secretIsSet: secret === undefined ? x.secretIsSet : secret !== '' } : x))
      return hosts.find((x) => x.id === id)
    },
    'core:hosts:remove': (p) => {
      hosts = hosts.filter((x) => x.id !== (p as { id: string }).id)
      const targets = { ...config.targets }
      delete targets[(p as { id: string }).id]
      config = { ...config, targets }
    },
    'core:hosts:probeHostKey': () => ({ fingerprint: 'SHA256:probe' }),
    'core:hosts:confirmHostKey': () => undefined,
    ...opts.extra
  })
  const payloads = (channel: string) => h.calls.filter((c) => c.channel === channel).map((c) => c.payload as Record<string, unknown>)
  return { ...h, payloads }
}

const type = (label: string | RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
const tab = (name: string) => screen.getByRole('tab', { name })
const row = (name: string) => screen.getByRole('button', { name: `Edit ${name}` }).closest('tr') as HTMLElement
const pathField = () => screen.getByLabelText('Certificate path (receives the full chain)') as HTMLInputElement
const form = (name: 'Add host' | 'Edit host') => screen.queryByRole('form', { name })

async function openTargets() {
  fireEvent.click(await screen.findByRole('tab', { name: 'Deployment targets' }))
  await screen.findByRole('button', { name: 'Add host' })
}

function fillNewHost(name: string) {
  click('Add host')
  type('Name', name)
  type('Address', '192.0.2.20')
  type('User', 'ops')
  type('Key file path', '/home/example/.ssh/id')
}

function deployTo(path: string) {
  fireEvent.click(screen.getByLabelText('Deploy to this host'))
  type('Certificate path (receives the full chain)', path)
  click('Add nginx')
}

describe('host list on the Deployment targets tab', () => {
  it('shows only the list and "Add host", with one deployment state per row', async () => {
    const config = validConfig()
    const target = config.targets.h1!
    config.targets = { h2: { ...target, certPath: 'relative' }, h3: target }
    world({ hosts: [fullHost('h1', 'plain'), fullHost('h2', 'broken'), fullHost('h3', 'fresh')], config })
    render(<CertPage />)
    await openTargets()
    expect(within(row('plain')).getByText('Not deployed')).toBeTruthy()
    expect(within(row('broken')).getByText('Needs correction')).toBeTruthy()
    expect(within(row('fresh')).getByText('Needs confirmation')).toBeTruthy()
    click('Review commands of fresh')
    click('Confirm these commands')
    await waitFor(() => expect(within(row('fresh')).getByText('Commands confirmed')).toBeTruthy())
    expect(screen.queryByRole('dialog')).toBeNull()
    click('View commands of fresh')
    expect(screen.getByText('Confirmed.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Confirm these commands' })).toBeNull()
    click('Close')
    expect(screen.queryByLabelText('Certificate path (receives the full chain)')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Save configuration' })).toBeNull()
  })

  it.each([
    ['the host list', 'core:hosts:list'],
    ['the deployment settings', 'tool:cert:getConfig']
  ])('says so when %s cannot be read, and offers no "Add host"', async (_what, channel) => {
    world({ extra: { [channel]: () => fail('UNREADABLE_FILE', 'the file is damaged') } })
    render(<CertPage />)
    fireEvent.click(await screen.findByRole('tab', { name: 'Deployment targets' }))
    expect(await screen.findByText('Cannot read the hosts: the file is damaged')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Add host' })).toBeNull()
  })

  it('shows "Loading…" and then "No hosts yet."', async () => {
    world({ hosts: [] })
    render(<CertPage />)
    fireEvent.click(await screen.findByRole('tab', { name: 'Deployment targets' }))
    expect(screen.getByText('Loading…')).toBeTruthy()
    expect(await screen.findByText('No hosts yet.')).toBeTruthy()
  })
})

describe('add and edit on the sub-page', () => {
  it('one save stores both groups; the "Host key" dialog comes first and the confirmation popup follows', async () => {
    const w = world({ hosts: [] })
    render(<CertPage />)
    await openTargets()
    fillNewHost('db-1')
    expect(screen.queryByRole('table')).toBeNull()
    fireEvent.click(screen.getByLabelText('Use sudo'))
    deployTo('/etc/ssl/db.pem')
    click('Save host')
    await screen.findByRole('dialog', { name: 'Host key' })
    expect(screen.queryByRole('dialog', { name: 'Confirm commands' })).toBeNull()
    click('Reject')
    const popup = await screen.findByRole('dialog', { name: 'Confirm commands' })
    expect(within(popup).getByText('These commands run as root (sudo).')).toBeTruthy()
    expect(within(popup).getByText('certificate: /etc/ssl/db.pem (root)')).toBeTruthy()
    fireEvent.keyDown(popup, { key: 'Escape' })
    expect(within(row('db-1')).getByText('Needs confirmation')).toBeTruthy()
    expect(w.count('tool:cert:confirmHostCommands')).toBe(0)
    expect(w.payloads('tool:cert:setHostTarget')).toEqual([{ hostId: 'h1', target: expect.objectContaining({ certPath: '/etc/ssl/db.pem' }) }])
    expect(w.count('tool:cert:setConfig')).toBe(0)
  })

  it('a value to correct keeps the sub-page open with the warnings; saving again updates the same host', async () => {
    const w = world({ hosts: [] })
    render(<CertPage />)
    await openTargets()
    fillNewHost('db-1')
    deployTo('relative.pem')
    click('Save host')
    fireEvent.click(await screen.findByRole('button', { name: 'Reject' }))
    expect(form('Edit host')).toBeTruthy()
    expect(screen.getByRole('status').textContent).toContain('Certificate path (host db-1): The path must be absolute')
    expect(screen.getByText('The path must be absolute')).toBeTruthy()
    expect(screen.queryByRole('dialog')).toBeNull()
    type('Certificate path (receives the full chain)', '/etc/ssl/db.pem')
    click('Save host')
    fireEvent.click(await screen.findByRole('button', { name: 'Reject' }))
    expect(await screen.findByRole('dialog', { name: 'Confirm commands' })).toBeTruthy()
    expect(w.count('core:hosts:create')).toBe(1)
    expect(w.payloads('core:hosts:update')).toEqual([expect.objectContaining({ id: 'h1' })])
    expect(form('Edit host')).toBeNull()
  })

  it('a save that changes nothing that runs opens no popup', async () => {
    world()
    render(<CertPage />)
    await openTargets()
    click('Review commands of web-1')
    click('Confirm these commands')
    await screen.findByRole('button', { name: 'View commands of web-1' })
    click('Edit web-1')
    type('Tags (comma separated)', 'web')
    click('Save host')
    await screen.findByRole('table')
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('"Cancel" stores nothing', async () => {
    const w = world()
    render(<CertPage />)
    await openTargets()
    click('Edit web-1')
    type('Name', 'other')
    click('Cancel')
    expect(row('web-1')).toBeTruthy()
    expect(w.count('core:hosts:update')).toBe(0)
    expect(w.count('tool:cert:setHostTarget')).toBe(0)
  })

  it('a failing deployment save keeps the page and the values; the next save creates no second host', async () => {
    let failures = 1
    const w = world({
      hosts: [],
      extra: {
        'tool:cert:setHostTarget': () => {
          if (failures-- > 0) fail('INTERNAL', 'disk full')
          return { config: { ...validConfig(), targets: {} }, targets: {}, warnings: {}, credentials: { namecheap: {}, cloudflare: {} } }
        }
      }
    })
    render(<CertPage />)
    await openTargets()
    fillNewHost('db-1')
    click('Save host')
    expect(await screen.findByText('The connection settings were stored. The deployment settings were not stored: disk full')).toBeTruthy()
    expect(form('Edit host')).toBeTruthy()
    click('Save host')
    await screen.findByRole('button', { name: 'Reject' })
    expect(w.count('core:hosts:create')).toBe(1)
    expect(w.payloads('core:hosts:update')).toEqual([expect.objectContaining({ id: 'h1' })])
  })

  it.each([
    ['the host was not created', { secret: 'disk full' }, 'The host was not created: disk full', 'Add host'],
    ['the host could not be removed again', { secret: 'disk full', hostId: 'h9' }, 'The connection settings were stored. The secret and the deployment settings were not stored: disk full', 'Edit host'],
    ['a later step failed', { hostId: 'h9' }, 'The connection settings were stored. The deployment settings were not stored: disk full', 'Edit host']
  ] as const)('a failed create says which part was not stored: %s', async (_what, fields, text, title) => {
    const w = world({ hosts: [], extra: { 'core:hosts:create': () => fail('INTERNAL', 'disk full', { ...fields }) } })
    render(<CertPage />)
    await openTargets()
    fillNewHost('db-1')
    click('Save host')
    expect(await screen.findByText(text)).toBeTruthy()
    expect(form(title)).toBeTruthy()
    expect((screen.getByLabelText('Name') as HTMLInputElement).value).toBe('db-1')
    expect(w.count('tool:cert:setHostTarget')).toBe(0)
  })

  it.each([
    ['create', 'Add host'],
    ['update', 'Edit host']
  ] as const)('a failed connection save says first that nothing was stored, then why: %s', async (action, title) => {
    const reason = 'EPERM: operation not permitted, rename hosts.json'
    const w = world({ hosts: action === 'create' ? [] : undefined, extra: { [`core:hosts:${action}`]: () => fail('INTERNAL', reason) } })
    render(<CertPage />)
    await openTargets()
    if (action === 'create') fillNewHost('db-1')
    else click('Edit web-1')
    click('Save host')
    expect(await screen.findByText(`Nothing was stored for this host, neither the connection settings nor the deployment settings: ${reason}`)).toBeTruthy()
    expect(form(title)).toBeTruthy()
    expect(w.count('tool:cert:setHostTarget')).toBe(0)
  })

  it('an update that answers NOT_FOUND drops the id, so that the next save adds the host', async () => {
    const w = world({ extra: { 'core:hosts:update': () => fail('NOT_FOUND', 'No such host') } })
    render(<CertPage />)
    await openTargets()
    click('Edit web-1')
    click('Save host')
    expect(await screen.findByText('Nothing was stored for this host, neither the connection settings nor the deployment settings: No such host')).toBeTruthy()
    expect(form('Add host')).toBeTruthy()
    click('Save host')
    await waitFor(() => expect(w.count('core:hosts:create')).toBe(1))
  })
})

describe('the stored host secret', () => {
  const stored = () => world({ hosts: [fullHost('h1', 'web-1', { secretIsSet: true })] })
  const secret = () => screen.getByLabelText('Password (optional)') as HTMLInputElement

  it('shows the mask; untouched keeps it, emptied removes it, typed replaces it', async () => {
    const typed = ['typed', 'host', 'value'].join('-')
    for (const [edit, sent] of [
      [undefined, undefined],
      ['', ''],
      [typed, typed]
    ] as const) {
      const w = stored()
      render(<CertPage />)
      await openTargets()
      click('Edit web-1')
      expect(secret().value).toBe('******')
      if (edit !== undefined) {
        fireEvent.focus(secret())
        if (edit === '') type('Password (optional)', 'x')
        type('Password (optional)', edit)
      }
      click('Save host')
      await screen.findByRole('table')
      expect(w.payloads('core:hosts:update')[0]!.secret).toBe(sent)
      expect(document.body.innerHTML).not.toContain(typed)
      cleanup()
    }
  })

  it('shows the mask again when the authentication type is switched back', async () => {
    stored()
    render(<CertPage />)
    await openTargets()
    click('Edit web-1')
    type('Authentication', 'key')
    expect((screen.getByLabelText('Key passphrase (optional)') as HTMLInputElement).value).toBe('')
    type('Authentication', 'password')
    expect(secret().value).toBe('******')
  })
})

describe('removal and the other tabs', () => {
  it('removing a deployed host needs no configuration save', async () => {
    const w = world()
    render(<CertPage />)
    await openTargets()
    click('Remove web-1')
    click('Confirm remove')
    expect(await screen.findByText('No hosts yet.')).toBeTruthy()
    expect(w.count('tool:cert:setConfig')).toBe(0)
  })

  it('unsaved configuration values survive a host save, and their warnings are read again', async () => {
    const w = world()
    render(<CertPage />)
    fireEvent.click(await screen.findByRole('tab', { name: 'Configuration' }))
    fireEvent.change(await screen.findByLabelText('Cloudflare zone id'), { target: { value: 'typed-zone' } })
    await openTargets()
    click('Edit web-1')
    type('Name', 'web-one')
    click('Save host')
    await screen.findByRole('button', { name: 'Edit web-one' })
    expect(w.count('tool:cert:setConfig')).toBe(0)
    const before = w.count('tool:cert:getConfig')
    fireEvent.click(tab('Configuration'))
    expect((screen.getByLabelText('Cloudflare zone id') as HTMLInputElement).value).toBe('typed-zone')
    await waitFor(() => expect(w.count('tool:cert:getConfig')).toBe(before + 1))
    expect((screen.getByLabelText('Cloudflare zone id') as HTMLInputElement).value).toBe('typed-zone')
  })

  it('an open sub-page is gone after switching tabs and back, with what was typed', async () => {
    world()
    render(<CertPage />)
    await openTargets()
    fillNewHost('half-typed')
    fireEvent.click(tab('Configuration'))
    await screen.findByRole('heading', { name: 'Certificate' })
    fireEvent.click(tab('Deployment targets'))
    await screen.findByRole('button', { name: 'Add host' })
    expect(form('Add host')).toBeNull()
    expect(document.body.innerHTML).not.toContain('half-typed')
  })

  it('a typed host password goes only to the host create call (UA4-U-050)', async () => {
    const secret = ['typed', 'host', 'password'].join('-')
    const w = world({ hosts: [] })
    render(<CertPage />)
    await openTargets()
    fillNewHost('cache-1')
    type('Authentication', 'password')
    type('Password (optional)', secret)
    click('Save host')
    fireEvent.click(await screen.findByRole('button', { name: 'Reject' }))
    const carrying = w.calls.filter((c) => JSON.stringify(c.payload ?? null).includes(secret)).map((c) => c.channel)
    expect(carrying).toEqual(['core:hosts:create'])
    expect(document.body.innerHTML).not.toContain(secret)
  })

  it('button names on the list are unique (UA4-U-005)', async () => {
    const config = validConfig()
    config.targets.h2 = config.targets.h1!
    world({ hosts: [fullHost('h1', 'web-1'), fullHost('h2', 'db-1')], config })
    render(<CertPage />)
    await openTargets()
    const names = screen.getAllByRole('button').map((b) => b.getAttribute('aria-label') ?? (b.textContent ?? '').trim())
    expect(names).toContain('Review commands of db-1')
    expect(names.filter((n, i) => names.indexOf(n) !== i)).toEqual([])
  })

  it('a confirmed host key reaches the status bar of the shell', async () => {
    world({ hosts: [fullHost('h1', 'web-1', { hostKeyFingerprint: '' })] })
    render(<App />)
    fireEvent.click(await screen.findByRole('tab', { name: 'Deployment targets' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Verify web-1' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Confirm fingerprint' }))
    expect(await screen.findByText('Host key of "web-1" confirmed')).toBeTruthy()
  })

  it('Settings has no host management and no Hosts tab', async () => {
    world()
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: 'Settings' }))
    const tabs = within(await screen.findByRole('tablist')).getAllByRole('tab')
    expect(tabs.map((t) => t.textContent)).toEqual(['Security'])
    expect(tabs[0]!.getAttribute('aria-selected')).toBe('true')
    expect(screen.queryByRole('heading', { name: 'Hosts' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Add host' })).toBeNull()
  })

  it('with no tool loaded Settings opens on Security and there is no host entry', async () => {
    installHangar([], { 'core:auth:status': () => ({ state: 'UNLOCKED', idleTimeoutMinutes: 10, secretsExist: false }) })
    render(<App />)
    const tabs = within(await screen.findByRole('tablist')).getAllByRole('tab')
    expect(tabs.map((t) => t.textContent)).toEqual(['Security'])
    expect(tabs[0]!.getAttribute('aria-selected')).toBe('true')
    expect(screen.queryByRole('button', { name: 'Add host' })).toBeNull()
  })

  it('"Add v2ray" fills the default commands, all editable, with an empty pre-check', async () => {
    world()
    render(<CertPage />)
    await openTargets()
    click('Edit web-1')
    click('Add v2ray')
    const group = screen.getByRole('group', { name: 'Service: v2ray' })
    const value = (label: string) => (within(group).getByLabelText(label) as HTMLInputElement).value
    expect(value('Pre-check command (optional)')).toBe('')
    expect(value('Reload or restart command')).toBe('systemctl restart v2ray')
    expect(value('Status command')).toBe('systemctl is-active v2ray')
    expect(pathField().value).toBe(validConfig().targets.h1!.certPath)
  })
})
