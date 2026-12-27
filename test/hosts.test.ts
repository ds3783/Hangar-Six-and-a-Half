import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { HostRemovalError, HostValidationError, HostsService, type HostInput } from '../src/main/core/hosts'
import { readDataText } from './helpers/data'
import { tmpDir } from './helpers/tmp'

function input(over: Partial<HostInput> = {}): HostInput {
  return { name: 'web-1', address: '192.0.2.10', user: 'deploy', auth: { type: 'password' }, ...over }
}

async function make() {
  const dir = await tmpDir()
  const path = join(dir, 'hosts.json')
  const deleted: string[] = []
  let n = 0
  const service = new HostsService(path, { deleteByPrefix: async (p) => void deleted.push(p) }, () => `id-${++n}`)
  return { dir, path, deleted, service }
}

async function fields(p: Promise<unknown>): Promise<Record<string, string>> {
  try {
    await p
  } catch (e) {
    if (e instanceof HostValidationError) return e.fields
    throw e
  }
  throw new Error('expected a validation error')
}

describe('HostsService', () => {
  it('persists a host and loads it unchanged in a new service instance', async () => {
    const { path, service } = await make()
    const created = await service.create(input({ tags: ['web'], port: 2222 }))
    const reloaded = new HostsService(path, { deleteByPrefix: async () => {} })
    expect(await reloaded.list()).toEqual([created])
    expect(created).toMatchObject({ id: 'id-1', port: 2222, hostKeyFingerprint: '', tags: ['web'] })
  })

  it('defaults the port to 22', async () => {
    const { service } = await make()
    expect((await service.create(input())).port).toBe(22)
  })

  it('rejects invalid fields with a message per field', async () => {
    const { service } = await make()
    expect(await fields(service.create(input({ port: 0 })))).toHaveProperty('port')
    expect(await fields(service.create(input({ port: 65536 })))).toHaveProperty('port')
    expect(await fields(service.create(input({ port: 22.5 })))).toHaveProperty('port')
    expect(await fields(service.create(input({ address: 'a b' })))).toHaveProperty('address')
    expect(await fields(service.create(input({ user: '' })))).toHaveProperty('user')
    expect(await fields(service.create(input({ name: '' })))).toHaveProperty('name')
    expect(await fields(service.create(input({ name: 'x'.repeat(65) })))).toHaveProperty('name')
    expect(await fields(service.create(input({ auth: { type: 'key', keyPath: ' ' } })))).toHaveProperty('keyPath')
    expect(await fields(service.create(input({ tags: ['UPPER'] })))).toHaveProperty('tags')
    expect(await fields(service.create(input({ tags: Array.from({ length: 11 }, (_, i) => `t${i}`) })))).toHaveProperty('tags')
  })

  it('accepts hostnames, IPv4 and IPv6 addresses', async () => {
    const { service } = await make()
    await service.create(input({ name: 'a', address: 'proxy.example.com' }))
    await service.create(input({ name: 'b', address: '2001:db8::1' }))
    expect((await service.list()).length).toBe(2)
  })

  it('rejects a duplicate name but lets a host keep its own name when edited', async () => {
    const { service } = await make()
    const a = await service.create(input({ name: 'a' }))
    await service.create(input({ name: 'b', address: '192.0.2.11' }))
    expect(await fields(service.create(input({ name: 'a' })))).toHaveProperty('name')
    await expect(service.update(a.id, input({ name: 'a', address: '192.0.2.12' }))).resolves.toBeTruthy()
    expect(await fields(service.update(a.id, input({ name: 'b' })))).toHaveProperty('name')
  })

  it('rejects unknown, self and cyclic jump hosts', async () => {
    const { service } = await make()
    const a = await service.create(input({ name: 'a' }))
    const b = await service.create(input({ name: 'b', jumpHostId: a.id }))
    expect(await fields(service.create(input({ name: 'c', jumpHostId: 'nope' })))).toHaveProperty('jumpHostId')
    expect(await fields(service.update(a.id, input({ name: 'a', jumpHostId: a.id })))).toHaveProperty('jumpHostId')
    expect(await fields(service.update(a.id, input({ name: 'a', jumpHostId: b.id })))).toHaveProperty('jumpHostId')
  })

  it('rejects a longer jump host cycle (a -> b -> c -> a)', async () => {
    const { service } = await make()
    const a = await service.create(input({ name: 'a' }))
    const b = await service.create(input({ name: 'b', jumpHostId: a.id }))
    const c = await service.create(input({ name: 'c', jumpHostId: b.id }))
    expect(await fields(service.update(a.id, input({ name: 'a', jumpHostId: c.id })))).toHaveProperty('jumpHostId')
  })

  it('keeps the confirmed fingerprint unless address or port changes', async () => {
    const { service } = await make()
    const h = await service.create(input())
    await service.setHostKeyFingerprint(h.id, 'SHA256:abc')
    expect((await service.update(h.id, input({ tags: ['x'] }))).hostKeyFingerprint).toBe('SHA256:abc')
    expect((await service.update(h.id, input({ port: 2200 }))).hostKeyFingerprint).toBe('')
    await service.setHostKeyFingerprint(h.id, 'SHA256:abc')
    expect((await service.update(h.id, input({ port: 2200, address: '192.0.2.99' }))).hostKeyFingerprint).toBe('')
  })

  it('removal deletes the host secrets', async () => {
    const { service, deleted } = await make()
    const h = await service.create(input())
    await service.remove(h.id)
    expect(await service.list()).toEqual([])
    expect(deleted).toEqual([`host.${h.id}.`])
  })

  it('refuses to remove a host that is another host\'s jump host', async () => {
    const { service } = await make()
    const a = await service.create(input({ name: 'a' }))
    await service.create(input({ name: 'b', jumpHostId: a.id }))
    await expect(service.remove(a.id)).rejects.toBeInstanceOf(HostRemovalError)
    expect((await service.list()).length).toBe(2)
  })

  it('a registered removal guard can refuse with its reason, and nothing is removed or deleted', async () => {
    const { service, deleted } = await make()
    const h = await service.create(input())
    service.addRemovalGuard((id) => (id === h.id ? 'target of an active run' : undefined))
    await expect(service.remove(h.id)).rejects.toThrow('target of an active run')
    expect((await service.list()).length).toBe(1)
    expect(deleted).toEqual([])
  })

  it('a corrupt hosts file is reported and left untouched', async () => {
    const { path, service } = await make()
    await writeFile(path, '{broken')
    await expect(service.list()).rejects.toMatchObject({ code: 'CORRUPT' })
    await expect(service.create(input())).rejects.toBeTruthy()
    expect(await readFile(path, 'utf8')).toBe('{broken')
    expect(service.errorState).toBeTruthy()
  })
})

