# Design: tool-secrets

## 1. Context

The owner wants the Namecheap API key and the Cloudflare token entered in the Namecheap and Cloudflare sections of Certificates > Configuration, and wants credentials modelled per account so that a second account needs no new storage format. The behaviour is fixed in `specs/tool-secrets/spec.md`, including its section "Rulings on QA and developer review". This document fixes the name rule, the write channel, the stored shapes, the conversion of existing data, and what is replaced in `ui-adjustments-5`.

## 2. Facts that shape the design

All from reading the code; nothing was run.

- `SecretsService` (`src/main/core/secrets.ts`) stores entries by name in `secrets.json`. The password-bound layer (`cipher` of `AuthService` in `src/main/core/auth.ts`) uses the name as associated data, so an entry cannot be renamed by moving its stored text to another name: it must be read under the old name and written under the new one, which needs the unlocked key and the keychain.
- The minimum length (6) is checked in `SecretsService.set`; the maximum (`MAX_SECRET_LENGTH`, 4096) is checked only in the `core:secrets:set` handler in `src/main/core-channels.ts`.
- A tool receives the whole `SecretsService` as `ToolContext.secrets` (`src/main/tools.ts`), so today a tool can read any name, including the host names `host.<id>.passphrase` and `host.<id>.password`. The only bound on tool names is the declared list `secretSlots`, and only the Settings page uses it.
- The run reads the names `cert.namecheapApiKey` and `cert.cloudflareToken` (`SECRET_NAMECHEAP`, `SECRET_CLOUDFLARE` in `src/tools/cert/workflow.ts`). The same two texts are the `key` of the declared slots in `src/tools/cert/index.ts`, and the core builds the Settings name as tool id, dot, key, which gives `cert.cert.namecheapApiKey`. `SLOT_NAME` in `src/main/core-channels.ts` allows one dot only, so `core:secrets:set` answers `UNKNOWN_SECRET` for that name. Read this way, the Settings page cannot store either credential in the current build. Unverified by a run; the developer confirms with one test that sends the real `certTool` slot name to `core:secrets:set`. The tests in `test/core-channels.test.ts` use a fake tool whose key has no dot, which is why they pass.
- The Settings > Secrets tab (`src/renderer/SecretsTab.tsx`) lists declared tool slots only. Host passphrases and passwords are entered in the host form (`src/shared/ui/HostsPanel.tsx`, field `secret` of `core:hosts:create` and `core:hosts:update`), not in that tab.
- The data migration of `data-encryption` runs in `AuthService.finishUnlock` only while the data format is below 2. An installation already at format 2 never runs it again. During it the state is not unlocked, every channel that needs the key answers `MIGRATING`, a lock request is remembered, and it is skipped while a hold is active.
- `JsonStore` (`src/main/core/json-store.ts`) puts a store into the error state when the file's `version` differs from the expected one, with the text that a reset is the only way out. `ConfigStore` (`src/tools/cert/config.ts`) expects version 1.
- Tool channels registered through `ctx.ipc.handle` need the unlocked state by default (`Dispatcher.add` in `src/main/dispatcher.ts`).

## 3. Decisions

### 3.1 Secret names: a tool owns every name under its id

Rule that replaces "a tool declares its secret names in advance":

