# Results UA6-G: gates, regression of the old QA suites, baseline texts and screenshots, documents, hygiene, flake

Spec: `openspec/changes/ui-adjustments-6/specs/cert-config-saving/spec.md` (all sections and rulings, later supersede earlier). `design.md`, `tasks.md`, `review.md` (row "开发 提测") only for method and the developer's deviations. Marker for new and adapted files: `[UA6 2026-12-22]`.

Snapshot under test (real repo, not changed by this group): src `6b3c45ad9b110410`, test `36acc6c6788db016`, scripts `db56f7a831e851d7`, merged `92cbc2bc464b04e5`, snap id `004c45fd6bf0`, README.md `1683019f654cb816`, architecture.md `066eaafc6ef105fe`. Start of run and end of run: identical (all values re-computed with `/tmp/qa-ua6-G-snap.sh`; four scratch copies also had snap id `004c45fd6bf0` at creation).
Real repo: written only under `docs/qa/ui-adjustments-6/` (new files) and, as the brief allows for group G, `docs/qa/ui-redesign/screens` (list in 2.3). No old QA file edited. Nothing touched `~/Library/Application Support/hangar6` (`src/main/index.ts` sets a temp userData under `HANGAR_SMOKE=1`; the `SMOKE-NAME` line prints the real path only before that override; capture uses its own temp folder). Fixtures of migration tests are hand-built (frozen old code path not available); real keychain not run.
Machine load while I ran (other groups in parallel): load average 7 to 56. Evidence: `evidence/G/` (relative to this file). Tests, runners, scripts: `tests/adapted/`, `tests/G-mutate.sh`, `tests/G-docs-check.sh`.

## 1. Gates (fresh scratch copy of the repo without QA files)

| ID | Spec ref | Expectation | Result | Evidence |
|---|---|---|---|---|
| UA6-G-001 | review.md "开发 提测" | `npm test`: developer says 55 files / 888 tests | PASS, real numbers: 55 files, 888 tests, exit 0 | npm-test.log |
| UA6-G-002 | gate | `npm run lint` | PASS exit 0 | lint.log |
| UA6-G-003 | gate | `npm run typecheck` | PASS exit 0 | typecheck.log |
| UA6-G-004 | gate | `npm run build` | PASS exit 0 | build.log |
| UA6-G-005 | gate | `npm run scan` (scratch copy) | PASS exit 0, "no leaks found" (28.6 MB) | scan.log |
| UA6-G-006 | gate | `npm run smoke` | PASS exit 0: bridge present, no node/process in renderer, CSP, set-password screen, wrong password refused, unlock, tool `cert`, main screen "Run / Configuration / Deployment targets" | smoke.log |
| UA6-G-007 | gate | `npm run package` | PASS exit 0 (unpacked app built; I did not start the packaged app) | package.log |
| UA6-G-008 | gate | `npm run capture` | PASS exit 0: 66 PNG plus `CAPTURE.txt` and `README.md` (scenes incl. new `cert-config-warnings-light/dark`) | capture.log, screens-own/ |
| UA6-G-009 | brief | snapshot ids identical at start and end | PASS (see top) | this file |

## 2. Screenshots

Compared with ImageMagick `compare -metric AE -fuzz 3%` (script `/tmp/qa-ua6-G-cmp.sh`: byte equality first, then pixel count).

