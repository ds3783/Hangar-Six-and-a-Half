import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { isGateError, SealError } from '../../main/core/data-cipher'
import { JsonStore, JsonStoreError } from '../../main/core/json-store'
import type { UpgradeEnv } from '../../main/core/migration'
import type { ToolContext } from '../../main/tools'
import { convertLayout, layoutConversionNeeded, removeLeftoverTemp } from './convert'
import { cloudflareTokenName, DEFAULT_CLOUDFLARE_URL, DEFAULT_NAMECHEAP_URL, emptyConfig, MAIN_ACCOUNT, namecheapKeyName, type CertConfig } from './config'

/**
 * Conversion of the certificate tool's data to the account model (design `tool-secrets` 3.4 and 3.5): the two old secret
 * names move to the names of account `main`, and a version 1 configuration becomes version 2. No data format number is
 * involved: completion is derived from the data itself. After that, the old folder layout is converted
 * (`convert.ts`).
 */

/** The names the first versions stored, local to the tool. */
export const OLD_NAMECHEAP_KEY = 'namecheapApiKey'
export const OLD_CLOUDFLARE_TOKEN = 'cloudflareToken'

const configPath = (ctx: ToolContext) => join(ctx.dataDir, 'config.json')

type ConfigState = 'v1' | 'nothing'

/**
 * Reads `config.json` and says whether it is a version 1 file. A missing file, a version 2 file and a damaged file (does
 * not authenticate, is not JSON, another version) need nothing: damage is reported by the normal store as today. Another
 * failure to read (input or output error, key refused) is thrown.
 */
async function readConfigState(ctx: ToolContext): Promise<{ state: ConfigState; value?: Record<string, unknown> }> {
  const path = configPath(ctx)
  let bytes: Buffer
  try {
    bytes = await readFile(path)
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return { state: 'nothing' }
    throw e
  }
  ctx.data.check()
  if (!ctx.data.isSealed(bytes)) return { state: 'nothing' }
  let text: string
  try {
    text = ctx.data.open(ctx.data.roleOf(path), bytes).toString('utf8')
  } catch (e) {
    if (isGateError(e)) throw e
    if (e instanceof SealError) return { state: 'nothing' }
    throw e
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return { state: 'nothing' }
  }
  if (typeof parsed === 'object' && parsed !== null && (parsed as { version?: unknown }).version === 1) {
    return { state: 'v1', value: parsed as Record<string, unknown> }
  }
  return { state: 'nothing' }
}

/** Whether an old secret name is present. A damaged secrets file needs nothing (the secrets store reports it). */
async function oldSecretsPresent(ctx: ToolContext): Promise<boolean> {
  try {
    return (await ctx.secrets.has(OLD_NAMECHEAP_KEY)) || (await ctx.secrets.has(OLD_CLOUDFLARE_TOKEN))
  } catch (e) {
    if (e instanceof JsonStoreError) return false
    throw e
  }
}

/**
 * True when something is left to convert. A file or folder under the old folder that cannot be read counts as left: the
 * conversion records it under its path; so does a failing look at the stored secrets. A gate error is thrown. Writes nothing; it only removes
 * temporary files a crash left in the certificate folders (nothing else writes while this runs).
 */
export async function certUpgradeNeeded(ctx: ToolContext): Promise<boolean> {
  await removeLeftoverTemp(ctx.dataRoot)
  const config = await readConfigState(ctx).catch((e: unknown) => {
    if (isGateError(e)) throw e
    return { state: 'unreadable' as const }
  })
  // a lookup that fails otherwise counts as left: the conversion records it under the new name and does the rest
  const secrets = await oldSecretsPresent(ctx).catch((e: unknown) => {
    if (isGateError(e)) throw e
    return true
  })
  const layout = await layoutConversionNeeded(ctx.dataDir)
  return config.state !== 'nothing' || secrets || layout
}

/**
 * Moves one key. While the old name exists its value is the source of truth: the old name is deleted only when the new
 * name reads back equal to the old value. A new name that is missing, unreadable or different is written again from the
 * old value; if that fails the item is recorded as failed and the old name stays.
 */