- A stored name is `<owner>.<local name>`. The owner is a tool id, or `host` for the core's host secrets.
- A tool owns every name that starts with its own id and a dot, and no other name. The tool ids `host` and `core` are refused by `Registry.validate` (`src/main/registry.ts`), so a tool family can never overlap the host family.
- The local name is one or more segments joined by single dots. A segment is 1 to 64 characters of `A-Z a-z 0-9 _ -` and starts with a letter or digit. The whole stored name is at most 160 characters. Anything else is refused with `BAD_NAME` before the store is touched.
- A tool does not pass stored names. `ToolContext.secrets` becomes a per-tool object (built by the registry next to the per-tool `ipc` scope) that takes local names and adds the owner prefix itself: `has`, `get`, `describe`, `write`, `clear`, `deleteByPrefix`. A foreign name cannot be expressed through it. `deleteByPrefix` requires the prefix to end with a dot, so removing `namecheap.main.` cannot touch `namecheap.main2.`.
- `secretSlots` is removed from `ToolModule`, with `Registry.slots` and the slot branch of `kindOf` in `src/main/core-channels.ts`. One rule, not two.
- The Settings > Secrets page is removed (spec, "Removal scope"), and with it all three core secret channels: `core:secrets:slots`, `core:secrets:set` and `core:secrets:remove`. `src/renderer/SecretsTab.tsx` is the only caller of the three in `src`; host secrets are written through `core:hosts:create` and `core:hosts:update`. A channel that writes secrets and has no caller in the app is not kept. The host-name cases of `test/core-channels.test.ts` that use these channels go with them; the host form's own checks of the secret stay.

Rejected: keeping declared slots and adding families beside them (two mechanisms for one question, and the declared one would have no user); letting the tool keep the whole `SecretsService` and trusting it to use its prefix (the declared list was the only bound; without it the bound must be enforced in one place).

Names of this change, local to the tool `cert`:

| Credential | Local name | Kind |
|---|---|---|
| Namecheap API key of account `<id>` | `namecheap.<id>.apiKey` | `apiKey` |
| Cloudflare token of account `<id>` | `cloudflare.<id>.token` | `apiKey` |

An account id is 1 to 36 characters of `a-z 0-9 -`, starts with a letter or digit, and is unique within its provider's list. `main` and a later generated UUID both fit. Conflicts between accounts are impossible because the id is a whole segment between two dots.

### 3.2 One implementation of the write rules

`SecretsService` gets the only implementation of both rules; every channel that writes a secret goes through it.

- Length: `SecretsService.set` checks 6 to 4096 characters (the maximum moves there from the channel handler). Messages are the existing fixed texts and never contain the value.
- Never returned: `write(name, value, kind)` stores the value and returns the status object only (`isSet`, and `last4` under the existing rule); `clear(name, kind)` deletes and returns the status. The host path of `src/main/core-channels.ts` and the per-tool object both call these.
- The host form's handlers in `src/main/core-channels.ts` keep a check of the same two limits before they change the host record, so that a refused secret leaves no changed host behind. It uses the constants of `SecretsService` and answers a field error; the store's own check still runs on the write.
- A value of 6 or more characters is registered with the redactor before the file is written, so a write failure whose message quoted the value would still be cleaned by the dispatcher.

### 3.3 Write channel: tool channels

Superseded by the change `ui-adjustments-6` (its design section 3.4): the two channels below are removed and credentials travel with `tool:cert:setConfig`. The text below describes the state before that change.

Two channels of the tool, `tool:cert:setCredential` and `tool:cert:clearCredential`.

- Payload: `provider` (`namecheap` or `cloudflare`), `accountId`, and for set `value`. Answer: the status of that one credential. Nothing else: no configuration, no other credential.
- The handler reads the configuration, refuses an account that is not in that provider's list with `UNKNOWN_ACCOUNT` and the text "The account does not exist.", then calls `write` or `clear` of 3.2. With no saved configuration the read gives the empty configuration, which contains `main` (3.4), so a key can be stored first.
- The channels need the unlocked state through the dispatcher's default, so locked and migration answers are the existing ones.
- Allowed while a run is not finished, as the Settings page is today.
- `getConfig` keeps returning the statuses, now per provider and account: `credentials: { namecheap: { <id>: status }, cloudflare: { <id>: status } }`.

Rejected: extending `core:secrets:set`. Which names are valid depends on the accounts in the tool's configuration, so the core would have to ask the tool on every call. The shared part is the implementation in 3.2, not the channel.

Renderer: the typed value lives in state of its own input only, never in the configuration draft and never in the `setConfig` payload. It is cleared after a successful save and kept after a failed one.

### 3.4 Stored shapes

Configuration, version 2 (`CertConfig` in `src/tools/cert/config.ts`). The objects `namecheap` and `cloudflare` are replaced by:

| Field | Content |
|---|---|
| `namecheapAccounts` | list of `{ id, baseUrl, apiUser, userName, clientIp }` |
| `cloudflareAccounts` | list of `{ id, baseUrl }` |
| `namecheapAccountId` | id of the Namecheap account this certificate uses |
| `cloudflareAccountId` | id of the Cloudflare account this certificate uses |

All other fields are unchanged; `zoneId` stays at the top level because it belongs to the certificate's zone. The empty configuration has one account `main` in each list, with the default URLs, and both references set to `main`.

Validation adds: both lists are non-empty, ids follow 3.1 and are unique per list, each reference names an entry of its list. Field error keys of account fields become `namecheap.<id>.<field>` and `cloudflare.<id>.<field>`. Every reader obtains the account through two functions in `config.ts` that resolve the reference; the workflow, `NamecheapClient` and `CloudflareClient` receive the resolved account and do not read the lists.

While a run is not finished, `ConfigStore.save` keeps the stored values of the two references and keeps the list entries the run records, in addition to the fields it keeps today. The other fields of an account stay editable as today.

Run record (`Run` in `src/tools/cert/workflow.ts`): new field `accounts: { namecheap: string; cloudflare: string }`, written when the run starts from the configuration's references. Every later step resolves the accounts by these ids, not by the references. An id that is not in the configuration stops the step with the error "The account of this run no longer exists." A run file without the field (a run started before the update) is read as `main` for both; the file is not rewritten for that and its version number does not change.

Service-level functions with no screen in this change, needed by the spec's tests of two accounts: the credential names for a provider and account id, and removal of all credentials of one account by prefix.

### 3.5 Conversion of existing data

No new data format number. The format number is part of the wrapping of the data key; a new number would change the most sensitive write of the app for a conversion that touches one tool's two files. Completion is derived from the data itself: the conversion is finished when the configuration has version 2 and neither old name exists.

Where it runs: two new optional functions of `ToolModule`, called by the core from `AuthService.finishUnlock` at every unlock and password setup when the data format is 2 (also right after a data migration that just reached 2). Nothing is called while the format is 1.

1. Check, `upgradeNeeded(ctx)`: reads only, answers yes or no. The core calls it after the key is known and before the state becomes unlocked, inside the key scope described below, but without setting the `migrating` flag and without sending a state event. Callers outside the scope get the locked answer during it, exactly as in a locked app. When every tool answers no, the unlock continues as today: the sequence of states and events is the one before this change, later by the time of the check (for `cert`: one read of `secrets.json` and one of `config.json`). A check that throws does not open the window for that tool and is not an answer: the tool's own state stays as it was before the check (for `cert`: "not converted", see below), and the unlock continues.
2. Conversion, `upgradeData(ctx, env)`: called only when at least one check said yes and no hold is active. The core sets the `migrating` flag and sends the state event as the data migration does, so the state is not unlocked, channels answer `MIGRATING` and a lock request is remembered; when the conversion ends the flag is cleared and the unlock continues. With a hold active the conversion is not called and the flag is not set.

What the conversion receives, and why it is neither blocked by the gate nor a way around it: `AuthService.key` already lets the key be used by code that runs inside its `migrationScope` (an async-context mark set by the core around the migration call) and refuses everybody else while `migrating` is set. The core calls both functions inside that same scope. So the conversion uses the ordinary objects and no special one:

- `ctx` is the tool's normal context. `ctx.secrets` is the per-tool object of 3.1: read, write and delete by local name, old and new names alike, since both are in the tool's family. `ctx.data` seals and opens the tool's files, here `config.json` under its normal role.
- `env` has two functions with the meaning they have in `MigrationEnv`: `at(point, role)` fires a stop position, `attempt(role, work)` runs one item and records a failure under `role` in the conversion's failure list while the other items continue.
- The conversion builds its own store objects for `config.json` and does not use the tool's long-lived `ConfigStore`, so no error state from reading a version 1 file outlives the window.
- The scope is carried by the async context only. Work that the conversion starts must be awaited inside it; nothing is handed to timers or queues created outside. A test proves both directions: inside the window a secret write of the conversion succeeds while a tool channel call made at the same time is answered `MIGRATING`.

