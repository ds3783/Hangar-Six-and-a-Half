# QA results: tool-secrets, group M (migration, accounts, run)

Snapshot under test (identical at start and end of this run): src `168c8b54a15a114f`, test `1a14508606e84d05`, scripts `13adda547641bebc`, merged `3e0cb0635a246174`, snap id `9842f7729f4b`.
Expected results come from `openspec/changes/tool-secrets/specs/tool-secrets/spec.md` (all sections, later rulings supersede earlier); `design.md` only for stop-position names, channel names and stored names.

**All migration results are "fixtures hand-built"**: the frozen old code path is not available (accepted in spec "Rulings on delivery"). Old data was built by the QA harness: names `cert.namecheapApiKey` / `cert.cloudflareToken` written through `SecretsService.set`, a version 1 configuration written through `JsonStore.forceWrite` (own values, own shape with `namecheap` / `cloudflare` objects), and for TS-M-024..026 plain `config.json` and plain `secrets.json` made by decrypting the sealed file and writing it back. Real keychain and real old installations: SKIPPED (manual); the keychain layer is an XOR stand-in (`XorBackend`, labelled not real encryption).

Harness: `tests/M-harness.ts` wires the production classes like `src/main/index.ts` (AuthService + one DataCipher, dispatcher with the lock guard, auth + core channels, real `Registry` with the real `certTool`; the unlock calls `registry.upgradeHooks()`). Tests run in a fresh scratch copy with `TZ=UTC npx vitest run test/qa/<file>`; they do not re-run the developer's tests.

Totals of group M: 95 cases, **93 PASS, 2 FAIL (defects D-TS-M1, D-TS-M2), 4 NOT ASSERTED (TBD) items, manual items SKIPPED (listed below)**. Mutation controls: 32 applied, 32 killed, 0 survived.

## Results

Evidence: `evidence/M/final-run-verbose.txt` (all 95 case lines), `evidence/M/full-run.json`, `evidence/M/notes.txt` (stop-position rows, sequences, log line). Command for every row: `cd <scratch> && TZ=UTC npx vitest run test/qa/<file>`.

### Conversion matrix (file `M-convert.test.ts`) - fixtures hand-built

| ID | Spec ref | Expectation | Result |
|---|---|---|---|
| TS-M-001 | Rulings on QA and developer review, "Old configuration and keys" | old key present, new absent (both providers): value under the new name, old name gone, status "set" | PASS |
| TS-M-002 | same | neither present: stays "not set", no names created | PASS |
| TS-M-003 | same | old absent, new present: new untouched | PASS |
| TS-M-004 | same | both present, new readable: new wins, old deleted | PASS |
| TS-M-005 | same + design 3.5 | both present, new unreadable (junk entry): old value written to new name, old deleted | PASS |
| TS-M-006 | "the two keys are migrated independently" | only one key present: the other credential not created | PASS |
| TS-M-007 | same + "Rulings on architect review" | unreadable Cloudflare old entry does not stop Namecheap key or configuration; failure listed as `cert.cloudflare.main.token` | PASS |
| TS-M-010 | "single `namecheap` and `cloudflare` objects ... converted into one account `main` each" | one account `main` per provider, references `main`, every other field equal, `zoneId` stays top level, field set difference empty | PASS |
| TS-M-011 | design 3.5 step 2 | missing configuration file: untouched, no file created; keys still move; tool answers with empty configuration containing `main` | PASS |
| TS-M-012 | design 3.5 | version 2 file and nothing else to convert: file and secrets bytes equal, no window | PASS |
| TS-M-013 | design 3.5 | version 2 file with old keys: keys move, configuration file not rewritten | PASS |
| TS-M-020 | "migrating again changes nothing" | second unlock (same process and fresh process): `secrets.json`, `config.json`, `auth.json` byte-equal, migrating flag never set | PASS |

### Skipped conversion and failed items (file `M-convert2.test.ts`) - fixtures hand-built

