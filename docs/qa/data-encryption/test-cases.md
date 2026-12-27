# Test cases: data-encryption (all requirements)

Spec: `openspec/changes/data-encryption/specs/data-at-rest/spec.md`, all "Rulings" sections (later rulings win). `design.md` only for how to test. Snapshot under test `b14d91e503bb` (previous frozen: `646f8b04003f`, `4babad9fe215`) (baseline before the change: `c2bc85cf1d3f`, `docs/qa/data-encryption/baseline`).
Groups: E (sealing, canary scan, tamper, logs, locked and hold, change password; its own case ids and files `E-*`), M (migration, crash points, MIGRATING, reset, real Electron, second instance; files `M-*`), G (this file's own cases `DE-G-*`: gates, source and test diff, texts and UI, baseline diff, rewritten old QA tests, regression, hygiene). Cases of E and M are listed here by scope only; their ids and results are in the results files of groups E and M.
Categories: normal, boundary, error, regression. Every check can fail; each group has mutation controls (see results).

## 1. By requirement of the spec

| Requirement (spec) | normal | boundary | error | regression | Where |
|---|---|---|---|---|---|
| All app data encrypted with the data key (AES-256-GCM, fresh nonce, role bound, tmp files encrypted, canary scan UTF-8/UTF-16LE/base64/JSON/URL/hex, entropy) | host list, secrets, cert config, runs, keys, versions, markers, reminder, logs all sealed; independent decryption | smallest and largest file, empty store | file swapped under another name, wrong key, format version above supported | no plain temp file after crash | E |
| Opaque names | domain folder is an identifier | wildcard, upper case, trailing dot, internationalized name give one folder | damaged index not rebuilt | change password keeps names | E |
| Locked means unreadable | channel refused as LOCKED, nothing decrypted | hold expiry at 2 h | background job while locked | tray default at every lock | E |
| Logs | paging as before after unlock | first page of 10,000 lines under 500 ms | corrupt or swapped line makes only that operation unreadable | removing a month index line is not detected (known limit) | E |
| Migration of existing plain files | plain hosts.json and cert folders become sealed, folders renamed | idempotent second run, both plain and sealed exist | each of the 15 crash points, failed file stays plain | no lost data | M |
| Reset erases all data | data folder empty afterwards, hosts and certificates gone | reset with a run in progress, locked, in lockout | a file that cannot be deleted: reset fails, repeatable | `auth.json` deleted last | M (behavior), G (texts and old-test expectations) |
| Fail closed | tampered file puts its store in the error state | version number above supported | plain file after migration is an error | other stores keep working | E |
| Rulings on developer review (reminder after unlock, hold, reset list, 0600, plain mode only for auth.json) | reminder checked right after unlock | file modes 0600 | change password byte-identical files | | E, M, DE-G-049 |
| Rulings on QA review (texts, downgrade protection, known limits stated in README) | exact texts | | plain file at a data location after migration | README limits | DE-G-020..039, E |
| Rulings on architect review (format number, after-unlock hook, hold expiry) | hook called once after unlock | | format number edited by hand | | E, M |
| Rulings on developer re-review and QA re-review (MIGRATING, password change refused during migration, month index known limit) | | | MIGRATING on every key-needing call | | M |
| Rulings on architect final design (single instance, migrating texts, status fields, old folder refusal) | forms disabled with the exact note | | second instance exits | | M, DE-G-050..055 |
| Rulings on developer final check (lock during migration, failed file named in status bar) | status bar names failed files | up to 5 files named | | | M, DE-G-027 |

## 2. Own cases of group G (`DE-G-nnn`)

| ID | Category | Spec ref | Precondition and steps | Expected | Mode |
|---|---|---|---|---|---|
| DE-G-001..008 | normal | gates | fresh scratch copy (no docs/qa): `npm test`, `npm run lint`, `typecheck`, `build`, `scan`, `smoke`, `package`, `capture` | each exit 0; test counts reported; 62 PNG captured | auto |
| DE-G-009..012 | regression | rulings: tests updated to the new behavior | file-level diff of `test/` against the baseline inventory and a pre-change scratch copy; grep for skip/todo/only; read the diffs | only change-related files changed; no skip; no weakened assertion | auto + read |
| DE-G-013 | regression | all data encrypted: production wiring | wiring test in `test/data/gate.test.ts` plus mutation of `src/main/index.ts` | production never builds a memory or pass-through cipher; a mutation is caught | auto |
| DE-G-014..017 | regression | scope | list changed src files, renderer scope, `package.json` and lockfile, lint and boundary configs | only expected areas; no new dependency; configs byte-equal | auto |
| DE-G-020..024 | normal | Rulings on QA review: Texts | reset dialog, reset button, RESET phrase, set-password note and warning, exact text | exact strings (dump and component test) | auto |
| DE-G-025..027 | normal, error | Rulings on architect final design and developer final check | lock and set-password forms while migrating; failed migration status bar | fields, toggles and button disabled with the note; bar names files | auto |
| DE-G-040, 042, 044, 046 | error | Fail closed ("shown to the user") | a sealed file of hosts, cert config, log operation, log index is damaged; real app shell rendered | the exact text `<store> data cannot be read (damaged or altered). A reset erases all data and is the only way to start again.` is in the affected view | auto |
| DE-G-041, 043, 045 | error | "the status bar and the affected view show" | same, read the status bar | the text is also in the status bar | auto |
| DE-G-058 | error | same, Run tab not the first one clicked | damaged run file; Configuration tab clicked first, then Run | text in the Run view and the status bar | auto |
| DE-G-059 | error | same, repeated unlock | the app is rendered, closed, rendered again; tabs switched | text in view and status bar every time | auto |
| DE-G-056, 057 | error | "the status bar and the affected view show" | a damaged run file (Run tab) and a damaged domain index (after-unlock check) | text in the view or status channel and in the status bar | auto |
| DE-G-047..049 | error | Rulings on developer review (reminder) + product check | reminder state valid / damaged at unlock | notified once; damaged: no overwrite and a "Reminder data cannot be read..." message reaches the user | auto |
| DE-G-050..054 | boundary | Rulings on architect final design (Texts) | render lock and set-password screens with `migrating: true` and `false` | note text; password fields, show-password toggles, submit disabled; enabled when not migrating; "Forgot the password?" observation | auto |
| DE-G-055 | boundary | Rulings on QA review (RESET phrase unchanged) | open reset dialog, type `reset`, `RESET `, ` RESET`, `RESE`, empty, `RESET` | button disabled for all but exact | auto |
| DE-G-060..062 | regression | Rulings on QA review: Texts | snapshot all screens twice, diff against 102 baseline dumps, classify every line | deterministic; only decided text changes | auto |
| DE-G-070..076 | regression | tests updated to new behavior | run all old QA suites before and after rewrites | only the 23 known failures remain | auto |
| DE-G-080..083 | regression | hygiene | gitleaks, repo-hygiene test, fixtures | clean | auto |

## 3. Old QA cases changed by this change (marker `[DE 2026-12-20]` with `was:`)

`password-protection/test-cases.md`: PW-TC-005, 110, 114, 140, 141, 170..173, 181 (and a notes section). `cert-auto-renew/test-cases.md`: CR-TC-007, 146, 147, 157, 180..183. Test files rewritten are listed in `results-G.md`.
