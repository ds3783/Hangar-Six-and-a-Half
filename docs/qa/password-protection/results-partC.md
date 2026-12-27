# Results partC (PW-TC-120..122, 130..135, 140..141, 150..152, 160..162, 170..173, 180..183, 190..198, 212..215, new 320..324) - change password-protection

Run date 2026-12-18. Snapshot run: scratch /tmp/qa-hangar-pwC.* made from the workspace at snapshot id 2f086ed19fe0 (shasum of all files under src/ and package.json; developer 336-test state, spec including "Password only briefly registered with the redactor" and the startup core:status deletion). Earlier snapshots were discarded and are not reported.
Tests: docs/qa/password-protection/tests/partC-{harness.ts,auth.test.ts,ui.test.tsx,redact.test.ts,wiring.test.ts}, copied to scratch test/qa/. Run: `npx vitest run test/qa/partC-auth.test.ts test/qa/partC-ui.test.tsx test/qa/partC-redact.test.ts test/qa/partC-wiring.test.ts --reporter=verbose` -> 48 passed, 1 failed (PW-TC-331) (evidence/partC/run-final.log).
Method: real AuthService, Dispatcher, lock guard, auth channels, core channels, hosts, secrets (fake keychain backend), logs and redactor, fake clock, scrypt N=16 (except PW-TC-151/152 constructor defaults). UI cases render the real Root against the real dispatcher. Leak scans read every file under the scratch data dir raw (utf8, NFC, base64, base64url, hex of each password) plus all IPC responses/events and console/stdout; derived keys (KEK, DEK) are re-derived independently in the test and scanned for in raw/base64/base64url/hex.
Full existing suite in scratch (without my tests): npm test 26 files/336 tests exit 0, lint exit 0, typecheck exit 0 (evidence/partC/npm-*.log). gitleaks on docs/qa: no leaks (evidence/partC/gitleaks.log).
Totals for my scope (by case ID, 45 IDs incl. new 320-324, 330, 331): PASS 35, FAIL 1 (PW-TC-331), SKIPPED 7 (5 blocked: 141, 170-173; 2 manual: 152, 183), NOT ASSERTED (TBD) 2 (122, 161).

