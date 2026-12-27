# Design: data-encryption

## 1. Context

Sources read: `proposal.md`, `specs/data-at-rest/spec.md` (including the five "Rulings on ..." requirements), `tasks.md`, `questions.md`, `review.md` of this change; `src/main/core/json-store.ts`, `logs.ts`, `auth.ts` (setup, unlock, reset, change password, holds, the key gate, `cipher`, `wrap`, `exclusive`), `secrets.ts`, `hosts.ts`; `src/main/context-bridge.ts`, `src/main/tools.ts`, `src/main/tool-list.ts`, `src/main/index.ts`, `src/main/core-channels.ts`; `src/renderer/Root.tsx`; `src/tools/cert/store.ts`, `config.ts`, `reminder.ts`, `index.ts`, and the run files in `workflow.ts`.

No new dependency: everything uses `node:crypto` and `node:url`. Statements not checked by running code are marked "unverified".

Where this document and an older sentence of the spec differ, the spec's own later rulings ("developer re-review", "QA re-review") already say that this document decides: key separation, the month index, the delete list, the time bound.

## 2. What exists today

- The data key is 32 random bytes, wrapped (AES-256-GCM, no associated data) by a key derived from the password with scrypt, stored in `auth.json`. It is in memory only while unlocked, or while a hold keeps it after a lock.
- `AuthService` offers one primitive: AES-256-GCM with the data key, a random 12-byte nonce per call, a caller-given name as associated data; the result is nonce, ciphertext, tag. Access to the key goes through one gate: allowed when unlocked, or when the caller runs inside the call chain of an active hold; otherwise it throws the `LOCKED` error. Secrets and private keys use it.
- Without a password the interface shows only the set-password screen (`src/renderer/Root.tsx`); no data view is reachable.
- `JsonStore` is the atomic JSON file used by every store. It writes a temporary file in the same folder and renames it. It has one test hook (`beforeRename`).
- Logs are append-only text files, one JSON line per entry: one file per operation and one index file per month. Only the certificate tool starts operations (checked: no other caller of `startOperation` outside `logs.ts`).
- Certificate versions are stored under a folder named by the domain; certificate and chain files are plain with mode 0644; the private key file is encrypted.
- Services that own stores are created in `src/main/index.ts` before `AuthService`.
- The expiry reminder runs from the tool's `onAppStart` hook and reads version metadata while the app is locked.
- The app does not ask for the single-instance lock (checked: no use in `src`).

## 3. Keys, primitive, entry point

### 3.1 Keys

- File content and log lines are encrypted with the data key itself, through the existing primitive. No second content key.
- Name key (only for folder identifiers): HKDF-SHA-256 with the data key as input key, an empty salt, the info bytes of the ASCII text `hangar6/name-id/v1`, output 32 bytes. It is created and wiped together with the data key and used only for HMAC-SHA-256.
- Because every use of the data key authenticates a different associated-data prefix (section 4), a ciphertext made for one purpose never verifies for another. The existing name-based `cipher` refuses names that start with `H6ENC` or `H6LOG`.

### 3.2 Entry point and late wiring

One data cipher object with a fixed identity is created first in `src/main/index.ts`, in the same way as the bridge in `src/main/context-bridge.ts`. Every store and the tool context receive this object. It offers: seal (role, bytes), open (role, bytes), seal and open for log lines, name id (text), the status, and the write tracking of section 8.

- In production it starts refusing: until `AuthService` is initialized and installed behind it, every call throws `LOCKED`. The creation order in `src/main/index.ts` does not change.
- `AuthService` is the implementation. Its gate decides per call, so the hold rule applies to files and logs exactly as to secrets.
- For unit tests that build a service without `AuthService`, the constructor default is a pass-through implementation. A test of the wiring asserts that production never uses it.
- The tool context keeps `cipher` and gains the data cipher. A tool never sees a key.

Gate result per state:

| State | seal, open, name id, `cipher` |
|---|---|
| No password | `LOCKED` (no key exists; stores cannot read or write; setup comes first) |
| Locked, caller inside an active hold | allowed |
| Locked otherwise | `LOCKED` |
| Migration running, caller is the migration | allowed |
| Migration running, any other caller | `MIGRATING` |
| Unlocked | allowed |

### 3.3 Single instance

The app takes Electron's single-instance lock at start and quits when it does not get it. Reason: two processes running the migration, or one appending to a month index while the other rewrites it, lose data. Alternative considered: a lock file in the data folder; rejected because Electron already provides the lock. The lock is requested after the data folder path has been set (the lock is per data folder, so a smoke run in a temporary folder does not collide with a running app). On the `second-instance` event the running app shows its window.

