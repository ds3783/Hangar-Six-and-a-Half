# data-encryption QA part M (prefix DE-M): migration, crash points, MIGRATING gate, reset, real Electron, mutation controls

Snapshot under test: 4babad9fe215 (start and end of this run, `bash docs/qa/final/snap-hash.sh .` on the real repo; start value saved in `evidence/M/snap-start.txt`).
Scratch copies: vitest copy `/tmp/qa-hangar-dem2-*`, Electron copy `/tmp/qa-hangar-dem2e-*` (carries a QA-only patch, see "Electron method"), mutation copies `/tmp/qa-hangar-dem2m-*` and `/tmp/qa-hangar-dem2s-*`.
Nothing under `~/Library/Application Support/hangar6` was read, written or run against. Every run used `mktemp` folders.

Fixtures are HAND-BUILT (not from a real old installation). Formats were taken from the baseline source copy `/tmp/qa-hangar-ua4-snap.3me5` (`src/tools/cert/store.ts`, `workflow.ts`, `secrets.ts`, `logs.ts`): plain `hosts.json`, `secrets.json` (version 2, entries), `cert/config.json`, `cert/reminder.json`, `cert/runs/<id>.json` + `<id>.key.enc`, `cert/certs/<domain>/<version>/{cert.pem,fullchain.pem,meta.json,privkey.enc}` + `current.json`, `logs/<month>/index.jsonl` and `<op>.jsonl` with plain lines. The only real parts are `auth.json` (format 1, no `dataFormat`, written by a real AuthService with migration switched off) and the data key, so the old-cipher files (`privkey.enc`, run keys, secret entries) can be opened by the new app. Domains used: `qa-a.example.com` (2 versions, current + previous), wildcard `*.qa-w.example.com`, and two old folders that normalize to one name, `Example.COM` and `example.com.`. Logs: 3000-line December index, 2500-line operation, small operations, November month. Addresses are 192.0.2.x, 198.51.100.x, 203.0.113.x.

Independent checks: `M-harness.ts` decrypts sealed files, log lines and folder ids with its own `node:crypto` code written from design section 4 (header `H6ENC` 0x01, nonce 12, tag 16, AAD = header + role; log AAD `H6LOG1 op <id> <n>` / `H6LOG1 index <month>`; id = HMAC-SHA-256 over the normalized domain with HKDF(`hangar6/name-id/v1`) key, first 16 bytes hex). "Logical content" compares every data file (sealed or plain) byte for byte with what was built.

## Delta: re-run on snapshot 646f8b04003f (previous run: 4babad9fe215)

Snapshot start and end: 646f8b04003f (`evidence/M/snap-start2.txt`, `snap-end2.txt`). Whole suite re-run from scratch in fresh scratch copies (`/tmp/qa-hangar-dem3-*`, Electron copy `/tmp/qa-hangar-dem3e-*`).
- vitest: 95 tests, 95 PASS, 0 FAIL (`evidence/M/full-run-summary.json`, `full-run-results.tsv`). Source changes seen by diff: `migration.ts` (stale temp removal failure becomes a failed file with its path; a sealed copy that does not open is rewritten) and the status-bar note for damaged stores in the renderer.
- D-DE-M1 FIXED: M-051 now PASS (failed list: `cert/runs/.0123456789ad.tmp` and the three run files, hosts.json and config sealed). New variants PASS: M-055 (stale temps in several folders, read-only `cert/runs` and logs month: each undeletable temp named by relative path, everything else converted, next unlock completes), M-056 (undeletable temp in `cert/certs`, folder read-only: temp named, others converted, next unlock completes).
- D-DE-M2 FIXED: M-053 PASS (damaged `cert.pem.enc` rewritten at the first unlock); M-052 `cert-pem` variant (corrupted sealed copy, then second unlock completes) PASS; new M-057 (damaged `fullchain.pem.enc`, damaged `cert.pem.enc` with header only, non-sealed junk) PASS.
- D-DE-M3 ACCEPTED by ruling (ENOENT for a missing run key during migration): asserted as accepted in M-035, label ACCEPTED.
- Real Electron, unpackaged and packaged (`npm run package` exit 0): scenarios A, C, B, F all PASS. F now shows the status bar text "Some existing data could not be encrypted. It will be retried at the next unlock. Affected: cert/runs/.0123456789ad.tmp, cert/runs/abcdef0123456789.json, cert/runs/abcdef0123456790.json, cert/runs/deadbeef00000001.json." (relative paths, no "migration"); next unlock after the permission fix: migrationFailed 0, format 2, all sealed. Second instance exits (code 0, 0.2 s), migration screen with disabled form seen, scans 0 hits.
- Mutation controls: 10 of 10 killed again (baseline 0 failing; counts in `mut-summary.txt`). One earlier attempt of the script gave a baseline of 56 failures while the machine was busy (not reproducible standalone) and was discarded and repeated.
- The sections below describe the run on 4babad9fe215; where they say FAIL for DE-M-051, DE-M-053 or list D-DE-M1/M2/M3 as open, the delta above supersedes them.