| ID | Result | How verified | Notes |
|---|---|---|---|
| PW-TC-120 | PASS | partC-auth > PW-TC-120 | setup, failed unlock, lock, unlock, change; after each step no password, wrong password, KEK or DEK in any file, IPC response or console. Also, a hook logs the in-flight password through the real log service during each call: file contains [REDACTED], no password. Mutations M3, M7, M9 fail it. |
| PW-TC-121 | PASS | partC-auth > PW-TC-121 | 10 messages captured (bad length, non-string, wrong password, lockout, change with wrong old and short new); none contain a submitted string. Mutation M2 fails it. Spec does not bind this (Q8). |
| PW-TC-122 | NOT ASSERTED (TBD) | partC-auth > PW-TC-122 (observation) | No IPC tracing facility exists in src (grep "trace" finds nothing). Observed: 0 console/stdout lines during setup+unlock. Not spec-derived (Q8). |
| PW-TC-130 | PASS | partC-auth > PW-TC-130/133 truncated to half | status state LOCKED with non-empty error text, unlock CORRUPT_AUTH, setup rejected, auth.json byte-identical. "Error shown" checked at the status API level only (UI rendering of the error not checked). Mutation M4 fails it. |
| PW-TC-131 | PASS | partC-auth > PW-TC-131 | always-set is exactly the four channels; status/reset/unlock/setup handlers each ran once (BAD_PHRASE, CORRUPT_AUTH, BAD_STATE answers); 16 other channels (incl. core:auth:lock, changePassword) return LOCKED and no handler ran. Mutations M4, M10 fail it. |
| PW-TC-132 | PASS | partC-auth > PW-TC-132 | auth.json removed, NO_PASSWORD, no error, secretsExist false, setup works. Mutation M6 fails it. |
| PW-TC-133 | PASS | partC-auth > PW-TC-130/133 x7 variants | missing wrappedDek, kdf, throttle, kdf.salt, wrappedDek.tag, `{}`, `{"version":1}`: all treated as corrupt. |
| PW-TC-134 | PASS | partC-auth > PW-TC-134 x2 | 0-byte file and `not json` treated as corrupt, not as no password. |
| PW-TC-135 | PASS | partC-auth > PW-TC-135 | three attempts (P, other, P) all CORRUPT_AUTH, state stays LOCKED, secret read refused each time. |
| PW-TC-140 | PASS | partC-auth > PW-TC-140 | Stored key secret: has() false, get() NOT_FOUND after reset+setup and after restart+unlock. Mutation M6 fails the related reset cases. |
| PW-TC-141 | SKIPPED | none | Cert tool is still the placeholder (src/tools/cert/index.ts registers nothing); no run/notice to test. |
| PW-TC-150 | PASS | partC-auth > PW-TC-150 | |
| PW-TC-151 | PASS | partC-auth > PW-TC-151 | N=16 stored in auth.json; restart with default constructor: wrong password fails, correct unlocks, secret readable. Mutation M5 fails it. |
| PW-TC-152 | SKIPPED (manual) | partial run, see note | Real-hardware timing not assessed. Executed part: default constructor writes N=131072, r=8, p=1, 32-byte salt (matches design.md); setup took 262 ms here (informational). |
| PW-TC-160 | PASS | partC-ui > PW-TC-160 | Real Root; warning text present. Mutation M12 fails it. |
| PW-TC-161 | NOT ASSERTED (TBD) | partC-ui > PW-TC-161 | Warning absence not asserted (Q9). Asserted only that setup through the screen works (UNLOCKED, auth.json written). |
| PW-TC-162 | PASS | partC-ui > PW-TC-162 | Mutation M12 fails it. |
| PW-TC-170..173 | SKIPPED (x4) | none | Cert run/resume/deploy not implemented (placeholder tool at this snapshot); nothing to execute. |
| PW-TC-180 | PASS | partC-auth > PW-TC-180 | Old password fails, B unlocks, S1 and S2 equal. Mutation M7 fails it. |
| PW-TC-181 | PASS | partC-auth > PW-TC-181 | 3 hosts (with per-host secrets): hosts.json byte-identical, stand-in certs-metadata.json (cert tool has no metadata store yet) unchanged, secrets empty after reset; after new setup host list equals the old one with secretIsSet false. Mutation M6 fails it. |
| PW-TC-182 | PASS | partC-auth > PW-TC-182 | Raw scan after setup, failed unlock, unlock, change, lock+unlock, reset. Mutations M3, M7, M9 fail it. |
| PW-TC-183 | SKIPPED (manual) | none | Needs the real OS keychain. |
| PW-TC-190..197 (10 tests: 190, 191, 192, 193, 194, 195, 196a, 196b, 197a, 197b) | PASS | partC-auth > Unicode length | Accept/reject as specified; rejects return VALIDATION and leave auth.json absent; accepted passwords also unlock. Mutation M1 fails 195 and 196a. |
| PW-TC-198 | PASS | partC-auth > PW-TC-198 | Mutation M7 fails it. |
| PW-TC-212 | PASS | partC-auth > PW-TC-212 | Mutation M1 fails it. |
| PW-TC-213 | PASS | partC-auth > PW-TC-213 | Mutation M1 fails it. |
| PW-TC-214 | PASS | partC-auth > PW-TC-214a, 214b | Both WRONG_PASSWORD, secrets refused, failedCount 1 each. |
| PW-TC-215 | PASS | partC-auth > PW-TC-215 | failedCount 0 after change. Mutations M1, M7 fail it. |
| PW-TC-320 (new) | PASS | partC-redact | Spec "Password only briefly registered with the redactor": password masked while the call is in flight (unlock wrong/right, change old+new), plain again after each call. Mutations M9, M13 fail it. |
| PW-TC-321 (new) | PASS | partC-redact | Failed unlock with text "build-step"; later log line "running build-step now" is written unaltered (no [REDACTED]). Mutation M13 fails it. |
| PW-TC-322 (new) | PASS | partC-redact | Two concurrent failing unlocks with the same text: both in-flight views masked, plain after both. Mutation M14 fails it. |
| PW-TC-323 (new) | PASS | partC-redact | Attempt text equal to a stored secret stays masked after the call ("unless also a stored secret"). Mutations M9, M13, M14 fail it. |
| PW-TC-324 (new) | PASS | partC-redact | Unregistered after validation error, wrong password, throttled, wrong old password and an internal error; the internal error text containing the password is returned redacted. Mutations M13, M15 fail it. |

## Mutation checks (scratch copy only, restored after each; evidence/partC/mutations.log)
M1 skip NFC (5 fail), M2 length message echoes password (1), M3 DEK written to auth.json (2), M4 corrupt treated as absent (12), M5 unlock uses constructor params (1), M7 no re-wrap on change (5), M9 redactor never registers (6), M13 no unregister (38; includes all redaction cases), M14 no refcount (2), M15 error message not redacted (1), M10 changePassword exempt from guard (1), M12 erase warning removed (2), M6 reset does not erase secrets (2). Each intended mutant made the matching case fail. M13 breaks many unrelated cases because stale masking corrupts later assertions, so it proves only that the suite detects it, not that each of those fails for its own reason.

