# QA results: ui-adjustments-5 (2026-12-21)

Snapshot: src+test+scripts hash c6825582d2e7e9a4, snap id 4e1e13974180. Identical at start and at end of the run (checked again before finishing).
Expectations from `openspec/changes/ui-adjustments-5/specs/cert-config-ui/spec.md` only. Test files: `tests/` (C-harness.ts, C-ui.test.tsx, R-request.test.tsx, M-mutate.mjs, E-electron.cjs, E-preload.cjs, U3-ui.test.tsx adapted copy). Case design: test-cases.md.

## Summary
- Group C+R (vitest, jsdom, real certificate tool handlers/validation/sealed store behind window.hangar): 55 tests, 55 PASS (C: 48, R: 7). 0 FAIL.
- Group E (real Electron, scratch build, 8 runs: 900x600 and 1280x800, light and dark, stored equal and stored different): 0 failures, 32 recorded facts. Interactive checks done by synthetic key events; nothing needed manual input.
- Group G: npm test 49 files / 704 tests, lint, typecheck, build, scan, smoke, package all exit 0; test/ui/cert-tabs.test.tsx 11/11. Old QA regression: 28 failures = known 23 + 5 stale old tests (see below), 0 defects. Baseline text dumps: 20 of 102 differ, all explained.
- Group M: 41 mutants, 40 killed, 1 equivalent (M29). Two mutants first survived (M05, M29) which led to new test C-20b; M05 and the replacement M29b are killed.
- Defects: none (0). TBD (spec silent / ambiguous): 7 items listed below.

