# Results UA3-G: gates, source and test-tree diff, text baseline diff, rewritten old QA tests, old-suite regression, hygiene

Spec: `openspec/changes/ui-adjustments-3/specs/cert-tabs/spec.md` (all rulings); `design.md` only for how to test. Snapshot under test `c23732fa13af` (`bash docs/qa/final/snap-hash.sh`): at start `c23732fa13af`, at end `c23732fa13af` (real repo; scratch copies also `c23732fa13af`; the reference scratch copy /tmp/qa-hangar-ua2-eF5w hashes `ad80615bdbe6`). Evidence: `evidence/UA3-G/`. Case design: `test-cases.md`.
Method limits: scratch copies only (the real repo was written only under docs/qa, except the intended rewrites of old QA files under docs/qa); the repo has one git commit with test/ untracked, so the test-tree diff compares against the scratch copy /tmp/qa-hangar-ua2-eF5w/test (state ad80615bdbe6, still existed). Gates ran on a copy without docs/qa.

## Case table

| ID | Spec ref | Expectation | Result | Evidence |
|---|---|---|---|---|
| UA3-G-001 | gates | `npm test` exit 0 | PASS: exit 0, 41 files, 572 tests (previous 40 files, 561; +11 = the new `test/ui/cert-tabs.test.tsx`) | gate-test.log |
| UA3-G-002 | gates | `npm run lint` | PASS: exit 0 | gate-lint.log |
| UA3-G-003 | gates | `npm run typecheck` | PASS: exit 0 | gate-typecheck.log |
| UA3-G-004 | gates | `npm run build` | PASS: exit 0 | gate-build.log |
| UA3-G-005 | gates | `npm run scan` | PASS: exit 0, "no leaks found" | gate-scan.log |
| UA3-G-006 | gates | `npm run smoke` | PASS: exit 0; SMOKE-ICON title "Hangar 6½"; SMOKE-NAME `hangar6`; SMOKE-FLOW setup, WRONG_PASSWORD, unlock ok; the real tool page shows the tabs "Run Configuration Deployment targets" | gate-smoke.log, gate-exitcodes.log |
| UA3-G-007 | all | test-tree changes tied to the location change | PASS: 3 files changed (`test/redesign/ui.test.tsx` 1 test: copy-commands test now clicks the Deployment targets tab; `test/ui/adjustments.test.tsx` the two ui-adjustments-2 location tests: heading now in the third tab, absent in Configuration; `test/ui/cert.test.tsx` 3 tests: confirm, validation error and add-service now open the Deployment targets tab). 1 file added: `test/ui/cert-tabs.test.tsx` (11 tests). Nothing removed. | test-tree-diff.patch, test-tree-diff-q.log |
| UA3-G-008 | all | no new skip/todo/only | PASS: `grep -rnE "\.(skip\|todo\|only)\b\|\bxit\(\|xdescribe" test` empty in the scratch copy; the new cert-tabs file has none | command below |
| UA3-G-009 | all | no weakened assertion | PASS (read in full, 83 diff lines): every changed assertion keeps its expected value and only the tab to open changed; `adjustments.test.tsx` gained 3 negative checks (heading "Deployment targets" and "Confirm commands" absent in Configuration) | test-tree-diff.patch |
| UA3-G-010 | Data side unchanged | only `src/tools/cert/ui/Page.tsx` differs from the ad80615bdbe6 hashes | PASS: `shasum -a 256 -c baseline/src-file-hashes.txt`: 65 entries (64 src files + package.json), exactly 1 FAILED: `src/tools/cert/ui/Page.tsx`; file lists identical (no file added or removed in src/) | src-diff.log |
| UA3-G-011 | Data side unchanged | no channel, payload, storage or validation file changed | PASS: all other 64 entries hash-equal, including `src/tools/cert/index.ts`, `config.ts` and the shared channel files; `package.json` equal | src-diff.log |
| UA3-G-012 | baseline | snapshot run is deterministic | PASS: `G-run-snapshot.sh` twice (84 tests each, exit 0), `diff -r` of the two outputs empty | snap-run1.log, snap-run2.log, determinism.log |
| UA3-G-013 | baseline | all non-cert dump groups unchanged | PASS: set-password, lock, shell, settings-hosts/secrets/security, logs: 0 files differ from `baseline/snapshots` | snapshot-checks.log |
| UA3-G-014 | Tabs; Deployment targets tab | every differing line is a decided item | PASS: `G-classify-diff.mjs`, 0 findings. Classes: 68 lines "third tab entry" (text line `Deployment targets` and `tab \| "Deployment targets" \| selected=false` in the old dumps), 366 lines moved out of the Configuration dumps and each found again in the matching Deployment dump, 383 lines of the 11 new `cert-deploy` dumps that are byte-equal to old Configuration lines, 87 tab strip lines, 22 headers, 66 section markers; 1 line = the decided banner sentence. Order of the remaining lines unchanged (real `diff -U0`). 11 `cert-config` and 23 `cert-run` files differ, 11 `cert-deploy` files are new, manifest only gains the 11 names. | snapshot-classification.txt, snapshot-diff.patch, snapshot-diff-q.log |
| UA3-G-015 | Tabs | the 23 `cert-run` dumps differ only by the third tab entry | PASS: the classifier accepts only the two tab lines for run dumps (any other line would be a finding) | snapshot-classification.txt |
| UA3-G-016 | Deployment targets tab (fields, confirmation, hint "Add hosts in the Hosts tab first.") | no deployment field, service, hint, confirmation or copy text in any Configuration dump | PASS: grep for 15 deployment strings in the 11 `cert-config` dumps: none; heading `Deployment targets` absent from them; the hint only in `cert-deploy__sections-no-hosts` | snapshot-checks.log |
| UA3-G-017 | Not in Settings | no "Deployment targets" in Settings, shell, lock, logs dumps | PASS: grep over those dump groups: none (the words appear only as the tab name in the cert dumps) | snapshot-checks.log |
| UA3-G-018 | QA ruling (secrets line) | line "... entered in the Secrets tab" only in Configuration | PASS: in 10 `cert-config` dumps (all except load-error); in no `cert-deploy` or `cert-run` dump | snapshot-checks.log |
| UA3-G-019 | Save from either tab; QA ruling (own save, notice, stale, error); architect ruling | save button, saved notice, stale prompt with Reload, load-failure and error banner in both tabs; sentence for the other tab | PASS in the dumps: "Save configuration" 1 / 1 in all states but load-error (0 / 0, none shown); saved, stale, load-error and save-error banners 1 / 1; `cert-deploy__save-field-errors` has "The configuration is not valid Some fields on the Configuration tab are not valid." (save done from Configuration, viewed from Deployment targets); the Configuration dump has no sentence. Behavior (request equality, edits kept) is group U. | snapshot-checks.log |
| UA3-G-020 | baseline | the unadapted ua2 snapshot test cannot be used unchanged | INFO: `B-run-snapshot.sh` unchanged exits 1, 9 cert configuration states fail (deployment text not found on the Configuration tab); this is why the adapted `tests/G-baseline-text.test.tsx` and `tests/G-run-snapshot.sh` exist | orig-B-runner.log |
| UA3-G-021 | regression before rewrites | run old suites with the unmodified old QA files | RESULT: 28 failures of 1154 (known 23 + 5): 2 caused by the location change (B-ui-behavior B-g "Copy commands" and "enumerate every code block"); 1 scratch artifact (B-main-process "Cloudflare adapter byte-identical": my first scratch copy excluded docs/qa and the test reads `docs/qa/ui-redesign/baseline/src-file-hashes.txt`; passes with docs/qa present); 2 timing flakes (UA2-B-033, ui3-logs UI-TC-101). Group run: B 3 failed (the 3 first causes), partD passed without any edit | regr-before-*.log, regr-before-all.fail |
| UA3-G-022 | rewritten tests | rewritten cases pass on the new source | PASS: group B (ui-redesign B-* and ui-adjustments-2 B-ui) 152 passed; partD 7 passed; A 101 passed; cert-auto-renew crA 77, crB 69, crC 64, crD 164; password partA 47, partB 55, partC 50 | regr-after-exitcodes.log |
| UA3-G-023 | regression after rewrites | the same 23 known failures, nothing else | PASS with 1 flake: whole `test/qa` run 1154 tests, 24 failed, 1130 passed; the 24 = the 23 lines of `ui-redesign/evidence/A/rerun3/fail.list` (sorted diff shows only the extra line) + UA2-B-033 (flake, see D-UA3-G1). In the group runs part1 11 + part2 9 + ui1 2 + ui3 1 = 23 failed, B 152 passed (UA2-B-033 passed there). | regr-after-all.fail, regr-after-exitcodes.log |
| UA3-G-024 | mutation controls | rewritten tests can fail | PASS: see "Mutation controls" (3 of 3 killed for the rewritten cases; 2 of 2 killed for the baseline test) | mut-*.log |
| UA3-G-025 | hygiene | gitleaks on docs/qa exit 0 | PASS: `gitleaks detect --source docs/qa --no-git --redact --config .gitleaks.toml` run from the real repo, exit 0, no leaks | gitleaks-docs-qa.log |
| UA3-G-026 | hygiene | repo-hygiene, eslint, tsc, scan with QA files in test/qa and docs/qa present | PASS: repo-hygiene 14 passed, eslint exit 0, tsc exit 0, scan exit 0 (17.7 MB scanned, no leaks) | withqa-*.log |
| UA3-G-027 | hygiene | no real domains, IPs or keys in the new files | PASS: IPs in `G-baseline-text.test.tsx` are the three documentation addresses 192.0.2.10/11/12 copied from the original; domains only example.com, example.net and the vendor API base URLs (namecheap.com, cloudflare.com) of the existing fixtures; no key-like strings | hygiene-ip-domain.log |
| UA3-G-028 | method | snapshot id identical at start and end | PASS: `c23732fa13af` / `c23732fa13af` | - |
| UA3-G-029 | manual | real look of the new tab | SKIPPED (manual; Electron layout is group U) | - |