State of the tool: `cert` keeps one in-memory flag "not converted". It is set to true at app start and at the start of every check, and becomes false in two places only: when the check has established the answer no, and when the conversion ends without a failed item. While it is true every `cert` channel answers `NOT_CONVERTED`. The expiry check (after unlock and daily) is not affected by the flag: `checkExpiry` in `src/tools/cert/reminder.ts` reads the certificate's `meta.json` and its own reminder state, neither the configuration nor a secret, and neither file is touched by the conversion. This covers all cases with one rule: format 1 (no check ran), a hold (check said yes, conversion not called), failed items, and a check that threw.

What the `cert` check establishes, per file:

| Found | Meaning for the check |
|---|---|
| `config.json` missing, or it opens and parses with version 2 | configuration needs nothing |
| `config.json` opens and parses with version 1 | yes |
| `config.json` is there but does not authenticate, is not JSON, or has another version | configuration needs nothing: this is damage, not an old version, and the normal store reports it after unlock as today |
| reading `config.json` fails for another reason (an input or output error, the key refused) | the check throws |
| `secrets.json` read: an old name is present | yes |
| `secrets.json` read: no old name | secrets need nothing |
| `secrets.json` is damaged | secrets need nothing: nothing can be moved, and the secrets store reports the damage as today |
| reading `secrets.json` fails for another reason | the check throws |

The answer no needs both files to need nothing. So a version 1 configuration can never reach the normal store with the flag false: either the check read it (yes), or the read failed (thrown, flag stays true). The reset note can then appear only for a file that really is damaged, which is its purpose. A check that throws at every unlock leaves the tool at `NOT_CONVERTED` with no status bar text; the cause is written to the log (redacted).

Steps of the `cert` tool, in this order:

1. Namecheap key, then Cloudflare token, each independent of the other. Old name O (`namecheapApiKey`, `cloudflareToken`), new name N (the `main` names of 3.1):
   - O absent: nothing to do. If N is absent too, the credential stays "not set".
   - O present: O is the source until N is verified. Read O. If N is present and reads back equal to the value of O, delete O. In every other case (N absent, N does not read, N reads a different value) write N from the value of O, read N back and compare, then delete O. Never the reverse order. O is deleted only after N was read equal to it in the same pass.
   - O present and O cannot be read: the item fails and both names stay. Nothing else can be done, because N cannot be verified against it.
   - Any failure leaves both names as they are and records the item as failed; the other key and the configuration still proceed.
2. Configuration: when the file has version 1, build version 2 (one account `main` per provider from the old `namecheap` and `cloudflare` objects, both references `main`, all other fields copied) and replace the file in one atomic write. A missing file or a version 2 file is left alone.

Convergence: every step starts from what is stored, so running it again after any stop changes nothing more than what was left. A new name never wins over an existing old one by merely being readable: a damaged or half-written new entry would otherwise replace a correct key. This loses no key the owner typed, because the owner cannot write the new name while the old one exists: an old name makes the check answer yes, which sets the "not converted" flag, and with the flag true the write channels answer `NOT_CONVERTED`. The flag becomes false only after the old name is gone.

Known limitation: an old entry that can never be read (for example the keychain key that encrypted it is lost) fails at every unlock, and the certificate tool stays at `NOT_CONVERTED` until a reset. It is accepted for this change because the Settings page of the earlier versions could not store either credential (fact in section 2), so an installation is not expected to hold an old name at all; the README names it with the other limitation.

