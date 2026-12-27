# Results crD (CR-TC-158 to 226; sections 24 to 33 of test-cases.md) - change cert-auto-renew

Run date 2026-12-18 (Rev3). Snapshot: fresh scratch copy /tmp/qa-hangar-crD.* of the workspace at snapshot id 6f90facb7bc8 (shasum of src/ and package.json), after the developer fixes for the polling window anchor and the reset notice. Earlier snapshots (including fe66379dc34e, on which CR-TC-180 and 192 failed) were discarded and are not final. Spec re-read, incl. Requirement "Re-trigger with reused record" (rewritten per product ruling), Scenario "Reused record, same name, changed target", Scenario "Zero days" (now "expires today"), Requirement "Polling window anchor and reset notice".
Spec read: `specs/cert-renew/spec.md` (357 lines, incl. "Clarifications 2", "Serialized run entry points", "Pending certificate id", "Record present before polling", "Configuration during a run", "TLS check retries and chain ordering") and `password-protection/specs/app-lock/spec.md` (202 lines).
Tests: docs/qa/cert-auto-renew/tests/crD-*.ts(x) (copied to scratch test/qa by tests/crD-sync.sh). Run: `npx vitest run test/qa/crD-parsers.test.ts test/qa/crD-flow.test.ts test/qa/crD-deploy.test.ts test/qa/crD-chain.test.ts test/qa/crD-reminder.test.ts test/qa/crD-tool.test.ts test/qa/crD-locked.test.ts --reporter=verbose` -> 160 passed, 0 failed (evidence/crD/run-final.log). The password-protection cases run in docs/qa/password-protection/tests/partD-* (see results-partD.md there); CR-TC-180 to 182 are the same scenarios as PW-TC-141, 170, 171 and use those tests.
Method: real Workflow, real NamecheapClient and CloudflareClient talking to local HTTP fakes (127.0.0.1) that record every request; fake clock (the injected sleep advances it); real adapter against an in-memory SSH host; real CertStore; throw-away PKI (keys generated at run time, test root injected; for tool-level cases `node:tls` is mocked only to add the test root to the built-in list). Namecheap XML is hand-written by QA from the assumed shapes and is **unverified, not a real response** (U1-U11 are open); the change stays "implemented against assumed response shapes". The in-memory SSH host models `cp -p` and `mv` as keeping the mode and upload as creating the file with the given mode; the real ssh service additionally chmods after upload (src/main/core/ssh.ts), which is not modelled.
Not run (as instructed): npm test/lint/typecheck/build. `npm run scan` in the scratch copy with my tests under test/qa: exit 0, no leaks (evidence/crD/npm-scan.log). `gitleaks detect --source docs/qa --no-git --redact`: no leaks (evidence/crD/gitleaks.log). Secret-looking test values are assembled at run time.

Totals for CR-TC-158..226 (69 IDs): PASS 61, FAIL 0, SKIPPED (manual) 6 (173, 184, 185, 186, 187, 188), NOT ASSERTED 2 (172, 222). With results-partD.md (PW-TC-141, 170, 171, 172, 173: all PASS) every test ID of both files is PASS except the 6 skipped and 2 not asserted.

