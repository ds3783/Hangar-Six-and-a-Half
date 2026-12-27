# Results TS-G: gates, regression of the old QA suites, baseline texts and screenshots, documents, hygiene, flake

Spec: `openspec/changes/tool-secrets/specs/tool-secrets/spec.md` (all sections and rulings; "Removal scope", "Page while not converted", status bar text rulings). `design.md`, `tasks.md`, `review.md` only for test method and the developer deviations (review.md row "开发 提测": deviations 1 to 5, PM rulings: 1 fixed, 2 accepted, 3 and 4 accepted with the duty to mark them in QA reports, 5 accepted).

Snapshot under test (real repo, unchanged by me): src `168c8b54a15a114f`, test `1a14508606e84d05`, scripts `13adda547641bebc`, merged `3e0cb0635a246174`, snap id (`bash docs/qa/final/snap-hash.sh`) `9842f7729f4b`. Start of run: identical to the brief. End of run: identical (all four values and the snap id re-computed). Every scratch copy I used also has snap id `9842f7729f4b`.
Real repo: written only under `docs/qa/tool-secrets/` (new files only; no old QA file edited). Fixtures of migration tests are hand-built (frozen old code path is not available), real keychain and real old installations: not run (manual). Nothing in this group touches `~/Library/Application Support/hangar6` (smoke and capture use a temp userData: `src/main/index.ts` sets it to a temp folder under `HANGAR_SMOKE=1`; capture sets `userData` to a `mkdtemp` folder).
Machine load while I ran (other QA groups in parallel): load average 43 to 56. Two old tests that copy the whole repo (about 13 s each) therefore hit their 20 s test timeout once in a full run; both pass alone (TS-G-026).

Evidence folder: `evidence/G/` (relative to this file). Tests and scripts: `tests/adapted/` (adapted copies with marker `[TS 2026-12-22]`, runners), `tests/G-mutate.sh`, `tests/G-docs-check.sh`, `tests/G-shape.test.ts`.

## 1. Gates (fresh scratch copy of the repo, no `test/qa`)

| ID | Spec ref | Expectation | Result | Evidence |
|---|---|---|---|---|
| TS-G-001 | review.md "开发 提测" | `npm test`: developer says 53 files / 763 tests, all pass | PASS, real numbers: 53 files, 763 tests, exit 0 | npm-test.log |
| TS-G-002 | gate | `npm run lint` | PASS exit 0 | lint.log |
| TS-G-003 | gate | `npm run typecheck` | PASS exit 0 | typecheck.log |
| TS-G-004 | gate | `npm run build` | PASS exit 0 | build.log |
| TS-G-005 | gate | `npm run scan` (gitleaks, repo config) | PASS exit 0, "no leaks found" (23.76 MB) | scan.log |
| TS-G-006 | gate | `npm run smoke` | PASS exit 0: bridge present, no node/process in renderer, CSP, set-password screen, setup, wrong password, unlock, tool list `cert`, main screen "Run / Configuration / Deployment targets" | smoke.log |
| TS-G-007 | gate | `npm run package` (unpacked app) | PASS exit 0 (`dist/mac-arm64`). The packaged app was not started by me | package.log |
| TS-G-008 | gate, "Removal scope" (capture scenario `secrets` and its screenshot gone) | `npm run capture` | PASS exit 0: 64 PNG plus `CAPTURE.txt`, 0 MISMATCH; no scene named `secrets`; new scene `status-upgrade-failed` (light, dark) exists | capture.log, screens-own/ |
| TS-G-009 | brief | snapshot ids identical at start and end | PASS (see top) | this file |

## 2. Screenshots

Developer set `/tmp/screens-ts` copied without `secrets-*.png` (it had none) to `evidence/G/screens-ts` (64 PNG); my own capture in `evidence/G/screens-own` (64 PNG + `CAPTURE.txt`). Compared with ImageMagick `compare -metric AE -fuzz 3%` (method controls in `screens-compare.txt`: identical image 0, cert-config vs security 96047 px, light vs dark 2.49 million px).