## Rewritten old QA tests and docs (marker `[UA3 2026-12-19]`)

- `docs/qa/ui-redesign/tests/B-ui-behavior.test.tsx`: "Configuration: Copy commands for <host name>" now opens the Deployment targets tab (renamed); the copy-button enumeration visits both configuration tabs: Configuration must have 0 code blocks and 0 copy buttons, Deployment targets at least 1, typed secrets never reach the clipboard (stronger than before, same checks per tab).
- `docs/qa/ui-adjustments-2/tests/B-ui.test.tsx` UA2-B-060 (chain check absent on both configuration tabs; heading "Deployment targets" absent in Configuration and present in the third tab); UA2-B-061 (Settings has no "Deployment targets") unchanged and passing.
- `docs/qa/password-protection/tests/partD-ui.test.tsx`: the filter list now also ignores 'Deployment targets'. Note: the tabs have `role="tab"`, not `button`, so this filter was never reached by them; the edit is defensive and the test passed before and after.
- `docs/qa/ui-redesign/tests/baseline-text.test.tsx`: cert section adapted like the G copy (cert() tab option, `cert-config` and `cert-deploy` dumps). Its other, older fixtures (password length, chain-check test, stale since ui-adjustments-2) were not touched, so the file still fails on those as before; its 11 `cert-deploy` dumps are byte-equal to those of the G copy (checked with cmp). The current-state snapshot test is `tests/G-baseline-text.test.tsx`; `docs/qa/ui-adjustments-2/tests/B-baseline-text.test.tsx` and `B-run-snapshot.sh` are left untouched.
- Case docs: `docs/qa/cert-auto-renew/test-cases.md` section 7 and 17 location notes and CR-TC-137 row ("was: Configuration tab"); `docs/qa/ui-adjustments-2/test-cases.md` rows "Deployment targets location" and "Certificate chain check removed". CR-TC-117 ("Configuration page; saved secrets") stays true (secret status line is in Configuration). `docs/qa/ui-redesign/` has no test-cases file (only results and test-report, which are historical records and were not edited); no other test-case doc names the location (grep).