## Totals

vitest: 92 tests, 90 PASS, 2 FAIL (M-051, M-053, both are defects below). Real Electron: 2 builds x 4 scenarios, all PASS (one observed deviation, see D-DE-M1). Mutation controls: 10 of 10 killed. TBD (NOT ASSERTED): 4 items. Manual/skipped: 1 (real keychain secrets in Electron).
Evidence of the full run: `evidence/M/full-run-results.tsv`, `full-run-summary.json`, `observations.txt` (numbers and observed texts written by the tests).

## Case table

| ID | Spec ref | Expectation (spec) | Result | Evidence |
|---|---|---|---|---|
| DE-M-001 | Migration of existing plain files | "the first unlock SHALL encrypt every plain data file and rename plain-named folders ... the hosts and certificates are still available"; format 2 written; header H6ENC, `cert.pem.enc`/`fullchain.pem.enc`, no plain names, logical content equals fixtures (independent decrypt + services) | PASS (unlock+migration 0.4 to 2.5 s for 3000 + 2500 lines) | `M-migration.test.ts` M-001; `full-run-results.tsv` |
| DE-M-002 | All files mode 0600 | Files 0600 and folders 0700 after migration (fixture was 0644/0755) | PASS | M-002 |
| DE-M-003 | No readable app data; Opaque names | Canary scan (utf8, utf16le, base64 x3 alignments, JSON, URL, hex; all files incl. dotfiles/temp, all path segments, log lines decoded) finds nothing after, finds 15+ before; entropy | PASS. Literal rule (>7.5 bit/byte for files >256 B) fails for 8 small files (274 to 411 B) because the expected Shannon value of random data of that size is below 7.5 (formula 8 - 255/(2 n ln 2), 7.33 to 7.55). Tolerance used: 0.3 bit under the expected value; plain JSON is below 6 (control in test) | M-003, `observations.txt` (DE-M-003) |
| DE-M-004 | Logs: AAD with position | Op file line i opens with `H6LOG1 op <id> i`, fails with i+1 and with a neighbour line; month index opens with `H6LOG1 index <month>`, fails for another month | PASS | M-004 |
| DE-M-005 | Names; Rulings on QA review (Names) | Folder = 32-hex id of normalized domain, index id->domain, wildcard kept as written, `Example.COM` and `example.com.` merged into one folder with both versions complete; no name contains domain text | PASS. Merged `current.json` is the one of `example.com.` (processed last): spec silent which must win, NOT ASSERTED (TBD-1) | M-005, `observations.txt` |
| DE-M-006 | Migration idempotent | Second unlock: no migration step runs, no file changes; direct second run: nothing fails, tree identical | PASS | M-006 |
| DE-M-007 | "stale temporary files of older versions are removed during migration" | 6 stale temp files (root, cert, runs, certs/<dom>, logs, month) removed; Electron-owned entries unchanged | PASS | M-007 |
| DE-M-008 | Migration works on bytes; Fail closed | Damaged plain run file sealed as is (bytes preserved), unlock completes, store says "Certificate run data cannot be read (damaged or altered). A reset erases all data and is the only way to start again.", file never overwritten, other stores work | PASS | M-008 |
| DE-M-009 | "a failed file is reported ... and the others continue" | Failure on hosts.json: others sealed, format stays 1 (no `dataFormat`), `migrationFailed`=1 with file list, plain file still readable and sealed by next write, next unlock completes | PASS | M-009 |
| DE-M-010 | M2 old-named folder refuses | Failure inside a domain folder: folder not renamed; every certificate store read/write (8 calls) answers MIGRATING, writes nothing; hosts/config/secrets/run key/logs work; next unlock completes | PASS | M-010 |
| DE-M-011 | Setup with plain files present | `secrets.json` deleted first (checked inside the first hook: state still NO_PASSWORD, auth.json format 1), then the rest sealed, format 2, content equal | PASS | M-011 |
| DE-M-012 | "does not start while any hold is active" (design 6.2) | Hold active at unlock: no migration step, format stays 1, plain read ok, write seals; after hold ends next unlock completes | PASS | M-012 |
| DE-M-013 | Plain file after migration; Format number edited | Plain `hosts.json` after format 2 -> "Hosts data cannot be read ...", not overwritten; `dataFormat` edited to 1 -> WRONG_PASSWORD | PASS | M-013 |
| DE-M-020 | Design 6.5 | All 15 hook points reached by one run (counts: file points 26 each, index/folder 4, log 5, others 1) | PASS | M-020, `observations.txt` |
| DE-M-021 | Migration invariants | MigrationAbort at EACH of 15 points, first and last occurrence (28 runs): after the "crash" no data served (LOCKED, key gone), disk content equals fixtures at that moment, no folder without index entry; restarted app: locked before unlock, unlock completes, format 2, content equal, no plain, no temp, no orphan, no lost mapping, canary scan clean | PASS 28/28 | M-021 |
| DE-M-022 | same | Abort at each point (first), retry in the same process | PASS 15/15 | M-022 |
| DE-M-023 | same | Three crashes in a row at different points, then completion | PASS | M-023 |
| DE-M-024 | "any other throw = file failure" | Plain Error at each of 15 points: unlock returns, content equal, format 1 when a failure was counted, next unlock completes. Observed: `temp-cleanup:after`, `format:before-write`, `format:after-write` are reported as file "migration" (outside any file) | PASS (15/15); note on `format:after-write`: after the throw `auth.json` is already format 2 yet `migrationFailed` stays 1 after the next unlock (no migration runs again). Reachable only through the hook (the write has no real failure after it), S3 observation, not filed | M-024, `observations.txt` |
| DE-M-030 | Final design (MIGRATING gate); gate table | While migration runs (blocked at a hook): all 30+ dispatcher channels (setup, unlock, reset included) answer MIGRATING + "Data migration in progress. Try again in a moment." while state is still LOCKED; 24 direct calls (services, cert store, config store, data cipher seal/sealLine/nameId, change password, setup, unlock, reset) the same; background `unlockAll`/tool `onUnlock` write and notify nothing; file tree hashes identical before/after; status migrating=true; unlock promise pending 200 ms+; returns after release; events `[true,false]`; control: before migration the channel answers LOCKED | PASS | M-030 |
| DE-M-031 | Write during migration | Existing OperationLog: `log` and `finish` refused MIGRATING, op file and index hashes unchanged; after migration logging continues, page equals [one, two, after] (no loss, no duplicate) | PASS | M-031 |
| DE-M-032 | Lock during migration | Lock event during migration: migration completes (format 2), app ends LOCKED, key wiped, onUnlocked hook not called | PASS | M-032 |
| DE-M-033 | Re-read of auth.json before format 2 | Salt (and wrapped-key nonce) changed at `format:before-write`: no `dataFormat` written, run counts failed (`["auth.json"]`), edited file not overwritten | PASS (2 variants) | M-033 |
| DE-M-034 | control for 033 | Unchanged auth.json at the same point: format 2 written | PASS | M-034 |
| DE-M-035 | Precedence over NO_PASSWORD | During a setup migration: all channels and 24 calls MIGRATING, state NO_PASSWORD, nothing written, setup returns after the end; data equal | PASS (exception noted in D-DE-M3) | M-035 |
| DE-M-040 | Reset erases all data | Hosts, secrets, cert folder, logs, stray temps, auth.json gone; Electron entries (Cache, Cookies, GPUCache, Preferences, blob_storage) byte-identical; state NO_PASSWORD. An unrelated file `qa-unrelated.txt` stays (design 8: fixed list) | PASS (TBD-2) | M-040 |
| DE-M-041 | "must not recreate any file"; temp folder empty | Temp data folder completely empty after reset, after status calls and after 500 ms | PASS | M-041 |
| DE-M-042 | "includes the data folders of tools that failed to load" | cert tool failed to load: its folder still deleted | PASS | M-042 |
| DE-M-043 | Reset order | Hold active and a run still writing logs: at deletion time key not loaded and 0 holds; run stops with LOCKED; nothing recreated after 300 ms | PASS | M-043 |
| DE-M-044 | "wait for writes in progress" | Deletion does not start while a write is registered in flight; starts after it ends | PASS | M-044 |
| DE-M-045 | "if any file cannot be deleted the reset fails as a whole ... auth.json still exists ... can be repeated" | Undeletable subfolder (mode 0500): reset rejects (EACCES), channel answers INTERNAL, auth.json exists, state LOCKED, password still unlocks, repeat after fixing permissions succeeds and folder is empty | PASS | M-045, `observations.txt` |
| DE-M-046 | Reset then new password | After reset: new password starts empty (hosts, logs, cert, secrets); old sealed leftovers put back: hosts/config stores report "cannot be read", bytes unchanged, writes refused (CORRUPT), `secrets.json` deleted by the setup rule, other stores work | PASS | M-046 |
| DE-M-047 | Reset guards | Wrong phrase BAD_PHRASE; while unlocked BAD_STATE; nothing deleted | PASS | M-047 |
| DE-M-050 | Failed file reported with path | Read-only `cert/runs` (no stale temp): 3 run files fail with their relative paths, all else converted, next unlock completes | PASS | M-050 |
| DE-M-051 | "a failed file is reported ... and the others continue"; "status bar names the relative path of each failed file" | Same read-only folder, but containing a stale temp file of an older version: others still converted and a path named | **FAIL** (D-DE-M1) | M-051, `observations.txt` |
| DE-M-052 | "verify by decrypting before the plain version is removed" | Corrupted sealed temp for hosts.json, a certificate file and a log file: never replaces the plain file; failure counted; hosts.json and log plain file byte-identical | PASS | M-052 |
| DE-M-053 | Design 6.3 step 3.3 "otherwise the sealed one is written again" | A damaged `cert.pem.enc` beside the plain `cert.pem`: rewritten at next unlock | **FAIL** (D-DE-M2) | M-053, `observations.txt` |
| DE-M-054 | Review log (deviation 5): damaged reminder shows a message | Damaged plain `reminder.json` sealed as is; first expiry check after unlock puts "Reminder data cannot be read (damaged or altered). A reset erases all data and is the only way to start again." (level error) into the status bar once, no notification | PASS | M-054 |
| DE-M-060 | Real Electron (a), unpackaged | Set password through the UI, host (with secret) and certificate configuration through IPC, lock, quit (exit code 0): auth.json format 2; canary scan of the whole userData folder (Electron's own 56 files included, listed first in `unpackaged-A-inventory.json`, none excluded): 0 hits, names clean, all app files sealed | PASS | `unpackaged-electron-results.json`, `unpackaged-a1..a5-*.png`, `unpackaged-A-inventory.json` |
| DE-M-061 | (a) restart | Same folder restarted: lock screen, password unlocks, host readable | PASS | same |
| DE-M-062 | (b) migration with pre-seeded plain fixtures | Plain fixture hits 15 before; unlock: "Encrypting existing data. Keep the app open." shown after 87 ms with input and Unlock button disabled (screenshot), channel answers MIGRATING meanwhile, after about 5.5 s (5 s test delay) shell shown; hosts, config, months, 5 operations, first log lines equal; format 2; no plain/old names; scan 0 hits | PASS | `unpackaged-BF...` fields in `unpackaged-electron-results.json`, `unpackaged-b1..b3-*.png` |
| DE-M-063 | (b) failed migration text | Real failure (read-only `cert/runs` with stale temp): status bar shows "Some existing data could not be encrypted. It will be retried at the next unlock. Affected: migration." (developer's appended "Affected: <up to 5 files>." deviation verified as fact; here it names `migration`, not a path, see D-DE-M1); next unlock after permission fix: migrationFailed 0, format 2 | PASS for the texts; D-DE-M1 for the label | `unpackaged-f1-failed-statusbar.png` |
| DE-M-064 | (c) Second instance | Second Electron on the same userData exits (code 0, 0.4 s); first keeps running and answers | PASS | `unpackaged-electron-results.json` scenario C |
| DE-M-065 | (c) two folders | Two instances with different userData both run; setup in one leaves the other state unchanged; other password rejected by the first | PASS | same, `unpackaged-c1-other-folder.png` |
| DE-M-066..069 | (a)(b)(c) and failure text, packaged | `npm run package` succeeded (exit 0, `evidence/M/npm-run-package.txt`); packaged app run with temp userData: same results as DE-M-060..065 (second instance exit code 0 in 0.3 s) | PASS | `packaged-electron-results.json`, `packaged-*.png` |
| DE-M-070 | Mutation controls | see table below | 10/10 killed | `mut-summary.txt` |

## Defects

**D-DE-M1 (S2): a failed removal of a stale temporary file aborts the whole migration and is reported as "migration"**
- Repro: `M-failmodes.test.ts` M-051 (or the real app, scenario F of `M-electron.cjs`): old data with a stale `.xxxxxxxxxxxx.tmp` file inside `cert/runs`, make `cert/runs` read-only (mode 0500), unlock.
- Expected (Rulings on QA review, Migration invariants): "a failed file is reported in the status bar and the others continue"; (Rulings on developer final check): "the status bar message names the relative path of each failed file".
- Actual: step 1 (stale temp cleanup) throws EACCES outside the per-file guard, so no file is converted at all (hosts.json and cert/config.json stay plain), the failure list is `["migration"]` and the status bar says "Affected: migration." Without the stale temp file the same read-only folder fails file by file with paths and everything else is converted (M-050 PASS). Workaround: fix permissions, unlock again.
- Evidence: `observations.txt` lines DE-M-050 and DE-M-051; `unpackaged-f1-failed-statusbar.png`, `packaged-f1-failed-statusbar.png`.

**D-DE-M2 (S3): a damaged sealed `cert.pem.enc` / `fullchain.pem.enc` next to the plain file is never rewritten**
- Repro: M-053: put a sealed-looking but invalid `cert.pem.enc` (header + junk) next to the plain `cert.pem` in an old-named folder, unlock twice.
- Expected (design 6.3 step 3.3): "a sealed file that opens and equals the plain one wins ...; otherwise the sealed one is written again".
- Actual: both unlocks fail with the same file (`migrationFailed`=1, format stays 1). In `sealIntoNewName` (`src/main/core/migration.ts`) the "does it open" check is `readFile(...).then(open-and-compare, () => false)`: the second argument of `then` only catches a failed read, an authentication error thrown by `open` is not caught and fails the file every time. The folder is never renamed, the certificate store stays MIGRATING until a reset or until the damaged file is deleted by hand. The situation needs a damaged copy (bit rot, copy from another installation), a crash cannot produce it.
- Evidence: `observations.txt` lines DE-M-053.

**D-DE-M3 (S3, observation): `readRunKey` of a run key file that does not exist answers ENOENT, not MIGRATING/LOCKED, while the gate refuses**
- Repro: M-035: during a setup migration call `cert.readRunKey('abcdef0123456790')` with no such file.
- Expected: "every call that needs the key ... is refused with ... MIGRATING". Actual: ENOENT (the file is read before the gate is asked, the existing file case answers MIGRATING, M-030). Nothing is read or written; no data exposed.
- Evidence: `observations.txt` (DE-M-035).

## TBD (NOT ASSERTED, spec silent)

1. TBD-1: which `current.json` wins when two old folders merge (observed: the one of the folder processed last, `example.com.`). Versions of both folders are kept.
2. TBD-2: whether unknown files in the data folder (here `qa-unrelated.txt`) must be removed by reset; design 8 keeps them, the spec says "no app data except what Electron itself writes".
3. TBD-3: entropy rule for files of 257 to ~500 bytes (statistical bound, see DE-M-003).
4. TBD-4: whether `migrationFailed` must be cleared when format 2 was written before a later error in the same run (DE-M-024 `format:after-write`).
Not run: migration of `secrets.json` entries made with the real macOS keychain in real Electron (the fixture for the Electron runs has no `secrets.json`, because entries made by the test scrambler cannot be opened by the real backend; secrets migration is covered in vitest with the scrambler and in scenario A with a secret created through the UI). SKIPPED (manual): none else.

## Electron method

- `HANGAR_SMOKE=1` gives a different random folder at each start and then runs the smoke script and exits, so restarts, a second instance on the same folder and fixtures were impossible. In the Electron scratch copy only, `src/main/index.ts` got two additions (`evidence/M/electron-scratch-patch.diff`): `HANGAR_QA_USERDATA` overrides `userData`, and `HANGAR_QA_MIGRATE_DELAY` waits before the migration (so the "Encrypting existing data" screen can be observed). The packaged app is built from the same patched scratch copy (`npm run package`, `dist/mac-arm64`), so its userData is also a temp folder. The repo source is unpatched.
- `tests/M-electron.cjs` starts the app with `--remote-debugging-port`, drives the renderer with the DevTools protocol (UI fields for the password, `window.hangar.invoke` for data), takes screenshots, quits, scans the folder. Fixtures for scenarios B and F are produced by `tests/M-genold.test.ts` (same hand-built builder).
- Observation during the work: leftover Electron processes of an earlier failed run answered on the same debugging port and made later runs fail; the driver now kills everything it started. A macOS screen lock during a run makes the app lock itself (the system lock event is handled as specified); one packaged run was disturbed that way and was repeated.

## Mutation controls (scratch copy of source, `tests/M-mutations.mjs`, `tests/M-mutate.sh`)

Baseline failing tests without mutation: M-051 and M-053 (the two defects). A mutation counts as killed when at least one more test fails.

| Mutation | Result | Killed by (examples) |
|---|---|---|
| plain file replaced before the sealed copy is verified | KILLED (4 new failing) | M-009, M-010, M-012, M-052 |
| folder renamed before its index entry is written | KILLED (4) | M-021/M-022 `index:before-write` (orphan folder check) |
| format 2 written although a file failed | KILLED (18) | M-009, M-010, M-012, crash/failure cases |
| MIGRATING not enforced for log writes | KILLED (3) | M-030, M-031, M-035 |
| reset deletes auth.json first | KILLED (1) | M-045 |
| reset ignores deletion failure | KILLED (1) | M-045 |
| hold check removed (migration runs under a hold) | KILLED (1) | M-012 |
| domain normalization missing in migration | KILLED (71) | M-001, M-005, M-023 and the crash matrix |
| stale temporary file cleanup missing | KILLED (70) | M-001, M-002, M-007, crash matrix |
| single-instance lock removed (real Electron) | KILLED | second instance still running after 15 s (`mut-single-instance-C.json`, `mutant-single-electron-results.json`); unmutated: exit code 0 in 0.4 s |

Each non-Electron mutation was applied to a fresh copy of `src` and reverted by re-copying; logs in `evidence/M/mut-*.log`, failing test lists in `mut-*-failed.txt`.

## Commands run

- `cd <scratch> && TZ=UTC npx vitest run test/qa/M-migration.test.ts test/qa/M-crash.test.ts test/qa/M-gate.test.ts test/qa/M-reset.test.ts test/qa/M-failmodes.test.ts --reporter=json --outputFile=...` (copies of `docs/qa/data-encryption/tests/M-*.ts`), result 90 passed, 2 failed.
- `npx tsc --noEmit -p tsconfig.json` in the scratch copy with the QA tests present: no errors.
- `cd <electron scratch> && npx electron-vite build`; `npm run package` (exit 0, log in `evidence/M/npm-run-package.txt`).
- `node tests/M-electron.cjs unpackaged <scratch>/node_modules/.bin/electron <scratch> <vitest scratch> evidence/M A,C,B,F` and `node tests/M-electron.cjs packaged "<scratch>/dist/mac-arm64/Hangar 6½.app/Contents/MacOS/Hangar 6½" - <vitest scratch> evidence/M A,C,B,F`.
- `bash tests/M-mutate.sh <vitest scratch> <electron scratch> evidence/M`.
- `gitleaks detect --source docs/qa --no-git --redact --config .gitleaks.toml` from the repo root: no leaks.

## Files

`docs/qa/data-encryption/tests/`: `M-harness.ts`, `M-migration.test.ts`, `M-crash.test.ts`, `M-gate.test.ts`, `M-reset.test.ts`, `M-failmodes.test.ts`, `M-genold.test.ts`, `M-electron.cjs`, `M-mutations.mjs`, `M-mutate.sh`. Evidence: `docs/qa/data-encryption/evidence/M/`.