| ID | Spec ref | Expectation | Result | Evidence |
|---|---|---|---|---|
| TS-G-010 | brief | own capture equals the developer's | PASS: 62 of 64 identical at 3% fuzz, 58 byte-identical. Differing: `cert-run-running-dark/light` (15 and 17 px in a 28x26 box at the spinner: I cropped and looked at it, the spinner arc is rotated; animation), `hostkey-changed-light`, `hosts-removed-notice-light`, `logs-light`, `remove-dialog-dark` (below 1 px, 0 at 3% fuzz; anti-aliasing noise) | screens-compare.txt |
| TS-G-011 | "Page" (credential inputs in Configuration) | I opened `cert-config-light.png` (1100x688 CSS px at 2x): Certificate section (wildcard name, certificate id), Namecheap section (username, checkbox "Use a different user name for commands", IPv4, API URL, then a label "Namecheap API key" with an empty password field, an eye icon at its right end, and buttons "Save" and "Clear" that are cut off by the window edge). Status bar says "Ready" | PASS (visual). The status line below the buttons and the Cloudflare section are below the fold of this 900x600 window and not visible in the picture | screens-own/cert-config-light.png |
| TS-G-012 | same | `cert-config-dark.png`: same layout on a dark background (near-black page, light text, orange tab underline), the input has a lighter border, nothing unreadable | PASS (visual) | screens-own/cert-config-dark.png |
| TS-G-013 | same | `cert-config-different-user-light/dark.png`: checkbox checked (orange box, check mark), "Command user name" field with `example-ops`, help text under it, IPv4 and API URL below; the credential rows are below the fold | PASS (visual) | screens-own/cert-config-different-user-*.png |
| TS-G-014 | "Removal scope", Settings has only the Security tab | `security-light/dark.png`: heading "Settings", ONE tab "Security", cards "Auto-lock" (field 10, orange "Save timeout") and "Change password" (three password fields with eye icons, orange "Change password"); sidebar has Settings highlighted; no Secrets tab | PASS (visual) | screens-own/security-*.png |
| TS-G-015 | "Status bar text ... could not be converted" | `status-upgrade-failed-light.png`: Run tab with "The reissue will be sent for certificate id 1234567." and "Start reissue"; status bar is warning yellow with a triangle icon and the text "Some data could not be converted. It will be retried at the next unlock." (exact spec text). Note: this scene is a canned fixture; the Run tab shows the normal start button although the spec says the tool channels answer NOT_CONVERTED in this state (the fixture does not call the real tool) | PASS for the text; fixture limitation noted | screens-own/status-upgrade-failed-*.png |
| TS-G-016 | list of screenshots that differ from the earlier captures (`docs/qa/ui-redesign/screens`, state before this change, 66 PNG, fuzz 3%) | each difference explained by a spec item | PASS: `cert-config-light/dark` (7900 px: credential inputs, Save/Clear, status lines, and the sections), `security-light/dark` (1800 px: Secrets tab removed, the tab strip has one tab), `logs-dark` (7 px, sub-pixel noise) and `cert-run-running-light` (19 px spinner) differ; NEW `status-upgrade-failed-light/dark` (status bar text, spec "Status bar text ..."); GONE `secrets-light/dark` (spec "Removal scope"). `cert-config-different-user-*` unchanged because the changed part is below the fold. All other 56 of the 62 common screenshots are identical | screens-compare.txt, this table |

## 3. Regression of the old QA suites

Known baseline before this change: 23 old failures (list `docs/qa/ui-redesign/evidence/A/rerun3/fail.list`; all 23 still fail for the same reasons and none passes now) plus 5 stale `UA3-U-005/006/014/030/040` in the old `ui-adjustments-3/tests/U-ui.test.tsx` (documented in ui-adjustments-5 results).

