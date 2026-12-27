# Test report: ui-adjustments-3

Conclusion: PASSED (通过). Snapshot c23732fa13af (src/ + package.json), identical at start and end of groups U and G and at my own check. Date 2026-12-19. Expected results only from openspec/changes/ui-adjustments-3/specs/cert-tabs/spec.md (with both rulings sections).

## Results
- Group U (tabs, save, switching, confirmation, real Electron): 53 UI tests PASS, 0 FAIL (results-U.md). Real Electron, 900x600 and 1400x900 content size, light and dark, 4 runs, 0 failures: the three tabs on one line (same top), one text line each (47x32, 106x32, 150x32 px), last tab right edge 536 within tablist right edge 876 (900) / 1376; 2px focus ring on real Tab in order Run, Configuration, Deployment targets; Shift+Tab goes back. 39 of 39 mutation controls killed (35 source, 4 CSS in Electron).
- Group G (gates, baseline diff, rewrites, regression): 26 PASS, 0 FAIL (results-G.md). npm test 41 files 572 tests (561 before, +11 new), lint, typecheck, build, scan, smoke exit 0. Source diff: only src/tools/cert/ui/Page.tsx differs from ad80615bdbe6 (no channel, payload, storage or validation file). Baseline diff: every changed line classified into decided items, 0 findings; two runs identical. Old QA suites after rewrites: 1154 tests, 24 fail = the 23 known failures (identical to fail.list) + UA2-B-033 flake (below, fixed). Mutation controls on the rewrites killed. gitleaks docs/qa exit 0; repo-hygiene 14 pass.
- Rewritten old cases marked [UA3 2026-12-19]: B-ui-behavior (2 cases), UA2-B-060, baseline-text copy, partD filter, CR-TC-137 and sections 7 and 17 notes, 2 rows of ui-adjustments-2 test-cases.

## Defect candidate closed
D-UA3-G1 (S3): UA2-B-031/032/033 (show-password reset) failed intermittently (about 2 of 6 solo runs). Cause: the hide happens in a passive effect after the value becomes empty, and the test read `type` in the same tick as the empty value. Test race, not a product defect (the field is empty at that moment). Fixed in docs/qa/ui-adjustments-2/tests/B-ui.test.tsx (waitFor, marked [UA3 2026-12-19]). After the fix: 10 of 10 full runs 88/88; mutation (reset removed from PasswordField) fails 8+ tests including UA2-B-006, 031, 032.

## Not asserted (spec silent)
Keyboard is compared with the first two tabs only (plain buttons, no arrow-key handling); placement of the saved notice and error banner relative to the sections; where Save sits relative to "Confirm commands"; "Configuration tab text" read as the panel below the tablist.

## Not run / manual (never reported as passed)
Visual taste of the tabs; real Dock, 1Password and clipboard items of earlier changes. Of the 16 developer cert screenshots only listed; 1 of my 16 screenshots opened and looked at, the others measured only.
