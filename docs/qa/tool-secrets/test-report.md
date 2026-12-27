# Test report: tool-secrets (QA, 2026-12-22)

Conclusion: NOT PASSED. Open defects: D-TS-M2 (S2), D-TS-M1 (S3, a spec scenario fails), D-TS-S1 (S3), D-TS-G1 (S3), D-TS-G2 (S3). No S1 defect found.
Snapshot: src 168c8b54a15a114f, test 1a14508606e84d05, scripts 13adda547641bebc, merged 3e0cb0635a246174, snap id 9842f7729f4b; identical at start and end of groups S, M, G and at my own re-check.
Detail: results-S.md, results-M.md, results-G.md (case tables, evidence under evidence/S, M, G).

## Totals
- S (secrets surface): 58 PASS, 0 FAIL, 5 TBD, 2 manual. Canary scan 0 hits (106 replies/events, run log, all data-folder files in 5 forms, every error text); scanner proven to find a planted canary. 31 of 31 mutations killed.
- M (migration, accounts, run): 95 cases, 93 PASS, 2 FAIL. Ten stop positions all PASS (restart, unlock, second restart changes no byte). State sequence unchanged when no work (three arms). QA edge (version 1 configuration plus read failure in the check): PASS. 32 of 32 mutations killed. Fixtures hand-built.
- G (gates, regression, documents): 41 rows, 39 PASS, 0 FAIL, 2 TBD. npm test 53 files / 763 tests; lint, typecheck, build, scan, smoke, package, capture exit 0 (64 PNG, 0 mismatch). Old QA suites: 245 of 1051 fail unadapted = 23 known + 222 expected changes (old config shape 160, no conversion check 15, fake view without credentials 37, removed channels/slots 10); adapted copies (tests/adapted, marker [TS 2026-12-22]): 1138 pass, 28 fail = 23 known + 5 stale UA3. Baseline dumps 102: 69 identical, 28 changed, 4 removed, 0 undecided. README and architecture.md carry the required statements (tasks 7.2 is unchecked but the content exists, except "refresh screenshots").
- My own re-run of TS-M-210s and M-gate/M-convert2 in a fresh copy reproduced D-TS-M1 and the D-TS-M2 behaviour.

## Defects
- D-TS-M2 (S2): after a failed read-back the new name holds a wrong value; at the next unlock the unverified new name is treated as the winner and the correct old key is deleted. Spec: "the verified new name wins". Design 3.5 says "if N reads, delete O" (gap between design and spec wording). Trigger needs a write layer that corrupts a value without failing. Evidence: TS-M-036, evidence/M/notes.txt.
- D-TS-M1 (S3): with the production lock guard, a certificate tool channel during the conversion window answers MIGRATING, spec scenario "Tool channel during the window" expects NOT_CONVERTED. Evidence: TS-M-210s (red).
- D-TS-S1 (S3): "last four" can begin with half a surrogate pair (value ending in two emoji plus x).
- D-TS-G1 (S3): docs/design-prompt.md and docs/design/pages mockups still describe the Secrets tab.
- D-TS-G2 (S3): docs/qa/ui-redesign/screens still holds secrets-light/dark.png, lacks status-upgrade-failed images.

## Not asserted / manual
Real keychain, real old installations, real Electron conversion, packaged app start: not run. Old-key names in fixtures are hand-built (spec accepted this; tasks 4.1 asked for old-code-path generation, not possible). Spec silences (TBD): host form message capital A vs tool path, UTF-16 length counting, accessible button names, show/hide after failed save, lock-screen note during conversion, version 3 configuration message, older build shows configuration as damaged (unverified).

## Retest round 1 on snapshot 67e9bfe4c01c7423 (2026-12-22): PASSED
Snapshot: src 672b36a90b1a8c4f, test 96fb1a201cc6b395, scripts 13adda547641bebc, merged 67e9bfe4c01c7423, snap id ba054f8b0f47, README 2e34422ffb87d1ca, architecture.md 066eaafc6ef105fe; identical at start and end and at my own check. Details: results-R.md, evidence/R.
- D-TS-M2 fixed: TS-M-036 rewritten to the spec (old value is the source, new name rewritten, no loss, no damaged value kept), 13 variants pass; restoring the old behaviour makes 12 tests fail.
- D-TS-M1 closed by ruling (spec: MIGRATING inside the window, NOT_CONVERTED after it while held, failed or check failed); TS-M-210s rewritten, 15 cert channels, a core channel and 8 direct service calls answer MIGRATING in the window; NOT_CONVERTED after it.
- D-TS-S1 fixed: 22 last-four tests; my own mutation (revert to value.slice(-4)) makes 11 of 22 fail. Not asserted: whether the 12-character threshold counts UTF-16 units (observed) or code points.
- D-TS-G1 accepted by ruling (out of scope). D-TS-G2 done (docs/qa/ui-redesign/screens).
- Own suites: 214 of 214 pass (S 91, M 119, G-shape 3, channel inventory 1). My re-run of M-convert2, M-gate, M-stops, S-lastfour, S-rules, S-canary: 132 of 132 pass. Ten stop positions and the version-1-check-failure edge pass. 7 of 7 new mutations killed (one gap closed by TS-M-114).
- Gates: npm test 53 files / 766 tests; lint, typecheck, build, smoke, package, capture (64 PNG, 0 mismatch), scan exit 0. Old regression with adapted copies: 1138 pass, 28 fail = 23 known + 5 stale UA3. Baseline dumps unchanged from round 1 (0 undecided). Flake 5 of 5. gitleaks clean.
- Source diff: only src/tools/cert/upgrade.ts and src/main/core/secrets.ts plus 3 project tests changed; channel set unchanged (32 channels), no message text changed.
Not run / manual: real keychain, real old installations, real Electron conversion, packaged app start; migration fixtures hand-built.
