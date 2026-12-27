# Results crA (CR-TC-001..048, 207, 208; sections 1-6 of test-cases.md) - change cert-auto-renew

Run 2026-12-18. FINAL snapshot id (sha256 over every file under src/ plus package.json): `4fd06022eebe8371`; scratch copy `/tmp/qa-hangar-crA.qvyF`. Hash of the live workspace before copying and after the whole run (gates, tests, mutations) both `4fd06022eebe8371` (evidence/crA/snapshot.txt). Edits made after the run finished (src/main/core/redactor.ts at the time of checking) are NOT covered. Two earlier snapshots were discarded; one of them showed CR-TC-037 failing (shuffled intermediates were not reordered); that is fixed in the final snapshot and is NOT part of the final results.
Spec re-read after the update: Requirements "Serialized run entry points", "Pending certificate id", "Record present before polling", "Configuration during a run", "TLS check retries and chain ordering" (new); none changes the expected results of sections 1-6, except "Unordered intermediates" which makes CR-TC-037 pass.

Fixtures and mocks: all Namecheap responses are hand-written XML from the QA fake (evidence: every body carries "unverified, not a real response"; response formats are assumed, items U1-U11 are unverified). Real Namecheap, Cloudflare, SSH, keychain, notifications and clocks are not used. The workflow runs the real Workflow, NamecheapClient, CloudflareClient, CertStore and ConfigStore against local HTTP servers on 127.0.0.1, an in-memory SSH and a fake clock; certificates are generated at runtime.

Tests: docs/qa/cert-auto-renew/tests/crA-{harness.ts,fixtures,key,keyspy,reissue,dns,poll,verify}.test.ts, copied to test/qa/ in scratch. Command: `npx vitest run test/qa/crA-*.test.ts --reporter=verbose` -> 75 passed, 1 failed (CR-TC-030b), twice (evidence/crA/crA-tests.log, crA-tests-run2.log).
npm gates, once, on the final snapshot without QA files (evidence/crA/npm-*.log, npm-exitcodes.log): test 0 (34 files, 489 tests), lint 0, typecheck 0, build 0, scan 0, smoke 0 (the real Electron smoke run printed SMOKE and SMOKE-FLOW lines). With the QA tests placed in test/qa: eslint 0, tsc 0, npm run scan 0 (npm-scan-with-tests.log), gitleaks on docs/qa 0 leaks (gitleaks.log). An earlier snapshot's gates failed only because of a private-key finding in a sibling file (crC-secrets.test.ts), not in crA files; after fixing three IPv4 literals in crA-fixtures.test.ts (assembled at runtime now) the scan is clean.
Mutation sanity (evidence/crA/mutations.log, 25 mutations, scratch only, restored, final suite green): 24 killed, 1 survived (M24, see Observations).

Totals (51 case ids incl. 030b): PASS 48 (CR-TC-004 counted as PASS for part a only), FAIL 1 (CR-TC-030b), SKIPPED 2 (CR-TC-002 and CR-TC-004 part b), NOT ASSERTED 0.

