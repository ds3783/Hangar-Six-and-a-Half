// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { HostsPanel } from '../../src/shared/ui/HostsPanel'
import type { HostView } from '../../src/shared/api-types'
import { fail, installHangar } from '../helpers/fake-hangar'

afterEach(cleanup)

const host = (over: Partial<HostView> = {}): HostView => ({
  id: 'h1', name: 'web-1', address: '192.0.2.10', port: 22, user: 'ops', auth: { type: 'password' },
  hostKeyFingerprint: '', tags: [], secretIsSet: false, ...over
})

function setup(initial: HostView[], extra: Record<string, (p: unknown) => unknown> = {}) {
  let hosts = initial
  const statuses: unknown[] = []
  const h = installHangar([], {
    'core:hosts:list': () => hosts,
    'core:hosts:create': (p) => {
      const created = host({ id: 'new', ...(p as object) } as Partial<HostView>)
      hosts = [...hosts, created]
      return created
    },
    'core:hosts:update': (p) => {
      const { id, ...rest } = p as { id: string }
      hosts = hosts.map((x) => (x.id === id ? { ...x, ...rest } : x))
      return hosts.find((x) => x.id === id)
    },
    'core:hosts:remove': (p) => {
      hosts = hosts.filter((x) => x.id !== (p as { id: string }).id)
    },
    ...extra
  })
  render(<HostsPanel onStatus={(s) => statuses.push(s)} />)
  return { h, statuses, get hosts() { return hosts } }
}

const type = (label: string | RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })

describe('hosts tab', () => {
  it('shows an empty state and then the list after creating a host (list is re-read)', async () => {
    const s = setup([], { 'core:hosts:probeHostKey': () => ({ fingerprint: 'SHA256:abc' }) })
    expect(await screen.findByText('No hosts yet.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Add host' }))
    type('Name', 'web-2'); type('Address', '192.0.2.11'); type('User', 'ops')
    type('Key file path', '/home/example/.ssh/id')
    fireEvent.click(screen.getByRole('button', { name: 'Save host' }))
    expect(await screen.findByText('web-2')).toBeTruthy()
    expect(s.h.count('core:hosts:list')).toBe(2)
    expect(screen.getByText('not verified')).toBeTruthy()
  })

  it('shows server validation errors next to the field and keeps the form open', async () => {
    setup([], {
      'core:hosts:create': () => fail('VALIDATION', 'invalid', { port: 'Port must be 1-65535', name: 'Name is required' })
    })
    await screen.findByText('No hosts yet.')
    fireEvent.click(screen.getByRole('button', { name: 'Add host' }))
    type('Port', '')
    fireEvent.click(screen.getByRole('button', { name: 'Save host' }))
    const portLabel = (await screen.findByText('Port must be 1-65535')).closest('label') as HTMLElement
    expect(within(portLabel).getByRole('textbox')).toBeTruthy()
    expect((screen.getByText('Name is required').closest('label') as HTMLElement).textContent).toContain('Name')
    expect(screen.getByRole('form', { name: 'Add host' })).toBeTruthy()
  })

  it('sends an empty port as the empty string, not 0 or NaN', async () => {
    const s = setup([], { 'core:hosts:create': () => fail('VALIDATION', 'invalid', { port: 'x' }) })
    await screen.findByText('No hosts yet.')
    fireEvent.click(screen.getByRole('button', { name: 'Add host' }))
    type('Port', '')
    fireEvent.click(screen.getByRole('button', { name: 'Save host' }))
    await screen.findByText('x')
    expect((s.h.calls.find((c) => c.channel === 'core:hosts:create')?.payload as { port: unknown }).port).toBe('')
  })

  it('probe then confirm: the fingerprint is stored only after the user confirms', async () => {
    const fp = 'SHA256:AbCdEf'
    let stored = ''
    const s = setup([host()], {
      'core:hosts:probeHostKey': () => ({ fingerprint: fp }),
      'core:hosts:confirmHostKey': (p) => { stored = (p as { fingerprint: string }).fingerprint }
    })
    await screen.findByText('web-1')
    fireEvent.click(screen.getByRole('button', { name: 'Verify web-1' }))
    expect((await screen.findByTestId('fingerprint')).textContent).toBe(fp)
    expect(s.h.count('core:hosts:confirmHostKey')).toBe(0)
    expect(stored).toBe('')
    fireEvent.click(screen.getByRole('button', { name: 'Confirm fingerprint' }))
    await waitFor(() => expect(stored).toBe(fp))
    expect(s.h.calls.find((c) => c.channel === 'core:hosts:confirmHostKey')?.payload).toEqual({ id: 'h1', fingerprint: fp })
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Host key' })).toBeNull())
    expect(s.statuses).toHaveLength(1)
  })

  it('reject stores nothing and the host stays not verified', async () => {
    const s = setup([host()], { 'core:hosts:probeHostKey': () => ({ fingerprint: 'SHA256:x' }) })
    await screen.findByText('web-1')
    fireEvent.click(screen.getByRole('button', { name: 'Verify web-1' }))
    await screen.findByTestId('fingerprint')
    fireEvent.click(screen.getByRole('button', { name: 'Reject' }))
    expect(screen.queryByRole('dialog', { name: 'Host key' })).toBeNull()
    expect(s.h.count('core:hosts:confirmHostKey')).toBe(0)
    expect(screen.getByText('not verified')).toBeTruthy()
  })

  it('a failed probe shows the error, stores nothing and leaves the host not verified', async () => {
    const s = setup([host()], { 'core:hosts:probeHostKey': () => fail('CONNECT', 'connection refused') })
    await screen.findByText('web-1')
    fireEvent.click(screen.getByRole('button', { name: 'Verify web-1' }))
    expect((await screen.findByText(/Could not read the host key: connection refused/)).textContent).toContain('refused')
    expect(screen.getByText('The host stays "not verified".')).toBeTruthy()
    expect(s.h.count('core:hosts:confirmHostKey')).toBe(0)
  })

  it('editing refreshes the list and a changed host asks for a new probe', async () => {
    const s = setup([host({ hostKeyFingerprint: 'SHA256:old' })], {
      'core:hosts:update': (p) => host({ ...(p as object), hostKeyFingerprint: '' } as Partial<HostView>),
      'core:hosts:probeHostKey': () => ({ fingerprint: 'SHA256:new' })
    })
    await screen.findByText('verified')
    fireEvent.click(screen.getByRole('button', { name: 'Edit web-1' }))
    type('Address', '192.0.2.99')
    fireEvent.click(screen.getByRole('button', { name: 'Save host' }))
    expect((await screen.findByTestId('fingerprint')).textContent).toBe('SHA256:new')
    expect(s.h.count('core:hosts:list')).toBe(2)
    expect(s.h.calls.find((c) => c.channel === 'core:hosts:update')?.payload).toMatchObject({ id: 'h1', address: '192.0.2.99' })
  })

  it('removal needs confirmation, mentions secrets, and refreshes the list', async () => {
    const s = setup([host()])
    await screen.findByText('web-1')
    fireEvent.click(screen.getByRole('button', { name: 'Remove web-1' }))
    const dialog = screen.getByRole('dialog', { name: 'Confirm removal' })
    expect(dialog.textContent).toContain('stored secrets are removed too')
    expect(s.h.count('core:hosts:remove')).toBe(0)
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(s.h.count('core:hosts:remove')).toBe(0)
    fireEvent.click(screen.getByRole('button', { name: 'Remove web-1' }))
    fireEvent.click(screen.getByRole('button', { name: 'Confirm remove' }))
    expect(await screen.findByText('No hosts yet.')).toBeTruthy()
    expect(s.h.count('core:hosts:remove')).toBe(1)
  })

  it('a refused removal (a guard) shows the reason and keeps the host', async () => {
    setup([host()], { 'core:hosts:remove': () => fail('IN_USE', 'Host is used by certificate "x"') })
    await screen.findByText('web-1')
    fireEvent.click(screen.getByRole('button', { name: 'Remove web-1' }))
    fireEvent.click(screen.getByRole('button', { name: 'Confirm remove' }))
    expect(await screen.findByText('Host is used by certificate "x"')).toBeTruthy()
    expect(screen.getByText('web-1')).toBeTruthy()
  })

  it('a typed secret is cleared once the form closes and is never shown in the list or edit form', async () => {
    const s = setup([], { 'core:hosts:probeHostKey': () => ({ fingerprint: 'SHA256:z' }) })
    await screen.findByText('No hosts yet.')
    fireEvent.click(screen.getByRole('button', { name: 'Add host' }))
    type('Name', 'n'); type('Address', '192.0.2.5'); type('User', 'u')
    type(/Password \(optional\)|Key passphrase/, 'sup3r-secret-value')
    fireEvent.click(screen.getByRole('button', { name: 'Save host' }))
    await screen.findByTestId('fingerprint')
    expect(s.h.calls.find((c) => c.channel === 'core:hosts:create')?.payload).toMatchObject({ secret: 'sup3r-secret-value' })
    expect(document.body.innerHTML).not.toContain('sup3r-secret-value')
    fireEvent.click(screen.getByRole('button', { name: 'Reject' }))
    fireEvent.click(screen.getByRole('button', { name: 'Edit n' }))
    expect((screen.getByLabelText(/Password \(optional\)|Key passphrase/) as HTMLInputElement).value).toBe('')
  })

  it('shows whether a per-host secret is set without showing it', async () => {
    setup([host({ secretIsSet: true })])
    expect(await screen.findByText('password (set)')).toBeTruthy()
  })

  it('an unreadable hosts file is reported instead of an empty list', async () => {
    setup([], { 'core:hosts:list': () => fail('CORRUPT', 'hosts.json is unreadable') })
    expect(await screen.findByText(/Cannot read the hosts: hosts.json is unreadable/)).toBeTruthy()
    expect(screen.queryByText('No hosts yet.')).toBeNull()
  })
})

