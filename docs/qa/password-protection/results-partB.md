# Results partB (Locking, Running operations while locked, Change password, Reset) - change password-protection

Run 2026-12-18. Snapshot: scratch copy /tmp/qa-hangar-pwB.RDFy rsynced from the live workspace after the developer's 319-test update and the spec additions (src/main/core/auth.ts sha1 a31f54d18899..., identical in scratch and repo at the end of the run). Earlier-snapshot results were discarded.
Expected results come from test-cases.md and openspec/changes/password-protection/specs/app-lock/spec.md only.
Tests (copied to <scratch>/test/qa/): docs/qa/password-protection/tests/partB-{harness.ts,locking.test.ts,running.test.ts,change-reset.test.ts,new.test.ts,wiring.test.ts,ui.test.tsx}. Run command:
`npx vitest run test/qa/partB-locking.test.ts test/qa/partB-running.test.ts test/qa/partB-change-reset.test.ts test/qa/partB-new.test.ts test/qa/partB-wiring.test.ts test/qa/partB-ui.test.tsx --reporter=verbose` -> 6 files, 55 tests, all passed (evidence/partB/partB-run.log).
Method: real AuthService + SecretsService + HostsService + Dispatcher with the real lock guard and auth channels (low-cost scrypt N=16, fake clock, fake idle seconds, test hooks beforeKdf/beforeRead); hold tests use AsyncResource-bound contexts for "holder" vs "outsider"; key zeroing is proven by keeping a reference to the data key buffer and checking it is all zero. PW-TC-069/073 run the REAL src/main/index.ts with a faked 'electron' module (fake powerMonitor emitter, fake idle time, hung renderer, fake 15 s interval, production scrypt). PW-TC-072 renders the real Root/App/LockScreen against the real dispatcher.
Mutation sanity: evidence/partB/partB-mutations.log (scratch only, restored after each). All mutants killed except two documented below.

Totals: 48 listed cases: PASS 46 (PW-TC-068 PASS for the asserted part, with a NOT ASSERTED (TBD) sub-part for 1.5 and "abc"), SKIPPED (manual) 2 (070, 071), FAIL 0, NOT ASSERTED 0 whole cases. Plus 6 new QA cases PW-TC-301..306: PASS 6. Total vitest tests 55 (includes 2 observation tests).

| ID | Result | Evidence (test in partB-*.test.ts) | Notes |
|---|---|---|---|
| PW-TC-060 | PASS | locking > PW-TC-060 | Via channel core:auth:lock; key buffer zero-filled; probe channel and secret read return LOCKED; state event LOCKED emitted. Mutants M4, M14 kill it. |
| PW-TC-061 | PASS | locking > PW-TC-061 | idle 601 s + poll. M10 kills. |
| PW-TC-062 | PASS | locking > PW-TC-062 | 599 s stays unlocked. |
| PW-TC-063 | PASS | locking > PW-TC-063 | status.idleTimeoutMinutes 10 before and after setup; auth.json settings 10. |
| PW-TC-064 | PASS | locking > PW-TC-064 | |
| PW-TC-065 | PASS | locking > PW-TC-065 | stored 60; 59 min no lock, 60 min + 1 s locks. |
| PW-TC-066 | PASS | locking > PW-TC-066 | M9 kills. |
| PW-TC-067 | PASS | locking > PW-TC-067 | M9b kills. |
| PW-TC-068 | PASS (-1 asserted) / NOT ASSERTED (TBD) for 1.5 and "abc" | locking > PW-TC-068 | -1 rejected, 10 kept. For 1.5 and "abc" only "no crash, stored value is 10 or the submitted value" asserted; observed: both rejected (log OBS lines). |
| PW-TC-069 | PASS | wiring > PW-TC-069 (real index.ts, fake powerMonitor) | lock-screen and suspend each lock; gated channel returns LOCKED; core:auth:state LOCKED sent. M15, M15b kill it. |
| PW-TC-070 | SKIPPED (manual) | - | Real OS lock-screen/suspend. |
| PW-TC-071 | SKIPPED (manual) | - | Real powerMonitor idle time. |
| PW-TC-072 | PASS | ui > PW-TC-072 | After typing in Settings > Security, lock via "Lock now": no .shell, no sidebar/tab/tool buttons, typed text gone; after unlock: no Settings, Security field empty. M17 (shell kept hidden) kills it. |
| PW-TC-073 | PASS | wiring > PW-TC-073 (real index.ts, hung renderer) + locking > PW-TC-073 | 15 s interval locks at idle 601 s, not at 599 s. M16 kills. |
| PW-TC-080 | PASS | running > 080 | |
| PW-TC-081 | PASS | running > 081 | key buffer zero after release. M5 kills. |
| PW-TC-082 | PASS | running > 082 | |
| PW-TC-083 | PASS | running > 083 | |
| PW-TC-084 | PASS | running > 084 | Exactly T0+2h wiped. M1 (">") kills it. |
| PW-TC-085 | PASS | running > 085 | |
| PW-TC-086 | PASS | running > 086 | |
| PW-TC-087 | PASS | running > 087 | Gate LOCKED, spy 0, hold() throws LOCKED, holds unchanged. |
| PW-TC-088 | PASS | running > 088 | M4 kills. |
| PW-TC-089 | PASS | running > 089 | |
| PW-TC-090 | PASS | running > 090 | Gate and direct outsider call both LOCKED. M3 kills. |
| PW-TC-204 | PASS | running > 204 | M23 kills. |
| PW-TC-205 | PASS | running > 205 | |
| PW-TC-206 | PASS | running > 206 | M3 kills. |
| PW-TC-207 | PASS | running > 207 | M2 (latest start) kills. |
| PW-TC-208 | PASS | running > 208 | |
| PW-TC-100 | PASS | change-reset > 100 | M11 kills. |
| PW-TC-101 | PASS | change-reset > 101 | secrets.json byte-identical; salt and wrapped key change. M11 kills. |
| PW-TC-102 | PASS | change-reset > 102 | M12 kills. |
| PW-TC-103 | PASS | change-reset > 103 | M13/M14 kill. |
| PW-TC-104 | PASS | change-reset > 104 | |
| PW-TC-105 | PASS | change-reset > 105 | |
| PW-TC-106 | PASS | change-reset > 106 | THROTTLED, KDF counter unchanged, auth.json byte-identical, counter stays 4. |
| PW-TC-110 | PASS | change-reset > 110 | Cert metadata is a stand-in file (cert tool is a placeholder); hosts.json via real HostsService. M18, M19 kill. |
| PW-TC-111 | PASS | change-reset > 111 | 7 phrases. M6, M6b kill. |
| PW-TC-112 | PASS | change-reset > 112 | |
| PW-TC-113 | PASS | change-reset > 113 | |
| PW-TC-114 | PASS | change-reset > 114 | M8 kills. |
| PW-TC-115 | PASS | change-reset > 115 | M6b kills. |
| PW-TC-116 | PASS | change-reset > 116 | M6 kills. |
| PW-TC-117 | PASS | change-reset > 117 | |
| PW-TC-209 | PASS | change-reset > 209 | M7 (counter kept) kills. |
| PW-TC-210 | PASS | change-reset > 210 | M7 kills. |
| PW-TC-211 | PASS | change-reset > 211 | M7 kills. |

