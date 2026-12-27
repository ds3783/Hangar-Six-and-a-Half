import { randomUUID } from 'node:crypto'
import { stat } from 'node:fs/promises'
import { isIP } from 'node:net'
import { isAbsolute } from 'node:path'
import type { Host, HostAuth } from '../../shared/ipc'
import { createMemoryDataCipher, type DataCipher } from './data-cipher'
import { JsonStore } from './json-store'

interface HostsFile {
  version: 1
  hosts: Host[]
}

/** Fields the caller may set; id and fingerprint are managed by the service. */
export interface HostInput {
  name: string
  address: string
  /** Missing means the default 22; an empty string (an empty form field) is rejected. */
  port?: number | ''
  user: string
  auth: HostAuth
  jumpHostId?: string
  tags?: string[]
  useSudo?: boolean
}

export class HostValidationError extends Error {
  constructor(public readonly fields: Record<string, string>) {
    super(`invalid host: ${Object.keys(fields).join(', ')}`)
    this.name = 'HostValidationError'
  }
}

export class HostRemovalError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'HostRemovalError'
  }
}

export class HostNotFoundError extends Error {
  constructor(id: string) {
    super(`host not found: ${id}`)
    this.name = 'HostNotFoundError'
  }
}

/** Returns a refusal message to block removal, or nothing to allow it. */
export type RemovalGuard = (hostId: string) => string | undefined | Promise<string | undefined>

/** Told after a host left the list; it is awaited. A failure does not undo the removal. */
export type RemovalListener = (hostId: string) => void | Promise<void>

/** Removes the per-host secrets when a host is deleted. */
export interface HostSecretsCleaner {
  deleteByPrefix(prefix: string): Promise<void>
}