describe('host key re-verification (U2)', () => {
  const OLD = 'SHA256:' + 'O'.repeat(43)
  const NEW = 'SHA256:' + 'N'.repeat(43)

  it('shows both fingerprints, a changed-key warning and "Replace stored fingerprint" when the key differs', async () => {
    setup([host({ hostKeyFingerprint: OLD })], { 'core:hosts:probeHostKey': () => ({ fingerprint: NEW }) })
    await screen.findByText('web-1')
    fireEvent.click(screen.getByRole('button', { name: 'Verify web-1' }))
    expect((await screen.findByTestId('stored-fingerprint')).textContent).toBe(OLD)
    expect(screen.getByTestId('fingerprint').textContent).toBe(NEW)
    expect(screen.getByText(/server key has changed/)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Replace stored fingerprint' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Confirm fingerprint' })).toBeNull()
  })

  it('says "matches stored fingerprint" and shows no warning when the key is unchanged', async () => {
    setup([host({ hostKeyFingerprint: OLD })], { 'core:hosts:probeHostKey': () => ({ fingerprint: OLD }) })
    await screen.findByText('web-1')
    fireEvent.click(screen.getByRole('button', { name: 'Verify web-1' }))
    await screen.findByTestId('fingerprint')
    expect(screen.getByText(/matches stored fingerprint/)).toBeTruthy()
    expect(screen.queryByText(/server key has changed/)).toBeNull()
    expect(screen.queryByTestId('stored-fingerprint')).toBeNull()
  })

  it('an unverified host shows neither the warning nor the match note', async () => {
    setup([host()], { 'core:hosts:probeHostKey': () => ({ fingerprint: NEW }) })
    await screen.findByText('web-1')
    fireEvent.click(screen.getByRole('button', { name: 'Verify web-1' }))
    await screen.findByTestId('fingerprint')
    expect(screen.queryByText(/server key has changed/)).toBeNull()
    expect(screen.queryByText(/matches stored fingerprint/)).toBeNull()
    expect(screen.getByRole('button', { name: 'Confirm fingerprint' })).toBeTruthy()
  })

  it('replacing sends the new fingerprint to confirm', async () => {
    const s = setup([host({ hostKeyFingerprint: OLD })], {
      'core:hosts:probeHostKey': () => ({ fingerprint: NEW }),
      'core:hosts:confirmHostKey': () => ({})
    })
    await screen.findByText('web-1')
    fireEvent.click(screen.getByRole('button', { name: 'Verify web-1' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Replace stored fingerprint' }))
    await waitFor(() => expect(s.h.calls.find((c) => c.channel === 'core:hosts:confirmHostKey')?.payload).toEqual({ id: 'h1', fingerprint: NEW }))
  })
})

describe('failed save reloads the list', () => {
  it('after a failed update the list is read again', async () => {
    const s = setup([host()], { 'core:hosts:update': () => fail('VALIDATION', 'invalid', { name: 'bad name' }) })
    await screen.findByText('web-1')
    const before = s.h.count('core:hosts:list')
    fireEvent.click(screen.getByRole('button', { name: 'Edit web-1' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save host' }))
    await screen.findByText('bad name')
    await waitFor(() => expect(s.h.count('core:hosts:list')).toBe(before + 1))
  })
})

describe('save errors without a field', () => {
  it('any code other than VALIDATION is shown as a message in the open form (UA4-U-064)', async () => {
    setup([], { 'core:hosts:create': () => fail('INTERNAL', 'Could not write the file.') })
    await screen.findByText('No hosts yet.')
    fireEvent.click(screen.getByRole('button', { name: 'Add host' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save host' }))
    const form = screen.getByRole('form', { name: 'Add host' })
    await waitFor(() => expect(form.textContent).toContain('Could not write the file.'))
    expect(form.querySelectorAll('label [role="alert"]')).toHaveLength(0)
  })
})