New cases (written by QA, not in test-cases.md; from spec requirements "Status does not undo an unlock" and "Hold expiry in any state"):
| ID | Result | Evidence | Description |
|---|---|---|---|
| PW-TC-301 | PASS | new > PW-TC-301 | Status read blocked in the file read; unlock requested meanwhile; after release state is UNLOCKED, later status UNLOCKED, last state event UNLOCKED. Mutant M20b (status not queued AND post-read recheck removed) kills it. |
| PW-TC-302 | PASS | new > PW-TC-302 | Same with setup from no-password: state stays UNLOCKED, never reverts to NO_PASSWORD or LOCKED. NOT killed by M20b (setup path), so its fail-ability is not demonstrated. |
| PW-TC-303 | PASS | new > PW-TC-303 | Hold never released while UNLOCKED: still there at 2h-1s, removed by tick at 2h; key stays, secret readable; later lock wipes at once. M21 kills. |
| PW-TC-304 | PASS | new > PW-TC-304 | Locked with hold: tick alone at 2h wipes, no read needed. M23 kills. |
| PW-TC-305 | PASS | new > PW-TC-305 | UNLOCKED: old expired hold removed, younger kept; lock keeps key. M21 kills. |
| PW-TC-306 | PASS | new > PW-TC-306 | next-allowed a day ahead: status retryAfterSeconds 300, unlock THROTTLED <=300 with no KDF, still THROTTLED at +299 s, processed at +300 s. M22 kills. |

Mutation survivors: M17 first survived (assertions used role queries that ignore hidden elements) and was fixed by adding a `.shell` check and a settle delay, now killed. M20 (only removing the queue from status) survives: the developer added a second defence (state recheck after the file read in detect), so the two together are redundant; M20b (both removed) is killed by PW-TC-301.

Defects: none (no FAIL).

Observations:
1. Idle exactly equal to the timeout (600 s) locks (code uses >=); spec text says "exceeds". Not covered by a case boundary; behavior logged (OBS in partB-run.log). Minor wording difference, S3 at most, not filed.
2. Hold detection uses AsyncLocalStorage (approximate); the IPC gate is the main barrier (as the developer said). Tests prove both for the holder/outsider scenarios built from separate async contexts.
3. Cert metadata kept-check uses a stand-in file because the cert tool is currently a placeholder.
4. Not covered in my scope: "no core:status event at startup" and "password only briefly registered with the redactor" (other sections/agents).
5. Source drifted during my run (developer edits); first scratch results discarded, final run is on the snapshot above.
6. gitleaks detect --source docs/qa --no-git --redact: no leaks found.
