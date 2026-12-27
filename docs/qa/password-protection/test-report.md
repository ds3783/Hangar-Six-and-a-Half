# Test report: password-protection

Date 2026-12-18. Expected results come from `openspec/changes/password-protection/specs/app-lock/spec.md` (design.md only for how to test). Detail and evidence: results-partA.md, results-partB.md, results-partC.md, evidence/partA|partB|partC, tests/part*.

## Conclusion (Run 1, superseded by Run 2 at the end of this file): NOT PASSED
Reasons: (1) one FAIL remains (PW-TC-331, defect D-PW-C1); (2) five cases are blocked and unrun because the cert tool is still a placeholder (PW-TC-141, 170, 171, 172, 173); (3) manual cases not run: PW-TC-070, 071, 152 (timing), 183.

## Counts (each part ran on its own scratch snapshot of the then-current workspace; earlier snapshots discarded)
| Part | Scope | PASS | FAIL | SKIPPED | NOT ASSERTED (TBD) |
|---|---|---|---|---|---|
| A (results-partA.md) | setup, secrets binding, channels, throttle (PW-TC-001..053, 200..202) | 45 test variants | 0 | 0 | 0 |
| B (results-partB.md) | locking, running operations, change password, reset (PW-TC-060..., incl. new 301..306) | 52 (46 listed + 6 new) | 0 | 2 manual (070, 071) | 0 whole cases; sub-part of 068 (1.5, "abc") |
| C (results-partC.md) | leaks, corrupt file, scrypt params, erase warning, Unicode/NFC, redaction (new 320..324), startup event, idle boundary (new 330, 331) | 35 | 1 (331) | 7 (5 blocked, 2 manual) | 2 (122, 161) |

Part A counts are test variants as reported in results-partA.md; B and C are counted per case ID.

## Defects
| ID | Severity | Case | Summary |
|---|---|---|---|
| D-PW-C1 | S3 | PW-TC-331 | The idle lock triggers when idle time equals the timeout (`>=`); spec says "exceeds". At 600 s with a 10 min timeout the app locks; expected to lock only at 601 s. Repro and evidence in results-partC.md. |

Part A and part B report no defects.

## Skipped / blocked / not asserted, with reasons
- Blocked, unrun: PW-TC-141 (new key and notice on cert run after reset), PW-TC-170 (only abandon on resume), 171 and 172 (push refused until next reissue), 173 (allowed after reissue). Reason: `src/tools/cert/index.ts` registers nothing, so there is no cert run, resume or deploy to test. They must be run once cert-auto-renew is merged.
- Manual: PW-TC-070 (real OS lock-screen/suspend), PW-TC-071 (real powerMonitor idle time), PW-TC-152 (production scrypt unlock time on real hardware; the written parameters were checked and match design.md), PW-TC-183 (real OS keychain).
- NOT ASSERTED (TBD): PW-TC-122 (no IPC tracing exists; Q8), PW-TC-161 (absence of the erase warning when no secrets exist; Q9), PW-TC-068 sub-part (non-integer and string idle timeouts; observed both rejected).

## Gates (run once in a scratch copy of the current workspace, without QA tests)
- Part C snapshot 2f086ed19fe0: `npm test` 26 files, 336 tests, exit 0; lint exit 0; typecheck exit 0 (evidence/partC/npm-*.log).
- Part A snapshot: test 0, lint 0, typecheck 0, build 0, scan 0 (evidence/partA/npm-exitcodes.log).
- gitleaks on docs/qa (`--no-git --redact`): no leaks (evidence/partA/gitleaks.log, evidence/partC/gitleaks.log; rerun at the end of part C).
- Mutation sanity: A 24 mutants, B all killed except two documented in results-partB.md, C 15 mutants plus 2 for the added cases; each intended mutant made the matching case fail (one exception: PW-TC-302 is not killed by the status-queue mutant, so its fail-ability is not demonstrated).

## Observations
- Throttle counters live in auth.json, so editing the file resets them (design.md states this limit).
- Leak scans cover files in the scratch data directory, IPC responses and console only; real Electron logs and crash output are not covered.
- The part B idle cases test 599/601 s only; the equality boundary is covered by PW-TC-331 alone.

