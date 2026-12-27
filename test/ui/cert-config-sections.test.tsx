// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { validateConfig, type CertConfig } from '../../src/tools/cert/config'
import { NamecheapClient } from '../../src/tools/cert/namecheap'
import CertPage from '../../src/tools/cert/ui/Page'
import { validConfig } from '../helpers/cert-kit'
import { installHangar } from '../helpers/fake-hangar'
import { fullHost } from '../helpers/hosts'
import { startMock } from '../helpers/http-mock'

afterEach(cleanup)

// not an address: built from parts so that no out-of-range address literal sits in the file
const BAD_IP = ['999', '1', '1', '1'].join('.')

type Status = { isSet: boolean }
type Credentials = { namecheap: Record<string, Status>; cloudflare: Record<string, Status> }
const CREDENTIALS: Credentials = { namecheap: { main: { isSet: true } }, cloudflare: { main: { isSet: false } } }

function withUsers(apiUser: string, userName: string, over: Partial<CertConfig> = {}): CertConfig {
  const c = validConfig(over)
  return { ...c, namecheapAccounts: c.namecheapAccounts.map((a) => ({ ...a, apiUser, userName })) }
}

/** A fake main process: the stored configuration, the real validation, and every saved configuration recorded. */
function setup(initial: CertConfig, credentials: Credentials = CREDENTIALS) {
  const state = { stored: initial, sent: [] as CertConfig[], reloadWith: undefined as CertConfig | undefined, staleOnce: false, warned: false }
  const view = () => ({ config: state.stored, targets: {}, credentials, warnings: state.warned ? validateConfig(state.stored) : {} })
  const h = installHangar([], {
    'tool:cert:getRun': () => null,
    'tool:cert:getConfig': () => {
      if (state.reloadWith) state.stored = state.reloadWith
      return view()
    },
    'tool:cert:setConfig': (p) => {
      const config = (p as { config: CertConfig }).config
      state.sent.push(config)
      if (state.staleOnce) {
        state.staleOnce = false
        throw Object.assign(new Error('The certificate id changed'), { code: 'STALE_CONFIG' })
      }
      // the tool stores every value as entered and answers the warnings of the run-start rules
      state.stored = config
      state.warned = true
      return view()
    },
    'core:hosts:list': () => [fullHost('h1', 'edge-1')]
  })
  return { state, h }
}

async function open() {
  render(<CertPage />)
  fireEvent.click(await screen.findByRole('tab', { name: 'Configuration' }))
  await screen.findByRole('heading', { name: 'Namecheap' })
}

const username = () => screen.getByLabelText('Namecheap username') as HTMLInputElement
const command = () => screen.queryByLabelText('Command user name') as HTMLInputElement | null
const box = () => screen.getByLabelText('Use a different user name for commands') as HTMLInputElement
const save = async () => fireEvent.click(screen.getByRole('button', { name: 'Save configuration' }))
const type = (el: HTMLElement, value: string) => fireEvent.change(el, { target: { value } })
const lastSent = (s: ReturnType<typeof setup>) => s.state.sent[s.state.sent.length - 1] as CertConfig
const ncOf = (c: CertConfig) => c.namecheapAccounts.find((a) => a.id === c.namecheapAccountId)!

