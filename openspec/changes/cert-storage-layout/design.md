## 1. Layout

All paths are relative to the app data folder (`userData`).

| New path | Content | Comes from |
|---|---|---|
| `certificates/<version>.cert.enc` | One stored certificate version, nothing else | `cert/certs/<domain id>/<version>/{meta.json, cert.pem.enc, fullchain.pem.enc}` |
| `certificate-config.json` | Configuration | `cert/config.json` |
| `certificate-state.json` | Current and previous version per domain, deployment results per version | `cert/certs/<domain id>/current.json`, `hosts` in each `meta.json` |
| `certificate-reminder.json` | Reminder state | `cert/reminder.json` |
| `reissue-runs/<run id>.json` | Run records | `cert/runs/<run id>.json` |
| `old-private-keys/` | Key files of app-generated keys; exists only on upgraded installations | `privkey.enc`, `runs/<run id>.key.enc` |

`cert/certs/index.json` has no successor.

The tool id `cert` does not change. It keeps naming the IPC channels, the owner of the tool's secrets and the log tool name. It no longer names any data folder.

## 2. Certificate file

- One sealed JSON record: `version: 1`, `domain`, `certificateId`, `issuedAt`, `notBefore`, `notAfter`, `fingerprintSha256`, `names`, `warnings`, `keySource?`, `certificatePem`, `fullchainPem`. Written once with one atomic write and never rewritten. A half-saved version can no longer exist.
- `<version>` is the time stamp used today, with the existing `x` suffix when the name is taken. No domain in any name.
- Deployment results are not in this file: they change on every deploy and are app state.
- The domain of a file is read from its content. There is no per-domain folder or index. The number of files is small because of pruning.
- `CertStore` keeps its public methods and `CertMeta` (with `hosts`, merged from the state file), so callers do not change.
  - Listing accepts only `<version>.cert.enc`.
  - `newest` reads from the newest name down and stops at the first file of the domain. A file it has to read and cannot open is an error, as today.
  - `prune` skips files it cannot open. When it removes a version it also removes its state entry and its old key file.
  - `readMeta` of a missing file is an error, never an empty value.

## 3. State file

- `{ version: 1, domains: { <domain>: { current?, previous? } }, hosts: { <version>: {...} } }`, sealed, all changes through `JsonStore.modify` of one store object.
- A `current` or `previous` that points to a file that is not there is treated as absent. So after `certificates/` is deleted the app shows that no certificate is stored, the reminder is silent, and configuration, targets and runs are unchanged. `saveVersion` drops a left-over `hosts` entry of the name it takes.
- Deployment results are only read through a certificate file that exists. So results of deleted versions do not block removing a host. The guard looks at the newest remaining file.
- When only the newest (current) file is deleted, the page shows the newest remaining one. `previous` is not promoted to current, and the reminder stays silent until a certificate is deployed again, because the app no longer knows which one the hosts serve.

## 4. Encryption

- The role bound into a sealed file is its path, so every moved sealed file is opened with the old path and sealed again for the new one. No plain text is written to disk.
- Old key files are bound to a name (`cert.key.<domain>.<version>`, `cert.runkey.<run id>`), not to a path. They are moved byte for byte and never opened. Nothing reads them; they are kept so that the upgrade deletes no key. `removeRunKey` and pruning delete them from the new folder as before.
- `nameId` stays only for the older plain-to-encrypted migration.

## 5. Conversion

### 5.1 When

- It is part of the tool's existing `upgradeNeeded` / `upgradeData` (run inside unlock, only at data format 2). The plain-to-encrypted migration (`migrateData`) keeps working on the old layout and runs before it.
- Order: the existing secret-name and version 1 configuration conversion on the old paths, then this one. If the configuration conversion fails, the configuration is not moved.
- The secret-name step never stops the layout step, also when it cannot even look up an old name:
  - `secrets.json` damaged (`JsonStoreError`): there is nothing to move and it is not a failed item, the same answer the check gives. The secrets store reports the damage when a credential is used. The layout is converted as usual.
  - Any other error of the lookup: a failed item under the new credential name; the other items continue. So that the run happens, the check answers yes for such an error (a gate error is still thrown).
- A known file is a source of section 1, `certs/index.json`, a temporary file or `.DS_Store`. Needed: a source or `certs/index.json` exists under `cert/`, or `cert/` exists and holds no unknown file (so a stop just before the folder was removed is finished). This is checked at every unlock, so a restored backup is converted too.
- Until the whole conversion has finished without a failed item every `cert` channel answers `NOT_CONVERTED`, as today.
- A second flag, "layout pending", controls the expiry reminder and the host removal guard. It is true from app start and from the start of every check; it becomes false when the check finds nothing of the old layout, or when, after the conversion, no source of section 1 is left under `cert/` (a version 1 configuration left in place counts as left). While it is true the reminder (after unlock and daily) is skipped and the guard refuses, because data may be at neither place completely. When only a stored credential failed to convert, the flag is false: the reminder is sent as `tool-secrets` requires and the guard judges as usual.
- A read or list error under `cert/` never ends the check or the conversion. The check answers yes, the file or folder that cannot be read is a failed item under its own path, and the other items are converted. This replaces, for files under `cert/`, the `tool-secrets` rule that a failing check throws.
- A failed item is recorded under the path of its source file relative to the data folder. The status bar note for a failed conversion appends the first five of `upgradeFailedItems` that are paths (all except the names of stored credentials, which start with `cert.`, and the fallback `upgrade`; the old folder itself, `cert`, is a path), as the encryption migration note does with its files (`Root.tsx`); today it names none.

