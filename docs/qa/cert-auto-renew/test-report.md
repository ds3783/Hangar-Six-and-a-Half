# Test report: cert-auto-renew

Date 2026-12-18. Expected results come only from `openspec/changes/cert-auto-renew/specs/cert-renew/spec.md` (design.md only for how to test). Per-part detail and history: results-crA.md to results-crD.md (earlier runs; their per-snapshot statements are superseded by this report), test-cases.md, tests/, evidence/. Final-run evidence: docs/qa/final/evidence/, docs/qa/final-snapshot.txt.

Response formats of Namecheap are unverified (U1-U11). Namecheap response formats unverified (U1-U11); fixtures hand-written, not a real response: every Namecheap XML body used by the tests is written by QA (and the developer's own fixtures) from assumptions and is "unverified, not a real response". The change is therefore reported as "implemented against assumed response shapes" until real captures replace the fixtures and U1 to U11 are filled in by the owner (CR-TC-001, 004, 172, 184, 185).

## Conclusion: PASSED (cert-auto-renew)
Zero FAIL on snapshot `ffb8fc0c2a3d`. Every non-pass case is a legitimately skipped manual case (real services, real UI by eye, real deployed chain) listed below. PASSED means: the code behaves as the spec says against hand-written fakes; it does NOT mean verified against the real Namecheap, Cloudflare or a real host (see the manual list, the first of which must be done before the first production run).

## Snapshot
- Snapshot id `ffb8fc0c2a3d` (sha256 over sorted file hashes of src/ and package.json, first 12 hex). Live tree hash at start, after the copy and at the end: all `ffb8fc0c2a3d`; one copy attempt, tree stable. One fresh scratch copy `/tmp/qa-hangar-final.g494` carries every result below (gates, all tests, mutations on byte copies of it).
- Gates without QA files (evidence/npm-*.log): npm test 0 (34 files, 497 tests), lint 0, typecheck 0, build 0, scan 0, smoke 0 (real Electron smoke printed SMOKE and SMOKE-FLOW).
- Gates with QA files under test/qa: eslint 0, tsc 0, npm run scan 0, repo-hygiene 0 (14 tests), gitleaks `detect --source docs/qa --no-git --redact`: no leaks. (On the first attempt the QA files themselves failed eslint (65 errors, mostly `any` in the password-protection test files), tsc (19 errors, mostly a changed `dispatch(channel, payload)` signature) and the hygiene test (`http://x` base URLs); these were defects in the QA files, not in the product, and were fixed before the final run.)
- QA tests: whole `test/qa` directory 39 files / 531 tests passed, and each group by explicit path passed: crA 77, crB 69, crC 64, crD 164 (cert-auto-renew: 374 tests); partA-partD (password-protection) 157 tests.

## Counts per part (by case id)
| Part | Scope | PASS | FAIL | SKIPPED (manual) | NOT ASSERTED (TBD) | blocked |
|---|---|---|---|---|---|---|
| crA | CR-TC-001..048, 207, 208 and 030b (51 ids) (+ extra 032b) | 49 incl. 030b (+1 extra) | 0 | 2 (002, 004 part b) | 0 | 0 |
| crB | CR-TC-049..109 (+ extra 222 key-backup variant) | 60 (+1 extra) | 0 | 1 (054) | 0 | 0 |
| crC | CR-TC-110..157 (+ extra 113b) | 46 (+1 extra) | 0 | 2 (137, 155) | 0 | 0 |
| crD | CR-TC-158..226 (+ extras 222b, 222c, 192b, 192c) | 63 (+4 extras) | 0 | 6 (173, 184, 185, 186, 187, 188) | 0 | 0 |
Notes: CR-TC-207 and 208 are counted in both crA and crD (same tests). CR-TC-172 (the report must say "implemented against assumed response shapes") is satisfied by this document (documentary, checked with grep after writing); CR-TC-001 needs the text "unverified, not a real response" in the report: present above. CR-TC-004 part a passes, part b (a captured fixture next to an unverified one) cannot run: no captured fixture and no report generator exist.

## Cases changed in this run (assertion from the spec, each with a control that can fail)
Each row names the mutation of the product code (scratch only, `docs/qa/final/final-mutate.mjs`, log `evidence/mutations/final-controls*.log`) that makes the new assertion fail.

| Case | Spec statement | Test now asserts | Control that fails it |
|---|---|---|---|
| CR-TC-030, 030b | Waiting for issuance / Timeout: "the run stays waiting" | after 60:01 the poll step shows `waiting` (not failed), CNAME kept, both actions accepted | F01 (timeout labelled failed) kills 030, 030b, 091 |
| CR-TC-032b (new) | "A status that is neither pending nor issued stops polling and shows the raw status" | unexpected status: poll step `failed`, raw text shown, re-trigger and keep waiting accepted | F02 (failure label dropped) kills 032b, 091, 092/093 |
| CR-TC-091 | step status list (now incl. waiting) | statuses in pending/running/ok/failed/waiting; `waiting` after timeout, `failed` on unexpected status; all five seen | F01, F02 |
| CR-TC-110, 111 | Redaction details: marker exactly `[REDACTED]` | every spelling of "redacted" in logs, run files, UI, IPC equals `[REDACTED]`, marker present | F03 (`[redacted]`), M03 in crC-mutate.mjs |
| CR-TC-113b | any run of 64 or more base64 characters is replaced | no 64-char window of the key text survives anywhere; 200-char scenario gives `prefix [REDACTED] suffix`; 20-char token untouched | F04 |
| CR-TC-116b | a stored secret is also redacted URL-encoded | secret with + / = given plain and URL-encoded: both replaced | F05 |
| CR-TC-222, 222b, 222c | key backup always 0600; certificate backups keep original mode | key 0640 original -> backup 0600; certificate 0640 original -> backup 0640; configured key mode 0640 -> key 0640, key backup 0600, certificate and its backup 0644 | F06 (key chmod removed), F07 (cert backup forced 0600) |
| CR-TC-160 | same HostName, changed Target on a reused record: conflict | failure names both targets, no create/delete/update at Cloudflare, reused record unchanged | F08 (conflict check removed) |
| CR-TC-101, 193 | less than 24 h left, not expired: "expires today" | text "expires today"; at 0 ms and after "expired" | F10 |
| CR-TC-192, 192b, 192c | window anchored at the first poll and persisted | resume 10 minutes after the wait step: last poll at first poll + 3600 s (192); killed after polling began and resumed 10 minutes later: still first poll + 3600 s (192b); resumed after the window ended: new window, schedule not a burst (192c) | F09 (anchor not persisted) kills 192b; M5 (no attempt at 60:00) kills 192 |

## Mutation sanity (scratch only, source restored, hash re-verified)
- crA: 25 mutants, 24 killed, 1 survived: M24 (empty status treated as pending). Equivalent: the Namecheap parser rejects an empty Status earlier, so the mutated line is unreachable.
- crB: 30 mutants, 30 killed (M02, the key-backup chmod, survived in the earlier run; now killed by CR-TC-222).
- crC: 29 mutants; M01-M03 patterns in crC-mutate.mjs were stale after the source changed and were updated and rerun (all killed: evidence/mutations/crC-M01-M03.log); M04-M29 killed; M30 survived. M30 (self-signed last certificate not accepted) is equivalent: that certificate also passes the signature path (same finding as before).
- crD: M1-M8 and M10 killed; M9 pattern was stale and is covered by F12 (killed); M11-M13 of the earlier run correspond to F13, F08, F11 (all killed).
- Final-run controls F01-F13: all 13 killed (evidence/mutations/final-controls.log, final-controls-F12-F13.log).
- Survivors: crA M24 and crC M30, both equivalent. No non-equivalent survivor.

## Defects
Open: none. FAIL count: 0, so no D-CR-FINAL<n> was raised.
Closed on this snapshot (earlier-run defects, each now passing with a control): D-CR-crA1 (S3, CR-TC-030b, poll step labelled failed on timeout), D-CR-crC1 (S3, CR-TC-110/111, marker `[redacted]`), D-CR-crC2 (S3, CR-TC-113b, header-less key text not removed), CR-TC-116b (URL-encoded secret not redacted, was NOT ASSERTED), CR-TC-222 (was NOT ASSERTED, spec rule now clear), D-CR-crD2 (CR-TC-192 window anchor), D-CR-crD3 (reset notice). D-CR-crD1 stays withdrawn (case revised).
QA-side corrections (not product defects): CR-TC-091 asserted the old four statuses and failed on this snapshot until it was aligned to the spec ruling (waiting); lint/type/hygiene problems in the QA files fixed.

## Manual / skipped cases, with what a human must do
Nothing below was run; none of it can be run without the owner.
- CR-TC-002 and CR-TC-184: capture real Namecheap sandbox responses (getInfo with and without the certificate flag, reissue with DNS validation, editDCVMethod) with the owner's sandbox credentials and an allowlisted IPv4; replace identifiers with fictional values, commit as fixtures; run the parser tests with the credentials flag.
- CR-TC-004 part b: needs a captured fixture and a report generator that marks unverified fixtures; the report generator does not exist.
- CR-TC-185: owner fills in U1 to U11 from the real captures and reviews before production; only then drop the "implemented against assumed response shapes" label.
- CR-TC-186: one real renewal against the real Namecheap production API (owner credentials, allowlisted IPv4, real zone): reissue, DNS record, issuance, download, verification.
- CR-TC-187: with a real Cloudflare token and zone id create and delete a CNAME for the validation name; check DNS-only, TTL 60, deletion by id.
- CR-TC-188: deploy to real SSH hosts; check file modes (cert 0644, key 0600, key backup 0600, cert backup original mode) and the services.
- CR-TC-155: deploy to a target reachable only through a real jump host; check the TLS check says "not checked" and the status command still decides.
- CR-TC-173: run the chain precheck (U11) on the real currently deployed chain; it must report whether the chain ends in the built-in root list.
- CR-TC-054 and CR-TC-137: look once at the page: the configured commands are shown in full (no truncation) before the first run against a host.
- Not a numbered case but untested by design: real system notifications for the expiry reminder (a fake notifier is used), real OS keychain, and the real in-app flow under a real lock-screen (see the password-protection report).

## Limits of this verification
Real Namecheap, Cloudflare, SSH, notifications and clocks are not used; SSH is an in-memory host that models `cp -p` and `mv` as keeping the mode (real uploads also chmod after creation, not modelled); leak scans cover files in the scratch data directory, IPC responses, events and console, not real Electron logs; the SSH-layer redaction depends on SshService cleaning its own errors (observation O2 in results-crC.md).