async function moveKey(ctx: ToolContext, env: UpgradeEnv, oldName: string, newName: string): Promise<boolean> {
  const role = `cert.${newName}`
  let present = false
  // the lookup is an item of its own, so that it never stops the other items
  const looked = await env.attempt(role, async () => {
    try {
      present = await ctx.secrets.has(oldName)
    } catch (e) {
      // a damaged secrets file holds nothing to move, the same answer as the check; the secrets store reports the damage
      if (!(e instanceof JsonStoreError)) throw e
    }
  })
  if (!present) return looked
  return env.attempt(role, async () => {
    const value = await ctx.secrets.get(oldName)
    let same = false
    if (await ctx.secrets.has(newName)) {
      try {
        same = (await ctx.secrets.get(newName)) === value
      } catch (e) {
        if (isGateError(e)) throw e
        // the new entry cannot be read: it is written again
      }
    }
    if (!same) {
      await ctx.secrets.write(newName, value, 'apiKey')
      await env.at('upgrade:key:new-written', role)
      if ((await ctx.secrets.get(newName)) !== value) throw new Error('the new entry does not read back equal')
      await env.at('upgrade:key:verified', role)
    }
    await env.at('upgrade:key:before-old-removed', role)
    await ctx.secrets.clear(oldName, 'apiKey')
    await env.at('upgrade:key:after-old-removed', role)
  })
}

/** Builds the version 2 configuration from a version 1 one: one account `main` per provider, every other field copied. */
export function configV2From(old: Record<string, unknown>): CertConfig {
  const { namecheap, cloudflare, ...rest } = old as { namecheap?: Record<string, unknown>; cloudflare?: Record<string, unknown> } & Record<string, unknown>
  if (typeof namecheap !== 'object' || namecheap === null || typeof cloudflare !== 'object' || cloudflare === null) {
    throw new Error('the version 1 configuration has no provider objects')
  }
  const str = (v: unknown, fallback: string) => (typeof v === 'string' ? v : fallback)
  return {
    ...(emptyConfig() as unknown as Record<string, unknown>),
    ...rest,
    version: 2,
    namecheapAccounts: [
      {
        id: MAIN_ACCOUNT,
        baseUrl: str(namecheap.baseUrl, DEFAULT_NAMECHEAP_URL),
        apiUser: str(namecheap.apiUser, ''),
        userName: str(namecheap.userName, ''),
        clientIp: str(namecheap.clientIp, '')
      }
    ],
    cloudflareAccounts: [{ id: MAIN_ACCOUNT, baseUrl: str(cloudflare.baseUrl, DEFAULT_CLOUDFLARE_URL) }],
    namecheapAccountId: MAIN_ACCOUNT,
    cloudflareAccountId: MAIN_ACCOUNT
  } as CertConfig
}

async function convertConfig(ctx: ToolContext, env: UpgradeEnv): Promise<boolean> {
  const path = configPath(ctx)
  const role = ctx.data.roleOf(path)
  return env.attempt(role, async () => {
    const current = await readConfigState(ctx)
    if (current.state !== 'v1') return
    const next = configV2From(current.value as Record<string, unknown>)
    // an object of its own, so no error state of the tool's long-lived store outlives the window
    const store = new JsonStore<CertConfig>(path, 2, emptyConfig, {}, undefined, { cipher: ctx.data, label: 'Certificate configuration' })
    await env.at('upgrade:config:before-write', role)
    await store.forceWrite(next)
    await env.at('upgrade:config:after-write', role)
  })
}

/** Converts what is left. True when every item worked. The keys first (each independent), then the configuration, then the layout. */
export async function certUpgradeData(ctx: ToolContext, env: UpgradeEnv): Promise<boolean> {
  const keys = [
    await moveKey(ctx, env, OLD_NAMECHEAP_KEY, namecheapKeyName(MAIN_ACCOUNT)),
    await moveKey(ctx, env, OLD_CLOUDFLARE_TOKEN, cloudflareTokenName(MAIN_ACCOUNT))
  ]
  // a folder that cannot be listed is reported once, as itself, by the layout conversion
  const listable = await readdir(ctx.dataDir).then(
    () => true,
    (e: NodeJS.ErrnoException) => e.code === 'ENOENT'
  )
  const config = listable && (await convertConfig(ctx, env))
  // after the version 1 conversion, which works on the old paths
  const layout = await convertLayout({ data: ctx.data, root: ctx.dataRoot, dataDir: ctx.dataDir, moveConfig: config }, env)
  return [...keys, config, layout].every(Boolean)
}