## Case table (group C and R, all executed; evidence: evidence/C/C-R-verbose.log, run `UA5_OBS=... npx vitest run test/qa/C-ui.test.tsx test/qa/R-request.test.tsx --reporter=verbose` in the scratch copy)
| ID | spec ref | expectation | result | evidence |
|---|---|---|---|---|
| UA5-C-01 | Provider sections; Rulings QA (headings) | headings are Certificate, Namecheap, Cloudflare in this order | PASS | evidence/C/C-R-verbose.log (C-ui.test.tsx) |
| UA5-C-02 | Rulings QA (old names) | old heading and old labels are absent (also with the checkbox on) | PASS | evidence/C/C-R-verbose.log (C-ui.test.tsx) |
| UA5-C-03 | Field table (Certificate) | Certificate section: two fields and the note verbatim | PASS | evidence/C/C-R-verbose.log (C-ui.test.tsx) |
| UA5-C-04 | Field table (Cloudflare), Rulings architect | Cloudflare section: note, zone name, zone id, API URL, token status line, in this order | PASS | evidence/C/C-R-verbose.log (C-ui.test.tsx) |
| UA5-C-05 | Field table + Placement (checkbox on) | Namecheap section with the checkbox on: username, checkbox, Command user name, IPv4, API URL, key status line | PASS | evidence/C/C-R-verbose.log (C-ui.test.tsx) |
| UA5-C-06 | Placement (checkbox off) | Namecheap section with the checkbox off: Command user name absent, same order otherwise | PASS | evidence/C/C-R-verbose.log (C-ui.test.tsx) |
| UA5-C-07 | Separate sections scenario | no Cloudflare field in the Namecheap section and no Namecheap field in the Cloudflare section | PASS | evidence/C/C-R-verbose.log (C-ui.test.tsx) |
| UA5-C-08 | Fixed help texts; architect (aria-describedby) | help texts verbatim, linked by aria-describedby, rendered after the input | PASS | evidence/C/C-R-verbose.log (C-ui.test.tsx) |
| UA5-C-09 | Fixed help texts; architect (192.0.2.0/24) | no IPv4 address outside 192.0.2.0/24 appears in the page text | PASS | evidence/C/C-R-verbose.log (C-ui.test.tsx) |
| UA5-C-10 | Checkbox label | checkbox exists with the accessible name "Use a different user name for commands" | PASS | evidence/C/C-R-verbose.log (C-ui.test.tsx) |
| UA5-C-11 | Status lines | status lines: verbatim in every secret combination, plain text, at the end of their section | PASS | evidence/C/C-R-verbose.log (C-ui.test.tsx) |
| UA5-C-12 | Rulings architect (API URL) | both API URL fields are plain, always visible text inputs | PASS | evidence/C/C-R-verbose.log (C-ui.test.tsx) |
| UA5-C-13 | Checkbox off scenario; Mapping | checkbox off: "alice" is stored as apiUser and userName and sent as both | PASS | evidence/C/C-R-verbose.log (C-ui.test.tsx) |
| UA5-C-14 | Mapping | checkbox on: apiUser from "Namecheap username", userName from "Command user name" | PASS | evidence/C/C-R-verbose.log (C-ui.test.tsx) |
| UA5-C-15 | Mapping | text typed in "Command user name" is not stored when the checkbox is off | PASS | evidence/C/C-R-verbose.log (C-ui.test.tsx) |
| UA5-C-16 | Stored different values scenario | stored different values: checkbox on, both values shown unchanged | PASS | evidence/C/C-R-verbose.log (C-ui.test.tsx) |
| UA5-C-17 | Mapping | stored equal values and an empty new configuration: checkbox off, no Command user name | PASS | evidence/C/C-R-verbose.log (C-ui.test.tsx) |
| UA5-C-18 | Developer design 7 | stored different values, save without edits: the same two values are sent and kept | PASS | evidence/C/C-R-verbose.log (C-ui.test.tsx) |
| UA5-C-19 | Uncheck keeps the value | uncheck then check shows the typed text again; a save made while off stored userName = username | PASS | evidence/C/C-R-verbose.log (C-ui.test.tsx) |
| UA5-C-20 | Rulings architect (recompute only on read) | checkbox right after a save in the same visit (NOT ASSERTED, observed) | PASS | evidence/C/C-R-verbose.log (C-ui.test.tsx) |
| UA5-C-20b | Rulings architect (recompute only on read) | equal values saved with the checkbox on: the checkbox stays on in the same visit (literal "not recomputed") | PASS | evidence/C/C-R-verbose.log (C-ui.test.tsx) |
| UA5-C-21 | Reload recomputes | Reload configuration with equal stored values: checkbox off after it was turned on | PASS | evidence/C/C-R-verbose.log (C-ui.test.tsx) |
| UA5-C-22 | Reload recomputes | Reload configuration with different stored values: checkbox on and the stored user name shown | PASS | evidence/C/C-R-verbose.log (C-ui.test.tsx) |
| UA5-C-23 | Checkbox on and empty second field | checkbox on, Command user name empty: "Required" under it, nothing stored | PASS | evidence/C/C-R-verbose.log (C-ui.test.tsx) |
| UA5-C-24 | Empty username, checkbox off | checkbox off, empty username: "Required" only under the username; nothing for the hidden field | PASS | evidence/C/C-R-verbose.log (C-ui.test.tsx) |
| UA5-C-24b | Empty username, checkbox off | checkbox off, empty username while "Command user name" holds hidden text: still only one Required, under the username | PASS | evidence/C/C-R-verbose.log (C-ui.test.tsx) |
| UA5-C-25 | Validation, checkbox on | checkbox on, both empty: "Required" under both | PASS | evidence/C/C-R-verbose.log (C-ui.test.tsx) |
| UA5-C-26 | Validation, checkbox on | checkbox on, username empty and Command user name filled: "Required" under the username only | PASS | evidence/C/C-R-verbose.log (C-ui.test.tsx) |
| UA5-C-27 | Validation | equal values with the checkbox on are accepted and stored as they are; after a reload the checkbox is off | PASS | evidence/C/C-R-verbose.log (C-ui.test.tsx) |
| UA5-C-28a | Invalid address | invalid IPv4 "999.1.1.1": message under the IPv4 field, nothing stored | PASS | evidence/C/C-R-verbose.log (C-ui.test.tsx) |
| UA5-C-28b | Invalid address | invalid IPv4 "2001:db8::1": message under the IPv4 field, nothing stored | PASS | evidence/C/C-R-verbose.log (C-ui.test.tsx) |
| UA5-C-28c | Invalid address | invalid IPv4 "": message under the IPv4 field, nothing stored | PASS | evidence/C/C-R-verbose.log (C-ui.test.tsx) |
| UA5-C-28d | Invalid address | invalid IPv4 "192.0.2.5.": message under the IPv4 field, nothing stored | PASS | evidence/C/C-R-verbose.log (C-ui.test.tsx) |
| UA5-C-28e | Invalid address | invalid IPv4 "192.0.2": message under the IPv4 field, nothing stored | PASS | evidence/C/C-R-verbose.log (C-ui.test.tsx) |
| UA5-C-28f | Invalid address | invalid IPv4 "192.0.2.256": message under the IPv4 field, nothing stored | PASS | evidence/C/C-R-verbose.log (C-ui.test.tsx) |
| UA5-C-28g | Invalid address | invalid IPv4 "example.com": message under the IPv4 field, nothing stored | PASS | evidence/C/C-R-verbose.log (C-ui.test.tsx) |
| UA5-C-28h | Invalid address | IPv4 with surrounding spaces (observed; spec says only "not a valid IPv4 address") | PASS | evidence/C/C-R-verbose.log (C-ui.test.tsx) |
| UA5-C-28i | Invalid address | a valid IPv4 is accepted and stored | PASS | evidence/C/C-R-verbose.log (C-ui.test.tsx) |
| UA5-C-29 | Old configuration with one empty value | apiUser "alice", userName empty: checkbox on, both fields shown, saving requires Command user name | PASS | evidence/C/C-R-verbose.log (C-ui.test.tsx) |
| UA5-C-30 | Old configuration | apiUser empty, userName "bob": checkbox on, both fields shown, saving requires the username | PASS | evidence/C/C-R-verbose.log (C-ui.test.tsx) |
| UA5-C-31 | Old configuration | both empty: checkbox off, nothing is filled in | PASS | evidence/C/C-R-verbose.log (C-ui.test.tsx) |
| UA5-C-32 | Boundary | whitespace-only username, checkbox off (observed) | PASS | evidence/C/C-R-verbose.log (C-ui.test.tsx) |
| UA5-C-33 | Boundary | username with leading and trailing spaces (observed; spec silent: TBD) | PASS | evidence/C/C-R-verbose.log (C-ui.test.tsx) |
| UA5-C-34 | Boundary | username longer than 20 characters (observed; spec has no limit: TBD) | PASS | evidence/C/C-R-verbose.log (C-ui.test.tsx) |
| UA5-C-35 | Tabs | switching to Deployment targets and back keeps checkbox, typed Command user name and username | PASS | evidence/C/C-R-verbose.log (C-ui.test.tsx) |
| UA5-C-36 | Run kept notice | while a run is not finished the four kept fields stay stored; the Namecheap fields are still saved | PASS | evidence/C/C-R-verbose.log (C-ui.test.tsx) |
| UA5-C-37 | Unchanged tabs | Run and Deployment targets tabs are unchanged in their key headings | PASS | evidence/C/C-R-verbose.log (C-ui.test.tsx) |
| UA5-C-38 | Fixed help texts | every aria-describedby on the tab resolves to an existing element | PASS | evidence/C/C-R-verbose.log (C-ui.test.tsx) |
| UA5-R-01 | Request baseline | apiUser == userName: the five parameters equal the pre-change request | PASS | evidence/C/C-R-verbose.log (R-request.test.tsx) |
| UA5-R-02 | Request baseline | apiUser != userName: ApiUser from apiUser and UserName from userName | PASS | evidence/C/C-R-verbose.log (R-request.test.tsx) |
| UA5-R-03 | Request baseline | every command carries exactly the same parameter names in the same order | PASS | evidence/C/C-R-verbose.log (R-request.test.tsx) |
| UA5-R-04 | Request baseline | namecheap.ts is byte-identical to the baseline recorded in earlier QA runs (sha256) | PASS | evidence/C/C-R-verbose.log (R-request.test.tsx) |
| UA5-R-05 | One username scenario (end to end) | end to end: type a username, save through the page, read the stored config, run a request | PASS | evidence/C/C-R-verbose.log (R-request.test.tsx) |
| UA5-R-06 | Mapping (end to end) | end to end with the checkbox on: two names are stored and sent | PASS | evidence/C/C-R-verbose.log (R-request.test.tsx) |
| UA5-R-07 | see test-cases.md | a stored old configuration (apiUser alice, userName bob) saved without edits keeps sending alice/bob | PASS | evidence/C/C-R-verbose.log (R-request.test.tsx) |

