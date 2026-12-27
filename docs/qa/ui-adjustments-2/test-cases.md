# Test cases: ui-adjustments-2

Source of expected results: `openspec/changes/ui-adjustments-2/specs/adjustments/spec.md` (all sections; later rulings supersede earlier ones). Snapshot id under test: ad80615bdbe6.
Groups: UA2-A (main process, icon, auth, chain, name, runtime; results-A.md), UA2-B (renderer UI; results-B.md), UA2-C (regression, gates, hygiene, rewritten old cases; results-C.md). The IDs of A and B are defined in their own result files and are not repeated here; this document lists the case design by requirement and the UA2-C cases in full.

Categories: normal, boundary, error, regression. Type: auto (vitest or shell command), manual (not run by QA).

## 1. Case design by requirement (groups A and B, referenced by scope)

| Requirement (spec section) | normal | boundary | error | regression | Owner |
|---|---|---|---|---|---|
| Rounded Dock icon | generated file is 1024 x 1024 RGBA; centre pixel alpha 255; main process and packaging use only `src/main/assets/dock-icon.png` | four corner regions and the outer 100 px ring have alpha 0; script run twice gives identical bytes; committed file equals a fresh generation by decoded pixels | script fails clearly on input that is not 8-bit non-interlaced RGB/RGBA | `src/renderer/assets/app-icon.png` stays byte-identical to `docs/app-icon.png`; no dependency added | UA2-A |
| Show password and password manager support | each of the six application password fields has a "Show password"/"Hide password" button (`type=button`, pressed state, after its input); text visible while shown; autocomplete values `current-password` / `new-password`; paste allowed; hidden username field (`hangar`) in set-password, unlock and change forms | state returns to hidden when the value becomes empty (successful submit, wrong unlock, deleting all text), on lock and on leaving the screen; spellcheck/autocapitalize/autocorrect off while shown | wrong unlock clears and hides; failed change clears and hides the current field | secret slots and host secret inputs get no show control; no control reveals a stored value; field accessible names unchanged | UA2-B |
| Password length 6 to 20 | setup and change with 6 to 20 characters accepted | 5 and 21 rejected with the "6 to 20" message; 6 and 20 accepted; NFC code point counting; one emoji counts 1; whitespace counts, not trimmed | rejection happens in the main process, not only in the form; "two passwords differ" message unchanged | 40-character password set earlier still unlocks (and can be changed); no length rule on unlock or on the current password; 6-character password is registered with the redactor while in use; "6 to 20" in all texts, no "10 to 128" | UA2-A (main process), UA2-B (form) |
| Certificate chain check removed | Configuration tab shows no chain-check section or text area ([UA3 2026-12-19] now checked on both configuration tabs) | `precheckChain` channel unregistered (same unknown-channel error as any other) | downloaded certificate with a broken chain still fails at the download verification step | `checkChain` used by the download verification stays; cert-auto-renew documents have the pre-production check removed | UA2-A, UA2-B |
| Deployment targets location | [UA3 2026-12-19] was: "Deployment targets" appears in the Certificates Configuration tab; now: it is the third Certificates tab and its heading, and the Configuration tab does not contain the heading (UA2-B-060 rewritten) | rendered text of the Secrets and Security tabs does not contain it ([UA4 2026-12-19] was: Hosts, Secrets and Security tabs; Settings has no Hosts tab now and UA2-B-061 also asserts the tabs are exactly Secrets, Security) | - | Settings tabs contain no deployment settings | UA2-B |
| Product name "Hangar 6½" | window title, sidebar header, `index.html` title, tray tooltip read "Hangar 6½" | exactly one space then the half sign | - | runtime app name, user data folder and keychain entry stay `hangar6` (smoke, unpackaged and packaged); Cloudflare record comment text unchanged; package `name` unchanged | UA2-A (main), UA2-B (renderer) |
| Rulings (developer, QA, architect, final) | each ruling is covered by the cases above where it is observable | - | - | - | UA2-A, UA2-B |

Rulings with no observable behavior (code comments out of scope, `docs/design/` left as history) are not tested.

## 2. UA2-C cases (regression, gates, rewritten old cases, hygiene)

