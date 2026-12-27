# QA ui-adjustments-6, group P (page, jsdom against the real backend, real Electron) [UA6 2026-12-22]

Expected results: `openspec/changes/ui-adjustments-6/specs/cert-config-saving/spec.md` only (all sections; later rulings supersede earlier).
Snapshot under test (identical at start and end): src `6b3c45ad9b110410`, test `36acc6c6788db016`, scripts `db56f7a831e851d7`, merged `92cbc2bc464b04e5`, snap id `004c45fd6bf0`, README.md `1683019f654cb816`, architecture.md `066eaafc6ef105fe`.

Method: scratch copies `/tmp/qa-hangar-ua6-P-*` (one for jsdom/mutations, one for the Electron build with the keychain replaced by a reversible byte mask and a mandatory temp userData, `evidence/P/electron-scratch-patch.diff`); both deleted at the end. Real `~/Library/Application Support/hangar6` never touched. jsdom tests use the real certificate tool, registry, dispatcher, lock guard, secrets and data folder (`P-harness.ts`, copy of tool-secrets `S-harness.ts`); the page talks to them over a thin `window.hangar` bridge that records each request. Canary values are plain words (`canary-pelican-ledger`, `canary-otter-harbor`); no real domains or addresses (192.0.2.x, example.com).

## Summary

| | PASS | FAIL | TBD | manual |
|---|---|---|---|---|
| jsdom, real backend (`tests/P-ui.test.tsx`, 46 test runs = 35 ids, the matrix ids 001 to 011 run once per provider) | 46 | 0 | 0 | 0 |
| real Electron (`tests/P-electron.cjs`, 188 checks, 32 screenshots) | 168 | 20 (one defect, D-UA6-P1, seen in 20 state/size/theme combinations) | 0 | 0 |
| Mutation controls on the page source (28) | 26 killed on the first run; M28 survived, test strengthened, killed on rerun (27 killed); M17 survived (equivalent on the success path, TBD) | | | |

Flake: `P-ui.test.tsx` run 3 times in a row: 46/46 each (`evidence/P/P-ui-run1..3.txt`).
Real saving path with the real main process: done (Electron), nothing skipped. Real keychain not run (known; byte mask in scratch build).

## Cases (jsdom, real backend)