| ID | Spec ref | Expectation | Result | Evidence |
|---|---|---|---|---|
| TS-G-020 | brief | run `docs/qa/data-encryption/tests/G-run-regression.sh` (QA_SRC real docs/qa), unchanged files | RESULT: 1051 tests executed, 245 failed = 23 known + 222 caused by this change; 40 of 81 files with failures; 4 more files cannot be loaded (`B-ui`, `B-ui-behavior`, `ui2-secrets`, `ui3-secrets`: import of removed `SecretsTab.tsx`) | regr/de-run.out, de-all.log, de-all.fail, classification-unadapted.txt |
| TS-G-021 | brief | run `ui-adjustments-4/tests/G-run-regression.sh` | RESULT: 849 executed, 126 failed, 16 files fail to load. This older runner does not copy `de-read.ts` (the helper the data-encryption rewrites import), so 12 files (crA-key, crA-reissue, crA-verify, crB-config, crB-workflow, crC-flow, crC-secrets, crC-trust, crC-ui, crD-flow, part1-redactor-secrets, partD-cert) stop with "Cannot find module ./de-read" and run no tests, plus the 4 SecretsTab files. Judged: the runner is stale and the TS-G-020 runner is the superset; the failures of the files that did run have the same causes as TS-G-020 (not compared one by one) | regr/ua4-run.out, ua4-all.log |
| TS-G-022 | classification of the 222 new failures | each is an expected change, a defect or a flake | PASS, 0 defects: 160 = old cert harnesses (`crA/crC/crD`) store the version 1 configuration object shape and the old Workflow factory signature, version 2 validation refuses it (spec "configuration v2"); 15 = old harnesses never run the conversion check so tool channels answer NOT_CONVERTED (spec "Certificate tool state while conversion is skipped"); 37 = old `U-ui` fake `getConfig` view has no `credentials` field; 10 = removed channels and slots: `part2-core` AS-TC-111/113/114 (`registry.slots`, `secretSlots`), `partA` PW-TC-010/030 (`core:secrets:slots`), `ui1-shell` UI-TC-013, `ui3-logs` UI-TC-146 and `ui3-shell` UI-TC-147 (`core:secrets:set`), `A-chain` UA2-A-201 (cert action list is now 15, was 13), `A-chain` UA2-A-221 (a test filter names `spec.md:273` of the cert-auto-renew spec, that sentence is now at line 277 because the spec file was edited on 2026-12-21; documentation drift, no behavior). Plus the unloadable 4 files (SecretsTab removed) | classification-unadapted.txt |
| TS-G-023 | brief | shared helpers still let old tests load; adaptation feasible | PASS: `cert-kit` exports `validConfig` (v2) and `validConfigV1`; old tests that import it still load. Adaptation needed only in 4 old harnesses and 14 test files (listed in 3.1) | tests/adapted |
| TS-G-024 | brief | adapted copies pass | PASS: with the adapted copies overlaid (`tests/adapted/run-adapted.sh`): 1174 tests collected, 1138 passed, 28 failed, 4 skipped (retired Secrets-tab tests). The 28 are exactly the 23 known + the 5 stale `UA3-U-005/006/014/030/040` (list compared with `comm`: 0 new, 0 known now passing). The 5 stale are covered by the ua5 adapted copy `U3-ui` (TS-G-027) | regr/ad4-all.log, ad4-all.fail |
| TS-G-025 | brief | collected tests vs the old 1205 | OBSERVATION: 31 fewer tests collected: `ui2-secrets` (Secrets tab) and `ui3-secrets` are not loadable and are retired (spec "Removal scope"; their cases are replaced by the project test `test/ui/cert-credentials.test.tsx` and the QA group S page tests); `UA2-B-061` has one row instead of two. 4 cases are `it.skip` with the marker `[TS RETIRED]` in the adapted `B-ui`, `B-ui-behavior`. The old rule "no show control on stored-value inputs" (`UA2-B-040`, `B-ui-behavior`) is superseded by the spec ("password field with the show and hide control of the other password fields"); the adapted `C-ui` UA5-C-12 now ignores "show" buttons that belong to the credential inputs (regex narrowed to `show.*(url|api url)`) | adapted/ |
| TS-G-026 | flake rule | rerun suspicious failures | PASS (flake): in the full run `part2-157-boundary-r3` and `part2-hygiene` failed with "Test timed out in 20000ms" (machine load 43 to 56); alone, 3 runs x 14 tests all pass (28 to 31 s per run) | regr/flake-timeout-isolated.log |
| TS-G-027 | brief | ua5 suites `C-ui`, `R-request`, `U3-ui` and the data-encryption suites, unadapted | RESULT: 260 tests, 184 failed. Causes: `M-crash` 58, `M-failmodes` 5, `M-gate` 3, `M-migration` 2 (harness writes a version 1 configuration fixture; the encryption migration tests then read it through the version 2 store), `C-ui` 48 + `R-request` 3 (harness stores the old config object, old key names, old status line texts), `U3-ui` 37 (fake view without `credentials`), `G-store-errors` 14 (NOT_CONVERTED), `E-locked` 14 + `E-flow`, `E-failclosed` files (old secret names cert.namecheapApiKey), `G-baseline-text` (needs BASELINE_OUT; run in section 4) | regr/ex1-all.log |
| TS-G-028 | brief | adapted copies of those suites | PASS: `tests/adapted/run-extra.sh <scratch> <prefix> adapted`: 378 tests, 377 passed, 1 skipped, 0 failed (`G-baseline-text` is skipped here, see section 4) | regr/ex4-all.log |
| TS-G-029 | brief | defects | 0 defects found by regression. The adaptations changed only: configuration shape, stored secret names (`cert.namecheap.main.apiKey`, `cert.cloudflare.main.token`), conversion check call, getConfig view field, status line texts, error key names `namecheap.main.<field>`, removed channels. No expectation was loosened except the two items named in TS-G-025 (retired Secrets tab tests; narrowed show-button regex) | tests/adapted |