describe('HostsService concurrency, route changes, shape and key path', () => {
  it('ten concurrent creates all persist with distinct ids', async () => {
    const { service } = await make()
    await Promise.all(Array.from({ length: 10 }, (_, i) => service.create(input({ name: `h${i}`, address: `192.0.2.${i + 1}` }))))
    const list = await service.list()
    expect(list).toHaveLength(10)
    expect(new Set(list.map((h) => h.id)).size).toBe(10)
  })

  it('concurrent create and fingerprint store do not lose either change', async () => {
    const { service } = await make()
    const a = await service.create(input({ name: 'a' }))
    await Promise.all([service.create(input({ name: 'b', address: '192.0.2.20' })), service.setHostKeyFingerprint(a.id, 'SHA256:x')])
    const list = await service.list()
    expect(list.map((h) => h.name).sort()).toEqual(['a', 'b'])
    expect(list.find((h) => h.id === a.id)?.hostKeyFingerprint).toBe('SHA256:x')
  })

  it('a change of jump host clears the confirmed fingerprint, even with address and port unchanged', async () => {
    const { service } = await make()
    const jump = await service.create(input({ name: 'jump', address: '192.0.2.50' }))
    const h = await service.create(input({ name: 'target' }))
    await service.setHostKeyFingerprint(h.id, 'SHA256:abc')
    expect((await service.update(h.id, input({ name: 'target', jumpHostId: jump.id }))).hostKeyFingerprint).toBe('')
    await service.setHostKeyFingerprint(h.id, 'SHA256:abc')
    expect((await service.update(h.id, input({ name: 'target', jumpHostId: jump.id }))).hostKeyFingerprint).toBe('SHA256:abc')
    expect((await service.update(h.id, input({ name: 'target' }))).hostKeyFingerprint).toBe('')
  })

  it('a hosts file with the wrong shape is corruption: not loaded, not overwritten', async () => {
    const { path, service } = await make()
    for (const bad of [{ version: 1, hosts: 'x' }, { version: 1, hosts: [{ id: 1 }] }, { version: 1, hosts: [{ id: 'a', name: 'n', address: 'x', port: '22', user: 'u', hostKeyFingerprint: '', tags: [], auth: { type: 'password' } }] }]) {
      await writeFile(path, JSON.stringify(bad))
      await expect(service.list()).rejects.toMatchObject({ code: 'CORRUPT' })
      await expect(service.create(input())).rejects.toBeTruthy()
      expect(JSON.parse(await readFile(path, 'utf8'))).toEqual(bad)
    }
  })

  it('requires an absolute key file path and rejects duplicate tags', async () => {
    const { service } = await make()
    expect(await fields(service.create(input({ auth: { type: 'key', keyPath: 'id_ed25519' } })))).toHaveProperty('keyPath')
    expect(await fields(service.create(input({ auth: { type: 'key', keyPath: '~/.ssh/id' } })))).toHaveProperty('keyPath')
    expect((await service.create(input({ auth: { type: 'key', keyPath: '/home/example/.ssh/id_ed25519' } }))).auth).toEqual({ type: 'key', keyPath: '/home/example/.ssh/id_ed25519' })
    expect(await fields(service.create(input({ name: 'dup', tags: ['a', 'a'] })))).toHaveProperty('tags')
  })
})