## 4. Formats (exact bytes)

### 4.1 Sealed file

```
offset 0   5 bytes   ASCII "H6ENC"                      (48 36 45 4E 43)
offset 5   1 byte    format version, value 0x01
offset 6   12 bytes  nonce, random per write
offset 18  n bytes   AES-256-GCM ciphertext of the content
last 16    16 bytes  authentication tag
```

- Key: the data key.
- Associated data: the 6 header bytes followed directly by the UTF-8 bytes of the role. No separator, no length field (the header length is fixed).
- Role: the path of the file relative to the app's data folder, with `/` as separator, exactly as on disk. Examples: `hosts.json`, `secrets.json`, `cert/config.json`, `cert/reminder.json`, `cert/runs/<run id>.json`, `cert/certs/index.json`, `cert/certs/<domain id>/current.json`, `cert/certs/<domain id>/<version>/meta.json`, `cert/certs/<domain id>/<version>/cert.pem.enc`, `cert/certs/<domain id>/<version>/fullchain.pem.enc`.
- The data cipher object computes the role from an absolute path and the data folder root it was created with, so a tool (whose folder is `<data folder>/<tool id>`) does not build roles by hand.
- A file at another path fails authentication. Only header, version and nonce are plain.
- A plain JSON file starts with `{` (after optional white space), never with `H6ENC`.
- A version byte above 1 is "unknown format": error state, never overwritten.

### 4.2 Log line

One entry is one text line: the two ASCII characters `1.` followed by standard base64 (with padding) of nonce (12 bytes), ciphertext, tag (16 bytes), then a line feed. The plaintext is the UTF-8 JSON text of the entry as today, redacted before sealing as today. A plain old line starts with `{`.

- Key: the data key.
- Associated data, operation file: the UTF-8 bytes of `H6LOG1 op <operation id> <n>`, with single spaces, where `<n>` is the zero-based position of the line in the file written as decimal ASCII digits without leading zeros. Example for the third line: `H6LOG1 op 2026-12-0123456789ab 2`.
- Associated data, month index: the UTF-8 bytes of `H6LOG1 index <YYYY-MM>`. No line number.

Operation file: it is created by one writer object and never reopened for writing, so the writer keeps the counter; the number is assigned and the line sealed inside the logging call, in call order, before the append is queued. The counter advances only after a successful seal; after a failed append the writer refuses all later lines (existing behavior), so numbers always equal positions. A changed, moved, duplicated or reordered line, or a line removed from the middle, fails; that operation then reads as an error; other operations are unaffected. Lines cut off the end are not detected.

Month index: start and end entries of several operations interleave and, after a failed migration, sealed lines follow plain ones, so a position cannot be fixed at write time. A changed line or a line copied from another month fails; removing or reordering whole lines is not detected (ruled known limit). A failing line makes that month's listing an error.

Reading a page: skipped lines are counted, not decrypted; only the lines of the page are opened, each with its position. Reading stops after the page, as today. Listing operations opens the whole month index.

### 4.3 JsonStore modes

- Plain mode: only `auth.json`.
- Sealed mode (role and data cipher given):
  - Write: serialize, seal, then the existing temporary file, sync and rename. The temporary file holds sealed bytes only. A gate error (`LOCKED`, `MIGRATING`) fails the write; nothing is written.
  - Read, file with the header: open it. A gate error is passed on and does not set the error state. Authentication failure, unknown format version, or content that is not the expected JSON sets the existing error state: shown, never overwritten, never treated as empty. Other stores keep working.
  - Read, file without the header: the gate is asked first (so a locked app reads nothing). Then, if the data format is 1 (section 6.1), the file is parsed as old plain JSON and the next write seals it; if the data format is 2, the store enters the error state and the file is neither read nor migrated.
  - Missing file: empty, as today.
- Stores keep no decrypted copy between calls (they read the file on each call today; this stays).

### 4.4 Certificate files

- Certificate and chain are sealed files named `cert.pem.enc` and `fullchain.pem.enc`. The old names `cert.pem` and `fullchain.pem` are plain leftovers by definition.
- Private key files and run key files keep their present encryption, file names and associated names (the name still contains the domain text exactly as passed today; it is not on disk). Changing it would make existing keys unreadable.
- Version folders keep their time stamp names.
- Every data file is created with mode 0600 and new folders with 0700; the migration sets 0600 on files it does not rewrite.

### 4.5 Domain identifier and index

