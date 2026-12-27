# QA ui-adjustments-6, retest round 1 (R) [UA6 2026-12-22]

Expected results: `openspec/changes/ui-adjustments-6/specs/cert-config-saving/spec.md` (incl. "Rulings on QA review of the delivery"); design.md section 7 for how to test.
Snapshot (identical at start and end, checked with the brief's commands): src `318f568d9aa801bb`, test `78aa6802312a4313`, scripts `db56f7a831e851d7`, merged `0007e19dc83c143f`, snap id `a2a90c9829d2`, README `1683019f654cb816`, architecture.md `f80a3419a4ec0b91`.
Real repo written only under `docs/qa/ui-adjustments-6/` and four files of `docs/qa/ui-redesign/screens`. Real `~/Library/Application Support/hangar6` never touched (temp userData; scratch Electron build with byte-mask keychain, `evidence/R/electron-scratch-patch.diff`, same patch as round 1). Scratch dirs deleted.

## Summary

| Area | Result |
|---|---|
| P1 real Electron: eye control inside the input box | PASS. `R-electron.cjs`: 291 checks, 0 fail (16 state/size/theme combinations x 2 fields: box inside input on all four sides, icon inside, vertical centre diff 0 px, hit test, description outside box). Toggle 28x28 inside input 360x30. Keyboard checks pass. |
| Round-1 `P-electron.cjs` | 188 checks, 188 PASS, 0 FAIL (round 1: 168 / 20). The 20 failing checks now pass. 32 screenshots. |
| P2 warning wording | PASS (jsdom + Electron). Format observed: `Certificate path (host web-1): The path must be absolute`, `Reload or restart command, service 1 (host web-1): Required`, `Namecheap username: Required`. Exact format not in spec: NOT ASSERTED, contents asserted. |
| P jsdom `P-ui.test.tsx` | 51 / 51 PASS (round 1: 46). 3 old assertions replaced (P-050, P-061, P-063), 5 new (P-065..069). 3 repeats green. Plus `R-layout.test.tsx` 5 / 5. |
| W suite | 313 PASS + 1 expected-fail (round 1: 312 + 1). |
| Old regression, adapted copies | 29 failed of 1170 = the 28 baseline (identical list) + 1 load timeout (`part2-hygiene`, green alone). Round 1 had 28 + 2 timeouts. Extra suites: 377 pass, 0 test failures (1 file fails to load without `BASELINE_OUT`, as in round 1). Own tool-secrets: 182 pass, 32 retired, as in round 1. |
| Gates | lint, typecheck, build, scan, smoke, package, capture exit 0. `npm test`: 55 files / 889 tests, all green on the clean run (19 s). See O-UA6-R2 for stalls under load. |
| Mutations | 12 of 12 killed (jsdom, `R-mutate.sh`) + 1 Electron geometry mutation killed (81 failing checks). |
| Defects | D-UA6-R1 (S3). No S1/S2. D-UA6-P1, P2, G2 verified fixed. D-UA6-W1: accepted, but see D-UA6-R1. |

## 1. P1 (D-UA6-P1) real Electron

Method: unpackaged scratch build, real main process/preload/renderer, temp userData, password set through the real channel, config saved through the real page. Evidence: `evidence/R/R-electron-output.txt`, `screens-R/R-electron-result.json`, 30 PNG in `evidence/R/screens-R/`.
- States measured, each at 900x600 and 1280x800, light and dark: E0 neither credential stored; E1 both stored (mask); E2 Namecheap empty / Cloudflare stored; E3 Namecheap stored / Cloudflare empty. Both providers in every state.
- Result: control box inside the input rect on all four sides, eye icon inside, vertical centre difference 0 px in all 16 measurements, centre point hits the control. Stored: description "Stored. Type to replace." below the box (gap 14.5 px), not inside `.pwfield`, not overlapping the control. Not stored: empty field, no description.
- Keyboard (1280x800 light): Tab from the input lands on the control (aria-label "Show password"; mask returns when the input loses focus); focus ring 2px solid orange; Space shows the field as text containing only `******` (no canary in DOM) and control stays inside the box; Enter hides again; further Tab reaches the Cloudflare token input, then its control. After focus and toggle only, a save leaves both credentials stored.
- Viewed PNGs: `R-1280x800-light-E1-both-stored-view.png` (eye at the right end inside both inputs, "Stored. Type to replace." below each), `R-900x600-dark-E3-...` (Namecheap stored, Cloudflare empty: eye inside both boxes), `R-1280x800-dark-E0-not-stored-view.png` (empty boxes with eye inside), `R-1280x800-light-keyboard-shown.png` (orange ring around the control, text shown as `******`). No overflow, contrast of warning text 6.5 to 10.9.
- Observation O-UA6-R1 (cosmetic, spec silent): the gap between the input and "Stored. Type to replace." is 14.5 px, wider than the help lines under other fields (cause: `.pwfield` bottom margin of 12 px now sits between box and description).

## 2. P2 (D-UA6-P2) warning wording

Spec: "Warning entries show the label of the field the owner sees (and the host name for a deployment target value) followed by the original message, not the internal key." Exact format not given: NOT ASSERTED; judged: label as on the page, host name instead of id, readable, unique per host.
- jsdom (real backend): three hosts with identical invalid values (cert path, key path, empty reload and status command): 12 items, all different, each names exactly one host and one field label; no internal key (`wildcardName`, `namecheap.main...`, `targets.`, `services.0`, `certPath`, ids) in the banner, in the whole Deployment targets tab, in the Configuration tab, in each `.fwarn`; same state loaded from the stored configuration (no banner): warnings beside the fields, no key. Host with two services with the same invalid reload: two distinguishable items ("service 1", "service 2") (P-069). Configuration tab account/zone/URL warnings: labels as shown (P-067). Target of a removed host: nothing shown, no id visible (P-068, observation).
- Real Electron: same three hosts; banner items listed in `evidence/R/R-electron-output.txt` ("P2 banner items"); 12 items unique, 12 field warnings beside fields, no key or uuid in tab text of either tab or after reopening; hint "Some fields on the Configuration/Deployment targets tab show warnings." present. Viewed `R-900x600-light-F-three-hosts-banner.png`: amber banner with the 12 items, readable.
- Short labels: the banner says "Wildcard name" where the field is "Wildcard name (for example *.example.com)", and "Certificate path" for "Certificate path (receives the full chain)": accepted (shortened label).
- Changed old tests (marker `[UA6 2026-12-22 R1]`): `P-ui.test.tsx` P-050, P-061, P-063; `W-page.test.tsx` UA6-W-041.
- Mutations on a scratch source copy (`R-mutate.sh`, logs `evidence/R/mut/`): RM1 label mapping reverted to key (7 tests red), RM2 item prints key (8), RM3 host name replaced by id (4), RM4 target label without host (3), RM5 service label without host (4), RM6 service number dropped (1; first run survived, test P-069 added, now killed), RM7 account labels dropped (4), RM8 field labels dropped (4), RM9 original message dropped (5), RM10 cross-tab hint dropped (4), RM11 description moved back inside `.pwfield` (2 of `R-layout`), RM12 control moved below the box (1). 12 / 12 killed. Electron mutation (description inside `.pwfield`, rebuilt scratch): 81 of 291 checks fail (`evidence/R/mut-RM11-electron-output.txt`); scratch restored and rebuilt.

## 3. G2 grep (certificate channels answering "last four")

`evidence/R/G2-grep.txt` (README, architecture.md, src, docs outside qa, openspec/specs, test).
- `architecture.md`: 0 hits for last four / last4 / ends with; its secrets line now says the channels answer only "set"/"not set". D-UA6-G2 fixed.
- README.md line "Secrets are decrypted only in main-process memory ... The UI shows "set" or the last four characters at most.": still literally true ("at most"), no page shows it. Same note as round 1, not a defect. `G-docs-check.sh` still flags this line (known, accepted).
- `docs/design-prompt.md` and `docs/design/pages/SettingsSecrets.html`: old design hints with "last four" / "ends with a1b2" (Secrets tab design), outside scope, accepted.
- `src/main/core/secrets.ts` still computes `last4` (kept by design, "not displayed"); no certificate channel returns it (`test/cert/index.test.ts` and W suite assert).

## 4. Rerun of my suites (counts vs round 1)

| Suite | Round 1 | Now | Difference |
|---|---|---|---|
| W (`W-*`) | 312 pass + 1 expected-fail | 313 pass + 1 expected-fail | W-035b converted from expected-fail to pass (accepted behaviour, see below, +1); new W-035d expected-fail (D-UA6-R1); W-041 updated |
| P jsdom | 46 | 51 | +5 new (P-065..069); 3 updated |
| P Electron | 188 (168 pass, 20 fail) | 188 (188 pass) | the 20 are fixed |
| R Electron (new) | n/a | 291 pass | |
| Old suites, adapted | 30 failed (28 + 2 timeouts) | 29 failed (28 + 1 timeout) | one timeout fewer, `part2-157-boundary-r3` green; the 28 are the same list |
| Old suites, before UA6 adaptation | 148 failed | 154 to 158 failed | the extra 6 to 10 are unrelated load timeouts (machine load average 36 to 90 during these runs); not repeatable as a stable number |
| Extra suites (data-encryption, UA5) | 378 collected, 2 fail | 377 pass, 1 skipped, 0 test failures | C-ui load flakes did not recur; `G-baseline-text` fails to load without `BASELINE_OUT` (also in round 1) |
| Own tool-secrets | 182 pass / 32 retired | 182 pass / 32 retired | none |

W1: design.md section 7 now says "a poll in progress may complete one more request to the old address; the next time a client is built the account is judged again". Test W-035b was therefore rewritten to the accepted statement (at most one request within 36 s, none to the new address, the key sent is the old one): passes. A new test W-035d states the same text over 100 s and fails (expected-fail), see D-UA6-R1.

## 5. Gates (copy without QA files)

| Gate | Result |
|---|---|
| `npm test` | clean run: 55 files, 889 tests, all pass, 19 s (`npm-test-final.log`). First run: 1 failed (test timed out, 309 s); see O-UA6-R2 |
| lint, typecheck, build, scan, smoke, package | exit 0 each (`gates.txt`) |
| capture | exit 0, 66 PNG. vs round 1 (`cmp-vs-round1.txt`): 56 identical; `cert-config-light/dark` differ by about 2200 px (P1: eye back in the box, description below), `cert-config-warnings-light/dark` by 6.4 to 7.7 thousand px (P2: labels instead of keys); `cert-run-running-*` (spinner), `logs-*`, `cert-targets-dark`, `hostkey-failed-dark` differ by under 20 px (animation, antialiasing; 0 px at 3% fuzz except the spinner). vs developer `/tmp/screens-ui6c`: 62 identical, 4 noise (`cert-run-running-*`, `logs-*`). Viewed `cert-config-light.png` (eye inside, description under the box) and `cert-config-warnings-light.png` (green saved banner, amber banner with "Allowlisted public IPv4 of this computer: Enter the allowlisted public IPv4 address", "Cloudflare zone id: Required"). |
| Refreshed `docs/qa/ui-redesign/screens` | replaced `cert-config-light.png`, `cert-config-dark.png`, `cert-config-warnings-light.png`, `cert-config-warnings-dark.png`; the other 62 kept (they differ from my capture only by noise in `cert-run-running-*`, `logs-*`) |
| Baseline text dumps | 98 dumps in `evidence/R/snapshots-R`; `diff -rq` against round 1 `evidence/G/snapshots-ua6`: no difference (the page texts of the dumps do not contain warning banners). Test result 79 pass, 4 skipped, 1 fail (`captured at least one snapshot per group`, the removed settings-secrets group, same as round 1) |
| Flake, new project tests x5 (config-saving, cert-warnings, tool-secrets-channels, cert-credentials: 138 tests) | final series 5 / 5 green (11 to 20 s each, `flake-5x.log`). An earlier series under heavy load: 4 of 5 runs had one test of `config-saving.test.ts` stall for 267 to 910 s (`flake-first/`), always a different test; same files clean when the load dropped. See O-UA6-R2 |
| gitleaks `docs/qa/ui-adjustments-6` and `docs/qa` | no leaks; `npm run scan` on the real repo: no leaks |
| Docs check | `G-docs-check.sh`: all pass except the known README line (see 3) |

## 6. Source diff sanity

No copy of the round-1 source exists, so I could not diff. File times: only five files under src/test/scripts/README/architecture.md are newer than the round-1 freeze: `src/shared/ui/PasswordField.tsx`, `src/tools/cert/ui/Page.tsx`, `test/ui/cert-credentials.test.tsx`, `test/ui/cert-warnings.test.tsx`, `architecture.md` (matches the developer's list; hashes can only confirm "changed since", not what). Behaviour:
- `PasswordField.tsx`: description moved out of `.pwfield`; only caller using a description is the certificate page (grep: one `description=`), so other password fields (lock, set password, hosts) are unchanged in structure.
- `Page.tsx`: banner item text (label mapping with host name and service number); unknown keys still print as the key (only account list structure keys, which a save refuses, so only a hand-edited file).
- No source change outside the UI: W matrix reran unchanged: 28 rules x 7 entries = 196 refusals with the existing messages, 0 requests, 0 SSH connections; save/credential/structural/canary tests (including the mask text scan) all pass; clients created only in the two Workflow functions (W-scan). Nothing unexpected found.

## Defects

| ID | Sev | Repro | Expected | Actual | Evidence |
|---|---|---|---|---|---|
| D-UA6-R1 | S3 | Start a run until it polls, then save the Namecheap API URL as a non-https address. Count requests to the fake Namecheap server for 100 s | Spec "Rulings on QA review of the delivery": a running poll "may complete one more request with the client it already holds"; design 7: the next step re-validates | The poll step builds its client once and polls every 30 s for 5 minutes, then every 2 minutes, up to 60 minutes, so every further poll of the step still goes to the old address with the old key: 3 requests in 100 s after the edit (1 within 36 s). Nothing goes to the new address, the key is only sent to the address it was created with, no leak; but "one more request" is not what happens | `evidence/R/W-poll-R1.txt` (`UA6-W-POLL {"requestsAfterEdit":1,"requestsAfterEdit100":3,...}`), test W-035d (expected-fail) |

Fixed and verified: D-UA6-P1, D-UA6-P2, D-UA6-G2. D-UA6-W1 accepted by ruling; the accepted wording is narrower than the behaviour (D-UA6-R1: PM to align text or code).

## Observations

- O-UA6-R1: description gap under the credential box is 14.5 px (cosmetic, spec silent).
- O-UA6-R2: during heavy machine load (load average 36 to 90, wall clock and sleeps overshooting by minutes) one test of `config-saving.test.ts` stalled per run (first `npm test`, an extra run, and 4 of 5 runs of the first flake series). Each time a different test of the "continue entries x rules" matrix; they passed when rerun. Cause not identified (unverified: host stall or load); with low load: 5 / 5 + 1 + 1 full runs green. Round 1 had 5 / 5 green. Developer may want to check that the matrix has no wait that depends on machine speed.
- Banner list in the warning banner is indented far from the header (visual only).

## Commands

```
D=$(mktemp -d /tmp/qa-hangar-ua6-R-A-XXXX); rsync -a --exclude /out --exclude /.vitest --exclude /dist --exclude /node_modules <repo>/ $D/; ln -s <repo>/node_modules $D/node_modules; cp docs/qa/ui-adjustments-6/tests/{W,P,R}-* $D/test/qa/
cd $D && TZ=UTC npx vitest run test/qa/W-*.test.ts* test/qa/P-ui.test.tsx test/qa/R-layout.test.tsx --reporter=verbose
bash docs/qa/ui-adjustments-6/tests/R-mutate.sh $D $PWD/docs/qa/ui-adjustments-6/evidence/R/mut
(second scratch: apply evidence/R/electron-scratch-patch.diff to src/main/index.ts, npx electron-vite build)
node docs/qa/ui-adjustments-6/tests/P-electron.cjs <scratch> <out>;  node docs/qa/ui-adjustments-6/tests/R-electron.cjs <scratch> <out>
bash docs/qa/ui-adjustments-6/tests/adapted/run-adapted.sh <scratch> <prefix> adapted ; .../run-extra.sh ... adapted ; .../run-snapshot.sh <repo> <out>
(scratch without docs/qa) npm test; npm run lint; typecheck; build; scan; smoke; package; capture
gitleaks detect --source docs/qa/ui-adjustments-6 --no-git --redact; npm run scan
```
Files: tests `R-electron.cjs`, `R-layout.test.tsx`, `R-mutate.sh`, `R-mutate-pw.mjs` (new); `P-ui.test.tsx`, `W-run.test.ts`, `W-page.test.tsx` (updated, marker `[UA6 2026-12-22 R1]`). Evidence: `docs/qa/ui-adjustments-6/evidence/R/`.