## Observations
- Redaction behaviour changed between snapshots: earlier the password stayed registered after the call; now it is registered only during the call (matches the new spec requirement). My first leak-test design assumed permanent registration; it was rewritten to log through the redactor while the call is in flight.
- Leak scans cover the userData-equivalent directory only (auth.json, secrets.json with fake backend, hosts.json, logs); real Electron log/crash output is not covered.
- One defect, D-PW-C1 (below).

## Added cases (real src/main/index.ts with faked electron, as partB-wiring; tests/partC-wiring.test.ts; evidence/partC/run-wiring.log, mutations-wiring.log)
| ID | Result | How verified | Notes |
|---|---|---|---|
| PW-TC-330 | PASS | partC-wiring > PW-TC-330 | A tool whose loader throws is configured, so the removed startup loop would have had something to report. No `core:status` was sent to the fake webContents at start, after setup, or after suspend-lock + unlock; the recorder is shown to work (at least 2 `core:auth:state` events seen); the failing tool shows up as failed in `core:tools:list`. Control: a scratch-only fixture that sends `core:status` on unlock makes the case FAIL (mutations-wiring.log). Limit: while locked the event gate would drop such an event anyway, so the case checks what reaches the renderer, not the absence of the call. |
| PW-TC-331 | FAIL | partC-wiring > PW-TC-331 | See D-PW-C1. With the fix-simulating mutant (`>=` changed to `>` in scratch) the case passes, so it can pass and fail. |

## Defects
- **D-PW-C1, S3.** Idle lock fires when idle time equals the timeout.
  - Repro: `npx vitest run test/qa/partC-wiring.test.ts -t "PW-TC-331"` in a scratch copy (default timeout 10 min; fake idle 600 s; advance the 15 s poll).
  - Expected (spec, Locking: "when the system-wide idle time (main process) exceeds the configured timeout"): at 600 s the app stays UNLOCKED; at 601 s it locks.
  - Actual: at 600 s the state is LOCKED (`expected 'LOCKED' to be 'UNLOCKED'`). Cause in `AuthService.tick`: `getIdleSeconds() >= idleMinutes * 60`.
  - Evidence: evidence/partC/run-wiring.log, run-final.log. Part B cases 061/062 test 601 s and 599 s only, so they do not see this.

## Run 2 (supersedes the PW-TC-331 FAIL and D-PW-C1 above; the rows above are the Run 1 history)
Snapshot: fresh scratch copy of the workspace after the developer changed the idle check to strictly greater (`getIdleSeconds() > idleMinutes * 60`), snapshot id 30813de86be5 (shasum of src/ and package.json).
| ID | Result | How verified | Notes |
|---|---|---|---|
| PW-TC-331 | PASS | partC-wiring > PW-TC-331 and PW-TC-331b (evidence/partC/run2-wiring.log) | Default 10 min: 600 s stays UNLOCKED, 601 s LOCKED. 1 minute timeout (set through `core:auth:setIdleTimeout`): 60 s stays UNLOCKED, 61 s LOCKED. Control: `>` changed back to `>=` in the scratch copy makes both 331 and 331b FAIL (evidence/partC/run2-wiring-control.log); scratch auth.ts restored and verified identical to the repo. |
| PW-TC-330 | PASS | partC-wiring | Unchanged result on the new snapshot. |
Regression on this snapshot: all of partA, partB (locking, running, change-reset, new, wiring, ui) and partC suites together: 13 files, 150 tests, all passed (evidence/partC/run2-all-parts.log).
Gates in the scratch copy (QA tests moved aside; logs evidence/partC/run2-npm-*.log): npm test 353 passed exit 0; lint 0; typecheck 0; build 0; scan 0; smoke 0 (real Electron: set-password screen shown, locked call returns LOCKED, setup 512 ms, wrong unlock 480 ms, unlock 458 ms, shell shown after unlock). gitleaks on docs/qa: no leaks (run2-gitleaks.log).
Totals for my scope, Run 2 (45 IDs): PASS 36, FAIL 0, SKIPPED 7 (not run: 141, 170, 171, 172, 173 blocked by the placeholder cert tool, still "Not implemented yet" in the smoke screen; 152 timing on real hardware and 183 real keychain are manual), NOT ASSERTED (TBD) 2 (122, 161). Defects open: none (D-PW-C1 fixed and verified).