### 3.1 Adapted copies (all in `tests/adapted/`, marker `[TS 2026-12-22]` on line 1, original files untouched)

Harnesses: `crA-harness.ts`, `crC-harness.ts`, `crD-harness.ts`, `crD-toolrig.ts`, `partD-harness.ts`, `extra/C-harness.ts`, `extra/E-harness.ts`, `extra/M-harness.ts` (fixture `cert/config.json` is version 2: these tests check the ENCRYPTION migration; the credential conversion belongs to group M). Tests: `crC-flow`, `crC-secrets`, `crD-locked`, `U-ui`, `A-chain`, `part2-core`, `partA-secrets-setup`, `partA-channels-throttle`, `ui1-shell`, `ui3-logs`, `ui3-shell`, `B-ui`, `B-ui-behavior`, `extra/C-ui`, `extra/R-request`, `extra/U3-ui`, `extra/E-locked`, `extra/E-flow`, `extra/E-failclosed`, `extra/G-store-errors`, `extra/G-baseline-text`. Runners: `run-adapted.sh`, `run-extra.sh`, `run-snapshot.sh`.

## 4. Baseline text dumps (`docs/qa/data-encryption/baseline/snapshots`, 102 dumps taken before data-encryption)

Run: `tests/adapted/run-snapshot.sh` (same as `G-run-snapshot.sh` but with the adapted dump test: `credentials` view, v2 account list, error key `namecheap.main.clientIp`, the `settings secrets` describe skipped). Result: 79 passed, 4 skipped, 1 failed (`inventory: captured at least one snapshot per group` fails because the group `settings-secrets` no longer exists: expected, spec "Removal scope"). 98 dumps written.

| ID | Spec ref | Expectation | Result | Evidence |
|---|---|---|---|---|
| TS-G-030 | brief | every differing dump explained | PASS, 0 undecided: 69 identical, 28 changed, 4 removed, 0 new (28 + 4 = 32 of 102). Groups below | snapshot-filelist.txt, snapshot-diff.patch |
| TS-G-031 | data-encryption rulings (earlier change) | 4 `lock__*` and 6 `set-password__*` dumps | PASS: the data-encryption classifier (`G-classify-diff.mjs`) explains every changed line (reset dialog text, reset button, set-password note and warning, intro): 0 findings for these 10 files. They are not caused by this change | snapshot-classify.txt |
| TS-G-032 | ui-adjustments-5 + this change | 10 `cert-config__*` dumps | PASS: 56 distinct changed lines (counts per line in `snapshot-cert-config-lines.txt`), each in one of two groups. ua5 items: headings "Namecheap" and "Cloudflare" instead of "Namecheap and Cloudflare", "Namecheap username", checkbox "Use a different user name for commands", "Command user name", IPv4 help text, section notes ("the wildcard name and certificate id are kept ..." and "the zone name and zone id are kept ..."), zone fields moved to the Cloudflare section. This change: per section a password input "Namecheap API key" / "Cloudflare token" (value masked, 0 chars) with a "Show password" button and buttons "Save <name>" and "Clear <name>" (visible text "Save" and "Clear"), and the status lines `Namecheap API key: set (ends with wxyz)` (9 dumps) / `Namecheap API key: not set` (1 dump) and `Cloudflare token: not set`, replacing the old line `Namecheap API key: set (ends wxyz). Cloudflare token: not set. Both are entered in the Secrets tab.`. The one dump with a field error (`save-field-errors`) still shows the error after the key rename | snapshot-cert-config-lines.txt |
| TS-G-033 | "Removal scope" | 7 `settings-security__*`, `shell__no-tools`, 4 removed `settings-secrets__*` | PASS: in each `settings-security__*` the only differences are the removed lines `Secrets` and `tab "Secrets" selected=false`; `shell__no-tools` changes because the Settings page opens on the Security tab now (old: Secrets tab "No tool needs secrets."); the four `settings-secrets__*` dumps are gone with the page | snapshot-diff.patch |
| TS-G-034 | mutation control | the dump comparison can fail | PASS: with `ends with` changed to `ends` in `Page.tsx` (GM13) 9 `cert-config__*` dumps differ from the accepted dumps (`9 < ...ends with wxyz`, `9 > ...ends wxyz`) | evidence/G/mut/snapshot-mutation.txt |