| ID | Spec ref | Expectation | Result |
|---|---|---|---|
| TS-M-021 | "Certificate tool state while conversion is skipped" | hold active: conversion not called, flag never set, names and config bytes unchanged, every one of 15 cert channels answers `NOT_CONVERTED` with the exact sentence, no status bar text, no log; after release the next unlock converts and channels work | PASS |
| TS-M-022 | "Rulings on architect review" (format 1) | data format 1 (no migration wired): tool functions never called, bytes unchanged, `NOT_CONVERTED` | PASS |
| TS-M-023 | same | format 1 because a real data-migration item failed: conversion skipped; after the migration succeeds the same unlock converts | PASS |
| TS-M-024 | "Page while not converted" / QA second review ("v1 config with the data format still 1") | plain v1 config + plain secrets at format 1: nothing touched (bytes equal), `NOT_CONVERTED`, no status text | PASS |
| TS-M-025 | design 3.5 ("also right after a data migration that just reached 2") | full old-installation path in one unlock: data migration seals both files, then conversion runs; events `[true,false,true,false]`; result readable, config v2, keys under new names | PASS |
| TS-M-026 | "Rulings on architect review" | data-migration failure for the configuration only: v1 stays plain, format stays 1, `NOT_CONVERTED`; later unlock does both | PASS |
| TS-M-030 | "A conversion that fails without a crash ..." | old entry unreadable: failed item `cert.namecheap.main.apiKey`, old name unchanged, status bar list, cert channels `NOT_CONVERTED`, retried and converted at the next unlock after repair | PASS |
| TS-M-031 | same | keychain unavailable: both keys fail, old names unchanged, retried next unlock | PASS |
| TS-M-032 | same | write refused: Namecheap item fails, old kept, Cloudflare converted, retried | PASS |
| TS-M-033 | same | old name not deletable: item fails, old stays, next unlock deletes it | PASS |
| TS-M-034 | same | unreadable old entry: new name not created, other credential converted | PASS |
| TS-M-035 | same | read-back differs: item listed, old name keeps the right value, `NOT_CONVERTED`. Observation: new name was already written when the read-back failed | PASS |
| TS-M-036 | Rulings on QA and developer review: "write the new name, verify it reads back, then delete the old name"; "the verified new name wins" | after a failed read-back (new entry holds a wrong value) the next unlock treats the unverified new name as winner and deletes the correct old key. This test reproduces the actual behaviour (asserts it), so the test itself is green | **FAIL (D-TS-M2)** |
| TS-M-037 | same | configuration not writable (cert folder read-only): keys convert, config stays v1 byte-equal, item `cert/config.json`, `NOT_CONVERTED`, next unlock converts | PASS |
| TS-M-038 | design 3.5 (list emptied at next conversion) | repeated unlock: one item, no duplicates | PASS |

Failed-item status bar text (exact "Some data could not be converted. It will be retried at the next unlock.") is asserted at page level in TS-M-400.

### Stop positions (file `M-stops.test.ts`) - fixtures hand-built

MigrationAbort thrown from the hook (as `docs/qa/data-encryption/tests/M-crash.test.ts`). For each position the test: stops, inspects the data folder (no value lost, no junk, config version 1 or 2), restarts (before unlock the channel answers LOCKED), unlocks, asserts value reads under the new name for both credentials, old names absent, config v2 with `main` and all fields, `getConfig` credential statuses set with last four, then a second restart changes no byte of `secrets.json`, `config.json`, `auth.json` and opens no window.

| # | ID | Point | Role | State at the crash (old / new / config) | Result |
|---|---|---|---|---|---|
| 1 | TS-M-101 | upgrade:key:new-written | cert.namecheap.main.apiKey | old nc+cf / new nc / v1 | PASS |
| 2 | TS-M-102 | upgrade:key:new-written | cert.cloudflare.main.token | old cf / new nc+cf / v1 | PASS |
| 3 | TS-M-103 | upgrade:key:verified | cert.namecheap.main.apiKey | old nc+cf / new nc / v1 | PASS |
| 4 | TS-M-104 | upgrade:key:verified | cert.cloudflare.main.token | old cf / new nc+cf / v1 | PASS |
| 5 | TS-M-105 | upgrade:key:before-old-removed | cert.namecheap.main.apiKey | old nc+cf / new nc / v1 | PASS |
| 6 | TS-M-106 | upgrade:key:before-old-removed | cert.cloudflare.main.token | old cf / new nc+cf / v1 | PASS |
| 7 | TS-M-107 | upgrade:key:after-old-removed | cert.namecheap.main.apiKey | old cf / new nc / v1 | PASS |
| 8 | TS-M-108 | upgrade:key:after-old-removed | cert.cloudflare.main.token | old none / new nc+cf / v1 | PASS |
| 9 | TS-M-109 | upgrade:config:before-write | cert/config.json | old none / new nc+cf / v1 | PASS |
| 10 | TS-M-110 | upgrade:config:after-write | cert/config.json | old none / new nc+cf / v2 | PASS |