Answers of the tool channels around the window: inside it the caller is answered `MIGRATING` (the lock guard of the dispatcher answers before the tool's handler runs); after it, with the flag true, `NOT_CONVERTED`.

Failure injection points, added to `MigrationPoint` in `src/main/core/migration.ts` and fired through the existing hook with the new stored name (or `cert/config.json`) as the role:

| Point | Fires |
|---|---|
| `upgrade:key:new-written` | after N is written |
| `upgrade:key:verified` | after N read back equal |
| `upgrade:key:before-old-removed` | before O is deleted |
| `upgrade:key:after-old-removed` | after O is deleted |
| `upgrade:config:before-write` | before the version 2 file replaces the old one |
| `upgrade:config:after-write` | after it |

The four key points fire once per provider, so there are ten stop positions. For each, a test stops there, starts again, unlocks, and checks: the value reads once under N, O is absent, the configuration has version 2 with `main`, and the other credential is untouched.

Failed items (not stops): old entry cannot be read, keychain not available, write refused, read-back differs, old name cannot be deleted, configuration cannot be written. They are collected in a second list of `AuthService`, separate from the encryption failures, and returned in the auth status as a count and the item names (stored names and file roles, never values). The status bar text is not an event sent from the window. It is produced the way the encryption note is today: `src/renderer/Root.tsx` reads the auth status after the state event that announces the unlocked state and, when the count is above zero, passes "Some data could not be converted. It will be retried at the next unlock." to the app as its first status bar message. So it can only appear after the window has ended and the state is unlocked. Both notes cannot be due at once, because the conversion does not run at format 1. A conversion skipped by a hold has an empty list and shows nothing. The list is emptied at the start of the next conversion.

After the window: only the new names are read. `ConfigStore` expects version 2. While the tool's "not converted" flag is true, nothing reads the version 1 file through the normal store, so it is never reported as damaged: the cert channels answer `NOT_CONVERTED` with "Certificate data was not converted yet. Lock and unlock the app to try again.", and no run can start. The page shows that sentence where it shows a configuration load failure today and never the reset note. This also holds while the data migration of `data-encryption` has failed files (format still 1): the certificate tool is not usable until that migration and this conversion both succeed. Accepted, because both are retried at every unlock and the alternative is a second code path that converts plain files.

Reset and password setup need no change: `eraseAppData` and `SecretsService.clearAll` delete `secrets.json` as a whole.

### 3.6 What is replaced in ui-adjustments-5

- Design decision 3.1 of `ui-adjustments-5` ("Stored shape and main process stay as they are") is superseded by 3.4 here. Its decision 3.2 stays: the checkbox state and the "Command user name" text remain separate renderer state, read from and assembled into the fields `apiUser` and `userName` of the account entry instead of the `namecheap` object.
- The two status sentences that point to the Secrets tab and the note "Both are entered in the Secrets tab." are replaced by the inputs and status lines of this change.
- Tests that assert the replaced texts or build the old shapes, to be listed case by case by the developer in `tasks.md`: `test/ui/cert-config-sections.test.tsx`, `test/ui/cert-tabs.test.tsx`, and every test that builds the `getConfig` answer with the `secrets` object or a configuration with `namecheap` and `cloudflare` objects (`test/ui/cert.test.tsx`, `test/ui/cert-hosts.test.tsx`, `test/ui/lock.test.tsx`, `test/ui/adjustments.test.tsx`, `test/redesign/ui.test.tsx`, the tests under `test/cert`). Tests of the removed slot mechanism: the slot cases of `test/core-channels.test.ts`, `test/registry.test.ts`, `test/auth-channels.test.ts`, `test/ui/secrets.test.tsx`, and the `secretSlots` assertion of `test/cert/index.test.ts`.

## 4. Impact

- Core: `src/main/core/secrets.ts` (length rule, `write`, `clear`), `src/main/tools.ts` (per-tool secrets object, `upgradeNeeded`, `upgradeData`, no `secretSlots`), `src/main/registry.ts` (reserved ids, builds the per-tool object, collects the two functions), `src/main/core-channels.ts` (the three secret channels removed), `src/main/core/auth.ts` (the check and the conversion call, the second failure list in the status), `src/main/core/migration.ts` (points), `src/main/index.ts` (wiring), `src/shared/ipc.ts` and `src/shared/api-types.ts` (types, note text).
- Tool: `src/tools/cert/config.ts`, `src/tools/cert/index.ts`, `src/tools/cert/workflow.ts`, `src/tools/cert/namecheap.ts` and `src/tools/cert/cloudflare.ts` callers, a new conversion module, `src/tools/cert/ui/Page.tsx`.
- Renderer: `src/renderer/SecretsTab.tsx`, its tab in the Settings view, its test and the capture scenario `secrets` are removed; `src/renderer/Root.tsx` shows the conversion note.
- No new dependency.

## 5. Compatibility and rollback

- Forward: automatic at the first unlock after the update, as in 3.5.
- Going back to an older build on the same data folder is not supported. An older build expects configuration version 1 and the old names: it would show the certificate configuration as damaged, with the text that offers a reset, and both credentials as not set. The data is intact; a reset would destroy it. The README states: after this update do not start an older build on this data folder, and do not reset when an older build shows that message.
- Rollback of the code before release: revert the change; data folders already converted need the new build.

## 6. Risks

- Security: the write path gets a second entry (the tool channels). It is bounded by 3.2 (one implementation) and 3.1 (a tool cannot name a foreign secret). No read path to the page is added. The canary scan of the spec is the check.
- A tool that held the whole secret store loses access to host names. The `cert` tool uses only its own names today (`src/tools/cert/index.ts`), so nothing breaks; SSH reads host secrets inside the core.
- The conversion runs inside the unlock. A slow keychain makes that unlock slower by two reads and two writes, once.
- The certificate tool is blocked while a conversion item has failed (3.5). The failure is shown and retried at every unlock.
- The model carries lists with one entry and no screen to add a second. This is the owner's stated wish; the cost is the configuration version change and the readers going through the two resolving functions.

## 7. Tests

Besides the scenarios of the spec:

- Name rule: a tool object refuses an empty segment, a leading or trailing dot, a segment over 64 characters, a name over 160 characters, and characters outside the set; `Registry` refuses the tool ids `host` and `core`; `deleteByPrefix` without a trailing dot is refused; a tool object never reads or deletes a `host.` name.
- Length rule at the service: 5 and 4097 characters refused, 6 and 4096 accepted, through both the host path and the tool path.
- Write channels: unknown provider, unknown account, locked, migration in progress; the answer holds the status only.
- Conversion: the ten stop positions of 3.5; each failed item; both names present with an equal new one (old deleted, new untouched); both present with a different new one (new rewritten from the old value, then old deleted); both present with an unreadable new one (same); old present and unreadable (failed item, both names unchanged); neither present; configuration missing; second unlock changes nothing (file bytes of `secrets.json` and `config.json` equal before and after); skipped while a hold is active and while the format is 1, with `NOT_CONVERTED` from every `cert` channel in both cases.
- Unlock with nothing to convert: the recorded sequence of state events and auth status answers equals the sequence recorded without the two functions; the `migrating` flag is never observed as set.
- Check outcomes: each row of the table in 3.5; in particular a version 1 configuration whose read fails once leaves every `cert` channel at `NOT_CONVERTED` with no reset note, and the next unlock with a working read converts it; a configuration that does not authenticate gives the damaged message, not `NOT_CONVERTED`.
- Expiry reminder: with the flag true (failed item, and thrown check) a certificate close to expiry still produces the notification and the tray state.
- Removed channels: `core:secrets:slots`, `core:secrets:set` and `core:secrets:remove` are answered as unknown channels and are absent from the dispatcher's channel list, which is the allow list of the window.
- Gate: during the conversion a tool channel call is answered `MIGRATING` while the conversion's own secret write succeeds; during the check a call is answered as locked.
- Conversion note: with a failed item the auth status after unlock carries the count and names, and the status bar shows the sentence; no status event is sent before the unlocked state.
- Run: accounts recorded at start; a run file without the field resumes as `main`; missing account stops with the error text; references and recorded entries kept by `ConfigStore.save` while a run is not finished.
- Two accounts at service level: credentials of a second account are written, read and removed without changing the first.
