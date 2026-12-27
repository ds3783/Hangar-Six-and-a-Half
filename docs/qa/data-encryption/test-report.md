# Test report: data-encryption

Conclusion: NOT PASSED (不通过). Frozen snapshot 4babad9fe215 (src sha-of-sha a1a24cfb56a32c7b; src+test+scripts cf2d8ccdfc8619b2), identical at start and end of groups E, M, G. Date 2026-12-20. Expected results only from openspec/changes/data-encryption/specs/data-at-rest/spec.md (all rulings sections); design.md used for how to test only.
Earlier runs on snapshots 4c682ba48660 and 1fa71c8781fb were discarded; everything below was re-run on the frozen snapshot.

## Results
- Group E (sealing, canary scan, independent decryption, fail closed, locked/hold/reminder/change password, logs): 155 PASS, 0 FAIL (results-E.md). Canary scan 0 hits in content and path names; every file decrypts with node:crypto only; 5,002 nonces unique; modes 0600/0700; 88 store-by-damage cases fail closed; first page of a 10,000-line log max 2.7 ms (limit 500 ms). 15 of 15 mutation controls killed.
- Group M (migration, 15 crash points, MIGRATING gate, reset, real Electron, second instance, packaged app): 90 PASS, 2 FAIL (results-M.md). Real Electron unpackaged and packaged: set password, data, quit, scan (0 hits over the whole userData incl. Electron's own 56 files), migration with disabled form text, second instance exits and first keeps running, failed-migration text: PASS. 10 of 10 mutation controls killed.
- Group G (gates, texts, baseline diff, rewrites, regression): about 54 cases, 50 PASS, 4 FAIL (results-G.md). npm test 46 files / 675 tests, lint, typecheck, build, scan, smoke, `npm run package` and `npm run capture` (62 PNG) exit 0; package.json and lockfile unchanged. Baseline diff: 10 of 102 dumps differ, 0 undecided lines. Old QA suites after [DE 2026-12-20] rewrites: only the known 23 failures remain. gitleaks docs/qa exit 0; repo-hygiene 14/14. Special check (damaged reminder state): the message "Reminder data cannot be read ..." now reaches the status bar (it did not on the earlier snapshot; fixed).

## Defects (blocking)
- D-DE-M1 (S2): a failed removal of a stale temporary file stops the whole migration, converts nothing and is reported as "Affected: migration." instead of a path. Repro: old-format data with a stale `.xxxxxxxxxxxx.tmp` file inside `cert/runs`, `cert/runs` set to mode 0500, unlock. Expected: failed file reported with its relative path, others continue. Evidence: tests/M-failmodes.test.ts M-051, evidence/M/observations.txt, packaged and unpackaged scenario F screenshots. I read the source: `runDataMigration` calls `removeTemps` unguarded.
- D-DE-M2 (S3): a damaged `cert.pem.enc` or `fullchain.pem.enc` beside the plain file is never rewritten; every unlock fails the same file and the certificate store stays MIGRATING. Repro: M-053. Cause confirmed in source: in `sealIntoNewName` the check uses `.then(onOk, () => false)`, whose second argument does not catch an authentication error thrown inside onOk.
- D-DE-G1 (S3): the status bar never shows "<store> data cannot be read ..." for hosts, certificate configuration or logs (only the view and the reminder do). Spec: "the status bar and the affected view show". Repro: tests/G-store-errors.test.tsx (flip one byte of each file, render).
- D-DE-G2 (S3): README does not state three known limits required by the spec (removal or reordering of whole month-index lines, cutting a log's tail, plain files accepted while the data format is 1); architecture.md says nothing about reset or limits.
- D-DE-M3 (S3, observation): reading a non-existent run key during a migration answers ENOENT instead of MIGRATING; nothing exposed.

## Closed since earlier snapshots
D-DE-E1 (S3) damaged reminder state silent; D-DE-E2 (S2) damaged run file read as "no run" (second run could start). Both fixed and covered by DE-E-180 and DE-E-190 (pass).

## Not asserted (spec silent)
Status-bar rendering of messages beyond the tool-context call; error code for non-integer dataFormat; cert.pem.enc is written but no service reads it; entropy 7.5 rule is statistically unreachable for files below about 370 bytes (size-dependent bound used); key files keep the older format without header; which current marker wins when two old folders merge (example.com. wins); wording of the set-password intro and the damaged-credential text; "Forgot the password?" stays enabled while migrating.

## Not run / manual
Real keychain secrets migration in Electron (the Electron fixture has no secrets.json); real tray colour after lock; run, certificate-version and index store errors through the UI; real old-installation data (fixtures are hand-built).

## Limits
Old (pre-change) data in all migration tests is hand-built from the old formats, not from a real old installation. Real Electron runs used a QA-only userData override and migration delay applied in the scratch copy; the repo source was not patched.

## Re-test on snapshot 646f8b04003f (2026-12-20, after fixes for M1, M2, G1, G2)
Product-confirmed hashes: src 658b677aa1f04880, src+test+scripts 322e9ca6c4609c6d, README c00a8b62535922bc, architecture.md 4293f64829f5b10a. Snapshot identical at start and end of groups E, M, G and at my own check.
Conclusion of this run: NOT PASSED (不通过): one S3 defect is open (D-DE-G3).
- Group E: 155 PASS, 15 of 15 mutations killed. First page of a 10,000-line log max 2.0 ms.
- Group M: 95 of 95 vitest PASS (includes M-051, M-053, new variants M-055, M-056, M-057, the 15-point crash matrix, MIGRATING gate, reset); real Electron unpackaged and packaged (`npm run package` exit 0), scenarios A, C, B, F PASS; status bar of failed migration now names relative paths; second instance exits, first keeps running; 10 of 10 mutations killed.
- Group G: npm test 48 files / 685 tests, lint, typecheck, build, scan, smoke, package, capture (62 PNG) exit 0; old QA suites 1205 tests, exactly the known 23 failures; baseline diff 10 of 102 dumps differ, 0 undecided lines; gitleaks, npm run scan, repo-hygiene exit 0.
- Closed: D-DE-M1, D-DE-M2, D-DE-G1, D-DE-G2. D-DE-M3 accepted by ruling (asserted as ACCEPTED in M-035).
- OPEN D-DE-G3 (S3): a damaged run file shows "Certificate run data cannot be read ..." in the Run tab but the status bar stays "Ready"; spec: "the status bar and the affected view show". Repro: tests/G-store-errors.test.tsx DE-G-056 (seal a run file through the real service, flip a byte, render the Certificates page); reproduced by me: expected 'Ready' to contain 'data cannot be read'. The domain index store reaches the status bar (DE-G-057 pass). Certificate-version stores have no UI path (not tested). This gap was not exercised in the earlier run.
- Limits: mutation controls GM1-GM16 of group G were not re-run on this snapshot (GM17-GM21 were); the Chinese README limits line was not read in full; the machine disk was nearly full during the run (scratch copies had to be deleted once).

## Final run on snapshot b14d91e503bb (2026-12-20, after the fix for D-DE-G3)
Product-confirmed hashes: src c96c12f74f552405, src+test+scripts 0653ca5aa97edacc, README c00a8b62535922bc, architecture.md 4293f64829f5b10a. Snapshot b14d91e503bb identical at start and end of group G and at my own check.
Conclusion: PASSED (通过). No open defect.
- D-DE-G3 closed: a damaged run file now shows the "Certificate run data cannot be read ..." text in the Run tab and in the status bar (fix in src/tools/cert/ui/Page.tsx, RunPanel passes the note through onStatus). G-store-errors and G-migrating-ui: 20 of 20 pass (DE-G-056, 057, 040-049, new 058, 059). Mutation GM22 (status call removed) fails 4 tests; GM1-GM16 re-run, all killed (GM8 killed by own test GM8b).
- Gates: npm test 48 files / 686 tests; lint, typecheck, build, scan, smoke, package exit 0; capture 62 PNG, 0 mismatch. Old QA suites 1205 tests, exactly the known 23 failures; flake suspects 55 of 55 pass. Baseline diff: 10 of 102 dumps differ, 0 undecided. gitleaks docs/qa, npm run scan, repo-hygiene 14/14: pass.
- My own re-run on this snapshot of the E and M vitest suites (flow, failclosed, locked, logs, migration, crash matrix, gate, reset, failmodes, genold): 250 passed, 1 skipped (the skipped case is a test file's own conditional skip, not added by me; groups E and M last ran their full runs including mutation controls and the real Electron/packaged scenarios on 646f8b04003f; the only source change since is the RunPanel status call).
- Earlier defects D-DE-M1, M2, G1, G2, G3 closed; D-DE-M3 accepted by ruling.
Limits: group E and M mutation controls and the real Electron/packaged runs were not repeated on b14d91e503bb; certificate-version stores have no UI path; GM17-GM21 not re-run; the Chinese README limits line not read in full; all migration fixtures are hand-built.
Not run / manual: real keychain secrets migration in Electron, real tray colour after lock, real old-installation data.
