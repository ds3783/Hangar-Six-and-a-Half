# Design: host-page-redesign

## Summary

- Stored format: **unchanged**. No file is added, moved or renamed; `dataVersion` stays 1.
- What does change is who writes what: deployment settings get their own write path, and host removal cleans them up.
- One small clean-up: two fields nothing reads are no longer written.
- Leftovers of removed hosts (deployment settings, confirmations, host secrets) are cleaned by a check that runs at every unlock, in both environments.

## 1. Review of the stored data

All files are in the userData folder. Every file except `auth.json` is sealed with the data key.

| File | Content | Changes | Why |
|---|---|---|---|
| `auth.json` | key derivation parameters, wrapped data key, `dataFormat`, `dataVersion`, idle timeout, unlock throttling | no | must be readable before unlock; no unused field found in scope |
| `hosts.json` | per host: id, name, address, port, user, authentication type and key file path, host key fingerprint, jump host, tags, use sudo | no | core data, shared by any tool. `tags` has no reader besides the form, but the new design shows it |
| `secrets.json` | `host.<id>.password` or `host.<id>.passphrase`; `cert.namecheap.<account>.apiKey`; `cert.cloudflare.<account>.token`; each also keychain- and password-encrypted | no | |
| `certificate-config.json` | certificate, zone and account settings; current and pending certificate id; `targets[hostId]`; `confirmed[hostId]` | format no, write path yes (2) | |
| `certificate-state.json` | per domain the current version (or the expiry date of a removed one); per version the deploy results per host | stop writing `previous` | written by `setCurrent` and the old-layout conversion, read by nothing |
| `certificate-reminder.json` | day of the last notification | no | |
| `certificates/<version>.cert.enc` | the newest certificate per domain | no | |
| `reissue-runs/<runId>.json` | one reissue: state, CSR, validation record, accounts used | stop writing `hosts` | always empty in new runs; deploy results live in the state file |
| `old-private-keys/` | key files left by earlier versions | no | removed with their run or version |
| `logs/<month>/index.jsonl`, `logs/<month>/<operationId>.jsonl` | operation index and lines | no | |
| `cert/` | old layout, only until converted | no | handled by the existing conversion |
| `.<12 hex>.tmp` | temporary file of an atomic write | no | removed by the existing clean-up and by reset |

Electron's own entries in the folder (cache, preferences and the like) are not written by app code and are not part of this review. The renderer stores nothing in browser storage.

Answers to the questions of `specs/data-storage`:

- **Where one host is kept.** Connection in `hosts.json`, secret in `secrets.json`, deployment settings and confirmation in `certificate-config.json`. See 2 for consistency.
- **Left behind after a host is removed.** Today: its `targets` and `confirmed` entries until the configuration is saved, and its deploy results in the state file. A crash between the writes of a removal can also leave its secret (sealed, never read). Both settings and secret are cleaned at unlock (2).
- **Left behind after a service is removed.** Nothing: the service is part of the target object. Its old results stay as text in the version's deploy result until the next deployment or certificate.
- **Unused fields.** `domains.<domain>.previous` and the run's `hosts`. Both are dropped from the types and no longer written. Existing values are ignored and disappear when the entry is next rewritten (`previous`) or stay inert (finished runs). No conversion.
- **Unbounded growth.** `logs/` (all operations) and `reissue-runs/` (one small file per reissue, all read when the Run tab looks for the active run). A few reissues a year keep both small. No change: retention rules are out of scope.
- **More than one provider account.** The configuration still holds a list per provider and a selected id, and secret names carry the account id. The page offers no way to add one. Kept: `tool-secrets` requires that the model not assume a single account.

### Why not move deployment settings into `hosts.json`

It would make connection and deployment one atomic write. Rejected: `hosts.json` belongs to the core and is meant for any tool; targets, their validation and the confirmation digest belong to the certificate tool. It would also need a data conversion with its own failure modes. The non-atomicity it would remove is handled in 2.

## 2. Consistency of save and removal

### Save host

The page makes two requests, in this order:

1. `core:hosts:create` or `core:hosts:update` (connection and secret). Invalid fields: nothing is stored, stop.
2. `tool:cert:setHostTarget { hostId, target }`, where `target` is the deployment object or `null` for "not deployed".

Rules:

- After step 1 succeeds the page keeps the returned id, so a second "Save host" updates instead of creating.
- If step 2 fails, the sub-page stays open with the typed values and says that the connection was stored and the deployment settings were not.
- Step 1 can itself be partial. `core:hosts:create` and `core:hosts:update` report a failure in one shape, and the page decides from it alone:

| `fields.secret` | `fields.hostId` | Meaning | Page |
|---|---|---|---|
| set | set | host record stored, secret not | keep the id; say the connection settings were stored, the secret and the deployment settings were not |
| set | absent | secret refused or failed, no host record stored by this request | say so; nothing was stored (new host: not created) |
| absent | set | record stored, a later part of the request failed | keep the id; show the error |
| absent | absent | nothing stored (validation, record write) | field errors or the error, as today |

  `fields.hostId` is put on any error raised after the record was written, whatever its type (code and message are kept). Step 2 does not run after a failed step 1.
- `setHostTarget` checks, inside the configuration store's queued read-modify-write, that the host exists. It refuses only a wrong structure; invalid values are stored and come back as warnings, as today. `null` removes both `targets[hostId]` and `confirmed[hostId]`. It answers the same view as `getConfig`.
- `null` for a host with no stored target or confirmation writes nothing, so it creates no configuration file and a never-saved configuration keeps showing no warnings.
- Saving a deployed host when no configuration was ever saved creates the file, and the Configuration tab then warns about its empty fields. Accepted: today the same happens, because targets are only stored by "Save configuration". No extra flag.
- The sub-page and the row state use only the warnings with prefix `targets.<id>.`. Warnings about other fields must not keep the sub-page open or appear in its list.
- The app quitting or locking between the two requests leaves a saved host shown as "Not deployed" (or with its earlier deployment settings). Nothing is inconsistent; saving again completes it.
- If the secret of a new host cannot be stored, the existing handler removes the host again. A secret that cannot be deleted does not make a removal throw (see "Removal"). After a removal that does throw, the handler still reads the host list and sets `fields.hostId` **only if the host is still there**; if the list cannot be read, it sets none. The error returned is the original secret error, not the removal's. A host that stayed is the one case where "the host is not created" cannot be met.
- If `update` with an id the page kept answers `NOT_FOUND`, the page drops the id, so the next "Save host" creates.

Rejected: a single combined channel. The core may not write tool data and a tool may not write host secrets, so it would need a new cross-module participant mechanism and would still write two files.

### Save configuration

`setConfig` keeps the stored `targets` and `confirmed` and ignores what the request carries for them. The check is inside the same queued read-modify-write, so a configuration save cannot overwrite a host save made meanwhile.

### Removal

- `HostsService` gets a removal listener beside the removal guard. It runs after `hosts.json` is written, before the secrets are deleted, and is awaited. A refused removal never reaches it.
- The certificate tool's listener removes `targets` and `confirmed` entries whose id is not in the host list.
- A listener failure is logged and does not turn the removal into an error (the host is already gone). The next unlock cleans up.
- The same holds for the host's secret: if it cannot be deleted after `hosts.json` is written, the failure is logged, the removal succeeds, and the clean-up at unlock removes the leftover.
- Deploy results of a removed host are not deleted; the certificate view filters `targets` and `hosts` to existing hosts, so the Run tab no longer shows it.
- Deployment (the start check, the hosts to process, and the "every target verified" rule that makes a version current) also counts only targets of existing hosts. A leftover from a failed listener therefore does not block "Deploy" until the next unlock. With no such target left, the existing "Add a deployment target first" refusal applies. Drop the leftover targets from the configuration snapshot **before** it is validated, or an invalid value of a removed host would still refuse the deployment.
- Both filters (view and deployment) apply only when the host list is known. If it is unreadable or missing, nothing is filtered: the Run tab shows the ids as today and deployment is refused as today.

### When the host list counts as unreadable

For the clean-ups below and the two filters above: `hosts.json` is damaged, cannot be opened, **or does not exist**. The store reads a missing file as an empty list, so `HostsService` needs a method for clean-ups that answers "unknown" for a missing file and never an empty list. Removing the last host writes an empty list, so the file exists then and clean-up works.

### Clean-up at unlock: deployment settings

In the certificate tool's `onUnlock`, only when nothing is left to convert:

- Remove `targets` and `confirmed` entries of hosts that do not exist. Nothing else is touched; if there is nothing to remove, nothing is written and no file is created.
- If the host list is unreadable (above), do nothing.
- Read the host list inside the configuration store's queued callback, after the configuration was read.
- Use the **same `ConfigStore` object** as the registered channels and the listener. Today `onUnlock` builds its own objects; two stores have two queues and can lose a write.

This detects the leftovers from the data itself rather than from `dataVersion`, so it also repairs a removal that was interrupted later. It is idempotent: one atomic write, repeated at the next unlock if it did not happen.

### Clean-up at unlock: host secrets

A core step, because tools cannot reach `host.*` secrets. It runs after every unlock and setup, beside the tools' `onUnlock`, independent of them.

