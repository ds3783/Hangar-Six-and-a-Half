# Results crC (CR-TC-110..157, sections 13-23 of test-cases.md) - change cert-auto-renew

Run 2026-12-18. Scratch copy `/tmp/qa-hangar-crC.*` of the CURRENT workspace. Snapshot id (sha256 over sorted file hashes of `src/` + `package.json`, first 12 hex): **4fd06022eebe** (live workspace re-hashed after the run: same). Earlier snapshots (607e06c4fa8a, d3c3e344628f) are superseded; none of their results are reported (the earlier concurrent send-reissue failure is gone on this snapshot).
Spec read: `specs/cert-renew/spec.md` (357 lines, incl. Clarifications 1-2, Serialized run entry points, Pending certificate id, Record present before polling, Configuration during a run, TLS check retries).
Tests: `tests/crC-{harness.ts,secrets.test.ts,trust.test.ts,flow.test.ts,ui.test.tsx}`, run with `tests/crC-run.sh <scratch>` (copies to `test/qa/`, explicit paths). Log: `evidence/crC/crC-tests.log` -> 62 tests, 59 passed, 3 failed (the three FAIL rows below). npm test/lint/typecheck/build were not run (per brief). Hygiene: repo-hygiene test (14/14) and `npm run scan` in a scratch copy with the tests under `test/qa`: clean; `gitleaks detect --source docs/qa --no-git --redact`: no leaks.
Method: real Workflow, NamecheapClient, CloudflareClient, ConfigStore, CertStore, SecretsService, Redactor, LogsService, Dispatcher, Page.tsx; Namecheap and Cloudflare = local HTTP servers on 127.0.0.1; SSH = in-process fake host (SSH errors cleaned by a redactor wrapper as SshService does, except where stated); fake clock/sleep; test CA generated at runtime. Namecheap XML fixtures are hand-written: **unverified, not a real response**. Undetermined reissue state is produced with the workflow's own crash hook (simulated kill after Namecheap accepted); case 132's "CNAME exists while undetermined" cannot arise through normal flow, so the run file was edited to hold it.

Totals (48 case ids + 1 extra): PASS 44 (116 counted for part a), FAIL 2 (110, 111) + 1 extra (113b), SKIPPED 2 (137, 155), NOT ASSERTED 1 (116b).

