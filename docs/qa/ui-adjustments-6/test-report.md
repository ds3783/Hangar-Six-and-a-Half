# Test report: ui-adjustments-6 (QA, 2026-12-22)

Conclusion: NOT PASSED. Open defects (all S3): D-UA6-P1/G1 (layout of the show/hide control), D-UA6-P2/G4 (warning items show internal keys), D-UA6-W1 (a poll already running keeps its client), D-UA6-G2 (architecture.md states "last four characters"). No S1 or S2 defect.
Snapshot: src 6b3c45ad9b110410, test 36acc6c6788db016, scripts db56f7a831e851d7, merged 92cbc2bc464b04e5, snap id 004c45fd6bf0, README 1683019f654cb816, architecture.md 066eaafc6ef105fe; identical at start and end of groups W, P, G and at my check. Details: results-W.md, results-P.md, results-G.md.

## Totals
- W (main process): 312 PASS, 1 expected-fail (D-UA6-W1), 0 unexpected fail. 28 validation rules x 7 run entries = 196 cases refused with existing messages, 0 requests, 0 SSH calls; 8 structural refusals with "The configuration is not valid: ..."; canary scan incl. mask text 0 hits; clients created only in the two Workflow functions (own scan); old credential channels answer UNKNOWN_CHANNEL. 40 of 40 mutations killed.
- P (page): jsdom 46 of 46 PASS (3 repeats); real Electron 188 checks, 168 PASS, 20 FAIL (all D-UA6-P1); 27 of 28 mutations killed, M17 survives (spec silent). 32 screenshots.
- G (gates, regression, documents): npm test 55 files / 888 tests; lint, typecheck, build, scan, smoke, package exit 0; capture 66 PNG. Old regression: before adaptation 148 failures (28 baseline + 120 expected changes), after adaptation 30 = the same 28 + 2 load timeouts (green alone 3 of 3). Data-encryption and UA5 suites: 0 real failures. Own tool-secrets suites: 182 pass, 32 retired ([UA6 RETIRED]). Text dumps: 10 differences, all cert-config (masks, removed buttons), 0 undecided. Flake: 5 runs, none. gitleaks, scan, repo-hygiene clean.
- Screenshots refreshed in docs/qa/ui-redesign/screens: cert-config-light/dark, cert-config-warnings-light/dark added, CAPTURE.txt, security-light/dark (D-UA6-G3 closed by me).
- I viewed cert-config-light.png myself: confirms D-UA6-P1.

## Defects
- D-UA6-P1/G1 (S3): with a stored credential the show/hide eye sits on the description row below the input box ("Stored. Type to replace." row), not inside the input. Cause: description inside .pwfield plus .pwtoggle bottom:1px. Evidence: screens/cert-config-light.png, Electron checks.
- D-UA6-P2/G4 (S3): warning items print internal keys (wildcardName, namecheap.main.clientIp, targets.<host id>.certPath, targets.<id>.services.0.reload); identical messages on several hosts cannot be told apart. Suggest field label and host name.
- D-UA6-W1 (S3): an already running poll keeps its client after the account URL is edited to a non-https address; one more poll request is sent (requestsAfterEdit 1, evidence/W/W-poll-D1.txt). No leak: the credential only went to the address that passed the rule; the next step re-checks. design.md 7 says the next poll builds no client.
- D-UA6-G2 (S3): architecture.md says the certificate channels answer "the last four characters"; they no longer do.
## Confirmed texts
"Some fields on the Deployment targets tab show warnings." and its Configuration twin: confirmed. Banner "Saved with values that need correction before a run:": confirmed. Item form `<field key>: <message>`: message part confirmed, key part not (P2).
## Not asserted / observations
Cross-tab hint on load of a saved configuration; whether an earlier credential message clears when a later save call fails; refused removal during a run leaves the field empty while the credential stays stored; a target with warnings still shows "Confirm these commands" (click refused with the spec text); page does not show which fields were kept; structurally invalid payload gets VALIDATION before LOCKED/MIGRATING; page throws if getConfig lacks warnings. Real keychain not run; migration fixture hand-built.

## Retest round 1 on snapshot 0007e19dc83c143f (2026-12-22)
Snapshot: src 318f568d9aa801bb, test 78aa6802312a4313, scripts db56f7a831e851d7, merged 0007e19dc83c143f, snap id a2a90c9829d2, README 1683019f654cb816, architecture.md f80a3419a4ec0b91; identical at start, end and at my check. Details: results-R.md, evidence/R.
Conclusion: NOT PASSED until PM rules on D-UA6-R1 (S3). All other first-round defects are closed.
- D-UA6-P1 fixed: real Electron 291 of 291 checks; the eye is inside the input box on all four sides, vertical centre offset 0 px, in 16 combinations (both providers, stored/not stored/mixed, 900x600 and 1280x800, light and dark); keyboard Tab/Space/Enter work. Round-1 P-electron now 188 of 188. PNGs viewed.
- D-UA6-P2 fixed: items read e.g. "Certificate path (host web-1): The path must be absolute"; three hosts with identical invalid values give 12 distinct items; no internal key or id on either tab, in the banner or after reopening. Spec gives no exact format (not asserted). P-ui 51 of 51 plus 5 layout tests; 12 of 12 mutations killed plus 1 Electron geometry mutation.
- D-UA6-G2 fixed (architecture.md has no "last four"). D-UA6-W1 accepted by ruling; design 7 reworded.
- New D-UA6-R1 (S3): after the API URL is saved as non-https, the running poll step keeps polling the OLD address with the old key until its polling window ends (3 requests in 100 s, up to 60 minutes). Design 7 says a poll in progress may complete "one more request". Nothing goes to the new address and nothing leaks. Evidence: evidence/R/W-poll-R1.txt, test W-035d (expected-fail). Fix the wording or the code.
- Suites: W 313 pass + 1 expected-fail (R1); old regression with adapted copies 29 failed = the 28 baseline + 1 load timeout (green alone); extra suites 377 pass; own suites 182 pass, 32 retired. Gates: npm test 55 files / 889 tests, lint, typecheck, build, scan, smoke, package, capture (66 PNG) exit 0. Baseline dumps unchanged from round 1. W matrix unchanged (196 refusals, 0 requests, 0 SSH calls, canary/mask scans 0 hits). gitleaks, scan clean. docs/qa/ui-redesign/screens: 4 cert-config files refreshed.
- Observation: under machine load average 36-90 one test in test/cert/config-saving.test.ts stalled for minutes in several runs (different each time, cause unverified); flake series at normal load 5 of 5 green.

## Final: PASSED (2026-12-22)
PM ruled D-UA6-R1 accepted (no leak, same class as W1; spec now says the poll keeps its client until the current polling window ends). No open defect. Snapshot 0007e19dc83c143f (src 318f568d9aa801bb, test 78aa6802312a4313, scripts db56f7a831e851d7). W-035d stays as a documented accepted behaviour. Not run / manual: real keychain; migration fixtures hand-built.
