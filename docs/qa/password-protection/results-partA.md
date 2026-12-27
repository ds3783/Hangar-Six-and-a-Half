# Results partA (PW-TC-001..005, 010..023, 030..034, 040..053, 200..202) - change password-protection

Run 2026-12-18. Snapshot run: scratch copy `/tmp/qa-hangar-pwA.kAhN`, rsync of the workspace taken after the coordinator update (auth.ts sha prefix a31f54d18899, auth-channels.ts 38da710ccc5b, secrets.ts e9773a314c77; identical to the live files when checked at the end). An earlier snapshot (before the throttle cap / withPasswords changes) was discarded; none of its results are reported. Spec re-read after the update (throttle cap 300 s, "Clock moved back").
Tests: docs/qa/password-protection/tests/partA-{harness.ts,secrets-setup.test.ts,channels-throttle.test.ts,ui.test.tsx}, copied to test/qa/ in the scratch copy. Run: `npx vitest run test/qa/partA-secrets-setup.test.ts test/qa/partA-channels-throttle.test.ts test/qa/partA-ui.test.tsx --reporter=verbose` -> 45/45 passed (evidence/partA/partA-tests.log). Method: real AuthService, SecretsService (passthrough backend so auth-layer output is visible on disk), Dispatcher with spy handlers, registerCoreChannels, registerAuthChannels, lock guard; scrypt N=16; fake clock; beforeKdf hook counts key derivations; PW-TC-010 UI renders the real Root against the real dispatcher.
npm gates (once, on this snapshot; evidence/partA/npm-*.log, npm-exitcodes.log): test exit 0 (26 files, 336 tests), lint 0, typecheck 0, build 0, scan 0. gitleaks on docs/qa: no leaks (evidence/partA/gitleaks.log).
Mutation sanity: evidence/partA/mutations.log (24 mutations applied only in scratch, source restored and verified; column "Killed by" lists failing cases).
Totals: PASS 45 cases (44 case ids x variants; 023/022 run in two forgery variants), FAIL 0, SKIPPED 0, NOT ASSERTED 0.

| ID | Result | Evidence (test in partA-*.test.ts) | Killed by mutation |
|---|---|---|---|
| PW-TC-001 | PASS | secrets-setup > PW-TC-001 (scan of all files incl. base64-decoded JSON strings; scanner self-checked with planted needles) | M14, M16 |
| PW-TC-002 | PASS | PW-TC-002 (control: right password then reads S) | M14, M15 |
| PW-TC-003 | PASS | PW-TC-003 (same Buffer object zero after lock, non-zero before; no hash-like keys; sha digests absent) | M11, M16 |
| PW-TC-004 | PASS | PW-TC-004 (ciphertext, tag, nonce each flipped; unmodified control unlocks) | M15 |
| PW-TC-005 | PASS | PW-TC-005 (control: identity cipher makes S visible) | M14 |
| PW-TC-010 | PASS | secrets-setup > PW-TC-010 (status NO_PASSWORD, tools LOCKED) and ui.test.tsx (Set a password heading, no tool nav; tool appears after setup) | M12, M17 |
| PW-TC-011 | PASS | PW-TC-011 | M23 |
| PW-TC-012 | PASS | PW-TC-012 (VALIDATION, auth.json absent) | M06, M22 |
| PW-TC-013 | PASS | PW-TC-013 | M20 |
| PW-TC-014 | PASS | PW-TC-014 | M21 |
| PW-TC-015 | PASS | PW-TC-015 | M07 |
| PW-TC-016 | PASS | PW-TC-016 (10 CJK accepted; 9 CJK rejected so byte counting is caught) | M06, M08, M20 |
| PW-TC-017 | PASS | PW-TC-017 | M22 |
| PW-TC-018 | PASS | PW-TC-018 (entry present before, names() empty and get NOT_FOUND after) | M10 |
| PW-TC-019 | PASS | PW-TC-019 (hosts.json and a cert-metadata file byte-identical; real cert metadata format is not covered by this fixture) | M10 |
| PW-TC-020 | PASS | PW-TC-020 (BAD_STATE, auth.json and secrets.json byte-identical) | M09, M14 |
| PW-TC-021 | PASS | PW-TC-021 | M09 |
| PW-TC-022 | PASS | PW-TC-022 variants a and b. In b (whole kdf+wrappedDek of B) unlock with B succeeds (forgery well-formed) yet S is not retrievable | M19 |
| PW-TC-023 | PASS | PW-TC-023 variants a and b | M15 |
| PW-TC-030 | PASS | channels-throttle > PW-TC-030 (runtime list, >12 channels outside the four, includes lock/changePassword/setIdleTimeout/core:*/tool:*; spies zero calls) | M12, M13, M17 |
| PW-TC-031 | PASS | PW-TC-031 (control: unlocked reaches handler) | M12, M13 |
| PW-TC-032 | PASS | PW-TC-032 (registered access==='always' set and ALWAYS_CHANNELS both equal the four) | M13 |
| PW-TC-033 | PASS | PW-TC-033 (setup BAD_STATE not LOCKED; status/unlock/reset spies called once) | M09 |
| PW-TC-034 | PASS | PW-TC-034 (extra tool channel covered with no list edit) | M12 |
| PW-TC-040..042 | PASS | PW-TC-040, 041, 042 (no retryAfter; 4th attempt runs derivation) | M04 |
| PW-TC-043 | PASS | PW-TC-043 (0.9 s rejected, 1 s processed) | M01, M03 |
| PW-TC-044 | PASS | PW-TC-044 (2 s) | M03 |
| PW-TC-045 | PASS | PW-TC-045 (256 s) | M03 |
| PW-TC-046 | PASS | PW-TC-046 (300 s) | M02, M03 |
| PW-TC-047 | PASS | PW-TC-047 (n=14 and n=20 stay 300 s) | M02 |
| PW-TC-048 | PASS | PW-TC-048 | M01, M03 |
| PW-TC-049 | PASS | PW-TC-049 (counter and nextAllowedAt unchanged) | M03 |
| PW-TC-050 | PASS | PW-TC-050 | M01, M03 |
| PW-TC-051 | PASS | PW-TC-051 | M01, M04 |
| PW-TC-052 | PASS | PW-TC-052 | M05 |
| PW-TC-053 | PASS | PW-TC-053 | M01, M18 |
| PW-TC-200 | PASS | PW-TC-200 | M18 |
| PW-TC-201 | PASS | PW-TC-201 | M05, M18 |
| PW-TC-202 | PASS | PW-TC-202 | M01, M18 |
| (new, no case id) PW-A-EXTRA-CAP | PASS | stored next-allowed a day ahead: status and unlock report at most 300 s; unlock works at +300 s. Spec scenario "Clock moved back" of requirement "Hold expiry in any state"; belongs to Unlock throttling behaviour but has no case in test-cases.md | M24 |

Observations
- Failing unlock rejects via THROTTLED with retryAfterSeconds; the lockout end time is stored in auth.json (throttle.nextAllowedAt), so editing the file resets the counter (design.md states this limit).
- PW-TC-019 cert metadata is a stand-in file; the real cert tool store was not used.
- The 'not retrievable' behaviour for forged file variant b depends on AES-GCM authentication of the secrets (error is thrown, no wrong plaintext).
