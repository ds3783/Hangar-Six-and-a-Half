# ui-redesign QA, group A (2026-12-19)

Snapshot id (sha256 over sorted per-file hashes of src/ + package.json, first 12 hex): start 80766cdd51b0, end 80766cdd51b0. Every result below comes from copies at that id (scratch dirs listed in evidence/A/snapshot-id.txt). An earlier partial pass was taken at 4c7a797d5525 (developer edited Dialog.tsx and HostsTab.tsx meanwhile); it was discarded and the snapshot diff was re-run at 80766cdd51b0 (identical result).

## 1. Rendered-text snapshot diff

Command: `docs/qa/ui-redesign/tests/run-snapshot.sh . <out>` then `diff -r baseline/snapshots <out>`. 84 tests passed, 94 files produced (same 94 names as baseline, `_manifest` unchanged, no state added or lost, no `# state` list changed). Diff: evidence/A/snapshot.diff (908 lines, 80 of 94 files differ). Control: the baseline is intact and the diff is non-empty only where the UI changed; the runner fails (not skips) when a selector no longer matches.

Classification of every differing line (nothing is unclassified):

| Pattern | Files | Decided item |
|---|---|---|
| extra line `Hangar6` after the sidebar header (all shell-framed screens: shell, logs, settings-*) | 40 | Decision 7 / App icon: product name in sidebar header |
| step lines `1Create key and CSR: ok` ... `7Deploy to hosts: ...` (number before label; label and colon unchanged) | 26 cert-run files | Ruling "step list shows the step number" |
| `h1: verified` -> `edge-1: verified`, `h2: ...` -> `edge-2: ...` | 3 | Decision 1 |
| `Verify web1`/`Edit web1`/`Remove web1` -> `Edit`/`Verify`/`Remove`; the `button | "Edit web1"` lines are unchanged (aria-label) | 12 Hosts files | Decision 4 |
| new header cell `actions` | 12 Hosts files | Ruling "table header actions" |
| `Host key` / `Confirm removal` visible title plus `heading[2]` line | 5 host-key files, 1 remove-dialog file | Ruling "visible titles" |
| `Copy` text and `button | "Copy fingerprint"` / `"Copy stored fingerprint"` / `"Copy commands for edge-1"` / `"Copy CNAME name"` / `"Copy CNAME target"` | 11 config, 4 host-key, 2 cname | Decision 3 + copy rulings (see observation O1 for `Copy stored fingerprint`) |
| `Validation CNAME: _abc.example.com → dcv.example.net.` split into three lines (name, Copy, `→ target`, Copy) | 2 | Decision 3 (two copy buttons for CNAME) |
| `Confirm fingerprint`, `Replace stored fingerprint`, `Confirm remove`, `Yes, abandon` moved after the dismiss control (text line and button line) | host-key x3, remove, abandon | Ruling "dismiss control comes before confirm" |
| chain hint without `(open item U11)` | 13 config files | Decision 6 |
| `button | "Erase secrets and reset" | disabled` | 2 lock files | Decision 2 |
| `# meta: statusbar class: statusbar info` -> `statusbar info neutral`, `error error`, `warn warning` | 6 shell files | README expected category (renamed class), status-bar levels |

Defects from the snapshot diff: none.

## 2. Test tree diff (baseline/test-inventory.txt vs now)