describe('provider sections', () => {
  it('shows the headings Certificate, Namecheap, Cloudflare in that order; the old heading and old labels are gone', async () => {
    setup(validConfig())
    await open()
    const names = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
    expect(names).toEqual(['Certificate', 'Namecheap', 'Cloudflare'])
    expect(screen.queryByRole('heading', { name: 'Namecheap and Cloudflare' })).toBeNull()
    expect(screen.queryByLabelText('Namecheap API user')).toBeNull()
    expect(screen.queryByLabelText('Namecheap user name')).toBeNull()
  })

  it('places every field in its own section, in the specified order', async () => {
    setup(validConfig())
    await open()
    const at = (el: HTMLElement) => el
    const heading = (n: string) => screen.getByRole('heading', { name: n })
    const before = (a: HTMLElement, b: HTMLElement) => expect(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    const [cert, nc, cf] = [heading('Certificate'), heading('Namecheap'), heading('Cloudflare')]
    const order: HTMLElement[] = [
      cert,
      screen.getByLabelText('Wildcard name (for example *.example.com)'),
      screen.getByLabelText('Current Namecheap certificate id'),
      nc,
      username(),
      box(),
      screen.getByLabelText('Allowlisted public IPv4 of this computer'),
      screen.getByLabelText('Namecheap API URL'),
      screen.getByLabelText('Namecheap API key'),
      cf,
      screen.getByLabelText('Cloudflare zone name'),
      screen.getByLabelText('Cloudflare zone id'),
      screen.getByLabelText('Cloudflare API URL'),
      screen.getByLabelText('Cloudflare token')
    ]
    for (let i = 1; i < order.length; i++) before(at(order[i - 1] as HTMLElement), at(order[i] as HTMLElement))
  })

  it('with the checkbox on, "Command user name" sits between the checkbox and the IPv4 field', async () => {
    setup(withUsers('alice', 'bob'))
    await open()
    const order = [username(), box(), command() as HTMLInputElement, screen.getByLabelText('Allowlisted public IPv4 of this computer'), screen.getByLabelText('Namecheap API URL'), screen.getByLabelText('Namecheap API key')]
    for (let i = 1; i < order.length; i++) expect((order[i - 1] as HTMLElement).compareDocumentPosition(order[i] as HTMLElement) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('the two notes about values kept during a run sit in their own sections with the fixed texts', async () => {
    setup(validConfig())
    await open()
    const certNote = screen.getByText('While a run is not finished, the wildcard name and certificate id are kept as they are when you save.')
    const cfNote = screen.getByText('While a run is not finished, the zone name is kept as it is when you save.')
    expect(certNote.compareDocumentPosition(screen.getByRole('heading', { name: 'Namecheap' })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Cloudflare' }).compareDocumentPosition(cfNote) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('credential fields: a stored credential shows the mask, a missing one is empty; no status line, Save or Clear button', async () => {
    setup(validConfig())
    await open()
    expect((screen.getByLabelText('Namecheap API key') as HTMLInputElement).value).toBe('******')
    expect((screen.getByLabelText('Cloudflare token') as HTMLInputElement).value).toBe('')
    for (const label of ['Namecheap API key', 'Cloudflare token']) {
      expect(screen.queryByRole('button', { name: `Save ${label}` })).toBeNull()
      expect(screen.queryByRole('button', { name: `Clear ${label}` })).toBeNull()
    }
    expect(document.body.textContent).not.toMatch(/API key: |token: /)
    cleanup()
    setup(validConfig(), { namecheap: { main: { isSet: false } }, cloudflare: { main: { isSet: true } } })
    await open()
    expect((screen.getByLabelText('Namecheap API key') as HTMLInputElement).value).toBe('')
    expect((screen.getByLabelText('Cloudflare token') as HTMLInputElement).value).toBe('******')
    cleanup()
    setup(validConfig(), { namecheap: { main: { isSet: true } }, cloudflare: { main: { isSet: false } } })
    await open()
    expect((screen.getByLabelText('Namecheap API key') as HTMLInputElement).value).toBe('******')
  })

  it('help texts are fixed and linked to their inputs; example addresses stay in 192.0.2.0/24', async () => {
    setup(withUsers('alice', 'alice'))
    await open()
    const user = 'Your Namecheap account user name. It is also sent as the API user.'
    const ip = 'The IPv4 address listed under Profile > Tools > Namecheap API Access > Whitelisted IPs. Namecheap accepts IPv4 only.'
    for (const [input, text] of [[username(), user], [screen.getByLabelText('Allowlisted public IPv4 of this computer'), ip]] as const) {
      expect(screen.getByText(text)).toBeTruthy()
      expect(document.getElementById(input.getAttribute('aria-describedby') as string)?.textContent).toBe(text)
    }
    fireEvent.click(box())
    const cmd = 'Only if the user name for commands differs from your account user name.'
    expect(document.getElementById((command() as HTMLInputElement).getAttribute('aria-describedby') as string)?.textContent).toBe(cmd)
    const source = readFileSync(join(__dirname, '../../src/tools/cert/ui/Page.tsx'), 'utf8')
    const addresses = (source.match(/\b\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}\b/g) ?? []).filter((a) => !a.startsWith('192.0.2.'))
    expect(addresses).toEqual([])
  })
})

describe('the Namecheap username', () => {
  it('one username with the checkbox off is saved as both API user and user name, and a request carries it for both', async () => {
    const s = setup(withUsers('', ''))
    await open()
    expect(box().checked).toBe(false)
    expect(command()).toBeNull()
    type(username(), 'alice')
    await save()
    await screen.findByText(/Configuration saved/)
    expect(ncOf(lastSent(s))).toMatchObject({ apiUser: 'alice', userName: 'alice' })
    const mock = await startMock(() => ({ body: readFileSync(join(__dirname, '../fixtures/namecheap/reissue-ok.xml'), 'utf8') }))
    const client = new NamecheapClient({ settings: { ...ncOf(lastSent(s)), baseUrl: mock.url }, getApiKey: async () => 'k-12345678' })
    await client.reissue('1000001', '-----BEGIN CERTIFICATE REQUEST-----\nQUJD\n-----END CERTIFICATE REQUEST-----')
    const form = new URLSearchParams(mock.requests[0]!.body)
    expect([form.get('ApiUser'), form.get('UserName'), form.get('ClientIp')]).toEqual(['alice', 'alice', '192.0.2.5'])
    expect([...form.keys()].sort()).toEqual(['ApiKey', 'ApiUser', 'CSR', 'CertificateID', 'ClientIp', 'Command', 'DNSDCValidation', 'UserName'].sort())
    await mock.close()
  })

  it('stored different values turn the checkbox on and show both unchanged; saving without edits sends the same two values', async () => {
    const s = setup(withUsers('alice', 'bob'))
    await open()
    expect(box().checked).toBe(true)
    expect(username().value).toBe('alice')
    expect((command() as HTMLInputElement).value).toBe('bob')
    await save()
    await screen.findByText(/Configuration saved/)
    expect(ncOf(lastSent(s))).toMatchObject({ apiUser: 'alice', userName: 'bob' })
  })

  it('old configuration with one empty value: the checkbox is on, both fields are shown, saving shows the Required warning under the empty one', async () => {
    const s = setup(withUsers('alice', ''))
    await open()
    expect(box().checked).toBe(true)
    await save()
    const field = (command() as HTMLInputElement).closest('.fieldgroup') as HTMLElement
    expect(await within(field).findByText('Required')).toBeTruthy()
    expect(ncOf(lastSent(s)).apiUser).toBe('alice')
  })

  it('both stored values empty: the checkbox is off', async () => {
    setup(withUsers('', ''))
    await open()
    expect(box().checked).toBe(false)
  })

  it('an empty username with the checkbox off shows Required under the single field and nothing for the hidden one', async () => {
    setup(withUsers('', ''))
    await open()
    await save()
    const group = username().closest('.fieldgroup') as HTMLElement
    expect(await within(group).findByText('Required')).toBeTruthy()
    expect(screen.getAllByText('Required')).toHaveLength(1)
    expect(command()).toBeNull()
  })

  it('checkbox on with an empty "Command user name": Required under that field', async () => {
    setup(withUsers('alice', 'alice'))
    await open()
    fireEvent.click(box())
    type(command() as HTMLInputElement, '')
    await save()
    const group = (command() as HTMLInputElement).closest('.fieldgroup') as HTMLElement
    expect(await within(group).findByText('Required')).toBeTruthy()
  })

  it('an invalid IPv4 address is saved and shows the existing message as a warning under that field', async () => {
    const c = withUsers('alice', 'alice')
    const s = setup({ ...c, namecheapAccounts: c.namecheapAccounts.map((a) => ({ ...a, clientIp: BAD_IP })) })
    await open()
    await save()
    const group = screen.getByLabelText('Allowlisted public IPv4 of this computer').closest('.fieldgroup') as HTMLElement
    expect(await within(group).findByText('Enter the allowlisted public IPv4 address')).toBeTruthy()
    expect(ncOf(s.state.stored).clientIp).toBe(BAD_IP)
  })
})

describe('the checkbox for a different user name for commands', () => {
  it('unchecking hides the field, a save stores the username for both, and checking again shows the text typed before', async () => {
    const s = setup(withUsers('alice', 'bob'))
    await open()
    fireEvent.click(box())
    expect(command()).toBeNull()
    await save()
    await screen.findByText(/Configuration saved/)
    expect(ncOf(lastSent(s))).toMatchObject({ apiUser: 'alice', userName: 'alice' })
    fireEvent.click(box())
    expect((command() as HTMLInputElement).value).toBe('bob')
  })

  it('a text typed with the checkbox on stays when it is unchecked and checked again, without a save', async () => {
    setup(withUsers('alice', 'alice'))
    await open()
    fireEvent.click(box())
    type(command() as HTMLInputElement, 'carol')
    fireEvent.click(box())
    fireEvent.click(box())
    expect((command() as HTMLInputElement).value).toBe('carol')
  })

  it('a successful save does not recompute the checkbox in the same visit', async () => {
    setup(withUsers('alice', 'alice'))
    await open()
    fireEvent.click(box())
    expect((command() as HTMLInputElement).value).toBe('alice')
    await save()
    await screen.findByText(/Configuration saved/)
    expect(box().checked).toBe(true)
    expect((command() as HTMLInputElement).value).toBe('alice')
  })

  it('"Reload configuration" recomputes it from the stored values: equal values turn it off', async () => {
    const s = setup(withUsers('alice', 'alice'))
    await open()
    fireEvent.click(box())
    s.state.staleOnce = true
    await save()
    fireEvent.click(await screen.findByRole('button', { name: 'Reload configuration' }))
    await waitFor(() => expect(box().checked).toBe(false))
    expect(command()).toBeNull()
  })

  it('"Reload configuration" with different stored values turns it on and shows the stored text', async () => {
    const s = setup(withUsers('alice', 'alice'))
    await open()
    s.state.staleOnce = true
    await save()
    s.state.reloadWith = withUsers('alice', 'dave')
    fireEvent.click(await screen.findByRole('button', { name: 'Reload configuration' }))
    await waitFor(() => expect(box().checked).toBe(true))
    expect((command() as HTMLInputElement).value).toBe('dave')
  })
})