| ID | Result | Evidence (test name, file crD-*.test.ts) | Notes |
|---|---|---|---|
| CR-TC-158 | PASS | flow > CR-TC-158 (two tests), ui (partD-ui) > CR-TC-158 / 159 | After resume only one request (getInfo of the old id); no reissue, no editDCVMethod, no Cloudflare call; idle time sends nothing; sendReissue then sends exactly one more. Page shows "Send reissue" and "Abandon run" (also "Check again"). Abandon makes no Namecheap call. |
| CR-TC-159 | PASS | flow > CR-TC-159 (Namecheap error answer, HTTP 500, HTML page) | same ambiguous state, reissue count unchanged. |
| CR-TC-160 | PASS (case revised per product ruling) | flow > CR-TC-160 [Rev3], CR-TC-160 variant | Same HostName, different Target: the step fails with a conflict whose text contains both the old and the new target; no POST, DELETE, PUT or PATCH reaches Cloudflare; the reused record is unchanged. Changed HostName and Target: new record created, reused one untouched, stored as created by this run. Mutation M12 (conflict check removed) fails it. The earlier FAIL (D-CR-crD1) is withdrawn. Note: the text of Scenario "Reused record then changed target" in spec.md still says "a new record is created" for a different Target; it contradicts the requirement text and the new scenario "Reused record, same name, changed target" (stale scenario text, for product). |
| CR-TC-161 | PASS | flow > CR-TC-161 | one DELETE, for the new record; reused record remains. Mutation M9 fails it. |
| CR-TC-162 | PASS | parsers > CR-TC-162 (31 variants: each required element or attribute removed) | each throws NamecheapError naming the element. Mutation M1 does not apply here; control tests show the unmodified fixtures parse. |
| CR-TC-163 | PASS | parsers > CR-TC-163 (9 nesting variants + control) | PARSE errors. |
| CR-TC-164 | PASS | parsers > CR-TC-164 and 165 (empty values, 26 variants) | Mutation M1 (empty text accepted) fails 4 of them. |
| CR-TC-165 | PASS | same tests: call returns nothing ("NOTHING-RETURNED"); counting test over all 31 removal variants: 0 leaked values | |
| CR-TC-166 | PASS | parsers > CR-TC-166 (5 bodies x 3 parsers, plus real client with HTTP 200 HTML and HTTP 502) | |
| CR-TC-167 | PASS | flow > CR-TC-167 | POST body name `_abc123.example.com`; the lookup used the same name. Mutation M2 fails it. |
| CR-TC-168 | PASS | flow > CR-TC-168 | not doubled. |
| CR-TC-169 | PASS | flow > CR-TC-169 | `_abc123.sub.example.com`. Mutation M2 fails it. |
| CR-TC-170 | PASS | chain > CR-TC-170 (+ last-cert-is-root variant) | injected roots. |
| CR-TC-171 | PASS | chain > CR-TC-171 (+ empty list, mismatched chain, and through the tool action precheckChain) | |
| CR-TC-172 | NOT ASSERTED | none | The report wording is not behaviour of the code. This file states it: implemented against assumed response shapes (unverified fixtures). |
| CR-TC-173 | SKIPPED (manual) | none | Needs the real deployed chain from the owner. |
| CR-TC-174 | PASS | tool > CR-TC-174 | HostRemovalError "...deployment target of a certificate run in progress"; host remains. Mutation M8 fails it. |
| CR-TC-175 | PASS | tool > CR-TC-175 | after DONE and after ABANDONED deletion allowed (and refused while active). |
| CR-TC-176 | PASS | tool > CR-TC-176 | non-target deleted while a target is still refused. |
| CR-TC-177 | PASS | tool > CR-TC-177 | after one character change: digest differs, unconfirmed, no SSH connection to that host (only the other host connected), then reconfirm and retryHost deploys. |
| CR-TC-178 | PASS | tool > CR-TC-178 | digest equal after change back; confirmed true; deploy ok without reconfirmation. |
| CR-TC-179 | PASS | tool > CR-TC-179 | 0 active holds while waiting; retry takes exactly 1 new hold; released after. |
| CR-TC-180 | PASS | partD-cert > PW-TC-141 | same as PW-TC-141: new key (CSR public key differs) and the notice is present. |
| CR-TC-181 | PASS | partD-cert > PW-TC-170 and partD-ui | |
| CR-TC-182 | PASS | partD-cert > PW-TC-171 | see caveat in results-partD.md. |
| CR-TC-183 | PASS | reminder > CR-TC-183 | store with a cipher that always throws LOCKED: reminder still notifies, cipher not called. |
| CR-TC-184 to 188 | SKIPPED (manual) | none | real Namecheap sandbox/production, real Cloudflare, real SSH hosts; owner credentials. |
| CR-TC-189 | PASS | flow > CR-TC-189 | poll offsets equal the schedule derived from the spec (0..300 step 30, then 2 minutes, last at 3600); never unexpected-status; no version stored. |
| CR-TC-190 | PASS | flow > CR-TC-190 | 2 polls, one download request, DONE. |
| CR-TC-191 | PASS | flow > CR-TC-191 (active, Active, ACTIVE) + control "ACTIV" not issued | |
| CR-TC-192 | PASS | flow > CR-TC-192 | after a 10-minute stop and resume the last attempt is at first poll + 3600 s. Mutation M5 (no attempt at 60:00) fails it. On the previous snapshot it failed (last poll at P + 3000 s). |
| CR-TC-193 | PASS (case revised per product ruling) | reminder > CR-TC-193 | days remaining 0; one notification with the text "expires today", not "expired" (Scenario "Zero days": less than 24 hours remain and the certificate has not expired). test-cases.md row updated with [Rev3 2026-12-18]. Mutation M6 fails it. |
| CR-TC-194 | PASS | reminder > CR-TC-194 | |
| CR-TC-195 | PASS | reminder > CR-TC-195 + control (31 d exactly is silent) | Mutation M6 fails it. |
| CR-TC-196 | PASS | reminder > CR-TC-196 (a), (b), (c) | days 0, -1, -2; each labelled expired (for (a), now equals notAfter, treated as expired per "0 or less means expired"). Mutation M6 fails (b), (c). |
| CR-TC-197 | PASS | deploy > CR-TC-197 | upload modes 0644 (cert) then 0600 (key); no chmod of a temporary file. Mutation M10 fails it. |
| CR-TC-198 | PASS | deploy > CR-TC-198 (+ control) | files restored, `reload-A` run twice, error names trojan (service B), log line names the host. |
| CR-TC-199 | PASS | deploy > CR-TC-199 | A and B twice, C named; failing service itself also reloaded again (observed 2 runs, not asserted); earlier host h0 verified and no connection to it after h1 started. |
| CR-TC-200 | PASS | chain > CR-TC-200 (+ control, + wrong-key variant) | Mutation M7 fails it. |
| CR-TC-201 | PASS | deploy > CR-TC-201 | no `cp`, no backup path. |
| CR-TC-202 | PASS | deploy > CR-TC-202 | new files removed; exactly one reload and none after the removal. Mutation M3 fails it. |
| CR-TC-203 | PASS | deploy > CR-TC-203 | neither path exists; no pre-check/reload/status command at all. |
| CR-TC-204 | PASS | flow > CR-TC-204 | undetermined state set by editing the stored run file (state REISSUE_SENDING, waiting ambiguous) over a run that has a created CNAME; no Namecheap request; stored warning "could not be deleted"; ABANDONED; retry accepted and deletes. |
| CR-TC-205 | PASS | flow > CR-TC-205 | no DELETE, no warning. Mutation M9 fails it. |
| CR-TC-206 | PASS | reminder > CR-TC-206 | TZ America/New_York, 8 March 2031 23:30 + 24 h is 10 March locally; days remaining 1. |
| CR-TC-207 | PASS | flow > CR-TC-207 | ACTIVE only at the attempt at exactly 60:00: DONE. Mutation M5 fails it. |
| CR-TC-208 | PASS | flow > CR-TC-208 | attempt at 3600 made (PURCHASED), then timeout, CNAME kept, no later poll. Mutation M5 fails it. Buttons "Keep waiting"/"Re-trigger validation": not rendered by my tests (only the stored waiting state is asserted). |
| CR-TC-209 | PASS | flow > CR-TC-209 | exactly one DELETE for the stored id; warning cleared; still ABANDONED; no Namecheap request. |
| CR-TC-210 | PASS | flow > CR-TC-210 | warning stays, ABANDONED, third retry succeeds. Warning text not asserted (TBD in spec); observed: "The validation CNAME could not be deleted: Cloudflare error 7003: simulated delete failure. Retry, or delete it in Cloudflare." |
| CR-TC-211 | PASS | chain > CR-TC-211 (+ control) | Mutation M7 fails it. |
| CR-TC-212 | PASS | reminder > CR-TC-212 | 2 notifications over days D and D+1, none for a second check on D. |
| CR-TC-213 | PASS | reminder > CR-TC-213 | restart over same data: already-notified; next day notifies. |
| CR-TC-214 | PASS | flow > CR-TC-214 | offsets from the keep-waiting instant: 0,30..300,420,540 then the full schedule; new 60-minute window. |
| CR-TC-215 | PASS | flow > CR-TC-215 | same for the second keep waiting. |
| CR-TC-216 | PASS | deploy > CR-TC-216 | only failed step is "nginx pre-check"; files restored; no reload. |
| CR-TC-217 | PASS | deploy > CR-TC-217 | |
| CR-TC-218 | PASS | deploy > CR-TC-218 | A reloaded once, B once, none after the removal. Mutation M3 fails it. |
| CR-TC-219 | PASS | deploy > CR-TC-219 | cert backup 0600; new cert 0644. |
| CR-TC-220 | PASS | deploy > CR-TC-220 | Mutation M4 fails it. |
| CR-TC-221 | PASS | deploy > CR-TC-221 | |
| CR-TC-222 | NOT ASSERTED (TBD) | deploy > CR-TC-222 (observation only) | observed key backup mode 0600 for a 0640 original (the adapter runs `chmod 600` on the key backup). Spec conflict OQ-5 stays open. |
| CR-TC-223 | PASS | locked > CR-TC-223 | run locked mid-run from the Namecheap fake; the run still wrote the CNAME and polled while LOCKED; another caller got LOCKED for both secrets and through IPC; control read before the lock succeeded. |
| CR-TC-224 | PASS | locked > CR-TC-224 | start, retryStep, resumeRun, sendReissue, keepWaiting all LOCKED; run files byte-identical; no new Namecheap/Cloudflare request; after unlock the same sendReissue is accepted. |
| CR-TC-225 | PASS | locked > CR-TC-225 | |
| CR-TC-226 | PASS | locked > CR-TC-226 | |