evidence/A/test-inventory.diff. Changed (hash differs): `test/ui/lock.test.tsx` (allowed: reset button disabled until RESET; the wrong-phrase click is replaced by disabled checks, `fireEvent.submit` does nothing; wrong-phrase rejection stays covered by `test/auth-channels.test.ts` "reset needs the exact phrase" (BAD_PHRASE for 'reset') and QA partB-change-reset PW-TC-111), `test/repo-hygiene.test.ts` (allowed by "Rulings on implementation questions": skips `*.png` in the address text scan; one added `.filter`), `test/helpers/import-boundary.ts` (see D-UIR-A1). New: `test/redesign/boundary.test.ts`, `styles.test.ts`, `ui.test.tsx` (new tests, allowed). Removed: none. docs/qa/*/tests: byte-identical to baseline at the time of the inventory (before my edits in section 3). `grep` for `.skip/.todo/.only/xit/xdescribe/xtest` in test/: no hits. The changed hunks were read (diff against the baseline copy /tmp/qa-hangar-uibase.i7GA): no query loosened, no assertion removed other than the decided reset one; the lock case got stricter (disabled checks for 'reset', 'RESET ', ' RESET', 'RESE'). No existing test asserts window title, tray tooltip, host card id or the U11 hint, so those exceptions were not needed.

## 3. docs/qa regression against the redesigned build

All QA test files of cert-auto-renew, password-protection, basic-ui and architecture-scaffold (all `part*.ts`, including the superseded originals and `-r3`/`-r3unlocked` copies) placed in `test/qa` of a scratch copy and run: `npx vitest run test/qa`. Final run (evidence/A/qa-all-final.log): 899 tests, 875 passed, 24 failed. Control: the identical set run on a copy of the pre-redesign source (/tmp copy of the baseline workspace, evidence/A/qa-all-baseline-src.log): 27 failures. The two lists (sorted, /tmp/uirA-*.fail logic, diff in this session) differ only as follows: baseline-only failures part2-hygiene AS-TC-092 and 3 ui3-hygiene cases (old gitleaks/hygiene rules before the redesign, now pass); redesign-only failure: UI-TC-049 (flaky, see below). Every other failure is identical on the pre-redesign source, so it is not caused by the redesign: ui1-shell UI-TC-011/012 and ui3-shell UI-TC-141b (stale: tests rely on the old cert placeholder / old tool list), part1/part2 non-"unlocked" variants and the superseded originals (app starts locked; known from run 3), AS-TC-074 and AS-TC-124 in the `-r3unlocked` files (superseded / product ruling per results-run3.md), part1-dispatcher-registry AS-TC-009, part1-049-lazy-r3, part1-009-unlisted-r3 (read the old `tools` export / need the unlocked flow; same on baseline source).

Groups by test file prefix, all passing: crA 77, crB 69, crC 64, crD 164, partA 45, partB 55, partC 50, partD 7 (same counts as docs/qa/final-snapshot.txt), ui2 57, run2 3. The reset-button UI cases in partA/partB-ui passed unmodified (they type RESET).

Cases I adjusted (all failures first reproduced on the redesigned build; each edit carries a `[UIR 2026-12-19]` comment):

| Case | File | Cause | Change |
|---|---|---|---|
| CR-TC-092 | docs/qa/cert-auto-renew/tests/crB-ui.test.tsx | Decision 1: card shows `edge-2`/`edge-1` instead of `h2`/`h1` | `getByText('h2')` -> `getByText('edge-2')`, same for h1; payload `hostId: 'h2'` unchanged. Passes. |
| harness fake of `electron` (AS-TC-001, 044, 074, 122-124, 132 wiring; AS-TC-049, 009; PW partB/partC wiring) | architecture-scaffold: part1-index-wiring-r3, part1-index-wiring-r3unlocked, part1-049-lazy-r3, part1-009-unlisted-r3, part2-index-r3, part2-index-r3unlocked; password-protection: partB-wiring, partC-wiring | NOT in the decided-item list (see O2): `src/main/index.ts` now calls `nativeImage.createFromPath` and `nativeTheme.shouldUseDarkColors` (app icon requirement); the fake electron had neither, main threw before creating the window (two file-level failures partB-wiring/partC-wiring and the AS-TC-001/044/122/123/132 failures) | Only the fake was extended (`createFromPath` returning an empty image, `nativeTheme`); no expectation changed. Before: 32 failures, after: 24 (all remaining ones also fail on the pre-redesign source). |

No QA case needed changing for the reset button, window title, tray tooltip or the U11 hint.

Flaky: ui1-hostkey UI-TC-049 failed in 2 of 5 full-suite runs on the redesigned source (0 of 3 on pre-redesign source) with "Unable to find ... button Reject" and passed in all isolated runs (3/3) and in 2 further full runs. The test does `findByRole('dialog', {name:'Host key'})` and then immediately looks up Reject; while the probe is still running the dialog shows no Reject. The test races the probe; I could not show that the redesign is the cause. Reported as observation O3, not as pass-or-defect.

## 4. Product gates

Without QA files (copy at 80766cdd51b0, evidence/A/npm-*.log, npm-exitcodes.log): npm test exit 0 (37 files, 540 tests), lint 0, typecheck 0, build 0, scan 0, smoke 0 (SMOKE-ICON: iconEmpty false, iconPathInDocs false, title "Hangar6", minSize [900,600]; SMOKE-FLOW: setup, wrong unlock WRONG_PASSWORD, unlock ok, sidebar "Hangar6 / Certificates / Settings / Lock now / Logs").
With QA files in test/qa (the cert-auto-renew and password-protection files, as in the previous final run): eslint 0, tsc 0, `npm run scan` 0, repo-hygiene test 0 (14 tests), `gitleaks detect --source docs/qa --no-git --redact` 0 (no leaks). Control that can fail: with the basic-ui and architecture-scaffold files also in test/qa (evidence/A/withqa-extra-suites/), the same commands FAIL (eslint 163 problem lines, tsc errors in ui2-*, run2-longsecret, part1-047-bad, part1-dispatcher-registry, scan 14 leaks and hygiene 2 failures, all in QA fixtures such as part2-hygiene.test.ts). Those two suites were never put under test/ for gates in earlier runs either, so this is not a redesign effect.

## Defects and observations

- D-UIR-A1 (S3): spec "Existing tests are guarded" lists the only existing test cases that may change; `test/helpers/import-boundary.ts` (shared helper) was also changed: `src/shared/ui/` is now treated as renderer code and a new violation message was added for main/preload importing `src/shared/ui`. The change only tightens the boundary check (no loosening found) and is not in the allowed list or in the spec's rulings. Repro: `diff /tmp/qa-hangar-uibase.i7GA/test/helpers/import-boundary.ts test/helpers/import-boundary.ts`. Expected (spec): "Every other assertion SHALL stay byte-identical." Actual: helper changed. Evidence: evidence/A/test-inventory.diff.
- O1: `Copy stored fingerprint` (host-key changed state, second fingerprint block) is not among the names the spec lists ("Copy fingerprint", ...); decision 3 only requires the name to state what it copies, so I did not count it as a defect.
- O2: harness change for the icon (section 3): not one of the four decided items; a coordinator may want to confirm it is accepted.
- O3: flaky UI-TC-049 as described.

## Manual / not done

None skipped except real-window items outside this scope (Dock icon, packaged bundle icon, real resize): SKIPPED (manual).

---

# Update 2 (final, supersedes the numbers above where they differ)

Snapshot id 75e97105b3e1 at start and at end (docs/qa/final/snap-hash.sh; scratch copies in evidence/A/rerun2/snapshot-id.txt, all three copies show the same id). The developer fixed B1/B2 meanwhile, so the whole scope was re-run on this id; evidence in evidence/A/rerun2/.

## UI-TC-048/049 flake (was O3): a test race, not a defect
- Old source (HostsTab.tsx of the pre-redesign copy): the Reject button is rendered only inside the `probe.state === 'found'` branch; while probing the dialog shows only "Contacting the host…". The redesigned HostsTab.tsx has the same structure (Reject only in `found`). Spec quote: "Escape in the host-key dialog ... cancels" and "Escape, Reject or Close during a running host-key probe ignores the late probe answer"; nothing requires a Reject button while probing (Escape/Close is the dismiss path then). So no D-UIR-A2.
- Measured on the unmodified test (evidence/A/flake): file alone 15 runs: redesign 1 failure (UI-TC-048), pre-redesign 0. Full test/qa 15 runs: redesign 6 runs with a 048/049 failure, pre-redesign 2 runs (so the race exists on the old source too; the redesign is somewhat slower to reach the found state).
- Cause: UI-TC-048 and UI-TC-049 did `findByRole('dialog')` and read Reject immediately. Fixed in docs/qa/basic-ui/tests/ui1-hostkey.test.tsx: wait with `findByRole('button', {name:'Reject'})` (comment `[UIR 2026-12-19]`, assertions unchanged). After the fix: alone 15/15 runs clean, full test/qa 15/15 runs clean (evidence/A/rerun2/flake).

## Re-run results at 75e97105b3e1
- Snapshot diff: 84 tests, 94 files. One new difference compared with the earlier pass (cert-config, 11 files): the command block of each host card now appears after the card header that holds "Confirm these commands" (before: block, then button); the Copy button follows the block. This matches the design page (CertConfig.html puts the button in the card header row above the code) and changes no text, role or name, so it is covered by "Screens per design" and not a defect; I list it as observation O4 because the order of text and button in the DOM (and tab order) differs from baseline and is not one of the decided items. All other differences are identical to section 1.
- Test tree diff: same as section 2 (lock.test.tsx and repo-hygiene.test.ts allowed; import-boundary.ts = D-UIR-A1 still open; new files under test/redesign; test/redesign/ui.test.tsx content changed since the first pass, new tests only). No skip/todo/only. docs/qa test files differ from baseline only in my adjusted cases.
- docs/qa regression: 899 tests, 876 pass, 23 fail. The 23 failures are exactly the pre-redesign-source failure list minus 4 that now pass (diff in evidence/A/rerun2/fail.list vs baseline-src.fail: only part2-hygiene AS-TC-092 and three ui3-hygiene cases missing on the redesigned side). So no failure is caused by the redesign. UI-TC-049 no longer fails. Cert-auto-renew and password-protection groups pass completely.
- Gates, no QA files: test 0 (37 files, 540 tests), lint 0, typecheck 0, build 0, scan 0, smoke 0 (title "Hangar6", icon not from docs/, min size [900,600]). With the cert and password QA files in test/qa: eslint 0, tsc 0, scan 0, repo-hygiene 0 (14 tests), gitleaks docs/qa 0.

Open items: D-UIR-A1 (S3, import-boundary.ts changed outside the allowed list), O1, O2 (fake-electron adaptation needs coordinator acceptance), O4 (command block order). Manual: Dock/window/package icon and real resize remain SKIPPED (manual).

---

# Update 3 (final, after the B3 fix)

Snapshot id 10a561b6ea84 at start and at end (docs/qa/final/snap-hash.sh; all three scratch copies equal; evidence/A/rerun3/snapshot-id.txt).
- Snapshot diff: 84 tests, 94 files; the set of differing lines is identical to Update 2 (0 lines of difference, evidence/A/rerun3/snapshot-vs-rerun2.diff). All lines are classified as in section 1; the command-block order (O4) is accepted by the product.
- Test tree diff: no file changed compared with Update 2 (inv-vs-rerun2.diff empty); allowed changes, D-UIR-A1 and new test/redesign files as before; no skip/todo/only (skips.txt empty).
- docs/qa regression: 899 tests, 876 pass, 23 fail; the failure list equals the pre-redesign-source list minus the same 4 cases that now pass (fail-vs-baseline.diff, 4 lines), so nothing is caused by the redesign. The ui1-hostkey cases pass.
- Gates without QA files: test 0 (540 tests), lint 0, typecheck 0, build 0, scan 0, smoke 0 (title "Hangar6", icon not from docs/). With cert and password QA files: eslint 0, tsc 0, scan 0, repo-hygiene 0 (14 tests), gitleaks docs/qa 0.
Open: D-UIR-A1 (S3), O1, O2 (needs coordinator acceptance); manual: Dock/window/package icon, real resize.
