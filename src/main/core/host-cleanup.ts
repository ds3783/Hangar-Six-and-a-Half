import type { HostsService } from './hosts'
import type { SecretsService } from './secrets'

const HOST_SECRET = /^host\.(.+)\.(password|passphrase)$/

/**
 * Removes passwords and passphrases of hosts that are not in the list any more (a removal that was interrupted). The
 * secret names are read before the host list: a host is always written before its secret, so a name whose host is
 * missing from the later list belongs to a removed host, also when hosts are added meanwhile. Nothing is removed when
 * either file cannot be read.
 */
export async function removeOrphanHostSecrets(hosts: Pick<HostsService, 'knownIds'>, secrets: Pick<SecretsService, 'names' | 'deleteByPrefix'>): Promise<void> {
  const names = await secrets.names()
  const known = await hosts.knownIds()
  if (!known) return
  const gone = new Set(names.map((n) => HOST_SECRET.exec(n)?.[1]).filter((id): id is string => id !== undefined && !known.includes(id)))
  for (const id of gone) await secrets.deleteByPrefix(`host.${id}.`)
}