- Order matters: **first** read the secret names, **then** the host list. A host is always written before its secret, so a name in the first snapshot whose host is missing from the later list belongs to a removed host, also when hosts are added meanwhile.
- Delete `host.<id>.*` for those ids only. Other names (`cert.*`) are never touched.
- Host list unreadable (above) or secrets file unreadable: do nothing.
- A failure (including a lock during the step) is logged and retried at the next unlock. It shows no message and does not fail the unlock.

## 3. Page

- `HostsPanel` (shared) keeps the list, the add/edit sub-page, the "Host key" and removal dialogs. It must not import from a tool: the certificate page passes in an extension that supplies the "Deployment" column, the "Deployment" form group, its save call, and what to do after the "Host key" dialog closes. The component is used by this page only.
- The `targets` tab no longer uses the configuration draft. The Configuration draft must still survive switching between "Configuration" and "Deployment targets" (keep that panel mounted or lift its state).
- List state needs `core:hosts:list` and `getConfig`; either failing shows the failure state.
- Row state, in this order: no target → "Not deployed"; a warning with prefix `targets.<id>.` → "Needs correction"; not confirmed → "Needs confirmation"; else "Commands confirmed".
- After a successful save: with warnings, stay on the sub-page (now "Edit host"); without, return to the list. In both cases open "Host key" when the saved host has no fingerprint, as today. When that dialog closes for any reason, or immediately if it is not needed, open the confirmation popup if the host has a target, no warning and no confirmation.
- The popup uses `confirmHostCommands` with the digest of the shown text (unchanged). A failure stays in the popup as an error. "View commands" has no confirm button.
- Remove the old "Deployment targets" and "Confirm commands" blocks, `withoutGoneHosts`, and the "A host was removed. Save the configuration..." warning.

### Stored secret

- The mask field component moves from the certificate page to `src/shared/ui` and serves both.
- Mask only when the selected authentication type equals the stored one and `secretIsSet`.
- Request: `secret` absent keeps, `''` removes, any other value replaces. `''` is new: the handler currently maps it to "keep", and the length check must skip it.
- The stored value is never sent to the page (unchanged).

## 4. Interface changes

| Change | Where |
|---|---|
| New `tool:cert:setHostTarget` (answers `NOT_CONVERTED` like the other channels) | certificate tool |
| `setConfig` no longer changes `targets` / `confirmed` | certificate tool |
| `secret: ''` removes the stored host secret; create and update errors carry `fields.hostId` when the record is stored and `fields.secret` when the secret failed | core host channels |
| Removal listener | `HostsService` |
| Certificate view and deployment count existing hosts only | workflow |
| Host list read that reports a missing file as unknown | `HostsService` |
| Removal of orphaned host secrets after unlock | core |

## 5. Compatibility and rollback

- Data written by the current version is read as is; digests are computed the same way, so confirmed hosts stay confirmed.
- Going back to the previous version works: the format is the same. Removed leftovers do not come back, and no version before this one needs them.
- Reset erases the same files as today; there is no new one.

## 6. Risks

- **Security.** The popup is the only confirmation path and shows exactly the text whose digest is stored. Secrets stay out of page reads and logs.
- **Partial save.** Covered in 2; visible to the owner.
- **Deletion based on the host list.** Putting an older, readable `hosts.json` back by hand would make the clean-up delete the settings and secrets of hosts added since. The app has no restore function; accepted.
- **Removal guard unchanged.** While a configured target has failed for the newest certificate, removing any target is refused; turning off "Deploy to this host" and saving still releases it.
- **Performance.** No new growth; the unlock check reads two small files.

## 7. Tests

- Fixture written by the current code: after unlock, settings and confirmations are identical.
- Leftover target and confirmation removed at unlock; other content byte-for-byte unchanged in meaning; nothing written when there is none; nothing removed when the host list is unreadable.
- Failing write of the target after a saved connection; second save creates no second host.
- Failing secret write on create: rollback succeeds (no id); rollback fails with the host still listed (id); rollback fails after the host left the list (no id, next save creates it).
- Failing secret write on update carries the id; a refused secret length carries none.
- Saving a not-deployed host on a fresh install creates no configuration file.
- Unreadable or missing host list: the certificate view is not filtered.
- Configuration save after a host save keeps targets, including a draft loaded before it.
- Removal: refused changes nothing; successful removes target and confirmation and the host leaves the certificate view; a failing clean-up is repaired at the next unlock.
- `secret` absent, empty, new.
- Missing and damaged `hosts.json` with targets and host secrets present: nothing is removed.
- Orphaned host secret removed at unlock; secrets of existing hosts and `cert.*` kept; a host created during the step keeps its secret.
- Deploy with a leftover target of a removed host proceeds for the existing targets.
- Configuration draft survives a visit to the targets tab and a host save.