## Run 2 (after the fix of D-PW-C1)
Snapshot: fresh scratch copy of the current workspace, snapshot id 30813de86be5 (shasum of src/ and package.json), made after the developer changed the idle check to strictly greater. Parts A and B results above were produced on their own earlier snapshots; here they were re-run as regression on the new one.
- PW-TC-331: PASS (600 s no lock, 601 s lock; 1 minute timeout: 60 s no lock, 61 s lock). Control: reintroducing `>=` in the scratch copy makes it fail (evidence/partC/run2-wiring-control.log). D-PW-C1 is closed.
- Regression: partA, partB (locking, running, change-reset, new, wiring, ui) and partC together, 13 files, 150 tests, all passed (evidence/partC/run2-all-parts.log). The partB locking and wiring cases (061, 062, 065, 069, 073) pass with the fixed check.
- Gates: npm test 353 passed, lint, typecheck, build, scan, smoke all exit 0 (smoke ran the real Electron app: set-password screen, LOCKED answer while locked, unlock 458 ms with production scrypt parameters, shell after unlock); gitleaks on docs/qa: no leaks.
- Counts now: A 45 PASS; B 52 PASS, 2 SKIPPED (manual); C 36 PASS, 0 FAIL, 7 SKIPPED, 2 NOT ASSERTED (TBD). No FAIL anywhere, no open defects.

### Conclusion of Run 2: PASSED, with the following cases explicitly NOT PASSED / NOT RUN
No FAIL remains. The only non-pass cases are:
- Blocked, not run (cert tool is still the placeholder, smoke shows "Not implemented yet"): PW-TC-141, 170, 171, 172, 173. These must be run once cert-auto-renew is merged.
- Manual, not run: PW-TC-070 (real OS lock-screen/suspend), 071 (real idle time), 152 (production unlock time on real hardware; the stored parameters were checked and match design.md; the smoke run showed about 0.46 s for a production unlock on this machine, informational), 183 (real OS keychain).
- NOT ASSERTED (TBD): PW-TC-122 (Q8), 161 (Q9), and the 1.5 and "abc" sub-part of 068.
The earlier "NOT PASSED" conclusion above (Run 1) is superseded by this one.

## Final run
Date 2026-12-18. Expected results come only from `openspec/changes/password-protection/specs/app-lock/spec.md` (design.md only for how to test). Final-run evidence: docs/qa/final/evidence/ and docs/qa/final-snapshot.txt. History above is kept; this section supersedes the earlier conclusions.

Snapshot id `ffb8fc0c2a3d` (sha256 over sorted file hashes of src/ and package.json, first 12 hex). Live tree hash at start, after the copy and at the end all `ffb8fc0c2a3d`; one copy attempt, tree stable. One scratch copy `/tmp/qa-hangar-final.g494` carries every result below.

Response formats of Namecheap are unverified (U1-U11): Namecheap response formats unverified (U1-U11); fixtures hand-written, not a real response. This matters here only for part D (the cert tool after a reset), which runs against hand-written Namecheap and Cloudflare fakes.

### Gates and test runs
- Without QA files: npm test 0 (34 files, 497 tests), lint 0, typecheck 0, build 0, scan 0, smoke 0 (real Electron: set-password screen, LOCKED answer while locked, setup, wrong unlock rejected, unlock about 0.45 s with production scrypt parameters, shell after unlock).
- With QA files under test/qa: eslint 0, tsc 0, npm run scan 0, repo-hygiene 0, gitleaks `detect --source docs/qa --no-git --redact`: no leaks. (First attempt: the password-protection QA files had about 60 eslint errors, mostly `any`, and 14 type errors from the changed `dispatch(channel, payload)` signature and loose `IpcResult` access; fixed in the QA files, no product change.)
- QA tests: whole test/qa 531 tests passed; by explicit path partA 45, partB 55, partC 50, partD 7, all passed (157 for this change).

### Counts per part (by case id)
| Part | Scope | PASS | FAIL | SKIPPED (manual) | NOT ASSERTED (TBD) | blocked |
|---|---|---|---|---|---|---|
| A | PW-TC-001..005, 010..023, 030..034, 040..053, 200..202 | 45 test variants | 0 | 0 | 0 | 0 |
| B | PW-TC-060.. (48 listed ids, plus new 301..306) | 52 (46 listed + 6 new) | 0 | 2 (070, 071) | 0 whole cases; sub-part of 068 (1.5 and "abc") | 0 |
| C | PW-TC-120..122, 130..135, 140, 150..152, 160..162, 180..183, 190..198, 212..215, new 320..324, 330, 331 | 36 | 0 | 2 (152, 183) | 2 (122, 161) | 0 |
| D | PW-TC-141, 170, 171, 172, 173 (were blocked while the cert tool was a placeholder; the cert tool now exists) | 5 | 0 | 0 | 0 | 0 |

