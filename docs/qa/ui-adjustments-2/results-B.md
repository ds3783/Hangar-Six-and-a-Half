# UA2-B results: renderer UI behavior and text baseline
Snapshot under test: start ad80615bdbe6, end ad80615bdbe6 (identical). Spec: openspec/changes/ui-adjustments-2/specs/adjustments/spec.md (all rulings).
Scratch copies: /tmp/qa-hangar-ua2-* (tests), /tmp/qa-hangar-ua2-snap.* (snapshot runs), /tmp/qa-hangar-ua2-mut.* (mutations). Repo outside docs/qa/ui-adjustments-2 untouched (no test/qa created).
Evidence dir: docs/qa/ui-adjustments-2/evidence/B/ (E).

## Case table
Main test: tests/B-ui.test.tsx, 88 tests, 88 PASS (E/B-ui-run.log). Field-level cases run for each of the six fields (set, repeat, unlock, current, new, repeatnew).
| ID | Spec ref | Expectation | Result | Evidence |
|----|----------|-------------|--------|----------|
| UA2-B-001 x6 | Show password; Rulings QA/architect | default type=password; button "Show password" outside the label, type=button, aria-pressed=false; input name stays the label | PASS | E/B-ui-run.log |
| UA2-B-002 x6 | Toggle scenario | press -> type=text, name "Hide password", aria-pressed true; press again hides, value kept | PASS | same |
| UA2-B-003 x6 | "Stored secrets never shown" / typed text only in input | typed value not in body text, any attribute except the input's own value, document.title | PASS | same |
| UA2-B-004 x6 | Architect ruling | shown: spellcheck=false, autocapitalize=off, autocorrect=off | PASS | same |
| UA2-B-005 x6 | QA ruling (tab order, type=button) | focus order input -> its toggle -> next focusable; toggle click/Enter/Space never submits (spy on submit; control: submit button does submit) | PASS (DOM-order model; real Tab in Electron, see 080) | same |
| UA2-B-006 x6 | Final rulings | all text deleted -> hidden again | PASS | same |
| UA2-B-007 x6 | Manager support | autocomplete current-password (unlock, current) / new-password (set, repeat, new, repeatnew), never off; no maxLength on unlock/current; blur/focus keep value | PASS | same |
| UA2-B-008 x6 | Manager support | paste event not defaultPrevented, no on-paste attributes; native-setter + input event fill works | PASS (real clipboard SKIPPED manual) | same |
| UA2-B-020 x3 | QA ruling hidden username | set-password, lock, change forms: name=username, autocomplete=username, value hangar, aria-hidden=true, tabindex=-1, class sr-only, not display:none/hidden/type=hidden, not in focusable set, no text "hangar" in the document; exactly one per form | PASS | same |
| UA2-B-021 | same | CSS rule text of .sr-only: absolute, 1px x 1px, clip rect(0,0,0,0), no display:none | PASS | same |
| UA2-B-030 | Final rulings | validation error on set-password keeps the typed text | PASS for text kept; shown state after failed submit that keeps text = NOT ASSERTED (TBD-1), observed: stays shown | log "OBSERVED" |
| UA2-B-031 | Show password | successful set-password empties both fields and hides both | PASS | log |
| UA2-B-032 | Wrong unlock scenario | shown + wrong password -> input cleared and hidden, button "Show password" | PASS | log |
| UA2-B-033 | Show password | successful unlock empties and hides | PASS | log |
| UA2-B-034 | Show password | successful change empties and hides all three | PASS | log |
| UA2-B-035 | Final rulings | failed change: current field cleared and hidden. New/repeat shown state = NOT ASSERTED (TBD-1); observed shown and text kept | PASS (asserted part) | log |
| UA2-B-036 | spec silent | independence of toggles NOT ASSERTED (TBD-2); observed: toggling "Password" leaves "Repeat password" hidden | TBD | log |
| UA2-B-037 | Leave screen | Settings Security -> Hosts -> Security: field hidden and empty | PASS | log |
| UA2-B-038 | Reset on lock | real Root: shown field in Security, status flips LOCKED -> lock screen field hidden and empty; typed+shown, status NO_PASSWORD -> set-password fields hidden and empty; typed text not in DOM | PASS | log |
| UA2-B-040 | No control reveals a stored value | SecretsTab: no show/hide button, no aria-pressed, input password + autocomplete off; after save value cleared and stored value never in DOM | PASS | log |
| UA2-B-041 | same | HostsTab form secret inputs (key passphrase, password): password + autocomplete off, no show/hide | PASS | log |
| UA2-B-042 | same | lock-screen RESET input: autocomplete off, type text (unchanged), only one show/hide button on the screen (the unlock toggle) | PASS | log |
| UA2-B-050 | Length | helper text "Choose 6 to 20 characters" | PASS | log |
| UA2-B-051 x4 | Length Limits | set-password 5/21 -> alert contains "6 to 20", no IPC; 6/20 -> core:auth:setup called with the password | PASS | log |
| UA2-B-052 | QA ruling | mismatch text unchanged "The two passwords are not the same" | PASS | log |
| UA2-B-053 x4 | Length Limits | change: new 5/21 -> "6 to 20", no IPC; 6/20 -> core:auth:changePassword called | PASS | log |
| UA2-B-054 | QA ruling | change mismatch unchanged "The two new passwords are not the same" | PASS | log |
| UA2-B-055 | QA ruling counting | 6 x (e + combining acute) = 6 NFC points accepted | PASS | log |
| UA2-B-056 x2 | Earlier password | unlock with 3 and 30 chars: no maxlength, no length message, IPC called | PASS | log |
| UA2-B-057 x2 | QA ruling | current password 3/30 chars in change form: IPC called with it, no length rule | PASS | log |
| UA2-B-060 | Chain check removed | Configuration tab: no "Check a certificate chain", no textarea, no "Certificate chain" textbox, no chain button; all buttons clicked: zero IPC calls matching /precheck|chain/; "Deployment targets" present | PASS | log |
| UA2-B-061 x3 | Deployment targets | rendered Settings Hosts, Secrets, Security: no "Deployment targets", no "deploy" text | PASS | log |
| UA2-B-070 | Product name | sidebar .brand text is exactly "Hangar 6½" | PASS | log |
| UA2-B-071 | Product name | src/renderer/index.html title is "Hangar 6½" | PASS | log |
| UA2-B-072 | Product name "if any" | lock and set-password screens contain no product name text at all (observed); not asserted beyond "no Hangar6" (TBD-3) | PASS / TBD | log |
| UA2-B-073 | Length texts / name | grep "10 to 128" in src, README.md, architecture.md: none. "Hangar6" in src/renderer, shared, tools, README: only the comment on line 1 of src/renderer/styles.css (code comments out of scope) | PASS | log |
| UA2-B-074 | Baseline diff | determinism: two snapshot runs identical | PASS | E/determinism-diff.txt |
| UA2-B-075 | Baseline diff | every differing line classified, no unexpected line, no new dump, 3 dumps disappear (chain check) | PASS | E/classification.md, E/baseline-diff.txt |
| UA2-B-076 | Baseline diff | rendered text of every dump has no "Hangar6" | PASS (grep -rl Hangar6 /tmp/ua2-after empty) | E/classification.md |
| UA2-B-080 | Real Electron | 6 runs (set-password, lock, security x light, dark): toggle rect inside input rect at its right half, 28x28 (>= 28), icon contrast 6.31 (light) / 7.36 (dark) >= 3, focus ring 2px solid on real Tab to toggle, Tab after toggle goes to next input or submit button and never to username, real keyboard text becomes visible on click and "Hide password", visible text not in innerText while hidden, username computed: display block, visibility visible, absolute, 1x1 px, tabIndex -1 | PASS (0 failures) | E/B-electron.json, 12 PNG screenshots E/B-*-{shown,hidden}.png |
| UA2-B-090 | 1Password fill, real clipboard paste, taste of icon | - | SKIPPED (manual) | - |

