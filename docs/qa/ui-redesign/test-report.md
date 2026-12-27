# Test report: ui-redesign

Conclusion: PASSED (2026-12-19). Snapshot id 10a561b6ea84 (docs/qa/final/snap-hash.sh; start equals end for both QA groups). Zero failures, zero open defects. Items below marked manual or not captured are NOT passed; nobody has run them.

Defects: D-UIR-B1 (CertConfig layout), D-UIR-B2 (lock-screen link alignment), D-UIR-B3 (service card command fields in two columns): fixed and re-verified in the real window. D-UIR-A1 (import-boundary.ts changed): accepted by product ruling. UI-TC-048/049 flake: test race, tests now wait for the Reject button (assertions unchanged), 15/15 stable.

Group A (results-A.md, evidence/A/rerun3/): snapshot diff 94 files, all differences classified as decided items or rulings (O4 header before command block accepted); test tree diff shows only allowed changes, no skip/todo/only; docs/qa regression 899 tests, 876 pass, 23 fail = identical to the failures on the pre-redesign source minus 4 now passing (not caused by the redesign); cert-auto-renew and password-protection groups pass completely; gates without QA files (npm test 540 tests, lint, typecheck, build, scan, smoke) exit 0; with QA files under test/qa (eslint, tsc, scan, repo-hygiene, gitleaks on docs/qa) exit 0.

Group B (results-B.md): 64 tests pass, 15 of 15 mutation controls killed, 52 real-Electron runs with 838 Tab stops and 658 targets measured, 0 failures. Tokens equal the design values, 0 colour literals outside tokens, contrast >= 4.5:1 on 34 pairs in both themes, focus ring and 28 px targets, status shapes, reset button, copy buttons, host card names, dialogs and focus, write-only secrets, main-process options, icon files byte-identical to docs/app-icon.png (sha256 prefix 21949df6), package output contains Resources/icon.icns (3,267,421 bytes). 52 screenshots reproduce headless.

Not passed, manual or not captured:
- Manual: visual taste (owner), real Dock and window icon on macOS, real window resize, real clipboard in the window, system theme switch while running, real Enter key in the reset field.
- Not proven: electron-builder packaging offline (the log shows an Electron zip download).
- Not captured: set-password validation and busy states, lock wrong-password state and live countdown, host-key probing state, CertRunStates frames (cleanup error, failed step, idle after abandon), Configuration confirmed badge, chain-check result and field errors, empty and error states of Logs, Secrets and Security.
- 3 to 4 screenshots differ byte-wise from the developer's (a spinner frame; two Logs shots not analysed).