| ID | Result | Evidence (test in crC-*.test.ts*) | Killed by mutation |
|---|---|---|---|
| 110 | FAIL | canary absent: PASS (secrets > 110 canary...). Literal `[REDACTED]` marker in logs/UI: FAIL, logs show `[redacted]` (D-CR-crC1) | M02 (canary), M03 shows fix |
| 111 | FAIL | same as 110 for Cloudflare token (D-CR-crC1) | M02 |
| 112 | PASS | secrets > 112 (SSH layer cleans; no canary, no key block, `[REDACTED]` shown). Observation O2 for the uncleaned variant | - |
| 113 | PASS | secrets > 113 full PEM block (control: message present in run file) | M01 |
| 114 | PASS | secrets > 114 full run and client log callback | M04 |
| 115 | PASS | secrets > 115 (events + getRun/getConfig responses) | M02 |
| 116 | PASS (a) / NOT ASSERTED (b) | (a) plain canary twice; (b) TBD OQ-14, observed in O3 | M02 |
| 117 | PASS | secrets > 117 | - |
| 118 | PASS | trust > 118 (+control run reaches DONE) | M07, M29 |
| 119 | PASS | trust > 119 (+control) | M07 |
| 120 | PASS | trust > 120 | equivalent mutant M30 survived (self-signed last cert also passes the signature path) |
| 121 | PASS | trust > 121 (built-in list equals tls.rootCertificates; built-in root accepted) | M06 |
| 122 | PASS | trust > 122 (same name, other key) | M05 |
| 123 | PASS | flow > 123 (offset list built from spec text; 59:59 vs 60:01 boundary) | M08, M22, M27 |
| 124 | PASS | flow > 124 | M08 |
| 125 | PASS | flow > 125 | M10 |
| 126 | PASS | flow > 126 | - |
| 127 | PASS | flow > 127 | M09, M10 |
| 128 | PASS | flow > 128 | - |
| 129 | PASS | flow > 129 and ui > 129 | M17 |
| 130 | PASS | flow > 130 | M17 |
| 131 | PASS | flow > 131 (concurrent and sequential) and ui > 131 | - (mutation of the queue not run) |
| 132 | PASS | flow > 132 (state edited, see method) | M21 |
| 133 | PASS | flow > 133 | M17 |
| 134 | PASS | flow > 134 | M12 |
| 135 | PASS | flow > 135 (stored value = sha256 of the text shown by getConfig; no command text) | M25 |
| 136 | PASS | flow > 136 | M12 |
| 137 | SKIPPED (manual) | UI rendering of full commands; verify once by eye | - |
| 138 | PASS | flow > 138 (control: no POST, createdByRun false) | M11 |
| 139 | PASS | flow > 139 | M11 |
| 140 | PASS | flow > 140 (cleanup and abandon, by id rec1) | M21 |
| 141 | PASS | flow > 141 | M11 |
| 142 | PASS | flow > 142 (code 10000 and message; typed CloudflareError) | M18 |
| 143 | PASS | flow > 143 (code 7003) | M18 |
| 144 | PASS | flow > 144 (number 2011294 and text; typed NamecheapError) | M19 |
| 145 | PASS | flow > 145 (HTTP 429, typed error; retryable flag not asserted) | M24 |
| 146 | PASS | trust > 146 (locked: cipher and secrets refuse, zero calls; also via certTool.onAppStart) | M23 |
| 147 | PASS | trust > 147 | M15, M23 |
| 148 | PASS | trust > 148 (reaches DONE with warning) | M16 |
| 149 | PASS | trust > 149 (+control) | M16 |
| 150 | PASS | flow > 150 (+control without failure) | M13 |
| 151 | PASS | flow > 151 (group only; fails on chown/chgrp) | M13 |
| 152 | PASS | flow > 152 two variants (real TLS probe; 0 connections to a counting server when jumped; not-jumped control does connect) | M14, M28 |
| 153 | PASS | flow > 153 | M14 |
| 154 | PASS | flow > 154 | M14 |
| 155 | SKIPPED (manual) | needs a real jump host and real hosts; no real SSH is used | - |
| 156 | PASS | flow > 156 (proxy env vars and egressHost config keys present, proxy server received 0 connections, Namecheap fake received requests) | M20 |
| 157 | PASS | trust > 157 (also at notAfter == now, and via onAppStart) | M15 |
| 113b (extra) | FAIL | secrets > EXTRA 113b: base64 key body without BEGIN/END lines (D-CR-crC2) | - |

Mutation sanity: `evidence/crC/mutations.log` (29 mutations applied in the scratch copy only, file restored after each, baseline re-run after: same 3 failures as before). M03 is a control (fixes the marker): afterwards only 113b fails. M30 survives: equivalent mutant.

## Defects

- **D-CR-crC1 (S3)** CR-TC-110, 111. Failure text stored/logged/shown uses lower-case `[redacted]`. Spec "No secret leakage / Failed API call": "logs and UI show `[REDACTED]`". Repro: `tests/crC-run.sh <scratch> crC-secrets.test.ts` (tests 110/111 "literal marker"). Actual: log line `Namecheap error 1011102: Invalid ApiKey [redacted] for this user`; the credential itself is removed everywhere. Cause: `redact` in `buildCert` (index.ts) and `sanitize` in workflow.ts write lower-case text before the shared Redactor sees it. Evidence: `evidence/crC/crC-tests.log`.
- **D-CR-crC2 (S3, extra, not a numbered case)** private key body without BEGIN/END lines inside an error message is not removed (run file, UI views and IPC response hold the base64). Only a full PEM block is removed. Spec: no "private key content ... including inside error messages". Reachable only if some message carries header-less key text. Repro: crC-secrets 113b.

## Observations

- O1: The tool never wires a log callback into NamecheapClient; the client's own log callback reports only command, certificate id and outcome (tested directly).
- O2: If the SSH layer did not clean its errors, workflow redaction only knows the Namecheap/Cloudflare secrets: passphrase and an OpenSSH key block would stay in run files, UI and IPC (logs stay clean via the shared redactor). Real SshService cleans its errors, so the case passes; the protection depends on that layer. (`OBS-112-raw-ssh` in the log.)
- O3: 116b observed with a secret containing `+ / =`: the URL-encoded form of the secret is NOT removed; a secret embedded in a longer word is removed. Not asserted (spec silent).
- O4: Concurrent send-reissue and the UI double click both give exactly one new reissue on this snapshot.
- O5: Case 120/M30: a root that is itself the last certificate is accepted through the signature path, so the separate "same fingerprint" branch is not distinguishable by a test.
