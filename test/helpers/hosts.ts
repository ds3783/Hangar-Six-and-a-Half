import type { HostView } from '../../src/shared/api-types'

/** A complete host as `core:hosts:list` returns it, for pages that render the host table. */
export function fullHost(id: string, name: string, over: Partial<HostView> = {}): HostView {
  return { id, name, address: '192.0.2.10', port: 22, user: 'ops', auth: { type: 'password' }, hostKeyFingerprint: 'SHA256:stored', tags: [], secretIsSet: false, ...over }
}