R-04 method: `namecheap.ts` sha256 de22fd768d5cd2b57cd3a8f5982763cec11b82f15ebfe890323436f6a525c0b5 equals the value recorded in docs/qa/data-encryption/baseline/src-file-hashes.txt and docs/qa/ui-adjustments-4/baseline/src-file-hashes.txt (taken before this change). The repo has no git history of src (only "Initial commit" with few files, src is untracked), so git diff was not usable. `config.ts` (6e1029a5... in the old baseline) and `index.ts` (ab8cb8ac...) differ from that old baseline because data-encryption changed them (file times Dec 20 00:16 and Dec 20 10:50, before the data-encryption final report; `find src -newer docs/qa/data-encryption/test-report.md` lists only `src/tools/cert/ui/Page.tsx`). So the `setConfig` handler and validation are unchanged by this change by file time only; there is no newer recorded hash (unverified beyond that). Behavior is also covered by C-13 .. C-34 and R-05 .. R-07 through the real handler.

## Group E (real Electron), evidence/E/
Command: `npx electron-vite build` then `npx electron docs/qa/ui-adjustments-5/tests/E-electron.cjs evidence/E/E-result.json evidence/E` in the scratch copy; temp userData; canned bridge (scripts/capture fixtures, 192.0.2.x and example.com only). Log: evidence/E/E-run.log, E-result.json. 12 PNG screenshots (checkbox off, on, stored-different; both sizes, light and dark).
| ID | expectation | result |
|---|---|---|
| UA5-E-01 | screenshot, checkbox off (E-*-stored-equal-checkbox-off.png) | PASS; I viewed 1280x800 light: three headings Certificate / Namecheap / Cloudflare, Namecheap shows username with help text under it, checkbox, IPv4 with help, API URL beside it, key status line at the end, Cloudflare section with note, zone name, zone id, API URL, token line, Save button |
| UA5-E-02 | screenshot, checkbox on (E-*-checkbox-on.png) | PASS; I viewed 900x600 light (tall capture): checkbox ticked (orange), "Command user name" with its help text directly under the checkbox, IPv4 focused with a visible orange focus ring after it, no clipping |
| UA5-E-03 | help text muted style | PASS: help colour rgb(103,93,100) = token --text-muted #675D64 (dark: #BEB4BB), 13px, differs from label colour rgb(58,50,56); same colour as the "kept while a run..." notes; help is below its input |
| UA5-E-04 | section headings style | PASS: all three headings 15px, weight 650 |
| UA5-E-05 | no horizontal overflow at 900x600 and 1280x800 | PASS: documentElement.scrollWidth <= viewport and every input inside viewport, in all 8 runs, also with the checkbox on |
| UA5-E-06 | checkbox keyboard-focusable and toggled by Space | PASS: Tab from the username lands on the checkbox (:focus-visible, outline solid 2px), Space checks it |
| UA5-E-07 | Command user name appears and disappears | PASS: appears after Space, Tab then lands on it, Tab from it lands on the IPv4 field, Space on the checkbox hides it again |
| UA5-E-08 | checkbox state at load | PASS: off for stored equal values, on for stored different values (example-user / example-ops) |
| UA5-E-09 | real saving, validation, Reload in Electron | SKIPPED (manual): the Electron run uses a canned bridge, those paths are covered in jsdom against real handlers |
Limit: dark-theme PNGs were captured but I viewed only the two light PNGs named above.