| ID | Spec ref | Expectation | Result | Evidence |
|---|---|---|---|---|
| UA6-P-001 (both providers) | Stored credentials show a mask: "A credential that is not stored shows an empty field" | not stored: empty password field, no description | PASS | P-ui-run1.txt |
| UA6-P-002 | same; Accessibility ruling | stored: shows `******`, description "Stored. Type to replace.", no value or last four in any reply or the DOM | PASS | same |
| UA6-P-003 | Touch rule, scenario "Focus only" | focus then leave without edit: empty while focused, mask returns, save request has no `credentials` key, mask text not in the request, stored value unchanged, answer `result` = `{kept:[],credentials:{}}` | PASS | same |
| UA6-P-004 | Replace | edit starts empty (no mask prefix); request has exactly one provider with `action:set`; old value replaced; mask returns; description back | PASS | same |
| UA6-P-005 | Remove | type then restore to empty: request `action:remove`, credential removed, field empty, no description, outcome `removed`, no alert | PASS | same |
| UA6-P-006 | Touch rule | real DOM focus (activeElement) and save without blur: no `credentials`, stored value stays | PASS | same |
| UA6-P-007 | Value equal to the mask; acceptance (b) | typing `******` is sent as `set` and stored as the value; afterwards a real value then untouched saves never overwrite it with the mask | PASS | same |
| UA6-P-008 | Touch rule (no trimming) | six spaces stored as typed; five spaces refused with the length message, field keeps the text, six-space value stays | PASS | same |
| UA6-P-009 | Touch rule (paste) | paste event plus input event stores the pasted text | PASS | same |
| UA6-P-010 | Saving is not blocked; "Credential too short" | 5 refused, 6 stored, 4096 stored, 4097 refused; exact messages "a secret needs at least 6 characters" / "a secret can have at most 4096 characters" next to the field; the zone name changed in the same save is stored each time | PASS | same |
| UA6-P-011 | "key can be stored before config ever saved"; never-saved shows no warnings | account main, fresh app: getConfig warnings `{}`; the key stored under `cert.<provider>.main...`; only that name exists | PASS | same |
| UA6-P-020 | Order and failure (independence) | one stored and the other removed in one save; one stored and the other too short: the good one shows the mask, the bad keeps text and message | PASS | same |
| UA6-P-021 | Scenario "Too short credential keeps the old value" | 3 chars: other fields saved, old value stays, other credential stored and masked, success text shown, answer names both outcomes; the failed text is sent again at the next save (developer remark confirmed) and fails again; a later good value clears the message | PASS | same |
| UA6-P-030 | Scenario "Configuration save fails" | stale certificate id: STALE_CONFIG, no credential written, typed text kept in both fields, notice with "Reload configuration", no success text | PASS | same |
| UA6-P-031 | Order and failure ("Reload ... discards") | Reload drops touched inputs: masks (stored) or empty; later untouched save has no `credentials` and values are intact | PASS | same |
| UA6-P-032 | same (write error) | injected write error: no credential written, text kept, message shown; next save stores both | PASS | same |
| UA6-P-033 / 034 | same (locked, migrating) | existing messages "The app is locked" / "Data migration in progress. Try again in a moment."; text kept; nothing written | PASS | same |
| UA6-P-035 | Rulings on QA second review (VALIDATION prefix) | account list emptied at the bridge: error code VALIDATION, message starts "The configuration is not valid: ", shown as an alert, config bytes unchanged, no credential written, text kept | PASS | same |
| UA6-P-040 | Accessibility ruling | show/hide on a stored field shows `******` only; hide returns to password; value never in DOM; focus empties the field; not-stored field shows nothing | PASS | same |
| UA6-P-041 | One save; no separate buttons | no button named Save/Clear other than "Save configuration" on either tab, no "API key: set/not set", no "ends with" | PASS | same |
| UA6-P-042 | Rulings on developer review (channels removed) | page never calls tool:cert:setCredential/clearCredential | PASS | same |
| UA6-P-050 | One save for both tabs; Tabs ruling | edits on both tabs and a credential, saved with the button of the targets tab: all stored (relative cert path stored as typed), credential masked on the Configuration tab, target warning beside its field as warning (no alert role) | PASS | same |
| UA6-P-051 | Tabs ruling (hint) | hint in the other direction "Some fields on the Configuration tab show warnings." | PASS | same |
| UA6-P-060 | Warnings only after save / on load of saved | never-saved: no warning field, no banner, also on the targets tab and after reopening | PASS | same |
| UA6-P-061 | Scenario "Partial configuration" | zone name only: stored, nothing refused, success text first then the warnings list, warnings beside fields, both Save buttons enabled, no alert | PASS | same |
| UA6-P-062 | Scenario "Reload after partial save" | reopen: stored values and warnings shown again, no success banner | PASS | same |
| UA6-P-063 | Developer note | command user name warning not shown (field or list) while the checkbox is off; appears beside the field when the checkbox is turned on | PASS | same |
| UA6-P-064 | "They look different from errors" | warning: class `fwarn`, no role, field not `aria-invalid`, banner tone warning with role status, different icon markup than the error icon; credential length failure: class `ferr`, role alert | PASS | same |
| UA6-P-065 | Saving stores everything | valid configuration: success text only, no warnings | PASS | same |
| UA6-P-066 | Saving is not blocked | invalid IPv4, http address, ftp address, invalid wildcard name saved as typed, existing messages beside fields | PASS | same |
| UA6-P-067 | Saving is not blocked | no alert and no invalid mark after any value-warning save | PASS | same |
| UA6-P-070 | Scenario "Credential removal during a run"; replacement allowed | real run record (fake server answering 500): removal refused with the exact text "A run is not finished. This credential can be removed after the run is finished or abandoned." next to the field, stored value unchanged, Cloudflare replacement stored in the same save | PASS | same |
| UA6-P-071 | same | after the run is abandoned the next save (field still empty-touched) removes the credential and the message goes away | PASS | same |
| UA6-P-072 | Rulings on developer review (fields kept) | answer `kept` names `zoneName`, stored value unchanged | PASS (see observation 3) | same |

## Cases (real Electron, `tests/P-electron.cjs`, output `evidence/P/P-electron-output.txt`, results `evidence/P/screens/P-electron-result.json`)

Real main process, preload and renderer; password set through the real channel; real typing (focus, native value setter, input event); save through the real "Save configuration" button; quit and restart.