## 5. Documents

README.md (Chinese and English sections) and architecture.md (English and Chinese). Script `tests/G-docs-check.sh` (every required phrase present, no stale phrase), log `docs-check.log`.

| ID | Spec ref | Expectation | Result | Evidence |
|---|---|---|---|---|
| TS-G-040 | tasks 7.2, spec "Going back to an older app version ... is stated in the README" | state where credentials are entered | PASS: README "entered in Certificates > Configuration, next to the account they belong to (the account in use is `main`)"; architecture.md "entered per account in Certificates > Configuration; the channels are write-only and answer only set/not set and the last four characters" | docs-check.log |
| TS-G-041 | same | accounts | PASS: both files: lists `namecheapAccounts`, `cloudflareAccounts`, account `main`, a run records its accounts when it starts | docs-check.log |
| TS-G-042 | same | no downgrade after migration, do not reset | PASS: README "After the conversion do not start an older build on this data folder, and do not reset if an older build shows the certificate configuration as damaged: the data is intact and a reset would destroy it."; architecture.md "Going back to an older build after the conversion is not supported ... Do not reset; the data is intact." The claim that an older build shows the configuration as damaged: unverified (the old code is not available; fixtures hand-built) | docs-check.log |
| TS-G-043 | same | certificate tool unusable while the encryption migration failed (data format 1) | PASS: README "If the encryption migration of the data folder failed, the conversion does not run and the certificate tool stays unavailable until that migration has succeeded"; architecture.md "(data format still 1) ... stays unusable until the migration succeeds" | docs-check.log |
| TS-G-044 | brief | no stale text about Settings > Secrets, `secretSlots`, Secrets tab | PASS for README.md, architecture.md, `src`, `scripts`: 0 hits for "Both are entered in the Secrets tab", "Enter it in the Secrets tab", "secretSlots", "SecretsTab", "core:secrets:slots", "Settings > Secrets". `test/`: only the two negative assertions (`test/core-channels.test.ts` unknown-channel test, `test/cert/index.test.ts` `secretSlots` undefined). FAIL for `docs/` outside qa: see D-TS-G1 | stale-text-grep.txt, docs-check.log |
| TS-G-045 | brief | tasks.md says 7.2 unchecked: does the content exist | YES: all four items of 7.2 exist (TS-G-040 to 043). The remaining part of 7.2, "refresh screenshots": the developer's screenshots are in `/tmp/screens-ts` (not in the repo), and the default capture folder `docs/qa/ui-redesign/screens` still holds the old set including `secrets-light/dark.png` (see D-TS-G2). `tasks.md` is not updated (not my file) | stale-text-grep.txt |
| TS-G-046 | brief | list of changed tests: developer says added tool-secrets, tool-secrets-upgrade, tool-secrets-channels, cert/accounts, ui/cert-credentials, helpers/tool-wire; deleted ui/secrets | PASS for added and deleted: all six added files exist, `test/ui/secrets.test.tsx` is gone. Changed existing files cannot be isolated: the only recorded inventory (data-encryption baseline) predates data-encryption and ui-adjustments-5 too; 20 existing files differ from it (data-encryption, ui-adjustments-5 and this change together), 11 of them mention tool-secrets terms (list in `test-tree-vs-baseline.txt`). "No weakened assertions" in those files: NOT ASSERTED (TBD), no per-change baseline | test-tree-vs-baseline.txt |

## 6. Hygiene and flake