## Defects

D-UA3-G1 (S3, test flake candidate, not a confirmed product defect): `docs/qa/ui-adjustments-2/tests/B-ui.test.tsx` cases UA2-B-031/032/033 (show-password state reset after submit) fail intermittently when the file runs alone or inside the whole `test/qa` run; in the whole-dir run UA2-B-033 failed in both of my full runs. Repro: `cd <scratch> && TZ=UTC npx vitest run test/qa/B-ui.test.tsx` (3 of 6 runs red, 5 of 5 red in an earlier batch, a different one of 031/032/033 each time; message `expected 'text' to be 'password'`). Expected (ui-adjustments-2): the field returns to hidden when the value becomes empty. Actual: the assertion runs right after the value becomes empty and the type is still `text`. It is independent of this change: with the ad80615bdbe6 `Page.tsx` restored it also failed (UA2-B-031, 1 of 6 runs on the subset); these cases render the lock and set-password screens, not the certificate page. Limit: I did not analyze the password field source; whether the product resets one render late (harmless) or the test races is not decided. Evidence: flake runs not saved as files; the full-run failure is in regr-before-all.log and regr-after-all.log.
No defect against the ui-adjustments-3 spec found by group G.

## TBD / NOT ASSERTED

1. The decided sentence for the other tab is checked in the dump only for the case "saved from Configuration, viewed on Deployment targets"; the opposite direction is group U (UA3-U cases) and the unit test `cert-tabs.test.tsx`.
2. Whether the tab name in the tab strip counts toward "the words Deployment targets appear nowhere in the Configuration tab": I read the spec as tab name = part of the tab strip, which is shared by all pages (spec: "appear as the tab name and the heading of the new tab").
3. The `chain check` test of `ui-redesign/tests/baseline-text.test.tsx` and its older password fixtures are stale since ui-adjustments-2 and were not repaired here (out of scope).