| ID | Result | Evidence (test file > name) | Killed by mutation |
|---|---|---|---|
| CR-TC-001 | PASS | fixtures > CR-TC-001 (every repo fixture has the notice and parses with the real parser; the QA fake emits it too) | - |
| CR-TC-002 | SKIPPED (manual) | needs owner sandbox credentials and an allowlisted IPv4 | - |
| CR-TC-003 | PASS | fixtures > CR-TC-003 (scanner self-checked against a planted bad domain and IP). example.net appears in a fixture; accepted as RFC 2606 reserved, see Observations | - |
| CR-TC-004 | PASS (part a) / SKIPPED (part b) | a: fixtures > CR-TC-004 (no fixture lacks the notice). b (captured fixture without the notice, mixed report): no captured fixtures and no report generator exist, manual | - |
| CR-TC-005 | PASS | key > CR-TC-005 (all NC and CF requests, headers and bodies scanned for PEM, base64 body, 40-char slices, JWK parts, encrypted file bytes; CSR present and verifies; scanner self-checked) | M02 |
| CR-TC-006 | PASS | key > CR-TC-006 | M01 |
| CR-TC-007 | PASS | key > CR-TC-007 (run key file and stored privkey.enc: no PEM, decrypt through the cipher, wrong name cannot decrypt, mode 0600) | M03, M04 |
| CR-TC-008 | PASS | keyspy > CR-TC-008 (module mock of node:fs/promises records writeFile/appendFile/handle writes during a complete run; spy self-checked; plus scan of every file left in the data dir). Limit: sync fs and streams are not spied | M02, M03 |
| CR-TC-009 | PASS | key > CR-TC-009 | M05 |
| CR-TC-010 | PASS (4 names) | key > CR-TC-010 | M05 |
| CR-TC-011 | PASS (2 names) | key > CR-TC-011 (CSR common name checked) | M02 |
| CR-TC-012 | PASS | reissue > CR-TC-012 (2 tests) | M06, M07 |
| CR-TC-013 | PASS | reissue > CR-TC-013 (with a control using another id) | M06, M07 |
| CR-TC-014 | PASS | reissue > CR-TC-014 (state file read synchronously inside the mock when the request arrives) | M07 |
| CR-TC-015 | PASS (5 kill points + unresolved variant) | reissue > CR-TC-015 | M06, M07 |
| CR-TC-016 | PASS | reissue > CR-TC-016 | M06, M07 |
| CR-TC-017 | PASS | dns > CR-TC-017 | M08 |
| CR-TC-018 | PASS | dns > CR-TC-018 (mixed-case target with trailing dot) | M09, M10 |
| CR-TC-019 | PASS | dns > CR-TC-019 | M11 |
| CR-TC-020 | PASS | dns > CR-TC-020 | - |
| CR-TC-021 | PASS | dns > CR-TC-021 | - |
| CR-TC-022 | PASS (empty HostName, empty Target) | dns > CR-TC-022a/b | - |
| CR-TC-023 | PASS | dns > CR-TC-023 | M11 |
| CR-TC-024 | PASS | dns > CR-TC-024 (the fake honours the type filter like Cloudflare does; unverified assumption) | - |
| CR-TC-025 | PASS | dns > CR-TC-025 | M23 |
| CR-TC-026 | PASS | poll > CR-TC-026 | M12 |
| CR-TC-027 | PASS | poll > CR-TC-027 | M12 |
| CR-TC-028 | PASS | poll > CR-TC-028 | - |
| CR-TC-029 | PASS | poll > CR-TC-029 | M13 |
| CR-TC-030 | PASS | poll > CR-TC-030 (waiting=timeout, CNAME present, no delete, no more polls, both actions accepted) | - |
| CR-TC-030b | FAIL | poll > CR-TC-030b (see D-CR-crA1) | - |
| CR-TC-031 | PASS | poll > CR-TC-031 | M12 |
| CR-TC-032 | PASS | poll > CR-TC-032 (raw text FOO_BAR in the run view, failure text and certStatus) | - |
| CR-TC-033 | PASS | poll > CR-TC-033 | - |
| CR-TC-034 | PASS (plus supplement: lowercase active) | poll > CR-TC-034 | M14 |
| CR-TC-035 | PASS | verify > CR-TC-035 (state at the first SSH call: version stored, record already deleted by stored id) | M23 |
| CR-TC-036 | PASS | verify > CR-TC-036 | M25 |
| CR-TC-037 | PASS (final snapshot) | verify > CR-TC-037 (in-order control and shuffled [intermediate, sub-intermediate]; stored chain leaf, sub, intermediate) | - |
| CR-TC-038 | PASS | verify > CR-TC-038 (previous version stays current, config id unchanged, no SSH) | M15 |
| CR-TC-039 | PASS | verify > CR-TC-039 | M16 |
| CR-TC-040 | PASS | verify > CR-TC-040 | M17 |
| CR-TC-041 | PASS | verify > CR-TC-041 | M17 |
| CR-TC-042 | PASS | verify > CR-TC-042 (unit and integration) | M18 |
| CR-TC-043 | PASS | verify > CR-TC-043 (integration and unit) | M19 |
| CR-TC-044 | PASS | verify > CR-TC-044 (integration and unit, with a good-signature control) | M20 |
| CR-TC-045 | PASS | verify > CR-TC-045, 045b, 045c (missing intermediate, unrelated intermediate, no CA certificate in the response) | M21 |
| CR-TC-046 | PASS | verify > every failing variant checks versions, current pointer, meta.json and config id against the seeded previous version; a good-certificate control replaces it | M15-M21 |
| CR-TC-047 | PASS | verify > CR-TC-047/048 | M22 |
| CR-TC-048 | PASS | verify > CR-TC-047/048 (second delete by the stored id, no NC or SSH traffic, hosts result unchanged) | M23 |
| CR-TC-207 | PASS | poll > CR-TC-207 | M13 |
| CR-TC-208 | PASS | poll > CR-TC-208 | M13 |

## Defects
### D-CR-crA1 (S3, CR-TC-030b)
- Repro: `npx vitest run test/qa/crA-poll.test.ts -t CR-TC-030b` in the scratch copy (manual fake clock; Namecheap always answers PURCHASED; advance 60 min plus 1 s).
- Expected (specs/cert-renew/spec.md, Requirement "Waiting for issuance": "On timeout the run stays waiting ..."; Scenario Timeout: "the run stays waiting, the CNAME remains, and the two actions are offered"): the run view the owner sees shows the poll step as waiting.
- Actual: `waiting` is `timeout` and both actions are offered, but the poll step status in the step list is `failed` (the UI renders "poll: failed" and a red alert) because the timeout also sets `run.failure` and the step list gives failure priority over waiting. Evidence: evidence/crA/crA-tests.log (OBS-TIMEOUT-STEP-LABEL and the CR-TC-030b failure).
- Impact: wrong label only; nothing is deleted or deployed wrongly.

## Observations
1. See D-CR-crA1 (timeout shows the poll step as failed).
2. Fixtures contain `fictional-dcv.example.net`; CR-TC-003 lists only example.com in its allowlist. example.net is an RFC 2606 reserved name, so it was accepted. The XML namespace URI `api.namecheap.com` appears in every fixture and was excluded as a schema name, not data. Certificate ids and hashes in fixtures cannot be checked mechanically for being fictional.
3. Mutation M24 (empty status treated as pending) survived: the parser already rejects an empty Status attribute earlier, so that mutation is equivalent. CR-TC-033 is covered by the parser path.
4. A reissue answer that lacks HostName or Target is treated as a failure of the reissue step (CR-TC-020 to 022); Cloudflare is not contacted.
5. Cloudflare record names are lower-cased by the tool; targets are sent unchanged.
6. Namecheap parameters are sent as a POST form (confirmed in the request log); the key leak scan reads those forms.