### 5.2 Per item: write, read back, then delete the source

A crash leaves the source, or the source and an identical copy. Running again finishes the work. Items run through `env.attempt`; a failed item keeps its source and does not stop the others.

| Item | Target exists already |
|---|---|
| Certificate version (folder with `meta.json`) | See 5.3. |
| Markers and deployment results | See 5.3. |
| Configuration | Same content: delete the source. Different: failed item, both files stay. The owner removes one of them. |
| Run record | Same run id: the one with the later `updatedAt` stays. |
| Reminder state | The target stays, the source is deleted. |
| Old key file of a version | See 5.3. |
| Old key file of a run | Same bytes: delete the source. Different: next free `x` name. |

Names in `old-private-keys/` (`x` is appended to the version name or run id, before the extension):

- `<new version name>.key.enc` for a version's key, always the same name as its certificate file.
- `<run id>.runkey.enc` for a run's key. `removeRunKey` deletes the names of the run id with any number of `x`. Pruning a version deletes `<version name>.key.enc`.

- A version folder without `meta.json` is an unfinished save, or the rest of an interrupted deletion (5.3). A key file in it is moved first, to the first `<folder name>[x…].key.enc` that is absent or has the same bytes, skipping names that have a certificate file. Its other files are deleted.
- A source that cannot be opened is a failed item. As today for unconvertible data, the tool stays unavailable until a later unlock succeeds, the owner removes the file, or a reset.
- At the end `cert/` is removed when it holds no file other than `certs/index.json`, temporary files and `.DS_Store`. Files the app does not know are left there and do not count as a failure; `certs/index.json` is deleted in that case too. After a run with a failed layout item this clean-up is not done; the next successful run does it.
- Temporary files left in `certificates/`, `reissue-runs/` and `old-private-keys/` by a crash are removed at unlock, and only when their modification time is more than one minute old: a run keeps working while the app is locked and may be in the middle of a write. A younger one is removed at a later unlock. A temporary key copy is safe to remove: its source is deleted only after the copy was renamed into place.

### 5.3 One certificate version

1. Pick the new name: try the source folder name, then with one more `x` each time. A name is usable when:
   - the source folder has a key: `certificates/<name>.cert.enc` is absent or holds the same record, and `old-private-keys/<name>.key.enc` is absent or holds the same bytes;
   - the source folder has no key: `certificates/<name>.cert.enc` holds the same record (a key file of that name is then this version's, moved by an interrupted run), or both files are absent.

   A rerun therefore finds the name it used before, also after a stop between steps 4 and 5.
2. Write the certificate file under that name.
3. Write the state entries under that name, in one `modify`: the deployment results (an existing entry wins), and `current` or `previous` if the source `current.json` points to this source folder. An existing `current` or `previous` that points to a present file wins.
4. Move the key file to `old-private-keys/<name>.key.enc`.
5. Delete the source folder, `meta.json` first. A stop in between leaves a folder without `meta.json`, whose content is already at the new paths.

The domain folder's `current.json` is deleted after all its version folders are gone, so the old-to-new mapping is never needed later. A marker that points to a version that does not exist is dropped.

## 6. Reset

- The entry in `toolLoaders` gains `dataPaths`: `certificates`, `certificate-config.json`, `certificate-state.json`, `certificate-reminder.json`, `reissue-runs`, `old-private-keys`. It is static so that a tool that fails to load is still erased.
- `eraseAppData` removes the tool id folders (old layout) as today and every `dataPaths` entry.

## 7. Impact

- `ToolContext` gains `dataRoot` (the app data folder). `dataDir` stays and now only means the old layout. The tool keeps all its new names in one file, `src/tools/cert/paths.ts`, which `tool-list.ts` also imports without loading the tool.
- `store.ts`, `index.ts`, `workflow.ts` (runs folder), `reminder.ts` (state path), a new conversion file, `registry.ts`, `tools.ts`, `tool-loader.ts`, `tool-list.ts`, `core/erase.ts` and its caller, `renderer/Root.tsx`, `scripts/capture/fixtures.cjs`, README, tests.
- Wording of `data-encryption` that this replaces: per-domain certificate folders and the domain index under "Opaque names"; "the whole certificate tool folder" in the reset list; time-stamp version folders.

## 8. Compatibility and rollback

- An older build does not see the new paths and starts with an empty configuration. Data is not damaged. Going back needs a copy of the data folder made before the upgrade. The README says so and recommends that copy.
- A reissue that was accepted but not downloaded is carried over with its run and the pending certificate id.

## 9. Tests

- After configure, reissue and deploy: `certificates/` holds only `*.cert.enc`, no folders, and no name contains the domain.
- Delete `certificates/`: configuration and targets load, "no certificate stored", no error.
- Conversion from a fixture of the old layout with two versions, deployment results, an unfinished run and old key files: everything listed by the app is the same before and after.
- A taken version name: results, `current`/`previous` and the key file all use the new name, and pruning removes that key.
- Stop after the last source is deleted and before `cert/` is removed: the next unlock removes it.
- Stop at each step and run again; run with a damaged source; restore an old `cert/` over converted data (identical, and with a different configuration).
- After a failed old-layout item: no reminder, host removal refused, the status bar note names the relative path. After a failed credential only: the reminder is sent and removal is judged as usual.
- Unreadable configuration, folder or key file: named in the status bar, the other items converted.
- Failed results of a deleted version do not block host removal. A damaged certificate file: error shown, file unchanged, no older one offered, configuration page works.
- Reset in the old, new and half-converted state leaves none of the paths.
- No file of the data folder contains the domain or a PEM marker.