| ID | Spec ref | Expectation | Result | Evidence |
|---|---|---|---|---|
| UA6-G-010 | brief | own capture equals developer's `/tmp/screens-ui6b` (66 PNG + CAPTURE.txt) | PASS: 61 byte-identical; 5 differ only by noise: `cert-run-running-dark` (15 px, spinner arc rotated), `logs-dark` (6.6 px antialiasing), `cert-run-running-light`, `cert-targets-dark`, `logs-light` (0 px at 3% fuzz). Own set has 66 PNG; 61 identical + 5 noise = 66 | cmp-own-vs-dev.txt |
| UA6-G-011 | brief | own capture vs tool-secrets own set (64 PNG) | Differs: `cert-config-light/dark` (1950 px each), NEW `cert-config-warnings-light/dark`; spinner noise in `cert-run-running-*`, 0 px at 3% in `hostkey-failed-dark`, `logs-*`, `cert-targets-dark`. Every difference explained: the two cert-config differences are spec "Stored credentials show a mask" and "One save for the whole page" (the Save/Clear buttons and the status line are gone, the field shows 6 dots and the text "Stored. Type to replace."); the warnings scenes are spec "Saving is not blocked by validation" | cmp-own-vs-ts.txt |
| UA6-G-012 | brief | own capture vs `docs/qa/ui-redesign/screens` before my refresh | Differs additionally in `security-light/dark` (1.8 thousand px). Cause: the Secrets tab removal of the earlier change `tool-secrets` (not this change); the folder was never refreshed for it. See defect D-UA6-G3 | cmp-own-vs-redesign.txt |
| UA6-G-013 | spec "Stored credentials show a mask", "Accessibility" | I opened `cert-config-light.png` (developer's, byte-equal to mine) and `cert-config-dark.png` (mine), 1100x688 CSS px at 2x. Namecheap section: heading, "Namecheap username" with help text, checkbox "Use a different user name for commands" (unchecked), "Allowlisted public IPv4" and "Namecheap API URL" side by side with help text, then label "Namecheap API key" over a password field showing 6 dots, and under it "Stored. Type to replace.". No Save, Clear or status line. The Cloudflare section is below the fold | PASS for text and mask. FAIL for layout of the show/hide eye: it sits at the right end of the description line below the input, not inside the input (compare `security-light.png`, where the eye is inside each password input). See D-UA6-G1 | screens-own/cert-config-light.png, cert-config-dark.png, security-light.png |
| UA6-G-014 | spec "Warnings are shown after a save" | `cert-config-warnings-light/dark.png`: green banner "Configuration saved. Hosts whose paths or commands changed need a new confirmation.", under it an amber banner with a triangle icon "Saved with values that need correction before a run:" and two items `namecheap.main.clientIp: Enter the allowlisted public IPv4 address` and `zoneId: Required`; then the page. Different tone from an error (error banners are red with role alert; this one is amber, `role="status"`). Fixture limitation: the canned warning names the IPv4 field although that field shows a valid `192.0.2.50` in the same picture, and the field-level warnings (`.fwarn`) are below the fold of the 900x600 window, so the picture proves the banner only | PASS (banner), field-level look NOT seen here (group P covers it in real Electron) | screens-own/cert-config-warnings-*.png |
| UA6-G-015 | brief (cert-targets*) | `cert-targets-light/dark.png`: tab "Deployment targets" selected; "Hosts" table (web-1 verified, db-1 password (not set) with amber "not verified", edge-1 verified; Edit, Verify, Remove) and "Deployment targets" form for web-1 (checkbox, certificate path, private key path, owner, group, key file mode) | PASS (visual): same as before this change (cert-targets-dark 0 px at 3% against the tool-secrets set). NOT seen: Deployment targets with warnings, no capture scene has one | screens-own/cert-targets-*.png |
| UA6-G-016 | brief | `cert-config-different-user-light.png` | PASS (visual): checkbox checked, "Command user name" field with `example-ops` and its help text, IPv4/API URL below; credential fields below the fold; unchanged against the redesign set (0 px) | screens-own/ |

### 2.3 Refresh of `docs/qa/ui-redesign/screens` (only legitimate changes)

Replaced: `cert-config-light.png`, `cert-config-dark.png` (mask instead of buttons and status line). Added: `cert-config-warnings-light.png`, `cert-config-warnings-dark.png`. Replaced: `CAPTURE.txt` (scene list: it still listed `secrets-light/dark.png`, lacked `status-upgrade-failed-*` and the new `cert-config-warnings-*`; the folder holds no `secrets-*` PNG). Kept as they were: everything else, incl. `security-light/dark.png` (stale, D-UA6-G3), `cert-run-running-*`, `logs-*`, `hostkey-failed-dark`, `cert-targets-dark` (noise only). After the refresh the folder has 68 files; comparing it with my capture shows only the noise files and `security-*`.

## 3. Regression of the old QA suites

Baseline before this change (brief): 28 failures with the adapted copies (23 known + 5 stale `UA3-U-005/006/014/030/040`), 214 own tool-secrets tests passing. Runners (new, same method as tool-secrets): `tests/adapted/run-adapted.sh <scratch> <prefix> [adapted]` (old suites of `cert-auto-renew`, `password-protection`, `basic-ui`, `architecture-scaffold`, `ui-redesign` B-*, `ui-adjustments-2/3`, with the tool-secrets adapted copies overlaid, then with the UA6 copies), `tests/adapted/run-extra.sh` (data-encryption suites and ui-adjustments-5 C-ui/R-request/U3-ui); the own-suite commands are in section 11. Known baseline list: `docs/qa/tool-secrets/evidence/G/regr/ad4-all.fail` (28 lines).

| ID | Spec ref | Expectation | Result | Evidence |
|---|---|---|---|---|
| UA6-G-020 | brief | old suites with the tool-secrets adapted copies (no UA6 copies) | 1170 collected: 148 failed = the 28 baseline + 120 new; 0 of the 28 passes now | regr/ts-ad-all.log, ts-ad.new |
| UA6-G-021 | classification of the 120 | each is expected change, defect or flake | 0 defects. 114 = the page reads `view.warnings` and the old fake `getConfig` answers (in `ui1-harness`, `ui2-hosts`, `ui3-hosts`, `U-ui`, `B-ui`, `B-ui-behavior`) have no such field: `ui1-hosts` 27, `ui3-hosts` 18, `U-ui` 41, `ui1-hostkey` 9, `B-ui-behavior` 14, `ui2-hosts` 3, `B-ui` 2 (the view of the real tool always has `warnings`; see O-UA6-G2). 4 = `crB-config` CR-TC-049/050/051/053 expect "relative path rejected, nothing persisted": replaced assertion (spec "Saving is not blocked by validation"). 1 = `A-chain` UA2-A-201 lists 15 cert actions, now 13 (`setCredential`, `clearCredential` removed: spec "Credentials travel with the configuration save"). 1 = `part2-hygiene` AS-TC-092 timeout 20 s under load (flake, passes alone 3 of 3) | regr/ts-ad.new, flake-timeout-isolated.log |
| UA6-G-022 | brief | data-encryption + ui-adjustments-5 suites with tool-secrets adapted copies | 378 collected: 70 failed (baseline of this set: 0 failed). C-ui 20 (4 expect credential status lines: `UA5-C-04/05/06/11`; 16 expect "saving refused, nothing stored" for empty command user name `C-23/25/29/30`, empty username with the checkbox off `C-24/24b/32`, `C-26`, invalid address `C-28a..h`: spec "Replaced assertions"), U3-ui 46 (44 = same fake view without `warnings`; 2 = `UA3-U-006` (button list with Save/Clear) and `UA3-U-014` (status lines)), E-locked 2 and M-gate 2 (see O-UA6-G1: `config.save({})` is now refused as structurally invalid before the gate; M-030 counts channels > 30, now 30 because two channels are gone) | regr/ts-ex-all.log, ts-ex.fail |
| UA6-G-023 | brief | own tool-secrets tests (S-*, M-*, G-shape, R-channels; 214 passing before) unadapted | 77 failed, 137 passed. Causes: `setCredential`/`clearCredential` no longer exist (S-rules 10, S-canary 2, S-integration 4, S-ui 11 (Save/Clear page), M-convert2 11, M-gate 2, M-check 1 and M-accounts 1 that probe `NOT_CONVERTED` or write through the channel, M-stops 1), `last4` no longer in the answer or in the view (S-lastfour 22, M-stops 10), `S-removal` TS-S-051 (expects both channels), `R-channels` (channel count now 30) | regr/ts-own.log, ts-own.fail |
| UA6-G-024 | brief | adapted copies in `tests/adapted/` pass | PASS. With the UA6 copies: old suites 1170 collected, 30 failed = the 28 baseline (identical list, `comm`: 0 new, 0 fixed) + 2 load timeouts (`part2-157-boundary-r3`, `part2-hygiene`, flake: 3 of 3 green alone). Extra suites: 378 collected, 2 failed in a loaded run (`UA5-C-13`, `UA5-C-19` of C-ui, load: green 3 of 3 alone, and green in the earlier run), so 0 real; the one unloadable file `G-baseline-text` needs `BASELINE_OUT` (same as in the tool-secrets baseline). Own suites: 214 collected, 182 passed, 32 skipped (retired, listed below), 0 failed | regr/ua6-ad3-all.log, ua6-ex3-all.log, ua6-own4-all.log, flake-C-ui-isolated.log, flake-timeout-isolated.log |
| UA6-G-025 | brief | numbers before and after adaptation | old suites: 148 failed before, 30 after (28 known + 2 flake). Extra suites: 70 before, 0 real after. Own: 77 before, 0 after (32 retired). Defects found by regression: 0 | this table |
| UA6-G-026 | honesty about adaptation | what the adapted copies loosened | (a) Retired (`it.skip`/`describe.skip` with marker `[UA6 RETIRED ...]`): `S-lastfour` (all 22+ cases: no last four exists in any answer or page; replaced by `JSON.stringify(answer)` not containing `last4` in S-rules TS-S-019 and by group W), `S-ui` TS-S-070..079 (credential Save/Clear/status line; replaced by project test `test/ui/cert-credentials.test.tsx` and group P). (b) Emulation: `own/S-harness.ts` and `own/M-harness.ts` emulate the removed `setCredential`/`clearCredential` through the NEW `setConfig` request (`credentials` part) and answer in the old shape, so the old write-rule, canary and integration assertions still run against the new path; side effect: the emulation also saves the configuration (the old channels did not). (c) `UA5-C-28a..g`, `C-23`, `C-24`: "nothing stored" became "stored as typed and shown as warning" (same field key, same text). (d) `crB-config` 049/050/051/053 likewise. (e) `M-gate`/`E-locked`: `save({})` became `save(validConfig())` so that the gate order is what is tested. No other expectation changed. Baseline for the replaced list in the spec: all items of the spec list found among the failures; one failure (`UA5-C-26`, username empty and command user name filled) is not named in the spec list but is the same rule | tests/adapted/ |

### 3.1 Adapted copies (all in `tests/adapted/`, marker `[UA6 2026-12-22]` on line 1, originals untouched)

`ui1-harness.ts`, `ui2-hosts.test.tsx`, `ui3-hosts.test.tsx`, `U-ui.test.tsx`, `B-ui.test.tsx`, `B-ui-behavior.test.tsx` (fake `getConfig` views gain `warnings: {}`; generated from the tool-secrets copies or the old files with one `sed` expression, see line 1 of each), `A-chain.test.ts`, `crB-config.test.ts`, `extra/C-ui.test.tsx`, `extra/U3-ui.test.tsx`, `extra/E-locked.test.ts`, `extra/M-gate.test.ts`, `extra/G-baseline-text.test.tsx`, `own/` (`S-harness`, `M-harness`, `S-canary`, `S-integration`, `S-lastfour`, `S-removal`, `S-rules`, `S-ui`, `M-accounts`, `M-check`, `M-convert2`, `M-gate`, `M-stops`, `R-channels`). Runners: `run-adapted.sh`, `run-extra.sh`, `run-snapshot.sh`.

## 4. Baseline text dumps

Run `tests/adapted/run-snapshot.sh <repo> <out>` (adapted dump test): 79 passed, 4 skipped, 1 failed (`inventory: captured at least one snapshot per group`, group `settings-secrets` is gone: expected, same as in tool-secrets). 98 dumps.

| ID | Spec ref | Expectation | Result | Evidence |
|---|---|---|---|---|
| UA6-G-030 | brief | dumps vs tool-secrets round 1 (`docs/qa/tool-secrets/evidence/G/snapshots-ts`, 98) | PASS: 88 identical, 10 differ, all `cert-config__*`; 0 outside. Every changed line is one of: removed `Save`, `Clear` (20), `Cloudflare token: not set` (10), `Namecheap API key: set (ends with wxyz)` (9) or `not set` (1), the four buttons "Save/Clear Namecheap API key" and "Save/Clear Cloudflare token" (10 each); added `Stored. Type to replace.` (9) and the Namecheap password input value `<6 chars masked>` instead of `<0 chars masked>` (9). Spec: "Stored credentials show a mask", "One save for the whole page" | snapshot-filelist-vs-ts.txt, snapshot-cert-config-lines-vs-ts.txt, snapshot-diff-vs-ts.patch |
| UA6-G-031 | brief | dumps vs data-encryption baseline (102) | PASS: 29 differ and 4 removed (`settings-secrets__*`), the same set as in tool-secrets (28 + manifest): lock/set-password (data-encryption), settings-security and shell (Secrets tab removal, tool-secrets), cert-config (ua5, tool-secrets, this change). Nothing new outside cert-config. 0 undecided | snapshot-filelist-vs-de.txt |
| UA6-G-032 | observation | the dumps cover warnings | NOT COVERED: the fake backend of the dump test answers `warnings: {}`, so no dump shows a warning, banner or "show warnings" hint. Warning text is covered by the project test `test/ui/cert-warnings.test.tsx` and by group P | this table |
| UA6-G-033 | mutation control | the dump comparison can fail | PASS: GM7 below changes one description text: 9 dumps differ | mut/snap7 |

## 5. Documents

Script `tests/G-docs-check.sh` (log `docs-check-ua6.log`); the tool-secrets script `docs/qa/tool-secrets/tests/G-docs-check.sh` (log `docs-check.log`) still passes except the accepted known item.

| ID | Spec ref | Expectation | Result | Evidence |
|---|---|---|---|---|
| UA6-G-040 | tasks 3.2, spec "Rulings on architect design" | README says a run can stop after an invalid edit and continue after correction | PASS: README (English, line "All secrets are entered inside the app ...") "a run can therefore stop after an invalid edit (the run refuses to continue with the message of the invalid value) and continue after the value is corrected"; Chinese section: "因此运行可能在一次无效修改后停下，改正后可继续" | docs-check-ua6.log |
| UA6-G-041 | spec "One save", "Stored credentials show a mask" | README states credentials are saved with the page and the mask | PASS: `"Save configuration" stores every value as entered`, ``shows the mask `******` ``, "typing replaces it, emptying a field you edited removes it, a field you did not edit stays", warnings next to the fields; Chinese section the same | docs-check-ua6.log |
| UA6-G-042 | brief | no stale text about credential Save/Clear/status line or `tool:cert:setCredential` | PASS in README.md, architecture.md, `src`, `scripts`, `docs/` outside qa, `openspec/specs` (empty): 0 hits for `setCredential`, "Save Namecheap", "Clear Namecheap", "Save and Clear", "ends with" (credential sense). `test/`: only the negative assertions (`test/cert/index.test.ts`, `test/data/tool-secrets-channels.test.ts`). FAIL for one sentence of `architecture.md`: see D-UA6-G2 | stale-text-grep.txt |
| UA6-G-043 | brief | tool-secrets `G-docs-check.sh` | PASS except the known accepted item: `docs/design-prompt.md` line with "Both are entered in the Secrets tab." (design-prompt, not an app document; same as D-TS-G1) | docs-check.log |
| UA6-G-044 | mutation control | the docs checks can fail | PASS: README without "a run can therefore stop after an invalid edit" fails (GD1); README with the sentence "Credentials have Save and Clear buttons." fails (GD2); architecture.md with `tool:cert:setCredential` fails (GD3) | docs-check-mutations.log |

## 6. Hygiene and flake

| ID | Spec ref | Expectation | Result | Evidence |
|---|---|---|---|---|
| UA6-G-050 | brief | `npm run scan` in the real repo | PASS exit 0, no leaks (34.2 MB, includes the evidence of all groups at that time) | scan-real-repo.log |
| UA6-G-051 | brief | `gitleaks detect --source docs/qa/ui-adjustments-6 --no-git --redact` | PASS no leaks (re-run at the end; also `docs/qa/ui-redesign`: no leaks) | gitleaks-docs-qa-ua6.log |
| UA6-G-052 | brief | `test/repo-hygiene.test.ts` with docs/qa present | PASS 14 of 14 (scratch copy with the current `docs/`) | repo-hygiene-with-qa.log |
| UA6-G-060 | flake | new project tests 5 times | PASS: the four files together 5 x (4 files, 137 tests) green; each alone 5 x green: `test/cert/config-saving.test.ts` 107, `test/ui/cert-warnings.test.tsx` 5, `test/data/tool-secrets-channels.test.ts` 13, `test/ui/cert-credentials.test.tsx` 12. No flake | flake-5x.log |

## 7. Texts to confirm (QA decision requested by the brief)

| Text | Verdict | Reason |
|---|---|---|
| "Some fields on the Deployment targets tab show warnings." (and "... Configuration tab ...") | CONFIRMED | plain words, same sentence frame as the existing hint "Some fields on the ... tab are not valid.", only the predicate changes, so it is clearly the warning version; no jargon; shown inside the amber banner, the error version stays in the red banner (both verified in `Page.tsx` and in `test/ui/cert-warnings.test.tsx` run) |
| Banner "Saved with values that need correction before a run:" | CONFIRMED | plain; says that the values were saved (not refused) and that a correction is needed before a run (matches the spec rule that entries refuse); distinguishable from an error (amber, triangle icon, `role="status"`, shown below the green "Configuration saved." banner) |
| Items `<field key>: <original message>` | NOT CONFIRMED as written (S3, D-UA6-G4) | the original messages are fine (existing texts), but the key part is internal vocabulary: `namecheap.main.clientIp`, `zoneId`, `targets.h1.certPath` (host id, not host name). A person reading it has to map `clientIp` to "Allowlisted public IPv4 of this computer". Proposal: use the visible field label (and the host name for deployment targets). The spec says "plain, no jargon", and the items are the only place where the page prints keys. Not blocking: the warnings beside the fields carry the same message under the right label |
| Developer remark: command user name warning not shown with the checkbox off | ACCEPTED | the checkbox state is derived from the stored values (different user name when they differ), the warning of that field is then shown under the username field; consistent with ua5 behaviour "Required only under the username" (C-24, adapted copy passes) |
| Developer remark: a failed credential input keeps its text and is sent again at the next save | ACCEPTED | spec "Rulings on QA review": "its field keeps the typed text and shows the length message"; the second save sends the same text again and shows the same message again; nothing is stored twice. The user sees the text, so nothing is sent invisibly |

## 8. Defects and observations

| ID | Severity | Repro | Expected (spec quote) | Actual | Evidence |
|---|---|---|---|---|---|
| D-UA6-G1 | S3 | open Certificates > Configuration with a stored Namecheap API key or Cloudflare token (screenshot `cert-config-light.png`, scene `cert-config`) | "the show/hide control shows the same mask text" and "a password field with the show and hide control of the other password fields" (tool-secrets spec, kept) | The eye button is positioned at `bottom: 1px` of the wrapper `.pwfield`; with the new description line "Stored. Type to replace." inside the wrapper, the eye sits on the description row below the input (about 48 px lower than the input centre in the 2x picture) instead of inside the input as in the Settings password fields (`security-light.png`). Cause: `src/shared/ui/PasswordField.tsx` puts the description inside `.pwfield`; `src/renderer/styles.css` `.h6 .pwtoggle { position: absolute; right: 1px; bottom: 1px }`. The tests cannot see it (jsdom has no layout) | screens-own/cert-config-light.png, cert-config-dark.png, security-light.png |
| D-UA6-G2 | S3 | `grep -n "last four" architecture.md` | docs say what the code does (spec "The last-four logic ... the page does not show it"; test `test/cert/index.test.ts` "getConfig answers only whether a credential is set (no value, no last four)") | architecture.md line "API keys and passphrases are read and written only through the `secrets` service ... the channels are write-only and answer only "set"/"not set" and the last four characters": the certificate tool no longer has credential channels and answers no last four (stale since this change). README line "The UI shows "set" or the last four characters at most." is still literally true ("at most") but no page shows the last four any more: note only | docs-check-ua6.log |
| D-UA6-G3 | S3 | `compare docs/qa/ui-redesign/screens/security-light.png` against a fresh capture | spec of tool-secrets "Removal scope" (Settings has only the Security tab); tasks 3.2 "screenshots" | the committed `security-light/dark.png` in the redesign folder still differ from the current capture by 1.8 thousand px (tab strip with the removed Secrets tab). Not caused by this change and not refreshed by me (brief: only cert-config*). `CAPTURE.txt` of that folder was stale too (replaced, see 2.3) | cmp-own-vs-redesign.txt |
| D-UA6-G4 | S3 | save a configuration with an empty zone id and a bad IPv4 | spec "Texts ... plain, no jargon" (brief) | banner items print internal keys (section 7) | cert-config-warnings-light.png |
| O-UA6-G1 | observation (spec silent, NOT ASSERTED) | call `ConfigStore.save({})` while locked or migrating | tool-secrets/data-encryption: store calls answer LOCKED/MIGRATING | a payload that is structurally invalid is refused with `ConfigValidationError: The configuration is not valid: wildcardName` before the gate is reached; with a structurally valid payload the answer is LOCKED / MIGRATING (adapted `E-locked`, `M-gate` pass). Through the dispatcher the lock guard answers first, so the page never sees it. No data is read or written either way | regr/ts-ex-all.log, adapted E-locked / M-gate |
| O-UA6-G2 | observation | give the page a `getConfig` answer without `warnings` | the real tool always sends `warnings` | `ConfigPanel` throws `Cannot convert undefined or null to object` (`Object.keys(view.warnings)`), the old fake views of 114 old tests trigger it. Internal contract change, not reachable with the real backend | regr/ts-ad-all.log |

No S1 or S2 defects found by group G.

## 9. TBD (spec silent, or not checkable)

- NOT ASSERTED (TBD): whether `save` of a structurally invalid payload must answer LOCKED/MIGRATING before VALIDATION (O-UA6-G1).
- NOT ASSERTED (TBD): "no weakened assertions" in the project test files this change touched: there is no per-change baseline of `test/`; the developer's list of replaced assertions was not available to me beyond review.md.
- NOT ASSERTED (TBD): field-level warnings (`.fwarn`) and Deployment targets with warnings in a real window (no capture scene; group P).
- SKIPPED (manual): real keychain, real old installation, packaged app start.

## 10. Mutation controls (scratch copy of the SOURCE, `tests/G-mutate.sh`, one source line each, restored, snap id of the scratch re-checked by `diff -rq src`)

| ID | Mutation | Tests run | Result |
|---|---|---|---|
| GM1 | warning markup `className="fwarn"` renamed | adapted C-ui (48) | KILLED (16 failed) |
| GM2 | mask `******` becomes 5 stars in `Page.tsx` | C-ui, U3-ui, S-ui (113) | KILLED (3 failed) |
| GM3 | `configWarnings` returns `{}` for a valid structure | C-ui, crB-config (53) | KILLED (20 failed) |
| GM4 | `saveDetailed` refuses invalid values again (validation back at save) | crB-config, C-ui (53) | KILLED (18 failed) |
| GM5 | a `setCredential` channel registered again | A-chain, S-removal (17) | KILLED (2 failed) |
| GM6 | `getConfig` answers `warnings: {}` always | C-ui, crB-config (53) | KILLED (16 failed) |
| GM7 | description "Stored. Type to replace." becomes "Stored." | C-ui, U3-ui, S-ui (113) | SURVIVED the old and adapted suites (those suites do not assert that text); KILLED by the project test `test/ui/cert-credentials.test.tsx` (1 failed) and by the dump comparison (9 dumps differ) |
| GM8 | credential status carries `last4` again | S-rules, S-integration (45) | KILLED (6 failed) |
| GD1..GD3 | README/architecture mutations | `G-docs-check.sh` | KILLED (3 of 3) |
| GS1 | screenshot compare method | byte compare, `compare` of different scenes (cert-config vs security: thousands of px; dark vs light: millions of px) | method can fail |

Totals: 8 source mutations + 3 document mutations. Killed by the checks of this group: 10; GM7 survives the old regression and is killed by the project test and the dump comparison (gap only in old suites, none open overall).

## 11. Commands

```
D=$(mktemp -d /tmp/qa-hangar-ua6-G-XXXX); rsync -a --exclude /out --exclude /.vitest --exclude /dist <repo>/ $D/
cd $D && TZ=UTC npm test; npm run lint; npm run typecheck; npm run build; npm run scan; npm run smoke; npm run package; npm run capture
bash docs/qa/tool-secrets/tests/adapted/run-adapted.sh $D <prefix>                  # UA6-G-020 (tool-secrets copies only)
bash docs/qa/tool-secrets/tests/adapted/run-extra.sh $D2 <prefix> adapted           # UA6-G-022
(copy docs/qa/tool-secrets/tests/*.ts* to $D3/test/qa; QA_CHANNELS=$D3/channels.txt TZ=UTC npx vitest run test/qa)   # UA6-G-023
bash docs/qa/ui-adjustments-6/tests/adapted/run-adapted.sh $D <prefix> adapted      # UA6-G-024 old suites
bash docs/qa/ui-adjustments-6/tests/adapted/run-extra.sh $D2 <prefix> adapted       # extra suites
(copy docs/qa/tool-secrets/tests/*.ts*, then docs/qa/ui-adjustments-6/tests/adapted/own/* to $D3/test/qa; same vitest call)   # own suites
bash docs/qa/ui-adjustments-6/tests/adapted/run-snapshot.sh <repo> <out>             # section 4
bash docs/qa/ui-adjustments-6/tests/G-mutate.sh $MD <log-dir>                        # section 10
bash docs/qa/ui-adjustments-6/tests/G-docs-check.sh <repo>
compare -metric AE -fuzz 3% a.png b.png null:
npm run scan ; gitleaks detect --source docs/qa/ui-adjustments-6 --no-git --redact
```
Scratch directories (`/tmp/qa-hangar-ua6-G-*`) were deleted at the end.
