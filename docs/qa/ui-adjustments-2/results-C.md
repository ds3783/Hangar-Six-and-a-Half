# Results UA2-C: regression, gates, rewritten old cases, hygiene (ui-adjustments-2)

Snapshot under test: ad80615bdbe6 (`bash docs/qa/final/snap-hash.sh`), identical at start and end of the run; the scratch copy (/tmp/qa-hangar-ua2-eF5w, rsync of the repo without out, .vitest, dist) also hashes ad80615bdbe6 after the mutation controls (sources restored).
Expected results come from `openspec/changes/ui-adjustments-2/specs/adjustments/spec.md` only. Evidence is under `docs/qa/ui-adjustments-2/evidence/UA2-C/`. Case design: `test-cases.md` (UA2-C-001..022).
Limit on the diff review: the repo is one git commit with test/ untracked, so `git diff -- test/` is not usable. I compared against a byte-exact baseline copy found in /tmp (`/tmp/qa-hangar-snap.4VTK/test`, every file listed in `baseline/test-inventory.txt` verified with `shasum -a 256 -c`: 0 mismatches). The full diff is `evidence/UA2-C/test-tree-diff.patch`.

## Case table

| ID | Spec ref | Expectation | Result | Evidence |
|---|---|---|---|---|
| UA2-C-001 | gates | `npm test` exits 0 | PASS: exit 0, 40 files, 561 tests passed (baseline 540) | gate-test.log |
| UA2-C-002 | gates | `npm run lint` | PASS: exit 0 | gate-lint.log |
| UA2-C-003 | gates | `npm run typecheck` | PASS: exit 0 | gate-typecheck.log |
| UA2-C-004 | gates | `npm run build` | PASS: exit 0 | gate-build.log |
| UA2-C-005 | gates | `npm run scan` | PASS: exit 0, "no leaks found" | gate-scan.log |
| UA2-C-006 | Product name; runtime name ruling | `npm run smoke` exit 0, title "Hangar 6½", runtime name `hangar6` | PASS: exit 0; `SMOKE-ICON` title "Hangar 6½", icon 1024 x 1024, `iconPathInDocs` false; `SMOKE-NAME` appName `hangar6`, userData `.../Application Support/hangar6` (same as developer's `runtime-name-after.txt` unpackaged line and `runtime-name-baseline.txt`); `SMOKE-FLOW` setup, wrong unlock (WRONG_PASSWORD), unlock ok. Packaged run is covered by UA2-A-402..404, not repeated here | gate-smoke.log |
| UA2-C-007 | all | test tree changes tied to the six items | PASS (see "Test tree diff") | test-inventory.diff, test-tree-diff.patch |
| UA2-C-008 | all | no new skip/todo/only/xit/xdescribe in test/ | PASS: `grep -rnE "\.(skip\|todo\|only)\b\|\bxit\(\|xdescribe" test` empty; none added in the QA files I edited | command in "Commands run" |
| UA2-C-009 | Certificate chain check removed | removed tests are chain-check only; nothing weakened | PASS (see "Test tree diff") | test-tree-diff.patch |
| UA2-C-010 | Password length; chain removal | cert-auto-renew and password-protection suites pass after rewrites | PASS: crA 77, crB 69, crC 64, crD 164, partA 47, partB 55, partC 50, partD 7 tests, all pass, each group exit 0 | group-exitcodes.log, group-*.log |
| UA2-C-011 | all | architecture-scaffold and basic-ui failures equal the known 23 | PASS: whole `test/qa` run 901 tests, 878 pass, 23 fail; the sorted failure list is identical to `ui-redesign/evidence/A/rerun3/fail.list` (diff empty). Groups: ui1 2 fail, ui3 1 fail, part1 11 fail, part2 9 fail (= 23), ui2 and run2 pass | qa-all-final.log, qa-all-final.log.fail, group-exitcodes.log |
| UA2-C-012 | Product name; Dock icon; Show password | ui-redesign B group passes after rewrites | PASS: 4 files, 64 tests pass (before the rewrites: 6 failed) | qa-B2.log |
| UA2-C-013 | Password length | rewritten length cases can fail | PASS: MIN 6 to 10: 7 tests fail; MAX 20 to 128: 5 tests fail | mut-M1-..., mut-M2-... |
| UA2-C-014 | Product name | name cases can fail | PASS: title mutation 2 fail, tray tooltip 3 fail, index.html title 2 fail | mut-M3, M4, M5 |
| UA2-C-015 | Chain check removed; Download verified | chain cases can fail | PASS: re-exported `precheckChain` 1 fail; root check switched off 7 fail (crD-chain, crC-trust) | mut-M7, M8 |
| UA2-C-016 | Show password (stored secrets never shown) | B-j rewritten case can fail | PASS: toggle label renamed, 1 fail | mut-M6 |
| UA2-C-017 | Rounded Dock icon | icon path case can fail | PASS: Dock icon import pointed back to app-icon.png, 1 fail | mut-M9 |
| UA2-C-018 | hygiene | gitleaks on docs/qa exit 0 | PASS: exit 0 (final run after all docs were written; the first run found 1 hit in my own evidence file, a sha256 list line, which I replaced by a names-only list) | gitleaks-docs-qa.log |
| UA2-C-019 | hygiene | eslint, tsc, scan, repo-hygiene with cert and password QA files in test/qa | PASS: eslint 0, tsc 0, scan 0 (no leaks), repo-hygiene 0. (The basic-ui and architecture-scaffold files are not put under the gates, as in earlier runs: their fixtures trip eslint/tsc/scan by design.) | withqa-*.log |
| UA2-C-020 | hygiene | no real domains/IPs/keys in docs/qa/ui-adjustments-2 | PASS: IPv4 hits outside the documentation ranges are only 10.20.30.40/41, 192.0.1.255, 192.0.3.0 and 127.0.0.1, all inside captured logs of existing tests (private, boundary-test and loopback fixtures); base64-like hits: only sha256 lines in `baseline/snapshots.sha256` and a function name in a log | command in "Commands run" |
| UA2-C-021 | secret leak | no QA test password in the build output | PASS: 18 fixed password strings searched in `out/` of the scratch build: 0 files | out-leak-scan.log |
| UA2-C-022 | Dock icon look, 1Password, real clipboard | - | SKIPPED (manual) | - |

## Test tree diff (UA2-C-007, 009)

Test count: before 540 (ui-redesign final), after 561. Removed 3, added 24 (20 in the three new files `test/redesign/dock-icon.test.ts` and `test/ui/adjustments.test.tsx` and `test/ui/password-field.test.tsx`, 3 in `test/auth.test.ts`, 1 in `test/redesign/styles.test.ts`): 540 - 3 + 24 = 561.

Removed tests (all chain check): in `test/cert/csr.test.ts` the describe "chain precheck (U11)" (1 test); in `test/ui/cert.test.tsx` "the chain check reports the result"; in `test/redesign/ui.test.tsx` "the chain-check hint no longer shows the internal item number". Also in `test/cert/index.test.ts` the action list drops `precheckChain` and the old "precheckChain reports..." test became "the chain check is gone" (asserts the channel is not registered and the function is not exported; counts as changed, not removed).

Changed files and why (all read in the diff): `test/auth.test.ts` and `test/auth-channels.test.ts` and `test/ui/lock.test.tsx` (password fixtures shortened, boundaries 5/6/20/21, text "6 to 20", three new tests: limit applies to new password only, 40-character earlier password unlocks, 6-character password is redacted); `test/redesign/styles.test.ts` (title/tooltip/productName "Hangar 6½", dock icon file, runtime name test); `test/redesign/ui.test.tsx` (brand text). Added: dock-icon, adjustments, password-field tests. Unchanged: `test/repo-hygiene.test.ts`, `test/helpers/*`, `docs/qa/*/tests` as at baseline except my rewrites.
Weakening check: no query loosened and no expectation line removed that is not tied to the six items; the only deletions are the three chain-check tests and `precheckChain` entries. Nothing outside the six items changed.

## Old-suite regression classification (UA2-C-010, 011, 012)

First run on the unmodified old QA tests: 123 failures of 899 (plus 5 skipped by file-level failures), B group 6 of 64. Classification:

(a) Caused by the six items, rewritten to the new spec (marker `[UA2 2026-12-19]` in the file and in `docs/qa/<change>/test-cases.md`):
- Length 10 to 128 rule: partA-secrets-setup PW-TC-012, 014, 016 (+ new 013b, 014b); partB-change-reset PW-TC-104, 105; partC-auth PW-TC-190..198 and 121; partC-redact PW-TC-324. Many other cases failed only because their fixture passwords were longer than 20 characters (generators `rnd()` in partA-harness.ts and `pw()` in partC-harness.ts, constants in partB-wiring and partC-wiring, `Date.now()` passwords in four architecture-scaffold r3 files, B-ui-behavior B-f); the fixtures were shortened, no expectation changed.
- Chain check removed: crC-trust CR-TC-121; crD-chain CR-TC-170, 171, 211 (6 failures). CR-TC-121 lost its "built-in root accepted" half (no remaining entry point): NOT ASSERTED (TBD).
- Product name and Dock icon: B-main-process (4 cases: title, tray tooltip, index.html title, naming list) and the icon file name check; rewritten to "Hangar 6½" and `dock-icon.png`.
- Show password: B-ui-behavior B-j "no reveal control" now tolerates exactly the buttons "Show password"/"Hide password" on the application password screens only; host forms stay at none.
- Harness: fake `electron.app` objects of 10 architecture-scaffold files lacked `setPath` (the main process now pins the user data folder, spec: Rulings on architect review); `setPath() {}` added. This turned about 25 failures of the first run into the known ones.

(b) Pre-existing known failures, reported unchanged: 23 cases, identical to the ui-redesign final list (part1-009-unlisted x2, part1-049 x2, part1-dispatcher-registry AS-TC-009, part1-index-wiring (3), -r3 (2), -r3unlocked (1), part2-index (4), -r3 (4), -r3unlocked (1), ui1-shell UI-TC-011/012, ui3-shell UI-TC-141b). Before the final run the list is the 23 lines of `ui-redesign/evidence/A/rerun3/fail.list`; `diff` of the two sorted lists is empty.

(c) Anything else: one transient failure, ui3-logs UI-TC-101 (month selector), in one of the full runs under load (waitFor timeout; the select showed both months, the expected list item was not yet rendered). Alone it passed 5 of 5 runs and in the final full run it passed. It does not touch any of the six items; same type of timing race as the UI-TC-048/049 flake of the ui-redesign run. Not filed as a defect; recorded as a flake.

## Defects

None. No defect candidate D-UA2-C<n> was raised.

## TBD / NOT ASSERTED

1. CR-TC-121 "a built-in root is accepted": no entry point after the removal of the chain check; only the rejection of the test CA against the built-in list and the list content are asserted.
2. PW-TC-197: whether a family emoji (a ZWJ sequence, 5 code points) should count as one character. The spec says "one emoji counts as 1" and "code points"; the case follows code points (F alone is rejected, F plus one ASCII letter accepted). The wording is ambiguous for sequences; owner decision needed if grapheme counting was meant.
3. Not run: real-Electron cases of the ui-redesign B group (`B-computed-electron.cjs`, screenshots) and `baseline-text` snapshot runner (group UA2-B has its own snapshot diff); `npm run package` and the packaged run (group UA2-A).

## Mutation controls (scratch copy of the source only)

| Control | Mutation | Tests run | Result |
|---|---|---|---|
| M1 | `MIN_PASSWORD_LENGTH = 6` to 10 | partA-secrets-setup, partB-change-reset, partC-auth, partC-redact | killed (7 fail) |
| M2 | `MAX_PASSWORD_LENGTH = 20` to 128 | partA-secrets-setup, partB-change-reset, partC-auth | killed (5 fail) |
| M3 | window title back to "Hangar6" | B-main-process | killed (2 fail) |
| M4 | tray tooltip back to "Hangar6" | B-main-process | killed (3 fail) |
| M5 | `index.html` title back to "Hangar6" | B-main-process | killed (2 fail) |
| M6 | toggle label "Show password" to "Reveal value" | B-ui-behavior | killed (1 fail) |
| M7 | `export const precheckChain` re-added in csr.ts | crD-chain | killed (1 fail) |
| M8 | `checkRoot` returns endsInRoot true | crD-chain, crC-trust | killed (7 fail) |
| M9 | Dock icon import back to `app-icon.png` | B-main-process | killed (1 fail) |

9 of 9 killed, 0 survived. Not mutated: the harness fixes (`setPath`, shorter fixture passwords); they carry no expectation.

## Files changed (QA files only)

Tests: `docs/qa/architecture-scaffold/tests/part1-*.ts` and `part2-index*.ts` (10 files: `setPath`, passwords), `docs/qa/password-protection/tests/` partA-harness.ts, partC-harness.ts, partA-secrets-setup, partB-change-reset, partB-wiring, partC-auth, partC-redact, partC-wiring, `docs/qa/cert-auto-renew/tests/crC-trust.test.ts`, `crD-chain.test.ts`, `docs/qa/ui-redesign/tests/B-main-process.test.ts`, `B-ui-behavior.test.tsx`. Documents: `password-protection/test-cases.md` (15 rows marked, 2 rows added, note), `cert-auto-renew/test-cases.md` (CR-TC-121, 170, 171, 173, 211), `architecture-scaffold/test-cases.md` (fixture note), `ui-adjustments-2/test-cases.md`, this file. No file was created in the real repo outside `docs/qa/`; `test/qa` does not exist in the real repo.

## Commands run (scratch D = /tmp/qa-hangar-ua2-eF5w)

- Gates, in D: `TZ=UTC npm test`; `npm run lint`; `npm run typecheck`; `npm run build`; `npm run scan`; `npm run smoke` (exit codes 0 in each log).
- Inventory: `( find test docs/qa -type f \( -path 'test/*' -o -path 'docs/qa/*/tests/*' \) ! -path 'docs/qa/ui-adjustments-2/*' | LC_ALL=C sort | while read f; do shasum -a 256 "$f"; done ) > /tmp/inv-after.txt`, compared with `baseline/test-inventory.txt`; `diff -r /tmp/qa-hangar-snap.4VTK/test <repo>/test`.
- Regression: all four old suites copied flat into `D/test/qa` (plus harnesses), `TZ=UTC npx vitest run test/qa --reporter=verbose`; per group by explicit file list (as `docs/qa/final/run-groups.sh`); B group: `npx vitest run test/qa/B-color-scan.test.ts test/qa/B-main-process.test.ts test/qa/B-tokens-theme.test.ts test/qa/B-ui-behavior.test.tsx`.
- Mutations: scripted `sed -i ''` on D's `src/` with restore after each run (log: mutations.log).
- Hygiene: `gitleaks detect --source docs/qa --no-git --redact --config .gitleaks.toml` (real repo, exit 0); with cert and password QA files in D/test/qa: `npx eslint .`, `npx tsc --noEmit -p tsconfig.json`, `npm run scan`, `npx vitest run test/repo-hygiene.test.ts`; `grep -rlF` of 18 password strings in D/out; IPv4 and base64 greps on `docs/qa/ui-adjustments-2`.
