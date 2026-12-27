# Test report: ui-adjustments-4

Conclusion: PASSED (通过). Final snapshot c2bc85cf1d3f (src/ + package.json), identical at start and end of groups U and G and at my own check. Date 2026-12-19. Expected results only from openspec/changes/ui-adjustments-4/specs/hosts-move/spec.md (with both rulings sections and the later ruling that a host with deployment inputs only in the unsaved draft shows no removal notice).
An earlier run on snapshot e18e3a4e6a55 was discarded; developer defect K1 was fixed afterwards and everything below was re-run on the final snapshot.

## Results
- Group U (location, Settings, sync, secrets, status bar, K1, real Electron): 125 tests PASS (51 new, 74 old host tests re-run at the new place), 0 FAIL (results-U.md). K1 cases UA4-U-K1/K1b/K1c/K1d pass: remove h2, stale save, "Reload configuration" => no deployment card, no confirm card, no draft entry, next Save sends no h2 key; same after leaving to Run and back and when the stale save comes from the Configuration tab; control keeps h2 when it still exists. 33 of 33 mutation controls killed (including a revert of the K1 fix, killed by UA4-U-K1 alone). Real Electron 900x600 and 1400x900, light and dark, 4 runs, 0 failures: Hosts table not clipped, no horizontal overflow, three cert tabs on one line, host key dialog centered and inside the window with focus inside, 2px ring, Escape returns focus to its trigger, targets >= 28 px.
- Group G (gates, baseline diff, rewrites, regression): 28 PASS, 0 FAIL (results-G.md). npm test 42 files 584 tests (572 before), lint, typecheck, build, scan, smoke exit 0; my own re-run of U-ui: 51/51 pass, npm test with it 635 pass. Source diff vs baseline: 11 changed, 2 removed (HostsTab.tsx, renderer/api.ts), 3 added (HostsPanel.tsx, shared/ui/api.ts, shared/ui/tool-page.ts); six files outside the allowed list are one-line import changes; src/main, preload, shared (except shared/ui) unchanged; nothing in src/tools or src/shared/ui imports src/renderer. import-boundary.ts and eslint config only ADD the renderer-import ban. Baseline diff 84/84, two runs identical, 0 unexplained lines. Old QA suites after rewrites: 1205 tests, exactly the known 23 failures (empty diff to fail.list). Rewrites marked [UA4 2026-12-19]. gitleaks docs/qa exit 0; repo-hygiene 14 pass.
- Defect candidate D-UA4-G1 (race in my own rewrite of UI-TC-039): closed, stable 12/12 solo and 12/12 under load.

## Defects
None against the spec.

## Observations and not asserted (spec silent)
1. With an unreadable hosts file the new tab shows two alert banners with the same cause (the old Settings tab showed one) and the "Add a host in the Hosts section above first." hint.
2. Status text asserted with quotes, `Host key of "web-1" confirmed`, as in the old code; the spec writes it without quotes.
3. At 900 px the Name cell breaks "web-1" into "web-" and "1".
4. Every visit to the tab re-reads core:hosts:list.
5. Add host is an inline form (656 px high at 900x600, page scrolls vertically, no horizontal overflow).
6. Appearance of the Hosts section.

## Not run / manual
Real clipboard, visual taste. Of the 12 Electron screenshots I (via group U) opened 2; the others were measured. The ui-redesign baseline-text edit is unverified (its host tests cannot run because of a stale password fixture); the same edit passes in the ua2 copy.

## Limits
The test-tree comparison uses an older scratch copy as baseline (cannot prove equality with the real c23732fa13af tree). Running all old QA suites together in test/qa fails eslint/tsc on old files (addresses outside documentation ranges, unused variables, strict-null errors), none introduced by this change.