describe('HostsService limits and the stored record', () => {
  it('accepts a 64-character name and the ports 1 and 65535', async () => {
    const { service } = await make()
    expect((await service.create(input({ name: 'a'.repeat(64), port: 1 }))).port).toBe(1)
    expect((await service.create(input({ name: 'b', port: 65535 }))).port).toBe(65535)
  })

  it('accepts 10 tags, tags of 1 and 32 characters and "-" "_" digits; rejects the other shapes', async () => {
    const { service } = await make()
    const ten = Array.from({ length: 10 }, (_, i) => `t${i}`)
    expect((await service.create(input({ name: 'ten', tags: ten }))).tags).toEqual(ten)
    const edge = ['a', 'b'.repeat(32), 'web-1_x']
    expect((await service.create(input({ name: 'edge', tags: edge }))).tags).toEqual(edge)
    expect((await service.create(input({ name: 'none' }))).tags).toEqual([])
    for (const tag of ['', 'a b', 'Web', 'a.b', 'a/b', 'b'.repeat(33)]) {
      expect(await fields(service.create(input({ name: 'bad', tags: [tag] }))), JSON.stringify(tag)).toHaveProperty('tags')
    }
  })

  it('reports the errors of several fields at once, jump host and tags included', async () => {
    const { service } = await make()
    const a = await service.create(input({ name: 'a' }))
    const errors = await fields(service.update(a.id, input({ name: 'a', jumpHostId: a.id, tags: ['A'] })))
    expect(Object.keys(errors).sort()).toEqual(['jumpHostId', 'tags'])
  })

  it('a former jump host can be removed once no host uses it', async () => {
    const { service } = await make()
    const jump = await service.create(input({ name: 'jump' }))
    const a = await service.create(input({ name: 'a', jumpHostId: jump.id }))
    await service.update(a.id, input({ name: 'a' }))
    await service.remove(jump.id)
    expect((await service.list()).map((h) => h.name)).toEqual(['a'])
  })

  it('one refusing removal guard is enough, whatever the others say', async () => {
    const { service } = await make()
    const h = await service.create(input())
    service.addRemovalGuard(() => undefined)
    service.addRemovalGuard(() => 'second guard says no')
    await expect(service.remove(h.id)).rejects.toThrow('second guard says no')
    expect(await service.list()).toHaveLength(1)
  })

  it('stores only the host fields: anything else sent with the input is dropped', async () => {
    const { service, path } = await make()
    const extra = { ...input(), certPath: '/etc/x.pem', services: ['nginx'], secret: 'not-for-this-file' } as HostInput
    await service.create(extra)
    const record = (JSON.parse(readDataText(path)) as { hosts: Record<string, unknown>[] }).hosts[0]!
    expect(Object.keys(record).sort()).toEqual(['address', 'auth', 'hostKeyFingerprint', 'id', 'name', 'port', 'tags', 'user'])
  })
})

describe('use sudo', () => {
  it('is stored only when on, keeps the confirmed fingerprint, and anything but on or off is refused', async () => {
    const { path, service } = await make()
    const created = await service.create(input())
    expect('useSudo' in created).toBe(false)
    await service.setHostKeyFingerprint(created.id, 'SHA256:abc')
    expect(await service.update(created.id, input({ useSudo: true }))).toMatchObject({ useSudo: true, hostKeyFingerprint: 'SHA256:abc' })
    expect((await new HostsService(path, { deleteByPrefix: async () => {} }).list())[0]?.useSudo).toBe(true)
    expect('useSudo' in (await service.update(created.id, input({ useSudo: false })))).toBe(false)
    expect(await fields(service.update(created.id, input({ useSudo: 'yes' as never })))).toHaveProperty('useSudo')
  })
})