## Group G (gates and regression), evidence/G/
| ID | result | evidence |
|---|---|---|
| UA5-G-01..07 | `npm test` 49 files / 704 tests passed; lint, typecheck, build, scan (no leaks), smoke, package: all exit 0 (scratch copy WITHOUT QA files) | npm-exitcodes.log, npm-*.log |
| UA5-G-08 | test/ui/cert-tabs.test.tsx 11 passed | cert-tabs.log |
| UA5-G-09 | old QA regression (data-encryption G-run-regression.sh, QA_SRC = real docs/qa): 1205 tests, 28 failed. Diff against the known 23 (docs/qa/data-encryption/evidence/DE-G/regr-after-all.fail): the 23 are identical; 5 new, all in test/qa/U-ui.test.tsx (ui-adjustments-3): UA3-U-005, -006, -014, -030, -040 | reg-all.log, reg-all.fail, reg-exitcodes.log, reg-delta-new.txt |
| UA5-G-09b | classification of the 5: STALE OLD QA TESTS, not defects. Causes: they look up label "Namecheap API user" / "Namecheap user name", heading "Namecheap and Cloudflare", the sentence "Both are entered in the Secrets tab.", and "no checkbox on the Configuration tab"; all of these are replaced by the spec. Old files were NOT edited. An adapted copy with markers [UA5 2026-12-21] is tests/U3-ui.test.tsx (label, three headings, two status lines, the one allowed checkbox): 52 of 52 pass | U3-adapted.log |
| UA5-G-09c | ui-adjustments-4 U-ui.test.tsx (not part of the runner), run by explicit path: 51 of 51 pass | UA4-U-ui.log |
| UA5-G-10 | baseline text dumps (102): 20 differ. 10 are `cert-config__*` dumps (Configuration tab): every differing line is one of: heading split, the two moved notes, the renamed/added labels, the three help texts, checkbox and Command user name, the two status lines, the order of fields; nothing else (checked by listing all +/- lines, evidence/G/baseline-diff-files.txt and my review). 10 are lock__/set-password__ dumps: caused by data-encryption (the earlier data-encryption report states exactly 10 of 102 differ against this same baseline); not from this change. 0 undecided | baseline-diff-files.txt, snapshot-run.log |
Regression delta vs known 23: +5 stale (explained, adapted copy passes), 0 real.

