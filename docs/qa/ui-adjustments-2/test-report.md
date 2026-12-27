# Test report: ui-adjustments-2

Conclusion: PASSED (通过). Snapshot ad80615bdbe6 (src/ + package.json), identical at start and end of groups A, B, C and at my own check. Date 2026-12-19.
Expected results only from openspec/changes/ui-adjustments-2/specs/adjustments/spec.md (all rulings, later ones superseding earlier ones).

## Results
- Group A (main process, icon, password length, chain check, name/runtime): 101 automated cases PASS, 6 runtime/packaging cases PASS, 0 FAIL. Details: results-A.md. 22 of 22 mutation controls killed.
- Group B (renderer, baseline diff, real Electron): 88 tests PASS (about 45 case ids), 0 FAIL; real Electron 6 runs 0 failures; baseline diff 220 changed lines all mapped to decided items. Details: results-B.md. 20 of 20 mutation controls killed.
- Group C (gates, regression, rewrites): 20 PASS, 0 FAIL; 9 of 9 controls killed. Details: results-C.md, test-cases.md.
- Gates (scratch copy without QA files): npm test 40 files 561 tests, lint, typecheck, build, scan, smoke all exit 0; `npm run package` worked ("Hangar 6½.app", CFBundleDisplayName and CFBundleName "Hangar 6½", icon.icns with transparent corners and opaque center); packaged and unpackaged smoke both report appName hangar6 and userData .../hangar6, equal to runtime-name-baseline.txt.
- Old QA suites: 901 tests, 878 pass, 23 fail; the 23 are identical to the known failures of the ui-redesign final run (fail.list). cert-auto-renew and password-protection groups pass completely.
- gitleaks on docs/qa exit 0.
- My own re-run of A-icon, A-chain, A-name, B-ui and A-password in a fresh scratch copy: 189 tests pass.

## Defects
None found.

## Not asserted (spec silent or ambiguous)
1. README.md and architecture.md state no password length; architecture.md does not name the product.
2. Show state after a failed submit that keeps the text (observed: stays shown); independence of the six toggles (observed: independent).
3. Lock and set-password screens show no product name ("if any" leaves it open).
4. Whether a ZWJ family emoji counts as one character (code points counted: 5).
5. CR-TC-121 "built-in root accepted" has no entry point after the chain check removal.

## Not run / manual (never reported as passed)
Real Dock look and icon taste, macOS menu-bar app name, 1Password desktop fill and save, real clipboard paste, real cert-auto-renew items listed in earlier reports.

## Limits
- The 4096-unit unlock bound: no pre-change source copy exists, so "same as before" is asserted as error code VALIDATION, message "invalid password input", no failure counted, no key derivation.
- Old password file unlock uses files written by direct derivation, not an old binary.
- jsdom Tab order is a DOM-order model; real Tab verified in Electron only.
- Accepted risk (questions.md 3): 6 to 20 characters are easier to guess offline; owner's decision, not rated by QA.