| Area | Result |
|---|---|
| Never saved: no warnings, no banner, both fields empty, no Save/Clear/status line | PASS |
| Valid configuration + both credentials in one click: "Configuration saved.", both fields show `******`, no warning banner; `getConfig` credential status is exactly `{namecheap:{main:{isSet:true}},cloudflare:{main:{isSet:true}}}`; reply holds no canary and no mask text; DOM holds no canary | PASS |
| Real focus empties a stored field, real blur returns the mask, focus-only save leaves both set | PASS |
| Show control of a stored credential shows `******` only | PASS |
| Partial save (IPv4 999.9.9.9, empty zone id, invalid wildcard name, 3-character token): success text before warnings list, token keeps "abc" and length message, Namecheap keeps mask, values stored as typed, warnings answered, old token still stored | PASS |
| Reopen after partial save: warnings beside fields again, values, masks, no success banner | PASS |
| Deployment targets with warnings (real host created through core channel): list with hint "Some fields on the Configuration tab show warnings.", warnings beside target fields, confirm refused with "Correct the values of this host before confirming."; Configuration tab shows the other-direction hint | PASS |
| Quit: no canary and no `******` bytes in any app file (secrets, auth, hosts, cert, logs); restart + unlock: both masks; real remove (edit then empty) removes only Namecheap; typed `******` stored (status set) and mask shown; app output holds no canary | PASS |
| 1280x800 and 900x600, light and dark, states masks / partial warnings / reopened / targets warnings: no horizontal overflow, nothing outside the viewport, no credential Save/Clear, Save configuration enabled, password toggle inside the input horizontally, warning text contrast >= 4.5 (light 6.5 to 6.93, dark 9.13 to 10.22), error contrast >= 4.5 (6.34 light, 8.49 dark), warning colour differs from error colour, warning has no alert role, warning banner contrast 10.89 / 11.32 | PASS |
| Show/hide control vertically inside the input box when the field has the description (stored state) | FAIL, D-UA6-P1 (20 combinations: states A, B (Namecheap), C at both sizes and themes) |

Screenshots viewed by me (`evidence/P/screens/`, 32 PNG, per state: `-view` scrolled to the credential area, `-full` 1700 px tall page):
- `P-1280x800-light-B-warnings-full.png`: green "Configuration saved..." banner, then a yellow banner "Saved with values that need correction before a run:" with three bullets (`wildcardName: ...`, `zoneId: ...`, `namecheap.main.clientIp: ...`). Under the wildcard, IPv4 and zone id fields a small triangle icon with brown-olive text; under the Cloudflare token a red circled-x with red text "a secret needs at least 6 characters"; Namecheap key shows six dots and "Stored. Type to replace."; Cloudflare token shows three dots. Warning and error are told apart by colour and icon.
- `P-900x600-dark-B-warnings-view.png`: same in dark: yellow triangle text and a salmon-coloured circled-x text; readable, no overflow, scroll bar at the right.
- `P-1280x800-light-D-targets-warnings-full.png`: Deployment targets tab: both banners, hosts table, target fields for edge-1, "The path must be absolute" and "Required" beside their fields as warnings, the banner list ends with "Some fields on the Configuration tab show warnings."; Confirm commands card still offers "Confirm these commands".
- `P-900x600-light-A-masks-view.png`: Namecheap API key shows six dots with "Stored. Type to replace." below; the eye icon sits below the input box on the right (the defect), not inside the box.
Other PNGs of the set were measured by the script (overflow, contrast, positions) and not individually inspected.

## Defects

**D-UA6-P1 (S3, layout).** Repro: store a credential, open Configuration (any size, light or dark). Expected (spec "Accessibility": show/hide control present; the other password fields keep the toggle inside the input box): the eye control inside the right end of the input. Actual: while the field has the description "Stored. Type to replace." the control is drawn below the input, in the description row (measured: the 28 px high control starts at y=682 while the 30 px high input ends at y=687, so about 23 px of it lies below the input; 20 failing checks). Cause (read in source, not changed): `styles.css` `.h6 .pwtoggle` is `position:absolute; bottom:1px` relative to `.pwfield`, and `PasswordField` renders the description inside `.pwfield`, so the added row moves the anchor. Not stored state (no description) is correct. The control still works (jsdom and Electron clicks). Evidence: `P-electron-output.txt` FAIL lines, `P-900x600-light-A-masks-view.png`.

**D-UA6-P2 (S3, wording).** Warning list items show internal field keys: `wildcardName`, `zoneId`, `namecheap.main.clientIp`, and for targets `targets.4f56fc0d-da98-4f5d-9eab-647fd95abea4.certPath` / `targets.<uuid>.services.0.reload` (host id as a UUID, never the host name, service index starting at 0). The spec asks for plain wording and existing message texts; the keys are not plain and identical messages ("Required", "The path must be absolute") on several hosts cannot be told apart. Suggested: field label (e.g. "Certificate path") with the host name. Evidence: UA6-P-050 asserts the exact item text, `P-electron-output.txt` FACT lines.