## Group M (mutations in a scratch copy; evidence/M/mutations.txt, mutations-rerun.txt; runner tests/M-mutate.mjs)
Each mutant runs C-ui + R-request; KILLED means at least one test went red; source restored after each.
M01 sections swapped, M02 Cloudflare URL in Namecheap section, M03 checkbox removed, M04 userName from hidden field always, M06 hidden text cleared on uncheck, M07 aria-describedby dropped, M08/M24/M28/M30 help text changes, M09 Required message changed, M10 same value for both with checkbox on, M11 IPv4 message changed, M12/M12b status line text changed/dropped, M13/M13b status line as link/button, M14 checkbox after API URL (old placement), M15/M15b notes removed/changed, M16 API URL in details, M17 old heading restored, M18/M19 old labels, M20 Command field always visible, M21 checkbox never on at load, M22 command text not loaded, M23 apiUser from command field, M25 checkbox label changed, M26 zone name/id swapped, M27 IPv4 and API URL swapped, M31 help id not linked, M32-M35 NamecheapClient parameter changes (ApiUser from userName, UserName from apiUser, ClientIp dropped, extra parameter), M36 heading renamed, M37 key status line in the wrong section: all KILLED.
- M05 (checkbox recomputed after a save) SURVIVED the first run: test gap. Added UA5-C-20b; M05 now KILLED (mutations-rerun.txt).
- M29 (reload keeps old checkbox state) SURVIVED but is an equivalent mutant (the closure variable it reads is always undefined, so it behaves like the original). Replaced by M29b (flag on window.hangar): KILLED by C-21 and C-22.
- M38 control (no-op edit): suite stays green.
Totals: 41 mutants, 40 killed, 1 equivalent.

## Defects
None found. Observations that are not defects against the written spec are in the TBD list.

## TBD / NOT ASSERTED (spec silent or ambiguous)
1. Status line when the last four characters are missing (agreed with PM): not asserted.
2. Checkbox state right after a save in the same visit: the PM-agreed list says not asserted, but the spec's architect ruling says literally "it is not recomputed after a successful save in the same visit". I assert only that literal sentence in UA5-C-20b (PASS). Please confirm which reading is intended; if "not asserted" stands, C-20b can be dropped.
3. Label wording beyond the spec (agreed): not asserted.
4. Username with leading/trailing spaces (C-33): stored as typed, e.g. "  alice  " for both apiUser and userName, no error; it would be sent to Namecheap with the spaces. Spec silent.
5. Username longer than 20 characters (C-34): accepted (40 characters stored). Spec silent; Namecheap's documented maximum is 20 (review.md, questions 4 says no length check is added).
6. Position of the "kept while a run is not finished" note relative to the fields inside Certificate (C-03): spec lists the note after the fields in the table, the code puts it before them; the spec's Cloudflare list puts the note first. Section membership is asserted, the order inside the Certificate section is not.
7. IPv4 with surrounding spaces (C-28h): refused with the IPv4 message (no trimming). Spec says only "not a valid IPv4 address".
Also noted: whitespace-only username (C-32) shows "Required" under the username, as for empty.

## Not run / limits
- Real Electron saving/validation/Reload paths: SKIPPED (manual), canned bridge only.
- C-36 drives the real ConfigStore.save with runInProgress true directly (the full real run state is not reproduced); the page-side part sends the typed values for the four fields.
- Dark-theme screenshots captured, not individually viewed.
- Old baseline for config.ts and index.ts of this change: see R-04 note.