## Mutation controls (scratch copy of the source; restored, hash `c23732fa13af` after)

| Control | Mutation in `src/tools/cert/ui/Page.tsx` | Tests | Result |
|---|---|---|---|
| M1 | deployment section rendered on both tabs (`section !== 'zz'`) | B-g and UA2-B-06x | killed: 2 fail (enumerate case, UA2-B-060); the "Copy commands" case survives by design (it only needs the button on the third tab) |
| M2 | deployment section rendered only under Configuration (`section === 'config'`) | same | killed: 3 fail (copy commands, enumerate, UA2-B-060) |
| M3 | tab label "Deployment targets" to "Deployment" | same | killed: 3 fail |
| M1b | as M1 | `G-baseline-text` + classifier | killed: classifier reports 20 findings (second "Save configuration" lines not decided in the Configuration dumps), plus 3 failing tests |
| M3b | as M3 | `G-baseline-text` | killed: 13 of 84 tests fail |
| control | none | same tests unmutated | 13 passed |

## Commands run (abridged)

- `bash docs/qa/final/snap-hash.sh <root>` (start, scratch copies, end).
- `shasum -a 256 -c docs/qa/ui-adjustments-3/baseline/src-file-hashes.txt`; `diff -ru /tmp/qa-hangar-ua2-eF5w/test <scratch>/test`.
- Gates in `/tmp/qa-hangar-ua3g-*` (rsync without docs/qa, out, .vitest, dist): `npm test`, `npm run lint`, `npm run typecheck`, `npm run build`, `npm run scan`, `npm run smoke` (TZ=UTC).
- `bash docs/qa/ui-adjustments-3/tests/G-run-snapshot.sh <repo> /tmp/ua3-after1` and `/tmp/ua3-after2`; `diff -r`; `node docs/qa/ui-adjustments-3/tests/G-classify-diff.mjs docs/qa/ui-adjustments-3/baseline/snapshots /tmp/ua3-after1`; `bash docs/qa/ui-adjustments-2/tests/B-run-snapshot.sh <repo> /tmp/ua3-orig` (expected to fail).
- `bash docs/qa/ui-adjustments-3/tests/G-run-regression.sh <scratch> <prefix>` before (scratch without docs/qa) and after (scratch with docs/qa) the rewrites.
- Mutations by `sed -i ''` on the scratch `Page.tsx` only; `gitleaks detect --source docs/qa --no-git --redact --config .gitleaks.toml` from the real repo.