- Normalization, one function in the certificate tool used for new names and for old folder names in the migration: trim, lower case, remove one trailing dot; if the text starts with `*.`, keep that prefix as written and convert the rest; convert internationalized names to ASCII with `domainToASCII` of `node:url`; if the conversion returns an empty text, keep the lower-cased text.
- Identifier: HMAC-SHA-256 with the name key over the UTF-8 bytes of the normalized domain; the first 16 bytes as 32 lower-case hex characters. It depends on the data key only, so a password change keeps all names.
- Index: sealed `JsonStore` at `cert/certs/index.json`, content `{ "version": 1, "domains": { "<id>": "<normalized domain>" } }`. Used only to list domains; a folder is found by computing the identifier. A damaged index is an error state and is not rebuilt. The certificate store keeps one long-lived store object for the index, because the serialized read-modify-write only holds within one object.
- Write order for a new domain: add the index entry (serialized read-modify-write), then create the folder and its files. A crash in between leaves an entry without a folder; listing skips it and the next store for that domain completes it. A folder without an entry cannot result from this order; if found it is ignored, never deleted.
- A folder name in `cert/certs` that is not 32 lower-case hex characters is an old plain-named folder. While one exists, the certificate store refuses reads and writes with `MIGRATING` (this only happens after a failed migration). This prevents new versions being written beside versions that are still in the old folder.

## 5. Locked, holds, reminder

- Locked: every store call fails at the gate with `LOCKED`; nothing is decrypted. An attempt to start or write a log while locked without a hold fails the same way and writes nothing (dropped).
- Hold: the holder's call chain reads and writes run state, hosts, configuration and logs. When the hold ends or reaches 2 hours, the next access fails with `LOCKED`; the run stops at its last saved state and continues through the existing recovery after unlock, without issuing again.
- After-unlock hook: the tool contract gains `onUnlock(ctx)`. The core calls it for every loaded tool after each successful unlock and each successful setup, after the migration of that call has ended (with or without failures) or when none was needed, never while locked. Errors are caught and logged.
- The certificate tool checks expiry in `onUnlock`. Its daily timer is still created once in `onAppStart`, which reads nothing; a tick while locked or during a migration gets a gate error and is skipped silently. The reminder state is a sealed store; the existing "once per day" rule is unchanged.
- The core sets the tray to its default state at every lock.

Reminder options considered: (a) only when unlocked (ruled; no plain data); (b) one plain date without a domain in `auth.json` (tells a reader when a certificate expires); (c) keep the date in memory after the first unlock (contradicts discarding decrypted data on lock). Chosen: (a).

## 6. Migration

### 6.1 Data format number

- `auth.json` (store version stays 1) gets an optional field `dataFormat`. Absent means format 1: plain data files may exist, key wrapped as today without associated data. The value 2 means sealed only, and the key is then wrapped with the associated data bytes of the ASCII text `hangar6/dek-wrap/data-format/2`.
- Any other value, or a value that does not match the wrapping, makes the unwrap fail, which is reported as a wrong password. So the number cannot be edited to make plain files acceptable again.
- Format 2 is written only by a migration in which every step succeeded. Change password wraps with the current format and reads no data file.

### 6.2 When and where it runs

- Inside the unlock call when the format is 1, and inside every setup call, after the password is verified (or the key created) and before the state becomes unlocked. The call returns when the migration has ended. It runs inside the serialized queue of `AuthService` (`exclusive`), so the password-derived key is simply still in scope when format 2 is written, and is wiped at the end of the call as today.
- It does not start while any hold is active (a run is still working after a lock); it is then skipped and tried at the next unlock. A hold cannot start during it, because a hold needs the unlocked state.
- Blocking rule (chosen: refuse, not queue): while it runs, the gate answers `MIGRATING` to every caller except the migration itself. Data channels of the core (hosts, secrets, logs, SSH actions that read hosts or secrets) and of the certificate tool, tool background tasks and log writes all reach the gate, so none reads or writes a data file concurrently and no write is half-applied: a refused write changes nothing and its caller gets the error. Before the migration starts nothing can be in flight: the app was locked or had no password, and no hold exists.
- Setup, unlock, change password and reset arriving during a migration are refused with `MIGRATING` before they enter the queue.
- Error: code `MIGRATING`, message `Data migration in progress. Try again in a moment.` The channel layer passes the code to the interface like `LOCKED`.
- Precedence: during a migration the state is still locked or "no password", so the existing lock guard of the dispatcher (`installLockGuard` in `src/main/auth-channels.ts`) would answer `LOCKED` first. The lock guard and the auth channels therefore check `migrating` first and answer `MIGRATING`; the gate does the same for background tasks and log writes.
- A lock request that arrives during a migration (system lock or suspend) has no effect at that moment; it is remembered, and when the migration ends the app locks at once instead of becoming unlocked. `onUnlock` is not called in that case.
- The failed-file report carries the roles of the failed files (paths, no content) for the status bar; it is kept in memory only.
- Interface: the auth status gains `migrating` (true or false) and `migrationFailed` (count of failed files of the last run); the existing state event is sent when either changes. While `migrating` is true the lock screen and the set-password screen keep their form disabled and show `Encrypting existing data. Keep the app open.` After a run with failures the status bar shows `Some existing data could not be encrypted. It will be retried at the next unlock.`
- Before writing format 2, `auth.json` is read again and its salt and wrapped key are compared with the ones used by this call; on a difference format 2 is not written and the run counts as failed.

