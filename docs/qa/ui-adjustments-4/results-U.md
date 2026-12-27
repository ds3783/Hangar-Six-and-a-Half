# UA4-U results: host management moved to Certificates > Deployment targets

Snapshot start: c2bc85cf1d3f. Snapshot end: c2bc85cf1d3f (`bash docs/qa/final/snap-hash.sh .`, identical; evidence/U/snap-end.txt). Scratch copy: fresh rsync of the repo, tests in test/qa.
Spec: openspec/changes/ui-adjustments-4/specs/hosts-move/spec.md (all rulings, incl. the later ruling: no removal notice for a host with deployment inputs only in the unsaved draft).

## Summary
- vitest (5 files): 125 passed, 0 failed (evidence/U/vitest-final.log). 51 new cases in U-ui.test.tsx (list: evidence/U/U-ui-cases.log) + 74 re-run old host tests (ports of basic-ui ui1-hosts 27, ui1-hostkey 9, ui3-hosts 18, ui2-hosts 20, same assertions; changes only: reach the UI through the Deployment targets tab, `findByText('web1')` narrowed to `{selector:'td'}` because the name now also appears as card title, fake-bridge tests also provide the cert tool channels, UI-TC-039 reads all alerts, see TBD-1).
- Real Electron (900x600 and 1400x900 content size, light and dark, 2 hosts): 4 runs, 0 failures, 2 facts (evidence/U/electron.json).
- Mutation controls: 33 run, 33 killed, 0 survived (evidence/U/mutation.log; M06 first version was a no-op, fixed and re-run: killed).
- DEFECTS: none (S1/S2). TBD: 3. Manual: real clipboard, visual taste (SKIPPED manual).

## Case table (all PASS)
| ID | Spec ref | Expectation | Result | Evidence |
|---|---|---|---|---|
| UA4-U-001 | Hosts section | tab order: shared banner, h2 Hosts (Add host, table), h2 Deployment targets (cards, save), h2 Confirm commands | PASS | U-ui-cases.log |
| UA4-U-002 | QA ruling heading once | "Hosts" heading once in the new tab; none/no Add host on Configuration | PASS | same |
| UA4-U-003 | same texts, names | columns Name/Address/User/Authentication/Host key/actions; "Edit/Verify/Remove web-1" | PASS | same |
| UA4-U-004 | hint, empty state | hint "Add a host in the Hosts section above first." only with no hosts; "No hosts yet."; Add host enabled | PASS | same |
| UA4-U-005/006 | unique names | all button names of the tab (also with dialog open) unique except per-card by-design repeats (Add nginx/shadowsocks/trojan, Remove service, Confirm these commands); 006 control: collector flags duplicates | PASS | same |
| UA4-U-010..014 | Settings | tabs exactly Secrets, Security; Secrets default from sidebar, no-tool fallback, after lock/unlock; no Hosts tab/heading; failed cert tool: no host entry | PASS | same |
| UA4-U-020 (13 states) | texts unchanged | text of the Hosts section equals the baseline Settings>Hosts dump (c23732fa13af): table, empty, probing, first-time, matches, changed, failed, remove dialog, edit form, add errors, server error, load error; 021 control fails on a different dump | PASS | same |
| UA4-U-030..035 | keyboard | Escape cancels host key dialog (also while probing; late answer does not reopen), focus returns to Verify; remove dialog; dialog states and danger button; copy buttons write exact text; Tab trap; per-field errors, form names | PASS | same |
| UA4-U-040 | add + sync | new card, deployment off, edits on both tabs stay, no getConfig, no setConfig, no saved notice | PASS | same |
| UA4-U-041 | edit + sync | card and confirm card title follow rename; draft inputs stay; "Confirmed." unchanged; no confirm/setConfig call | PASS | same |
| UA4-U-042 | remove + save | cards gone, other edits stay, no saved notice after removal, Save sends no h1 key, notice gone after save | PASS | same |
| UA4-U-043/044 | notice rules | notice (exact text, above cards) only for stored settings; not for settings-less host nor draft-only host | PASS | same |
| UA4-U-045/046 | host ops | no "Configuration saved", save control identical (outerHTML); 046 control: real save shows it | PASS | same |
| UA4-U-047/048 | form lifecycle | open form and typed secret discarded on tab switch / Run | PASS | same |
| UA4-U-K1, K1b, K1c, K1d | developer defect K1 | remove h2 (stored target), save fails STALE_CONFIG, Reload configuration: no h2 card, no h2 confirm card, Save sends no h2 key; same after Run and back; same via Configuration tab; K1d control: with h2 present Reload keeps it | PASS | same; mutation M30 |
| UA4-U-050/051 | secrets | typed password only in the core:hosts:create request; not in setConfig, other calls, stored config, console (log/info/warn/error/debug), DOM text/markup; 051 control | PASS | same |
| UA4-U-052 | secrets | no show control, type=password, autocomplete=off; the old-to-new file diff (evidence/UA4-G/hostspanel-vs-hoststab.patch) has no autocomplete line, so unchanged | PASS | same |
| UA4-U-060..062 | status bar | text exactly `Host key of "web-1" confirmed` (the text in design.md for the old code), info level, footer last child of the shell, replaced by the next message; page without onStatus does not fail | PASS | same |
| UA4-U-063/064 | channels | sequence and payloads: create -> list -> probeHostKey {id} -> confirmHostKey {id,fingerprint} -> list; update, remove {id}; VALIDATION fields on the right field | PASS | same |
| UA4-U-OLD (74) | re-assert old host tests | ports of UI-TC-015..050, 096..098, 105..139 at the new place | PASS | vitest-final.log |
| UA4-U-E1 | group 5 | table right edge inside viewport, no horizontal page overflow, tabs one line, host key dialog inside window and centered with focus inside, Tab ring 2px solid focus token, Escape closes and focus returns to "Verify db-1", targets >= 28px, no button label overflow, light/dark, 2 sizes | PASS (0 failures) | electron.json |