## Baseline test adaptations (documented)
tests/B-baseline-text.test.tsx is a copy of docs/qa/ui-redesign/tests/baseline-text.test.tsx. First run of the unmodified test: 48 of 84 failed because its fixture password (25 chars) is rejected by the new 6-20 rule. Adjusted: (a) typed fixtures PW 25->20 chars, "another long password" 21->20, "new long password one/two" 21->20 (only masked char counts change in dumps, row 7 of the classification); (b) text selector /must have 10 to 128/ -> /must have 6 to 20/; (c) the "chain check" test (needed the removed "Check chain" button) replaced by an absence assertion, so the three chain-check dumps are not produced. No expected UI behavior changed. Runner: tests/B-run-snapshot.sh.
Dump filter ignores aria-hidden elements, so the hidden username input is absent from dumps (asserted by UA2-B-020 instead).

## Defects
None found.

## TBD / NOT ASSERTED
- TBD-1: after a failed submit that KEEPS the typed text, must the show state be kept? Final rulings supersede the earlier "kept" ruling only for the empty-value case; the remainder is ambiguous. Observed: kept shown (set-password validation error; new and repeat-new after a failed change).
- TBD-2: whether the toggles of different fields are independent (spec silent). Observed: independent.
- TBD-3: product name text on lock and set-password screens ("if any"). Observed: none shown.
- Final-ruling wording says "Hidden when the app locks" is tested via status change in Root (UA2-B-038), not via real idle timer.
- Tab order in jsdom is a DOM-order model (no userEvent installed); the real Tab key was verified only in Electron (UA2-B-080) on three screens.

## Mutation controls (E/B-mutations.txt, script tests/B-mutate.sh, scratch copy of the source)
20 mutations, 20 killed, 0 survived (each: number of failing tests): M1 default shown (2), M2 no aria-pressed (14), M3 no reset on empty (11), M4 spellcheck stays on (6), M5 toggle type=submit (15), M6 toggle name changed (21), M7 username value (3), M8 username display:none (3), M9 username focusable (3), M10 paste blocked (6), M11 autocomplete=off (6), M12 MIN length 10 (15), M13 MAX length 128 (6), M14 sidebar name Hangar6 (2), M15 html title (3), M16 unlock keeps text after failure (1), M17 show button added to SecretsTab (1), M18 "Deployment targets" text added to Security (1), M19 maxLength on unlock (1), M20 helper text 10 to 128 (2).
Not mutated: chain-check section re-added (no source to restore; the control is that the baseline test's old chain tests fail against the current UI, 3 dumps missing), Electron checks (no mutation run; they could fail, see the check list in B-electron.cjs).

## Commands run
- bash docs/qa/final/snap-hash.sh <repo> -> ad80615bdbe6 (start and end)
- docs/qa/ui-adjustments-2/tests/B-run-snapshot.sh <repo> /tmp/ua2-after (and /tmp/ua2-after2): 84 tests pass each
- diff -r /tmp/ua2-after /tmp/ua2-after2 (empty); diff -r baseline/snapshots /tmp/ua2-after > E/baseline-diff.txt (220 changed lines)
- cd $D && TZ=UTC npx vitest run test/qa/B-ui.test.tsx --silent=false --reporter=verbose -> 88 passed
- tests/B-mutate.sh <repo> (M16 re-run separately after fixing its sed expression)
- cd $D && npx electron-vite build && npx electron docs/qa/ui-adjustments-2/tests/B-electron.cjs E/B-electron.json E -> 6 runs, 0 failures