| ID | Category | Spec reference | Precondition | Action | Expected | Type |
|---|---|---|---|---|---|---|
| UA2-C-001 | regression | all (gates) | fresh scratch copy of the snapshot, no QA files | `npm test` | exit 0, all test files pass, count recorded (baseline 540 tests at ui-redesign final) | auto |
| UA2-C-002 | regression | all (gates) | same | `npm run lint` | exit 0 | auto |
| UA2-C-003 | regression | all (gates) | same | `npm run typecheck` | exit 0 | auto |
| UA2-C-004 | regression | all (gates) | same | `npm run build` | exit 0 | auto |
| UA2-C-005 | regression | all (gates) | same | `npm run scan` (gitleaks) | exit 0, no leaks | auto |
| UA2-C-006 | regression | Product name; Rulings on architect review (runtime name) | same | `npm run smoke` | exit 0; `SMOKE-ICON` title "Hangar 6½", icon 1024 x 1024, not read from docs/; `SMOKE-NAME` appName and userData equal `hangar6` and equal to `runtime-name-after.txt`/`runtime-name-baseline.txt` values | auto |
| UA2-C-007 | regression | all | baseline test inventory (sha256 list) and the current tree | regenerate the inventory for the current tree and compare; compare changed files with a byte-exact baseline copy | every added/removed/changed test file is tied to name, password length/show, icon, chain check removal or deployment targets | auto |
| UA2-C-008 | regression | all | current `test/` | grep for `.skip`, `.todo`, `.only`, `xit(`, `xdescribe` | no hit | auto |
| UA2-C-009 | regression | Certificate chain check removed | baseline copy vs current | list removed tests | only chain-check tests are removed; no unrelated assertion deleted or loosened in changed tests | auto |
| UA2-C-010 | regression | Password length 6 to 20 | old QA suites cert-auto-renew and password-protection copied into `test/qa` | run whole directory and each group (crA..crD, partA..partD) | every test passes after the rewrites below | auto |
| UA2-C-011 | regression | all | old QA suites architecture-scaffold and basic-ui copied into `test/qa` | run whole directory and each group (ui1, ui2, ui3, part1, part2, run2) | failures equal the known list of 23 from the ui-redesign final run; no new failure | auto |
| UA2-C-012 | regression | Product name; Rounded Dock icon; Show password | ui-redesign B group (B-color-scan, B-main-process, B-tokens-theme, B-ui-behavior) | run by explicit path | all pass after the rewrites below | auto |
| UA2-C-013 | boundary | Password length 6 to 20 | rewritten old cases PW-TC-012, 013b, 014, 014b, 016, 104, 105, 190..198, 121, 324 | revert `MIN_PASSWORD_LENGTH` to 10, then `MAX_PASSWORD_LENGTH` to 128 in a scratch copy | the rewritten cases fail in both mutations | auto |
| UA2-C-014 | boundary | Product name | rewritten B-main-process cases | change window title, tray tooltip and `index.html` title back to "Hangar6" one at a time | each mutation makes at least one case fail | auto |
| UA2-C-015 | error | Certificate chain check removed; Download still verified | rewritten CR-TC-170, 171, 211, 121 | re-export a `precheckChain`; switch the root check off in the download verification | the entry-point case fails; the root-list cases fail | auto |
| UA2-C-016 | boundary | Show password ("no control reveals a stored value") | rewritten B-j case | rename the toggle label so it is no longer exactly "Show password"/"Hide password" | the case fails (only the two names are tolerated, only on application password screens) | auto |
| UA2-C-017 | boundary | Rounded Dock icon | rewritten B-main-process icon path check | point the Dock icon import back to `app-icon.png` | the case fails | auto |
| UA2-C-018 | regression | hygiene | gitleaks config of the repo | `gitleaks detect --source docs/qa --no-git --redact --config .gitleaks.toml` | exit 0 | auto |
| UA2-C-019 | regression | hygiene | cert and password QA files in `test/qa` of a scratch copy | eslint, tsc, `npm run scan`, repo-hygiene test | all exit 0 | auto |
| UA2-C-020 | regression | hygiene | `docs/qa/ui-adjustments-2` | grep for IPv4 outside 192.0.2.x, 198.51.100.x, 203.0.113.x and for base64-like strings of 40 or more characters | only private or loopback fixture addresses of old tests inside captured logs; no real IP, no key | auto |
| UA2-C-021 | error | secret leak | build output of the scratch copy | grep `out/` for every fixed password string used by the QA and developer tests | no hit | auto |
| UA2-C-022 | normal | Rounded Dock icon (real Dock), Show password (1Password, real clipboard) | real macOS session | look at the Dock; fill with 1Password; paste | SKIPPED (manual) | manual |

### Old cases rewritten for the new spec (marker `[UA2 2026-12-19]` in the test files and in the case documents)

| Old case | Reason | New expectation (from the new spec only) |
|---|---|---|
| PW-TC-012, 013b (new), 014, 014b (new), 016 | length rule 6 to 20 | 5 rejected, 6 accepted, 20 accepted, 21 rejected, 6 CJK accepted and 5 rejected |
| PW-TC-104, 105 | same, change password | new password 5 and 21 rejected; 6 and 20 accepted; current password has no length rule |
| PW-TC-190..198 | same, Unicode counting | boundaries 5/6 and 20/21; F (5 code points) rejected, F plus one ASCII letter accepted |
| PW-TC-121, 324 | the "bad length" fixture was 9 characters (valid now) | 5 characters |
| CR-TC-121 | chain check removed | built-in list used for the download verification; "built-in root accepted" NOT ASSERTED (no entry point) |
| CR-TC-170, 171, 211 | chain check removed | same rules asserted through the download verification; `precheckChain` neither exported nor registered |
| B-k (title, tray tooltip, index.html title, naming, icon file) | product name, Dock icon | "Hangar 6½" everywhere listed; Dock icon path is `dock-icon.png`; no "Hangar6" in renderer, shared and main source text |
| B-j | Show password | only buttons named exactly "Show password"/"Hide password" on application password screens; none on host forms or secret slots |
| B-f, wiring and r3unlocked fixtures, harness generators | fixture passwords longer than 20 characters; `app.setPath` missing in fake electron | shorter passwords; `setPath()` added; no expectation changed |