const HOSTNAME = /^(?=.{1,253}$)([A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?)(\.[A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?)*$/
const USER = /^[a-z_][a-z0-9_-]{0,31}$/
const TAG = /^[a-z0-9_-]{1,32}$/

function isHostShape(h: unknown): boolean {
  if (typeof h !== 'object' || h === null) return false
  const r = h as Record<string, unknown>
  const auth = r.auth as Record<string, unknown> | undefined
  return (
    typeof r.id === 'string' &&
    typeof r.name === 'string' &&
    typeof r.address === 'string' &&
    typeof r.port === 'number' &&
    typeof r.user === 'string' &&
    typeof r.hostKeyFingerprint === 'string' &&
    Array.isArray(r.tags) &&
    (r.jumpHostId === undefined || typeof r.jumpHostId === 'string') &&
    (r.useSudo === undefined || typeof r.useSudo === 'boolean') &&
    typeof auth === 'object' &&
    auth !== null &&
    (auth.type === 'password' || (auth.type === 'key' && typeof auth.keyPath === 'string'))
  )
}

export class HostsService {
  private readonly store: JsonStore<HostsFile>
  private readonly guards: RemovalGuard[] = []
  private readonly listeners: RemovalListener[] = []

  constructor(
    private readonly path: string,
    private readonly secrets: HostSecretsCleaner,
    private readonly newId: () => string = randomUUID,
    /** Seals the file with the data key. Production passes the shared object. */
    data: DataCipher = createMemoryDataCipher()
  ) {
    this.store = new JsonStore<HostsFile>(path, 1, () => ({ version: 1, hosts: [] }), {}, (f) => Array.isArray(f.hosts) && f.hosts.every(isHostShape), { cipher: data, label: 'Hosts' })
  }

  /** The error state of the hosts file (corrupt or unknown version), for display. */
  get errorState(): Error | undefined {
    return this.store.errorState
  }

  addRemovalGuard(guard: RemovalGuard): void {
    this.guards.push(guard)
  }

  addRemovalListener(listener: RemovalListener): void {
    this.listeners.push(listener)
  }

  async list(): Promise<Host[]> {
    return (await this.store.read()).hosts
  }

  /**
   * The ids of all hosts, for clean-ups that delete what belongs to no host. Undefined (never an empty list) when the
   * file is missing, damaged or cannot be read.
   */
  async knownIds(): Promise<string[] | undefined> {
    try {
      await stat(this.path)
      return (await this.list()).map((h) => h.id)
    } catch {
      return undefined
    }
  }

  async get(id: string): Promise<Host> {
    const host = (await this.list()).find((h) => h.id === id)
    if (!host) throw new HostNotFoundError(id)
    return host
  }

  async create(input: HostInput): Promise<Host> {
    return this.store.modify((file) => {
      const id = this.newId()
      const normalized = this.validate(input, file.hosts, id)
      const host: Host = { id, hostKeyFingerprint: '', ...normalized }
      file.hosts.push(host)
      return { result: host, write: true }
    })
  }

  async update(id: string, input: HostInput): Promise<Host> {
    return this.store.modify((file) => {
      const index = file.hosts.findIndex((h) => h.id === id)
      const current = file.hosts[index]
      if (!current) throw new HostNotFoundError(id)
      const normalized = this.validate(input, file.hosts, id)
      // A confirmed fingerprint belongs to one address and port, and was confirmed over one route:
      // a change of address, port or jump host invalidates it.
      const changedRoute =
        normalized.address !== current.address ||
        normalized.port !== current.port ||
        (normalized.jumpHostId ?? '') !== (current.jumpHostId ?? '')
      const host: Host = { id, hostKeyFingerprint: changedRoute ? '' : current.hostKeyFingerprint, ...normalized }
      file.hosts[index] = host
      return { result: host, write: true }
    })
  }

  async setHostKeyFingerprint(id: string, fingerprint: string): Promise<Host> {
    return this.store.modify((file) => {
      const host = file.hosts.find((h) => h.id === id)
      if (!host) throw new HostNotFoundError(id)
      host.hostKeyFingerprint = fingerprint
      return { result: host, write: true }
    })
  }

  async remove(id: string): Promise<void> {
    await this.store.modify(async (file) => {
      if (!file.hosts.some((h) => h.id === id)) throw new HostNotFoundError(id)
      const dependant = file.hosts.find((h) => h.jumpHostId === id)
      if (dependant) {
        throw new HostRemovalError(`host is the jump host of "${dependant.name}"`)
      }
      for (const guard of this.guards) {
        const refusal = await guard(id)
        if (refusal) throw new HostRemovalError(refusal)
      }
      file.hosts = file.hosts.filter((h) => h.id !== id)
      return { result: undefined, write: true }
    })
    for (const listener of this.listeners) {
      try {
        await listener(id)
      } catch (e) {
        console.error(`clean-up after a host removal failed: ${e instanceof Error ? e.message : String(e)}`)
      }
    }
    // the host is gone: a leftover secret does not fail the removal, the next unlock removes it
    try {
      await this.secrets.deleteByPrefix(`host.${id}.`)
    } catch (e) {
      console.error(`removing the secrets of a removed host failed: ${e instanceof Error ? e.message : String(e)}`)
    }
  }

  private validate(input: HostInput, all: Host[], selfId: string): Omit<Host, 'id' | 'hostKeyFingerprint'> {
    const errors: Record<string, string> = {}

    const name = typeof input.name === 'string' ? input.name : ''
    if (name.length < 1 || name.length > 64) errors.name = 'name must be 1 to 64 characters'
    else if (all.some((h) => h.id !== selfId && h.name === name)) errors.name = 'name is already used'

    const address = typeof input.address === 'string' ? input.address : ''
    if (!(isIP(address) !== 0 || HOSTNAME.test(address))) errors.address = 'address must be a host name or IP address'

    const port = input.port ?? 22
    if (typeof port !== 'number' || !Number.isInteger(port) || port < 1 || port > 65535) errors.port = 'port must be 1 to 65535'

    const user = typeof input.user === 'string' ? input.user : ''
    if (!USER.test(user)) errors.user = 'user must be a valid user name'

    const auth = input.auth
    if (!auth || (auth.type !== 'key' && auth.type !== 'password')) {
      errors.auth = 'auth type must be key or password'
    } else if (auth.type === 'key') {
      if (typeof auth.keyPath !== 'string' || auth.keyPath.trim() === '') errors.keyPath = 'key file path is required for key authentication'
      else if (!isAbsolute(auth.keyPath)) errors.keyPath = 'key file path must be absolute'
    }

    const tags = input.tags ?? []
    if (!Array.isArray(tags) || tags.length > 10 || tags.some((t) => typeof t !== 'string' || !TAG.test(t)) || new Set(tags).size !== tags.length) {
      errors.tags = 'at most 10 distinct tags of 1 to 32 characters (a-z, 0-9, - and _)'
    }

    if (input.useSudo !== undefined && typeof input.useSudo !== 'boolean') errors.useSudo = 'use sudo must be on or off'

    const jump = input.jumpHostId
    if (jump !== undefined && jump !== '') {
      if (jump === selfId) errors.jumpHostId = 'a host cannot be its own jump host'
      else if (!all.some((h) => h.id === jump)) errors.jumpHostId = 'jump host does not exist'
      else if (this.createsCycle(selfId, jump, all)) errors.jumpHostId = 'jump host chain forms a cycle'
    }

    if (Object.keys(errors).length > 0) throw new HostValidationError(errors)

    const result: Omit<Host, 'id' | 'hostKeyFingerprint'> = {
      name,
      address,
      port: port as number,
      user,
      auth: auth.type === 'key' ? { type: 'key', keyPath: auth.keyPath } : { type: 'password' },
      tags: [...tags]
    }
    if (jump) result.jumpHostId = jump
    if (input.useSudo) result.useSudo = true
    return result
  }

  private createsCycle(selfId: string, start: string, all: Host[]): boolean {
    const seen = new Set<string>()
    let cursor: string | undefined = start
    while (cursor !== undefined) {
      if (cursor === selfId) return true
      if (seen.has(cursor)) return true
      seen.add(cursor)
      cursor = all.find((h) => h.id === cursor)?.jumpHostId
    }
    return false
  }
}