## Mutation checks (scratch copy only, restored and compared with the workspace after; evidence/crD/mutations.log)
M1 empty text accepted in parser (4 empty-value cases fail), M2 relative name not completed (167, 169), M3 no early return in first-deployment rollback (202, 218), M4 certificate backup chmod 600 (220), M5 no attempt at 60:00 (189, 207, 208, 214, 215), M6 days rounded instead of floored (193, 195, 196b, 196c), M7 issuer name not compared (200, 211), M8 removal guard disabled (174, 175, 176 fail), M9 reused record deleted (161, 205), M10 certificate mode 0600 (197, 219, 221), M5 also fails CR-TC-192 (control for the window anchor); M12 conflict check removed (CR-TC-160 Rev3 fails); M11 stored run key not checked on resume (partD 170); M13 reset notice removed (partD 141). Every intended mutant made the matching case fail.

## Defects
None open on snapshot 6f90facb7bc8.
- D-CR-crD1 (CR-TC-160, same-name conflict): withdrawn, case revised per product ruling (current behaviour is correct).
- D-CR-crD2 (CR-TC-192, polling window measured from the wait step instead of the first poll) and D-CR-crD3 (= D-PW-D1, no reset notice): both failed on snapshot fe66379dc34e; both pass on 6f90facb7bc8 (CR-TC-192 and PW-TC-141/CR-TC-180, with mutation M5 and M13 failing them). Treat as fixed and verified on this snapshot unless product keeps them open.

## Observations
- The text of Scenario "Reused record then changed target" in spec.md ("a new record is created" for a different Target) is stale against the requirement text and the new scenario "Reused record, same name, changed target"; the QA cases follow the requirement text and the new scenario.
- No action in the tool pushes the current version to a new host after a run is DONE; out of scope in v1 per product (see PW-TC-171).
- CR-TC-222 only records the observed key backup mode (0600 for a 0640 original; spec conflict OQ-5 open). CR-TC-210 warning text is not specified; observed text is in the case notes.
- The in-memory SSH host models `cp -p` and `mv` as keeping the mode; the real ssh upload also chmods after creating the file (not modelled).
- Mutation checks are in evidence/crD/mutations.log (M1-M12; M9 and M11-M13 run separately at the end of the log). `npm run scan` in the scratch copy with my tests under test/qa: exit 0; gitleaks on docs/qa: no leaks.