### Cases changed in this run
- PW-TC-141 (spec: "Cert private keys after reset: a new key is generated and a notice says old keys are unreadable"; and cert spec "A run started after a password reset SHALL show a notice ... (in the start response and as a status message)"): the test now asserts that the start response itself contains the notice and the run's status messages (notices) contain it, that the second CSR carries a different public key, and, as a control, that the first run before any reset has no such notice. Control that fails it: removing the notice from the product (F11) makes it fail.
- PW-TC-170 control: making the unreadable stored run key go undetected (F13) fails PW-TC-170 in partD-cert and partD-ui.
- PW-TC-331 (idle exactly equal to the timeout does not lock) stays PASS; mutation C11 (`>=`) and partB M10 (late lock) are killed.

### Mutation sanity (scratch only, source restored, hash re-verified)
- partA: 23 mutants, all killed.
- partB: 27 mutants (26 applied plus M10 rerun); all killed except M20 (status read no longer queued), which survives because the developer added a second, redundant defence (state recheck after the file read); M20b (both removed) is killed by PW-TC-301. M10 (idle lock too late) had a stale pattern after the idle check became strictly greater; rerun with the current source: killed (evidence/mutations/partB-M10.log).
- partC (script reconstructed as tests/partC-mutate.mjs, the earlier steps were manual): C01-C12 all killed (NFC, setup erase, corrupt file, change re-wrap, redactor register/unregister/refcount/error redaction, guard, reset erase, idle `>=`, erase warning).
- partD: F11 and F13 killed (see above).
- Survivors: partB M20 only (redundant defence, equivalent in observable behaviour). Not demonstrated to fail: PW-TC-302 (setup path) is not killed by M20b (carried over from the earlier run); setup-erase (partC C02) is killed only incidentally in partC (by PW-TC-324) and directly in partA (M10).

### Defects
Open: none. FAIL count 0, so no D-PW-FINAL<n> was raised. Closed: D-PW-C1 (S3, idle lock at equality) and D-PW-D1 (reset notice missing, = D-CR-crD3), both verified fixed with controls on this snapshot.

### Manual / skipped / not asserted, with what a human must do
- PW-TC-070: lock the real OS screen, unlock, then suspend and resume; the app must be locked after each. Needs real `powerMonitor` events (fake events are covered by PW-TC-069).
- PW-TC-071: leave a real machine idle for more than 1 minute with the timeout set to 1 minute, with the app focused and also not focused; the app must lock from the system idle time.
- PW-TC-152: on the owner's hardware read the scrypt parameters written to `auth.json` (they matched design.md in the earlier checks) and measure the production unlock time (about 0.45 s observed in the smoke run on this machine; informational only).
- PW-TC-183: real OS keychain available: store a secret, inspect `secrets.json` for plaintext, restart, unlock, read it. Needs the real keychain.
- NOT ASSERTED because the spec is silent (spec-TBD): PW-TC-122 (IPC trace output; no tracing exists, Q8), PW-TC-161 (the spec does not say the erase warning must be absent when no secrets exist, Q9), PW-TC-068 sub-part (1.5 and "abc" as idle timeout; both are rejected today).
- Related to this change but owned by the cert report: real system notifications, real jump host, real Namecheap/Cloudflare/SSH (CR-TC-002, 054, 137, 155, 173, 184-188; see cert-auto-renew/test-report.md).
- PW-TC-172: passes as written (refusal to push the current version to a new host after a reset); note that no action in the tool pushes the current version to a new host after a run is DONE (out of scope in v1 per product), so the refusal is exercised through the paths that exist.

### Conclusion of the Final run: PASSED (password-protection)
Zero FAIL on snapshot `ffb8fc0c2a3d`; every non-pass case is a legitimately skipped manual case (PW-TC-070, 071, 152, 183) or a spec-TBD case (PW-TC-122, 161, 068 sub-part). The five cases that were blocked earlier (141, 170, 171, 172, 173) now run and pass.