### 6.3 Steps

The migration works on bytes: it never parses JSON, so a damaged plain file is sealed as it is and its store reports the damage afterwards. A file that already has the sealed header is left untouched and not opened. Every step is repeatable.

1. Remove stale temporary files (the store's temporary-file name pattern) in the data folder's top level, the tool folders and the logs folder.
2. Fixed files and run files (`hosts.json`, `secrets.json`, `cert/config.json`, `cert/reminder.json`, each `cert/runs/*.json`), each as "replace in place":
   1. write the sealed bytes to a temporary file in the same folder, sync;
   2. read the temporary file back, open it, compare with the plain bytes;
   3. rename the temporary file over the plain file (this removes the plain version atomically), sync the folder.
   A crash before the rename leaves the plain file and a stale temporary file; after it, the sealed file.
3. For every plain-named folder in `cert/certs`:
   1. compute the identifier of the normalized folder name and add the index entry;
   2. `current.json` and every `meta.json`: replace in place, with the role of the final path (identifier, not the old name);
   3. every `cert.pem` and `fullchain.pem`: write the sealed file under its new name (temporary file, sync, rename), read it back, open and compare, then delete the plain file. If both exist at a re-run: a sealed file that opens and equals the plain one wins and the plain one is deleted; otherwise the sealed one is written again;
   4. rename the folder to the identifier, sync the parent. If the target exists (two old folders that normalize to the same name), the version folders are moved into it one by one and the old folder removed when empty.
   A crash anywhere leaves either the old-named folder (processed again) or the new one with its index entry; never a folder without entry.
4. Logs, per month folder: each operation file and then the index are streamed line by line into a sealed temporary file (plain lines sealed with their position, already sealed lines copied), read back and compared line by line, then renamed over the original.
5. Set mode 0600 on the remaining data files.
6. If no step failed: write `dataFormat` 2 with the re-wrapped key. Otherwise the format stays 1, the failed file count is reported, the remaining plain files stay (ruled exception), and everything runs again at the next unlock. A failure of one file does not stop the others, except that a failure inside a domain folder skips that folder's rename.

### 6.4 Setup order

1. Secrets rule of `password-protection`: delete `secrets.json` (not an empty write, which would need a key).
2. Create the data key, write `auth.json` in format 1, keep the state at "no password" until step 3 has ended.
3. Run the migration; then the state becomes unlocked and `onUnlock` is called.

An interrupted setup leaves format 1 and is completed by the migration of the next unlock. Sealed files left from an earlier password (for example after `auth.json` was deleted by hand) cannot be opened with the new key: they are left untouched and their stores report the damage; a reset clears them.

### 6.5 Failure injection hooks

The migration takes an optional `hooks` argument: `{ at?: (point: MigrationPoint, path: string) => void | Promise<void> }`. `path` is the role of the file or folder concerned. If the function throws an instance of the exported class `MigrationAbort`, the whole run stops at once without cleanup (a simulated crash); any other error counts as the failure of that file. Points:

| Point | Called |
|---|---|
| `temp-cleanup:after` | after step 1 |
| `file:sealed-written` | after a sealed temporary or new-named file is written and synced |
| `file:verified` | after it was read back and compared |
| `file:before-plain-removed` | just before the rename over the plain file, or before the plain file is deleted |
| `file:after-plain-removed` | just after |
| `index:before-write` / `index:after-write` | around adding a domain's index entry |
| `folder:before-rename` / `folder:after-rename` | around renaming a domain folder |
| `log:sealed-written`, `log:verified`, `log:before-replace`, `log:after-replace` | the same four moments for an operation file or a month index |
| `format:before-write` / `format:after-write` | around writing `dataFormat` 2 |

`JsonStore` keeps its `beforeRename` hook; it now fires with a sealed temporary file present.

## 7. Fail closed and the message

Unchanged wording from the spec, used in the status bar and in the affected view: `<store name> data cannot be read (damaged or altered). A reset erases all data and is the only way to start again.` Store names: `Hosts`, `Secrets`, `Certificate configuration`, `Certificate run`, `Certificate`, `Certificate index`, `Reminder`, `Log`.

## 8. Reset

Allowed in the same states as today. Order:

1. End all holds and stop running work (the rule the spec cites from `password-protection`), wipe the data key and the name key.
2. Wait until no data write is in flight. For this the data cipher object counts writes: a store or log writer registers the span from sealing to the finished rename or append; reset waits for the count to reach zero. New writes cannot start, because the gate now refuses.
3. Delete, in this order: `hosts.json`; `secrets.json` (deleted, not rewritten); the folder `<data folder>/<tool id>` for every tool id in the built-in tool list (`src/main/tool-list.ts`), including tools that failed to load; `logs/`; files in the data folder's top level that match the store's temporary-file name pattern.
4. Delete `auth.json` last, then set the state to "no password".

Nothing else in the data folder is touched (Electron's own entries, for example `Cache`, `Cookies`, `Preferences`, `GPUCache`, `blob_storage`). Reset writes no file and no log. If any deletion fails, reset stops with an error before step 4: `auth.json` still exists, the app stays locked and reset can be repeated.

## 9. Conflicts with earlier designs

This design supersedes these statements; the older documents stay as history:

- `password-protection`: "reset keeps hosts and certificate records"; setup touches only secrets and clears them by an empty write; `auth.json` has no data format number and the key wrap has no associated data; `onAppStart` only has to avoid secrets.
- `cert-auto-renew`: version metadata is readable while locked; the reminder check runs at app start; certificate and chain files are plain with mode 0644; folders are named by domain.
- `architecture-scaffold`: `JsonStore` is always plain; the tool contract has only `onAppStart`; the tool context has no data cipher; no single-instance lock.

## 10. Performance

- Size: 34 bytes per sealed file; per log line 28 bytes before base64, which adds one third, plus 2 characters.
- AES-GCM on a line of a few hundred bytes takes on the order of microseconds (unverified on this machine). The first page of an operation log opens at most one page of lines and stops reading after it.
- Bound: reading the first page (default page size) of a 10,000-line operation log through `LogsService` takes at most 500 ms in the automated test. A second test seals and opens 10,000 lines within 5 s.
- The month index is opened whole on listing. The migration streams logs and is linear in their size; unlock waits for it once.

## 11. Known limits

- Visible: fixed file names, file counts and sizes, modification times, month folders and operation ids, version time stamps, the content of `auth.json`.
- Not detected: a file replaced by an older valid copy of itself; a deleted file (reads as empty); lines cut off the end of an operation log; whole lines removed from or reordered in a month index.
- While the data format is 1 (before or after a failed migration) a sealed file replaced by a plain one is accepted.
- Deleting `auth.json` puts the app into "no password"; existing sealed data is then unreadable, not exposed.
- Plain files deleted by the migration can remain recoverable on the disk and in earlier backups or snapshots.
- While unlocked, data is in process memory and can reach swap. Electron's own files, the clipboard and screenshots are out of scope. The renderer uses no web storage (checked in `src`).
- Strength equals the password (6 to 20 characters) and scrypt. A forgotten password loses all data.

## 12. Tests added by this design

Besides the spec and `tasks.md`: production wiring starts refusing and never uses the pass-through; an independent decryption of a sealed file and of a log line with the formulas of section 4; a sealed file copied to another path fails; a plain file after format 2 is an error and is not overwritten; editing `dataFormat` makes unlock fail as a wrong password; `MigrationAbort` at every point of section 6.5 followed by a second run ends with all data readable and format 2; a non-abort failure leaves format 1, reports the count and the next unlock completes; a data call, a log write, a change of password during the migration get `MIGRATING` and nothing is lost; migration is skipped while a hold is active; the certificate store refuses while an old-named folder exists; index entry without folder is skipped; middle-line removal, swap and duplication in an operation log are detected for that operation only; `onUnlock` runs after unlock and setup, after the migration, and not at start; tray default after lock; change password leaves data files byte-identical; reset with a hold wipes the key before deleting and leaves an empty temporary data folder; a second instance quits.