| ID | Spec ref | Expectation | Result | Evidence |
|---|---|---|---|---|
| TS-G-050 | brief | `npm run scan` in the real repo | PASS exit 0, no leaks (28.5 MB, includes the evidence files of all groups at that time) | scan-real-repo.log |
| TS-G-051 | brief | `gitleaks detect --source docs/qa/tool-secrets --no-git --redact` | PASS exit 0, no leaks (4.7 MB) | gitleaks-docs-qa-tool-secrets.log |
| TS-G-052 | brief | `test/repo-hygiene.test.ts` passes with docs/qa present | PASS 14 of 14 (scratch copy with the current `docs/`) | repo-hygiene-with-qa.log |
| TS-G-060 | flake | new project tests 5 times: `test/tool-secrets.test.ts`, `test/data/tool-secrets-channels.test.ts`, `test/data/tool-secrets-upgrade.test.ts`, `test/ui/cert-credentials.test.tsx`, `test/cert/accounts.test.ts` | PASS: all five together 5 x (5 files, 71 tests) green; each file alone 5 x green (21, 7, 26, 8, 9 tests); no flake. (Under load 43 to 56) | flake-5x-project.log, flake-5x-each.log |

## 7. Defects

| ID | Severity | Repro | Expected (spec quote) | Actual | Evidence |
|---|---|---|---|---|---|
| D-TS-G1 | S3 | `bash docs/qa/tool-secrets/tests/G-docs-check.sh <repo>`; or `grep -rn "Secrets tab" docs/design docs/design-prompt.md` | no stale text saying credentials are entered in Settings > Secrets (brief), spec "Removal scope": the Settings > Secrets page is removed | `docs/design-prompt.md` line for the Configuration page still says "Namecheap API key: set (ends a1b2). Cloudflare token: not set. Both are entered in the Secrets tab." with a link to the Secrets tab, and describes the heading "Namecheap and Cloudflare"; the design mockups `docs/design/pages/SettingsSecrets.html`, `CertConfig.html` (and `index.html`, `Tabs.html`, `SettingsSecurity.html`, `SettingsHosts.html`, `HostForm.html`, `HostKeyDialog.html`, `RemoveHost.html`) still show Secrets tab content. Same pattern as before: `SettingsHosts.html` is stale too (Settings has had no Hosts tab since ui-adjustments-4) and data-encryption QA (DE-G-031) recorded `docs/design` mockups as stale design artifacts, not app documents. Not app documents (README and architecture.md are clean) | stale-design-docs.txt, docs-check.log |
| D-TS-G2 | S3 | `ls docs/qa/ui-redesign/screens \| grep secrets` | spec "Removal scope": "the capture scenario `secrets` and its screenshot ... are removed" | the scenario is gone from `scripts/capture` (my capture has no such scene) but the default output folder `docs/qa/ui-redesign/screens` (README: default capture output) still contains `secrets-light.png` and `secrets-dark.png`, and does not contain the new `status-upgrade-failed-*.png`: the folder was not refreshed (the developer wrote to `/tmp/screens-ts`). tasks 7.2 "refresh screenshots" is unchecked | screens-own/ (no secrets-*), stale-text-grep.txt |

No S1 or S2 defects found by group G.

## 8. TBD (spec silent, or not checkable)

- NOT ASSERTED (TBD): that an older build shows the version 2 configuration as damaged (the old code is not available; docs claim it).
- NOT ASSERTED (TBD): "no weakened assertions" in the existing test files this change touched (no per-change baseline of test files).
- NOT ASSERTED (TBD): status line and credential rows in a real 900x600 window below the fold (the capture shows only the top; group S has real-window checks).
- SKIPPED (manual): real keychain, real old installation, packaged app start, notarized build.

## 9. Mutation controls (scratch copy of the SOURCE, `tests/G-mutate.sh`, one source edit each, restore after, snap id re-checked)

Run on the adapted regression set (old suites with adapted copies) unless noted. KILLED = the named tests turned red.