## Verdict on the texts the developer asked QA to confirm

- "Some fields on the Deployment targets tab show warnings." and "... Configuration tab ...": CONFIRMED. Plain, same sentence shape as the existing error hint ("Some fields on the X tab are not valid."), "show warnings" vs "are not valid" tells it apart from errors. Shown inside the warnings banner after a save only (not on load of a saved configuration; spec silent, NOT ASSERTED).
- Banner "Saved with values that need correction before a run:": CONFIRMED (plain, says when it matters, success text stays separate and first).
- Item format `<field key>: <original message>`: message part CONFIRMED (original texts); key part NOT CONFIRMED, see D-UA6-P2. QA proposes the label of the field instead of the key; if the owner keeps keys, the asserted form is the one in UA6-P-050/061.
- Developer remarks verified: command user name warning not shown with checkbox off (UA6-P-063, M20); failed credential text kept and sent again at next save (UA6-P-021).

## Observations (not defects; spec silent, NOT ASSERTED)

1. After a refused removal during a run the field shows empty (kept empty text) while the credential is still stored and no description is shown; only the message explains it (UA6-P-070).
2. A target with warnings still shows the "Confirm these commands" button; clicking is refused with the spec text (Electron check passes).
3. The page does not tell which fields were kept during a run; the draft silently reverts to the stored values (UA6-P-072 asserts only the answer's `kept`).
4. A credential message (red text) stays until the next save even if the owner edits the field (not asserted).
5. Warnings do not update while editing; they refresh at the next save or load (not asserted).

## TBD

- Hint on load of a saved configuration (not shown): spec "keeps its existing wording" only; NOT ASSERTED.
- Message clearing when the save call itself fails after an earlier failed-credential message (see M17): NOT ASSERTED.

## Mutation controls (`tests/P-mutate.mjs`, one exact-string change per run in the scratch `Page.tsx`, suite `P-ui.test.tsx`; baseline green, after-restore green; `evidence/P/P-mutations.json`, `P-mutations-output.txt`)

28 mutations: 26 killed on the first run, 2 survived (M17, M28); after strengthening UA6-P-006 M28 is killed: 27 killed, 1 survivor (M17).
Killed: M01 focus counts as touch, M02 mask compared as text, M03 value sent when untouched, M04 empty touched does not remove, M05 removal by trimming, M06 warnings block save, M07 Save disabled by warnings, M08 status line returns, M09 Reload keeps edits, M10 mask text changed, M11 failed credential loses text, M12 failed config save clears typed text, M13 warnings banner never shown, M14 warnings not beside fields, M15 warning with alert role, M16 description text changed, M18 failed one blocks reset of the other, M19 mask does not return on blur, M20 command user name warning listed with checkbox off, M21 hint text changed, M22 hint names wrong tab, M23 banner heading changed, M24 items without field key, M25 extra value field in the request, M26 success text changed, M27 mask while focused, M28 (see below).
- M28 (untouched stored credential removed when a real password field has focus): SURVIVED the first run (test used `fireEvent.focus`, which does not set `document.activeElement`); UA6-P-006 now uses a real focus and asserts activeElement; rerun killed (2 red), `evidence/P/P-mutation-M28-rerun.json`.
- M17 (`setCredErrors({})` at the start of save removed): SURVIVED. Equivalent on the success path, because the reply handling replaces the error map afterwards; it differs only when the save call itself fails. Spec silent, so not asserted (TBD above).
- Mutations needing main-process changes belong to group W.

## Commands

- `cd <scratch> && TZ=UTC npx vitest run test/qa/P-ui.test.tsx --reporter=verbose` (tests copied from `docs/qa/ui-adjustments-6/tests/P-harness.ts`, `P-ui.test.tsx` into `test/qa/`)
- `node docs/qa/ui-adjustments-6/tests/P-mutate.mjs <repo> <scratch> docs/qa/ui-adjustments-6/evidence/P` (single: `ONLY=M28`)
- Electron: in the second scratch copy apply the keychain/userData patch (`evidence/P/electron-scratch-patch.diff` shows it), `npx electron-vite build`, then `node docs/qa/ui-adjustments-6/tests/P-electron.cjs <scratch> docs/qa/ui-adjustments-6/evidence/P/screens`
- `gitleaks detect --source docs/qa/ui-adjustments-6 --no-git --redact`: no leaks found.