Screenshots (evidence/U/): table, add-form, hostkey-dialog for each of 900x600/1400x900 x light/dark. I opened U-900x600-dark-table.png and U-1400x900-light-hostkey-dialog.png myself; the other 10 were only measured.
- 900x600 dark table: tabs Run, Configuration, Deployment targets on one line, heading Hosts, orange Add host, table inside the window with a right margin; the cells "web-1" and "key file + passphrase" wrap to two lines ("web-" / "1"), Edit/Verify/Remove buttons fully visible; then heading Deployment targets with the web-1 card.
- 1400x900 light dialog: dialog centered on a dimmed page, titled "Host key", "Host: db-1", fingerprint with Copy button, Reject and orange Confirm fingerprint, fully inside the window; the page behind is scrolled (the test scrolled the Verify button into view).
Facts (measured, not failures): (1) At 900x600 the Add host form is inline (not a dialog) and 656 px high, so the page scrolls vertically; it is fully visible after scrolling and has no horizontal overflow. "Centered" does not apply to it. (2) At 900x600 the Name cell "web-1" breaks after the hyphen ("web-" / "1"), a cosmetic wrap; the table itself does not scroll horizontally in any run (no scrolling ancestor reported).

## Defects
None found.

## TBD (spec silent, not asserted)
1. With an unreadable hosts file, two alert banners show on the new tab with the same cause: one above the Hosts heading (shared banner from the configuration panel, message without prefix) and one in the Hosts section ("Cannot read the hosts: ..."). Old Settings showed one. Spec does not say; UI-TC-039 was relaxed to "some alert contains the old text" (log line UA4-U-039 in the vitest output).
2. Quotes in the status text: spec writes `Host key of <name> confirmed`; the code/design show `Host key of "web-1" confirmed`. Asserted the quoted form (design.md for the old code).
3. Whether the Name cell may wrap at 900 px (fact 2) is a layout taste question; spec silent.

## Mutation controls (33/33 killed; full output evidence/U/mutation.log)
Settings: M01 Hosts heading left in Settings, M02 Hosts tab added, M03/M04 Settings default Security (sidebar, no-tool fallback). Location: M05 Hosts heading twice, M06 host panel moved below the Deployment targets heading, M07 old hint text, M08 empty text changed, M09 Add host disabled without hosts, M10 duplicated accessible name, M11 column header changed. Sync: M20 no sync on add, M21 sync reloads config (drafts discarded), M22 remove keeps draft entry, M23 notice always, M24 notice never, M25 notice from other source, M26 "Configuration saved" after host op, M27 notice text, M28 confirm card for removed host, M29 new card deployment on, M30 K1 (load keeps removed host's target) killed by UA4-U-K1 only, M31 form survives tab switch. Secrets/status: M40 secret logged, M41 secret in DOM, M42 show button, M43 autocomplete changed, M44 status message dropped, M45 status text changed, M46 App does not pass onStatus, M47 probe channel renamed, M48 Escape does not dismiss. CSS (real Electron): table min-width 1100px, killed (table clipped, buttons beyond viewport).
Not mutated (reported honestly): the Electron centering/focus-ring/target-size checks other than clipping (only the forced-wide-table control inside the script proves the clipping predicate can fail).

## Commands
- `bash docs/qa/final/snap-hash.sh .` (start and end: c2bc85cf1d3f)
- scratch: `rsync -a --exclude /out --exclude /.vitest --exclude /dist <repo>/ $D/`; copy docs/qa/ui-adjustments-4/tests/U-* to $D/test/qa/
- `TZ=UTC npx vitest run test/qa/U-ui.test.tsx test/qa/U-old-ui1-hosts.test.tsx test/qa/U-old-ui1-hostkey.test.tsx test/qa/U-old-ui2-hosts.test.tsx test/qa/U-old-ui3-hosts.test.tsx`
- `npx electron-vite build && npx electron docs/qa/ui-adjustments-4/tests/U-electron.cjs <json> <dir>`
- `bash docs/qa/ui-adjustments-4/tests/U-mutate.sh <repo> <log>` (the CSS mutation and M06 re-run were done by hand with the same edits, logged in mutation.log)
Test files: tests/U-ui.test.tsx, U-old-ui*.test.tsx, U-harness.ts, U-h2.ts, U-h3.ts, U-electron.cjs, U-preload.cjs, U-mutate.sh.