Also: TS-M-100 PASS (exactly ten positions, each fires once in a full conversion, no other `upgrade:` point fires), TS-M-111 PASS (stop inside the Namecheap key leaves the Cloudflare token exactly as it was), TS-M-112 PASS (stop inside the Cloudflare token leaves Namecheap fully converted, config still v1), TS-M-113 PASS (after a stop and before the restart's unlock the cert channels answer LOCKED, not a stale state).

### No work keeps the state sequence, gate, lock request (file `M-gate.test.ts`)

| ID | Spec ref | Expectation | Result |
|---|---|---|---|
| TS-M-200..202 | "Unlock without work" | three no-work fixtures (v2 config no keys; no config no keys; new names present + v2): event order, polled auth status answers, sent events and unlocked count equal in three arms (wired / no tool hooks at all / tool without the two functions); the migrating flag is never observed set (events and polled status answers). Sequence recorded: `state:LOCKED, state:UNLOCKED, unlocked-hook` | PASS x3 |
| TS-M-203 | control | the same unlock WITH work shows `migrating:true,false` and differs from the no-hooks sequence (the detector can fail) | PASS |
| TS-M-204 | same, setup path | first password setup of an empty folder: same sequence with and without hooks | PASS |
| TS-M-205, 206 | same | check finding nothing: tool answers at once; no status text, upgradeFailed 0 | PASS x2 |
| TS-M-210 | "Rulings on delivery" / design 3.5 gate | inside the window: all non-"always" core channels and eight direct service calls from outside answer MIGRATING with the exact text; auth status shows migrating true; the conversion's own writes succeed; events `[true,false]` | PASS |
| TS-M-210s | "Rulings on delivery", scenario "Tool channel during the window": tool channel answers NOT_CONVERTED while a core gate call answers MIGRATING | with the production wiring (lock guard installed) the tool channel `tool:cert:getConfig` answers `MIGRATING` | **FAIL (D-TS-M1)** |
| TS-M-211 | design 3.5: "Callers outside the scope get the locked answer during [the check]" | while the check is blocked: all channels and direct calls answer LOCKED (not MIGRATING), no event is emitted, flag not set | PASS |
| TS-M-212 | "a lock request is remembered" | lock during the conversion: conversion completes, final state LOCKED, never unlocked (unlocked hook 0), data converted | PASS |
| TS-M-213 | same | lock during conversion with a failed item: still LOCKED | PASS |
| TS-M-214 | design 3.5 | hold: no window, normal flow | PASS |

### Check outcomes and the QA-added edge (file `M-check.test.ts`)

| ID | Spec ref | Expectation | Result |
|---|---|---|---|
| TS-M-300 | "Rulings on QA second review", scenario "Check fails on version 1 configuration" | `config.json` is version 1 and cannot be read (mode 000): unlock succeeds; 15 cert channels `NOT_CONVERTED` + exact sentence; no "damaged/altered/reset/erase" in any answer, auth status; no status bar text; cause logged once, redacted; after repair next unlock converts | PASS |
| TS-M-301 | same | failure repeats at every unlock (3x): still `NOT_CONVERTED`, no status text | PASS |
| TS-M-302 | same | the secrets read fails in the check while config is v1: `NOT_CONVERTED`, old keys untouched, next unlock converts | PASS |
| TS-M-303 | "A failing check never clears the 'not converted' state" | check throws with v2 config and no old keys: that unlock stays `NOT_CONVERTED` | PASS |
| TS-M-304 | design 3.5 | throwing check does not stop the unlock; hosts channel works | PASS |
| TS-M-305 | design 3.5 ("set at the start of every check") | converted app, lock, check throws on the next unlock: `NOT_CONVERTED` again | PASS |
| TS-M-310 | check table, row "does not authenticate" | byte flipped: damaged message, not `NOT_CONVERTED` | PASS |
| TS-M-311, 312 | check table, "another version" / "not JSON" | not `NOT_CONVERTED`; normal store reports damage (answer code INTERNAL with the damaged text) | PASS x2 |
| TS-M-313 | check table, secrets damaged | unlock succeeds, damage reported by the secrets store, not `NOT_CONVERTED` | PASS |
| TS-M-314 | check table, config missing | nothing to convert; no file created | PASS |
| TS-M-315 | check table, old name present | v2 config + old key: converted | PASS |
| TS-M-316 | "Old v1 files never reported as damaged" | during failed item, no cert answer / status / log contains damaged or reset wording | PASS |

### Page and status bar (jsdom, real main-process objects behind `window.hangar`; file `M-ui.test.tsx`)

| ID | Spec ref | Expectation | Result |
|---|---|---|---|
| TS-M-400 | "Status bar text ... after the window", "Page while not converted" | failed item: `footer.statusbar` text equals exactly the conversion sentence; Configuration tab shows exactly the not-converted sentence; page has no "damaged/reset" | PASS |
| TS-M-401 | QA second review | check read failure with v1: page shows the sentence, no reset note; status bar holds no conversion or damaged text (it shows "Ready") | PASS |
| TS-M-402 | "Certificate tool state while conversion is skipped" | hold: page shows the sentence, no conversion text in the status bar | PASS |
| TS-M-403 | control | a really damaged converted config shows the damaged text and not the sentence | PASS |
| TS-M-404 | control | successful conversion: no sentence, no conversion text | PASS |

### Accounts and runs, service level (file `M-accounts.test.ts`)

| ID | Spec ref | Expectation | Result |
|---|---|---|---|
| TS-M-500 | design 3.4 validation | both lists non-empty (empty and missing: error under the list key, no crash) | PASS |
| TS-M-501 | design 3.1/3.4 id rule | accepted: `main`, `a`, `0`, `a-b`, `9z`, 36 chars, UUID text; refused: empty, `-a`, `A`, `Main`, `a_b`, `a.b`, `a b`, 37 chars, `ä`, `a/b`, numbers, null, undefined, object; both providers | PASS |
| TS-M-502 | design 3.4 | unique per list; same id in both lists fine | PASS |
| TS-M-503 | design 3.4 | references resolve in their own list | PASS |
| TS-M-504 | design 3.4 | error keys exactly `namecheap.<id>.<field>` / `cloudflare.<id>.baseUrl`, only the faulty account | PASS |
| TS-M-505 | design 3.4 | `ConfigStore.save` refuses and writes nothing | PASS |
| TS-M-506 | design 3.4 | empty configuration holds `main` in each list, references `main`, version 2 | PASS |
| TS-M-507 | "stops with the error 'The account of this run no longer exists.'" | resolving functions throw the exact text for a missing id | PASS |
| TS-M-520 | "a run records those account ids when it starts" | `main/main`; with references `second/second` the run records `second/second` | PASS |
| TS-M-521 | same, "resumes with the same accounts" | after the references change, later steps build clients for recorded ids only | PASS |
| TS-M-522 | "Run record ... file is not rewritten, version number does not change" | old run file without the field: read/view/active do not change file bytes; resume uses `main`; version stays 1 | PASS |
| TS-M-523 | scenario "Account missing at resume" | Namecheap and Cloudflare account missing: run view contains the exact sentence; no client built for a wrong id | PASS |
| TS-M-524 | "saving the configuration keeps the two account references and the account entries the run uses" | during an unfinished run the form cannot change references or drop used entries; other entry fields editable; control: without a run the references follow the form | PASS |
| TS-M-525 | existing rule | wildcard, zone, zone id, certificate id kept during a run | PASS |
| TS-M-540 | "A credential name contains the provider and the account id" | names `namecheap.<id>.apiKey`, `cloudflare.<id>.token` | PASS |
| TS-M-541 | scenario "Second account is possible" | two accounts x two providers: write/read/status/clear independent; stored names exactly `cert.<provider>.<id>.*` | PASS |
| TS-M-542 | "Two service-level functions ..." | removal of one account by prefix leaves the other account, the other provider's same id, `main2` and `main-2` | PASS |
| TS-M-543 | design 3.1 | removal does not touch `host.*` names or another tool's same-shaped names | PASS |
| TS-M-544 | design 3.1 | prefix without trailing dot refused (`BAD_NAME`), nothing deleted | PASS |
| TS-M-545 | scenario "Second account is possible" through the real tool channels | second account added by config save: own credentials; first untouched; unknown account `UNKNOWN_ACCOUNT` / "The account does not exist."; no stray names | PASS |

### Expiry reminder while not converted (file `M-expiry.test.ts`)

| ID | Spec ref | Expectation | Result |
|---|---|---|---|
| TS-M-600 | "Expiry reminders while not converted" | failed item: notification "expires in 4/5 days" and tray `warning` shown; cert channels `NOT_CONVERTED` | PASS |
| TS-M-601 | same | throwing check: notification shown | PASS |
| TS-M-602 | control | certificate not near expiry: no notification | PASS |

## Defects

**D-TS-M1 (S3): a tool channel called during the conversion window answers MIGRATING, not NOT_CONVERTED, in the production wiring.**
- Repro: TS-M-210s (`M-gate.test.ts`). Production wiring as in `src/main/index.ts` (dispatcher with `installLockGuard`); block the unlock inside the window (hook at `upgrade:key:new-written`), call `tool:cert:getConfig`.
- Expected (spec "Rulings on delivery", scenario "Tool channel during the window"): "WHEN a certificate tool channel is called while conversion is pending or running THEN it answers NOT_CONVERTED, while a core data gate call from another caller answers MIGRATING".
- Actual: `{code:"MIGRATING", message:"Data migration in progress. Try again in a moment."}` for the tool channel and for the core channel. The lock guard in `src/main/auth-channels.ts` answers before the tool handler runs, so the handler's NOT_CONVERTED check is unreachable while the state is not unlocked. The developer's tests call a bare `Dispatcher` with no guard (`test/helpers/tool-wire.ts`) and therefore never see it; the developer's own gate test only checks the key-level answer.
- Impact: message differs only during the short window when the renderer shows the lock screen note; after the window (hold, failed item, thrown check) NOT_CONVERTED works (TS-M-021, 030..038, 300..305). Evidence: `evidence/M/final-run-verbose.txt` (TS-M-210s failure), `evidence/M/notes.txt` line "TS-M-210s tool channel during window".

**D-TS-M2 (S2; S1 when its trigger happens, loses the correct old key): after a failed read-back the next unlock keeps the unverified new value and deletes the correct old key.**
- Repro: TS-M-036 (`M-convert2.test.ts`). The write layer stores a different value under the new name than asked (the test wraps `SecretsService.set` to append text for the new name); unlock: read-back differs, item listed, old name kept (correct per TS-M-035). Restart without the fault: both names exist, the new one "reads", so the old one is deleted. Result: `cert.namecheap.main.apiKey` holds the damaged value, `cert.namecheapApiKey` is gone.
- Expected (spec): "write the new name, verify it reads back, then delete the old name; never the reverse"; "If both names exist after a crash, the verified new name wins". The new name was never verified.
- Actual: `oldStillThere:false`, `newIsDamaged:true` (`evidence/M/notes.txt`, line "D-TS-M2").
- Note: design 3.5 literally prescribes "O present and N present: read N. If it reads, delete O", so this is a gap between design and the spec's word "verified", not a coding slip. Trigger needs a write layer that corrupts a value without failing, which is why S2.

## NOT ASSERTED (TBD, spec silent)

- While the conversion window runs, the lock screen shows the note "Encrypting existing data. Keep the app open." (`MIGRATING_NOTE` is shown whenever auth status `migrating` is true, and TS-M-210 shows the status is `migrating:true` in the conversion window). The spec has no text for the conversion window. Not asserted.
- A call answered "locked" while the check is running with a lock request (no stop position exists) and the Cloudflare default client's HTTP call: known accepted gaps (spec "Rulings on delivery"), not tested.
- `auth.status()` waits for a running unlock during the check (observed while writing TS-M-211: asking status there blocks until release). No spec text; not asserted.
- Message for a version 3 `config.json` (TS-M-311) is the generic damaged text with code INTERNAL (recorded, no spec text).

## Manual / not run

- SKIPPED (manual): real keychain (`safeStorage`) conversion; real old installation data of the earlier app version; real Electron start of the conversion (not in group M's brief list beyond fixtures).

## Mutation controls (on scratch copies of the SOURCE; each: apply, run all group M suites, compare failing set with the baseline of one failing test, restore)

Command: `bash docs/qa/tool-secrets/tests/M-mutate.sh <scratch> <out>`; mutations in `tests/M-mutations.mjs`; summaries `evidence/M/mutations/mut-summary.txt` (30) and `evidence/M/mutations2/mut-summary.txt` (2). Baseline failing set: TS-M-210s only. **32 killed, 0 survived.**

| Mutation | Result |
|---|---|
| old-deleted-before-new-written (delete old before writing new) | KILLED (4) |
| skip-readback | KILLED (2) |
| wrong-precedence-old-wins | KILLED (2) |
| config-written-before-keys | KILLED (2) |
| stop-position-removed-verified | KILLED (5) |
| stop-position-removed-config-after | KILLED (2) |
| flag-set-when-no-work (window opened with nothing to convert) | KILLED (16) |
| accounts-not-recorded | KILLED (1) |
| prefix-delete-without-dot-config (account prefix without dot) | KILLED (2) |
| prefix-delete-without-dot-check (tool object dot check removed) | KILLED (1) |
| hold-ignored | KILLED (3) |
| check-throw-clears-not-converted | KILLED (5) |
| old-name-never-deleted | KILLED (30) |
| failed-item-not-recorded | KILLED (11) |
| conversion-at-format-1 | KILLED (4) |
| config-fields-not-copied | KILLED (11) |
| lock-request-not-remembered | KILLED (2) |
| check-outside-scope | KILLED (58) |
| status-note-removed (Root status bar text) | KILLED (1) |
| old-run-default-wrong | KILLED (1) |
| account-gone-text-changed | KILLED (2) |
| save-keeps-no-references | KILLED (1) |
| config-converted-when-not-v1 | KILLED (6) |
| flag-cleared-despite-failure | KILLED (7) |
| check-ignores-old-secrets | KILLED (9) |
| check-ignores-v1-config | KILLED (7) |
| unreadable-new-treated-as-winner | KILLED (1) |
| new-overwritten-when-readable | KILLED (2) |
| account-isolation-id-ignored | KILLED (5) |
| not-converted-text-changed | KILLED (16) |
| expiry-skipped-while-not-converted | KILLED (2) |
| flag-not-raised-at-check-start | KILLED (1) |

Test gaps found by mutation: none survived. One test was added because of a first-draft gap: TS-M-305 (flag raised at every check) was written before the mutation `flag-not-raised-at-check-start` was run, and kills it.

## Commands

- Scratch: `D=$(mktemp -d /tmp/qa-hangar-ts-M-XXXX); rsync -a --exclude /out --exclude /.vitest --exclude /dist <repo>/ $D/`
- Run: `bash docs/qa/tool-secrets/tests/M-run.sh $D docs/qa/tool-secrets/evidence/M <file>...` (copies `tests/M-*` to `$D/test/qa/`, runs `TZ=UTC npx vitest run test/qa/<file>`)
- Full run: 8 files, 95 cases, 94 passed, 1 failed (TS-M-210s): `evidence/M/full-run.json`, `evidence/M/final-run-verbose.txt`
- Mutations: `bash docs/qa/tool-secrets/tests/M-mutate.sh $D docs/qa/tool-secrets/evidence/M/mutations` and `MUT_IDS="expiry-skipped-while-not-converted flag-not-raised-at-check-start" ... mutations2`