| ID | Mutation | Tests run | Result |
|---|---|---|---|
| GM1 | `namecheapKeyName` returns `namecheap.<id>.key` | crC-secrets, E-locked | KILLED (29 failed) |
| GM2 | `cloudflareTokenName` returns `cloudflare.<id>.tok` | same | KILLED (29 failed) |
| GM3 | `getConfig` answers `creds` instead of `credentials` | crC-secrets, C-ui | KILLED (48 failed) |
| GM4 | status line `set (ends with ....)` becomes `set (ends ....)` | C-ui | KILLED (4 failed) |
| GM5 | registry gets a `slots()` method again | part2-core (adapted) | KILLED (1 failed) |
| GM6 | channel `setCredential` renamed | A-chain (adapted) | KILLED (1 failed) |
| GM7 | NOT_CONVERTED gate disabled (`if (false) throw`) | crD-tool, G-store-errors, partD-cert | SURVIVED the old suites (25 passed); KILLED by the project tests (7 failed): gap exists only in old suites, covered by `test/data` and QA group M |
| GM8 | Settings gets a "Secrets" tab button again | B-ui, ui1-shell (adapted) | KILLED (3 failed) |
| GM9 | tool secrets lose the owner prefix (`name = local`) | crC-secrets, crD-tool, E-locked | KILLED (35 failed) |
| GM10 | unknown account no longer refused in `setCredential`/`clearCredential` | crC-secrets, C-ui, crD-tool | SURVIVED the old suites; KILLED by the project tests (1 failed) |
| GM11 | status line `not set` becomes `unset` | C-ui, U3-ui | KILLED (3 failed) |
| GM12 | shape guard of the version 2 store no longer requires `namecheapAccounts` | G-store-errors, M-migration, E-failclosed | SURVIVED the old suites AND the project tests: test gap. Added `tests/G-shape.test.ts` (3 tests; control passes on real source); now GM12 and GM12b (guard for `cloudflareAccounts`) are KILLED (1 failed each) |
| GM13 | dumps: `ends with` becomes `ends` | adapted snapshot run | 9 dumps differ (TS-G-034) |
| GD1 | README without "do not start an older build on this data folder" | `G-docs-check.sh` | KILLED (FAIL missing) |
| GD2 | architecture.md `NOT_CONVERTED` renamed | same | KILLED |
| GD3 | README gets the stale sentence "Both are entered in the Secrets tab." | same | KILLED |
| GD4 | `src` gets `secretSlots` | same | KILLED |
| GS1 | screenshot compare method | `compare` controls | identical 0 px, different pages 96047 px, light vs dark 2.49 million px: the method can fail |

Totals: 17 mutations (GM1 to GM13, GD1 to GD4) plus 1 method control. Killed by the checks of this group: 14 (GM1 to GM6, GM8, GM9, GM11, GM13 as a dump difference, GD1 to GD4). GM7 and GM10 survive the old suites and are killed by the project tests. GM12 survived the old suites and the project tests until `G-shape.test.ts` was added (now killed). Open survivors after G-shape: none.

## 10. Commands

```
rsync -a --exclude /out --exclude /.vitest --exclude /dist <repo>/ $D/      # D=/tmp/qa-hangar-ts-G-XXXX
cd $D && TZ=UTC npm test; npm run lint; npm run typecheck; npm run build; npm run scan; npm run smoke; npm run package; npm run capture
bash docs/qa/data-encryption/tests/G-run-regression.sh $D <prefix>               # TS-G-020
bash docs/qa/ui-adjustments-4/tests/G-run-regression.sh $D <prefix>              # TS-G-021
bash docs/qa/tool-secrets/tests/adapted/run-adapted.sh $D <prefix>               # TS-G-024
bash docs/qa/tool-secrets/tests/adapted/run-extra.sh $D <prefix> [adapted]       # TS-G-027, 028
bash docs/qa/tool-secrets/tests/adapted/run-snapshot.sh <repo> <out>             # section 4
node docs/qa/data-encryption/tests/G-classify-diff.mjs <baseline> <out>
bash docs/qa/tool-secrets/tests/G-mutate.sh $MD <log-dir>                        # section 9, MD = other scratch copy
bash docs/qa/tool-secrets/tests/G-docs-check.sh <repo>
TZ=UTC npx vitest run test/qa/G-shape.test.ts                                    # copy of tests/G-shape.test.ts
compare -metric AE -fuzz 3% a.png b.png null:
npm run scan ; gitleaks detect --source docs/qa/tool-secrets --no-git --redact
```
Scratch directories (`/tmp/qa-hangar-ts-G-*`) were deleted at the end.
