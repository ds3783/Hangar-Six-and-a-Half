# Test cases: cert-auto-renew

- Change: `cert-auto-renew`
- Spec files read (expected results come only from these): `openspec/changes/cert-auto-renew/specs/cert-renew/spec.md`; for session holds and reset, `openspec/changes/password-protection/specs/*/spec.md` (Requirements "Running operations while locked", "Cert private keys after reset", "Runs in progress at reset").
- Also read, for test method only: `proposal.md`, `tasks.md`, `design.md`, `questions.md`, `review.md`.
- Date: 2026-12-18 (second revision, against the spec text including Requirements "Clarifications" and "Clarifications 2")
- Spec revision read: `specs/cert-renew/spec.md` re-read in full on 2026-12-18 (310 lines, ends with Requirement "Clarifications 2" and its scenario "Poll at the boundary"). `password-protection/specs/app-lock/spec.md` re-read on 2026-12-18 (173 lines, ends with Requirement "Clarifications 2" and its scenario "Normalization"), including Requirements "Running operations while locked", "Reset", "Cert private keys after reset", "Runs in progress at reset", "Clarifications" and "Clarifications 2"; cross-change cases CR-TC-088 to 090 and 180 to 183 were checked against them in this revision.
- Status: designed, not executed (no application code exists yet; nothing was run).
- Revision markers: "[Rev 2026-12-18]" in the Expected column = changed in the first revision of that date (Clarifications). "[Rev2 2026-12-18]" = new or changed in this second revision (Clarifications 2 and the password-protection hold rules). IDs are stable; new IDs CR-TC-207 to 226 are appended in section 33.

## Scope statement

- No real Namecheap, Cloudflare or SSH service is contacted by any case in this file. All automated cases use mocks: a local HTTP fake for Namecheap, a local HTTP fake for Cloudflare, an in-process fake SSH/SFTP server, and an injectable fake clock. Trust roots are injected where a case says so.
- All fixtures are documentation-example fixtures, hand-built from Namecheap documentation field tables, and are marked "unverified, not a real response" unless real captured fixtures exist (they do not at design time). Fixtures contain only fictional account names, certificate ids, domains (use `example.com`), IPs (documentation ranges) and hashes.
- Certificates and chains for verification cases are generated in the test with throwaway keys (own test CA, test roots injected). They are not real certificates.

## Conventions

- Types: normal, boundary, error, regression.
- Automation: `unit` = pure function or module test; `integration` = full workflow against the mocks above (fake clock where timing matters); `manual-skipped` = not run in the automated suite, with a skip reason.
- "Spec" column format: Requirement / Scenario (headings as written in spec.md). `(no scenario)` means the case derives from requirement text only.
- "Mock NC", "Mock CF", "Mock SSH" = the three fakes. "Request log" = the list of requests each fake received.
- Where `design.md` is used only for how to test, the case says so. Where design and spec differ, nothing is decided here; see "Open questions for product". "TBD" in a case means the spec does not state it; per product it is not assumed and not blocking.

## 1. Requirement: Sandbox fixtures first

| ID | Type | Spec | Preconditions | Steps | Expected | Automation | Skip reason |
|---|---|---|---|---|---|---|---|
| CR-TC-001 | normal | Sandbox fixtures first / Fixtures exist (no credentials branch) | No sandbox credentials configured; only documentation-example fixtures present | Run the parser test suite and produce the test report | Parsers read the documentation-example fixtures; the test report contains the text "unverified, not a real response" | unit | - |
| CR-TC-002 | normal | Sandbox fixtures first / Fixtures exist (credentials branch) | Owner-provided sandbox credentials and allowlisted IPv4 exist; real captured fixtures committed | Run the parser test suite with the credentials flag | Parsers read real captured fixtures, not the documentation-example ones | manual-skipped | Requires owner sandbox credentials and an allowlisted IPv4; real capture is a manual task |
| CR-TC-003 | regression | Sandbox fixtures first (no scenario) | All fixture files in the repo | Scan every fixture for account names, certificate ids, domains, IPs, hashes; compare against an allowlist of fictional values (`example.com`, documentation IP ranges) | Every such value is fictional; any non-allowlisted domain/IP/real-looking id fails the scan | unit | - |
| CR-TC-004 | regression | Sandbox fixtures first / Fixtures exist | Mix: one fixture file captured-real, one documentation-example | Run the report generation | The text "unverified, not a real response" appears for the documentation-example fixture and is absent for the captured one (the marker cannot be dropped for unverified fixtures) | unit | - |

## 2. Requirement: Local key and CSR

| ID | Type | Spec | Preconditions | Steps | Expected | Automation | Skip reason |
|---|---|---|---|---|---|---|---|
| CR-TC-005 | normal | Local key and CSR / CSR local only | Configured name `*.example.com`; Mock NC, Mock CF | Start a renewal and run to the end of the reissue step | No request in either request log contains the private key (search every body, URL, header for the key PEM, its base64 body and the encrypted store content); the CSR (public part) is sent | integration | - |
| CR-TC-006 | boundary | Local key and CSR (no scenario) | Same | Generate key and CSR; parse the key | Key is RSA with modulus length exactly 2048 bits | unit | - |
| CR-TC-007 | normal | Local key and CSR (no scenario) | Same; password-bound cipher test double | Generate key and read the stored file bytes | File is not a readable PEM (no `BEGIN ... PRIVATE KEY`), decrypts through the cipher to the key, file mode is 0600 [DE 2026-12-20] The domain folder name is an opaque identifier (test finds the one folder under certs/); was: certs/example.com. | unit | - |
| CR-TC-008 | regression | Local key and CSR (no scenario) | Same; spy on file writes in the cert data directory | Generate key | The unencrypted key is never written to any file, including temp files (scan the directory and the spy log for PEM private-key markers) | unit | - |
| CR-TC-009 | error | Local key and CSR / Non-wildcard name | Configured name `example.com` | Start a run | The run does not start; no state file created; Mock NC and Mock CF request logs are empty; no key file generated | integration | - |
| CR-TC-010 | boundary | Local key and CSR / Non-wildcard name | Names: `*example.com`, `foo.*.example.com`, `www.example.com`, empty string | Start a run with each name | Each: the run does not start (none starts with `*.`) | unit | - |
| CR-TC-011 | boundary | Local key and CSR (no scenario) | Names: `*.example.com`, `*.sub.example.com` | Start a run with each | Each starts (both start with `*.`) | unit | - |

## 3. Requirement: Reissue is never sent twice

| ID | Type | Spec | Preconditions | Steps | Expected | Automation | Skip reason |
|---|---|---|---|---|---|---|---|
| CR-TC-012 | regression | Reissue is never sent twice / Restart before result | A run persisted in state "reissue-sending" (intent recorded, no result); Mock NC counts reissue calls = 1 from the first attempt | Restart the app; resume the run | No reissue request is made automatically: Mock NC reissue count stays at 1 | integration | - |
| CR-TC-013 | normal | Reissue is never sent twice / Replacement found | Same persisted state; Mock NC getInfo of the old certificate shows a replacement (new id `1000002`, fictional) | Resume | New certificate id `1000002` is adopted, run continues to the next step; reissue count stays at 1 | integration | - |
| CR-TC-014 | normal | Reissue is never sent twice (no scenario) | Mock NC that records the time of each request; run state file watched | Start a run | The state file contains the "reissue intent" record before the reissue request reaches Mock NC, and contains the result after the response | integration | - |
| CR-TC-015 | regression | Reissue is never sent twice / Restart before result | Kill the process (simulated) at each persisted state in turn: after key/CSR, in reissue-sending, after reissue result, after CNAME write, after issued | After each kill, restart and resume | In total Mock NC receives exactly one reissue request across the whole run; for the reissue-sending kill no request is automatic (see CR-TC-012) | integration | - |
| CR-TC-016 | boundary | Reissue is never sent twice / Restart before result | Killed after the reissue response was received by the mock but before the result was persisted | Restart and resume | State is still reissue-sending; no automatic resend (Mock NC reissue count 1); old-certificate check runs | integration | - |

## 4. Requirement: DNS validation record

| ID | Type | Spec | Preconditions | Steps | Expected | Automation | Skip reason |
|---|---|---|---|---|---|---|---|
| CR-TC-017 | normal | DNS validation record / Create | Reissue response gives HostName and Target; Mock CF has no CNAME with that name | Run the DNS step | Mock CF receives one lookup for an exact-name CNAME, then one create with proxied=false; the created record id is stored in the run state | integration | - |
| CR-TC-018 | normal | DNS validation record (no scenario) | Same | Inspect the create request | type CNAME, TTL 60, request path uses the configured zone id, content equals the reissue Target byte for byte (including case and any trailing characters) | integration | - |
| CR-TC-019 | error | DNS validation record / Conflict | Mock CF already has a CNAME with the same name and different content | Run the DNS step | Step fails; the error shows both the existing content and the wanted content; the Mock CF request log has no create, update or delete | integration | - |
| CR-TC-020 | error | DNS validation record / Missing reissue values (HostName) | Reissue response without HostName | Run | Step fails; Mock CF request log is empty | integration | - |
| CR-TC-021 | error | DNS validation record / Missing reissue values (Target) | Reissue response without Target | Run | Step fails; Mock CF request log is empty | integration | - |
| CR-TC-022 | error | DNS validation record / Missing reissue values | Reissue response with HostName/Target present but empty | Run | Step fails; no record written | integration | - |
| CR-TC-023 | normal | DNS validation record (no scenario) | Mock CF already has a CNAME with the same name and same content | Run | The existing record is reused: no create request; its id is stored (and marked as not created by this run, see CR-TC-138) | integration | - |
| CR-TC-024 | boundary | DNS validation record (no scenario) | Mock CF holds: a CNAME with a different name, an A record with the same name, and no exact-name CNAME | Run | Only an exact-name CNAME counts as existing; the others are ignored and a record is created | integration | - |
| CR-TC-025 | normal | DNS validation record (no scenario) | A created record id stored; Mock CF also holds other records | Run cleanup | Exactly one delete request, for the stored id; no other record is touched | integration | - |

## 5. Requirement: Waiting for issuance

Times are fake-clock offsets from the first poll (t=0); the spec (Clarifications) measures the 60-minute window from the first poll, and Clarifications 2 includes the attempt at exactly 60:00. Pending status is `PURCHASED` and issued status is `ACTIVE`, compared case-insensitively (Clarifications; "until sandbox capture (U3) says otherwise").

| ID | Type | Spec | Preconditions | Steps | Expected | Automation | Skip reason |
|---|---|---|---|---|---|---|---|
| CR-TC-026 | normal | Waiting for issuance (no scenario) | Mock NC always answers `PURCHASED`; fake clock | Start polling; advance the clock to 5 minutes; record poll times | During the first 5 minutes polls occur 30 s apart (10 intervals of 30 s) | integration | - |
| CR-TC-027 | boundary | Waiting for issuance (no scenario) | Same | Continue from 5:00 to 20:00 | After 5 minutes polls are 2 minutes apart; no poll interval shorter than 120 s after the 5-minute mark and none longer than 30 s before it (check the interval across the 5:00 boundary) | integration | - |
| CR-TC-028 | normal | Waiting for issuance (no scenario) | Mock NC answers issued from the 3rd poll | Start polling | Polling stops at the first issued response; no further getInfo status polls | integration | - |
| CR-TC-029 | boundary | Waiting for issuance / Timeout | Mock NC always `PURCHASED` | Advance to 59:59 after the first poll | Run is still polling; no timeout state, no timeout actions offered | integration | - |
| CR-TC-030 | boundary | Waiting for issuance / Timeout | Same | Advance to 60:01 | [Rev2 2026-12-18] Polling has ended (the attempt at exactly 60:00 was already made, see CR-TC-208); run stays waiting; the CNAME still exists in Mock CF; "keep waiting" and "re-trigger validation" are both offered; no delete in Mock CF log | integration | - |
| CR-TC-031 | boundary | Waiting for issuance (no scenario) | Mock NC returns issued only on the last poll that falls inside the 60-minute window | Advance the clock | [Rev2 2026-12-18] The `ACTIVE` status is detected and the run proceeds to download. This case uses a poll strictly inside the window; the poll at exactly 60:00 is case CR-TC-207 | integration | - |
| CR-TC-032 | error | Waiting for issuance / Unknown status | Mock NC answers an unexpected status text (fictional `FOO_BAR`) | Poll | Polling stops; the UI/IPC response shows the raw status text `FOO_BAR` | integration | - |
| CR-TC-033 | error | Waiting for issuance / Unknown status | Mock NC answers an empty status value | Poll | Polling stops with an explicit error (empty value is an unrecognised structure, see CR-TC-164) | integration | - |
| CR-TC-034 | boundary | Waiting for issuance / Unknown status | Mock NC answers `purchased` (lowercase), then `Purchased` (mixed case) | Poll | [Rev 2026-12-18] Each is treated as pending: polling continues on schedule, no unknown-status stop, no raw status shown (case-insensitive, Clarifications). Whitespace variants stay open (OQ-14) | unit | - |

## 6. Requirement: Download and verification

Test certificates are generated in the test with a test CA; "valid" means: public key matches the generated key, names include `*.example.com`, within validity, chain linked, last issuer in the injected roots.

| ID | Type | Spec | Preconditions | Steps | Expected | Automation | Skip reason |
|---|---|---|---|---|---|---|---|
| CR-TC-035 | normal | Download and verification / Normal issuance | Issued, valid certificate and chain from Mock NC; CNAME created by this run | Run download and verification | Certificate is stored as current (meta.json written); the temporary CNAME is deleted by its stored id; deployment may start | integration | - |
| CR-TC-036 | normal | Download and verification (no scenario) | Same | Inspect the getInfo request for the certificate | The certificate is requested through getInfo with the return-certificate parameter (design.md names `Returncertificate` and `Returntype=Individual`; used here only to build the check) | integration | - |
| CR-TC-037 | normal | Download and verification (no scenario) | Leaf, two intermediates in the Mock NC response in a shuffled order | Verify and store | Stored fullchain is the leaf followed by the intermediates in chain order | unit | - |
| CR-TC-038 | error | Download and verification / Mismatch | Certificate for a different key | Run | Nothing is stored as current (current pointer and meta.json unchanged); no SSH connection made to any host | integration | - |
| CR-TC-039 | error | Download and verification / Wrong name, expired or broken chain | Certificate whose names do not include `*.example.com` (e.g. only `www.example.com`) | Run | Verification fails; distribution does not start (Mock SSH has no connection) | integration | - |
| CR-TC-040 | error | Download and verification / Wrong name, expired or broken chain | Certificate with notAfter in the past (1 day) | Run | Verification fails; distribution does not start | integration | - |
| CR-TC-041 | boundary | Download and verification / Wrong name, expired or broken chain | Fake clock set to 1 s before notAfter, then 1 s after notAfter | Verify twice | Before notAfter: passes validity; after notAfter: fails validity | unit | - |
| CR-TC-042 | boundary | Download and verification / Wrong name, expired or broken chain | Fake clock set to 1 s before notBefore, then 1 s after | Verify twice | Before notBefore: fails ("within validity"); after: passes | unit | - |
| CR-TC-043 | error | Download and verification / Wrong name, expired or broken chain | Chain where the leaf issuer name does not equal the next certificate subject | Run | [Rev 2026-12-18] Verification fails; distribution does not start (chain matching needs both signature and issuer name, Clarifications) | integration | - |
| CR-TC-044 | error | Download and verification / Wrong name, expired or broken chain | Chain where names match but the leaf is signed by a different key than the next certificate holds | Run | [Rev 2026-12-18] Verification fails: issuer name matches but the signature check does not (Clarifications) | unit | - |
| CR-TC-045 | error | Download and verification / Wrong name, expired or broken chain | Chain with a missing intermediate | Run | Verification fails | unit | - |
| CR-TC-046 | regression | Download and verification / Wrong name, expired or broken chain | Any failing certificate from CR-TC-038 to CR-TC-045 | After the failure, inspect the store | The failed certificate is not current; the previously stored version stays current | integration | - |
| CR-TC-047 | error | Download and verification / Cleanup failure | Valid certificate; Mock CF delete returns an error | Run to the end of cleanup | A warning is shown, the cleanup step is marked retryable, deployment continues to the hosts | integration | - |
| CR-TC-048 | normal | Download and verification / Cleanup failure | Continue from CR-TC-047; Mock CF delete now succeeds | Retry the cleanup | Delete succeeds, cleanup shows ok, earlier steps not rerun, deployment results unchanged | integration | - |

## 7. Requirement: Per-host deployment configuration

[UA3 2026-12-19] Location note: the per-host deployment fields (enable switch, paths, owner, group, mode, services and their commands) are now in the third Certificates tab "Deployment targets" (was: the Configuration page/tab). Data rules, validation messages and what is saved are unchanged, so the expectations of CR-TC-049..053 stand; saving from either configuration tab saves the whole draft (ui-adjustments-3, spec "Save from either tab").

| ID | Type | Spec | Preconditions | Steps | Expected | Automation | Skip reason |
|---|---|---|---|---|---|---|---|
| CR-TC-049 | error | Per-host deployment configuration / Relative path (certificate) | Configuration with certificate path `certs/fullchain.pem` | Save configuration | Configuration is rejected; nothing persisted | unit | - |
| CR-TC-050 | error | Per-host deployment configuration / Relative path (key) | Key path `./key.pem` | Save | Rejected | unit | - |
| CR-TC-051 | boundary | Per-host deployment configuration / Relative path | Paths `~/certs/a.pem`, empty string, `a.pem` | Save each | Each rejected (not absolute) | unit | - |
| CR-TC-052 | normal | Per-host deployment configuration (no scenario) | Absolute paths `/etc/ssl/example/fullchain.pem` and `/etc/ssl/example/key.pem`, services nginx/shadowsocks/trojan with pre-check, reload, status commands, optional TLS endpoint | Save and reload configuration | Accepted; settings keyed by host id; key mode defaults to 0600 when not given | unit | - |
| CR-TC-053 | boundary | Per-host deployment configuration (no scenario) | Relative path in one host out of three | Save | Whole configuration rejected, the error names the offending host and field | unit | - |
| CR-TC-054 | normal | Per-host deployment configuration (no scenario) | Run page opened for a host with commands | View | Commands are shown in full before the first run against the host (see also CR-TC-137) | manual-skipped | UI rendering not automatable at unit/integration level in this plan; verify at UI test or manually once UI exists |

## 8. Requirement: Distribution

| ID | Type | Spec | Preconditions | Steps | Expected | Automation | Skip reason |
|---|---|---|---|---|---|---|---|
| CR-TC-055 | normal | Distribution (no scenario) | One host, Mock SSH with old cert and key files present | Deploy | Order observed on Mock SSH: upload both to temporary names in the target directory; copy current files to backups; rename both over the targets; targets contain new content, backups contain old content | integration | - |
| CR-TC-056 | error | Distribution / Key upload fails | Mock SSH fails the key upload after the cert upload succeeded | Deploy | Neither target file is replaced (both still have old content and mode); host marked failed | integration | - |
| CR-TC-057 | error | Distribution / Key upload fails | Mock SSH fails the cert upload (first file) | Deploy | Neither target replaced; host failed; key upload not started or its temp file not renamed | integration | - |
| CR-TC-058 | error | Distribution / Second rename fails | Mock SSH: cert rename succeeds, key rename fails | Deploy | Cert is restored; both old files are in place with old content; host failed | integration | - |
| CR-TC-059 | boundary | Distribution / Second rename fails | Same, plus restore of the cert needs the cert backup | Deploy and read both final files | Cert target content equals the pre-run cert; key target content equals the pre-run key; no service reload ran | integration | - |
| CR-TC-060 | normal | Distribution / Permissions | Key mode not configured | Deploy | Uploaded key (temp and final) has mode 0600 and the key backup has mode 0600 | integration | - |
| CR-TC-061 | boundary | Distribution / Permissions | Key mode configured as 0640 | Deploy | [Rev2 2026-12-18] Final key mode is 0640 as configured; the configured mode applies to the key file only, the final certificate file stays 0644 (Clarifications 2). Backup of the key when the original key is 0600: 0600. Backup modes in general: see CR-TC-219 to 222 | integration | - |
| CR-TC-062 | boundary | Distribution (no scenario) | Certificate mode not configured | Deploy | [Rev 2026-12-18] Final certificate file mode is 0644 and final key mode is 0600 (Clarifications: "Certificate file mode is 0644 and key 0600") | integration | - |
| CR-TC-063 | boundary | Distribution / Permissions | Mock SSH records the mode at creation of the temporary key file | Deploy | The temporary key file is created with its final mode (never created world-readable and chmodded later) | integration | - |
| CR-TC-064 | normal | Distribution (no scenario) | Three hosts | Deploy | Hosts are processed one at a time: the Mock SSH session intervals do not overlap; per-host step results stored | integration | - |
| CR-TC-065 | error | Distribution / One host fails | Three hosts; host 2 fails in the key upload | Deploy | Host 1 and host 3 still receive files and are verified (host 1 as normal; host 3 processed after host 2 failed); host 2 failed with a reason | integration | - |
| CR-TC-066 | normal | Distribution / One host fails | Continue from CR-TC-065; host 2 fixed | Retry host 2 only | Only host 2 sees connections; hosts 1 and 3 request logs unchanged; host 2 becomes verified | integration | - |
| CR-TC-067 | boundary | Distribution (no scenario) | Backups already exist from a previous run | Deploy again | Backups are rewritten with the current files at the time of this run (design.md says every run; spec only says "copy the current files to backups") | integration | - |

## 9. Requirement: Service reload and restore

| ID | Type | Spec | Preconditions | Steps | Expected | Automation | Skip reason |
|---|---|---|---|---|---|---|---|
| CR-TC-068 | normal | Service reload and restore / No services | Host with no services | Deploy | Only files replaced; Mock SSH command log has no command other than file operations | integration | - |
| CR-TC-069 | regression | Service reload and restore (no scenario) | Host lists nginx; Mock SSH fails the key upload so no file is replaced | Deploy | No service command (pre-check, reload, status) is sent to that host, because it received no files in this run | integration | - |
| CR-TC-070 | regression | Service reload and restore (no scenario) | Host with only nginx configured | Deploy | The command log contains no shadowsocks or trojan command | integration | - |
| CR-TC-071 | normal | Service reload and restore (no scenario) | nginx with pre-check, reload, status (exit 0), TLS endpoint presenting the new fingerprint | Deploy | Command order in the log: pre-check, then reload, then status; TLS handshake after; host verified | integration | - |
| CR-TC-072 | error | Service reload and restore / Pre-check fails | nginx pre-check exits non-zero | Deploy | [Rev2 2026-12-18] Both files restored to old content; host failed; no reload command in the log; the failure is counted as a failure of that service (see CR-TC-216) | integration | - |
| CR-TC-073 | normal | Service reload and restore (no scenario) | Service without pre-check configured | Deploy | Reload runs without a pre-check; no failure | integration | - |
| CR-TC-074 | error | Service reload and restore / Reload fails | Status command exits 1 after the reload | Deploy | Backups restored; reload-or-restart run a second time; host failed; the failure names the host and the service | integration | - |
| CR-TC-075 | boundary | Service reload and restore / Reload fails | Count reload runs | Same as CR-TC-074 | Exactly two reload-or-restart runs in the log (first, then after restore) | integration | - |
| CR-TC-076 | error | Service reload and restore / Fingerprint mismatch | TLS endpoint presents a certificate with a different SHA-256 fingerprint | Deploy | Host failed (and, per the "not up" rule, backups restored and reload run again) | integration | - |
| CR-TC-077 | boundary | Service reload and restore (no scenario) | Status exits 0 but no TLS endpoint configured | Deploy | Host verified on status alone; no TLS handshake attempted | integration | - |
| CR-TC-078 | boundary | Service reload and restore (no scenario) | Two services (A, B) on one host; A pre-check, reload, status all pass; B's pre-check exits non-zero | Deploy | [Rev 2026-12-18] Both target files restored to old content; A's reload-or-restart command is run a second time (2 runs of A in the log in total); B's reload-or-restart is never run; host marked failed (Clarifications: later service fails, files restored, services already reloaded are reloaded again, host failed). [Rev2 2026-12-18] A failing pre-check counts as a failure of that service (Clarifications 2: "files restored, no reload"), so this is decided by the spec and no longer an interpretation | integration | - |
| CR-TC-079 | regression | Service reload and restore (no scenario) | Hosts already verified in an earlier attempt | Retry one failed host | Services of the already-verified hosts are not reloaded again | integration | - |

## 10. Requirement: Run completion and session hold

| ID | Type | Spec | Preconditions | Steps | Expected | Automation | Skip reason |
|---|---|---|---|---|---|---|---|
| CR-TC-080 | normal | Run completion and session hold (no scenario) | Two hosts, both succeed | Run to the end | The run is DONE only after both hosts are verified; the current-version pointer moves at DONE | integration | - |
| CR-TC-081 | error | Run completion and session hold / Partial | Two hosts, host 2 not verified | Run | Run is not DONE; the previous version remains the deployed reference (expiry reminder still uses the previous meta.json) | integration | - |
| CR-TC-082 | regression | Run completion and session hold / Partial | Same | Check older versions | Nothing is cleaned or overwritten before DONE (previous version still present) | integration | - |
| CR-TC-083 | normal | Run completion and session hold (no scenario) | Hold counter on the session test double | Execute steps | While steps execute, one hold is active; it is released when execution stops (completion, failed step, timeout, abandon) | integration | - |
| CR-TC-084 | normal | Run completion and session hold (no scenario) | Run waiting for the user after poll timeout | Count holds | Hold count is 0 while waiting for the user | integration | - |
| CR-TC-085 | normal | Run completion and session hold (no scenario) | Hold counter | Perform in turn: start, resume, retry, keep waiting | Each of these four user actions takes a new hold (count goes up by one on each, released when execution stops) | integration | - |
| CR-TC-086 | error | Run completion and session hold (no scenario) | A run in a non-terminal state | Start a second run | The second run cannot start | integration | - |
| CR-TC-087 | boundary | Run completion and session hold (no scenario) | Run in DONE; then a run in ABANDONED | Start a new run each time | New run starts after DONE and after ABANDONED | integration | - |
| CR-TC-088 | normal | Running operations while locked (password-protection) / Hold | Run executing deployment; lock the app | Lock during a step | [Rev2 2026-12-18] The UI is locked at once (IPC gate closed, lock screen shown) while the run keeps reading its secrets and finishes the step (app-lock: "Running operations while locked" / Hold). Calls from other callers are checked in CR-TC-223 | integration | - |
| CR-TC-089 | normal | Running operations while locked (password-protection) / After release | Continue from CR-TC-088; run reaches a stopping point | Release last hold | [Rev2 2026-12-18] Data key wiped when the last hold is released while locked; later secret reads fail | integration | - |
| CR-TC-090 | boundary | Running operations while locked (password-protection) / Hold timeout | Hold kept longer than 2 hours (fake clock 2 h + 1 s) while locked | Next step needs a secret | [Rev2 2026-12-18] Fails with "locked" (key wiped at 2 hours or more); step is retryable after unlock. Exact boundary and multiple holds: CR-TC-225 and 226 | integration | - |

## 11. Requirement: Step visibility, retry and abandon

| ID | Type | Spec | Preconditions | Steps | Expected | Automation | Skip reason |
|---|---|---|---|---|---|---|---|
| CR-TC-091 | normal | Step visibility, retry and abandon (no scenario) | A run passing through the steps | Read run state after each step | Each step reports exactly one of pending, running, ok, failed | integration | - |
| CR-TC-092 | error | Step visibility, retry and abandon / Retry | Step "deploy host 2" failed | Read the step, then retry | The step shows failed with a reason and a retry button; earlier steps are not rerun after retry (Mock NC reissue/getInfo counts and Mock CF counts unchanged) | integration | - |
| CR-TC-093 | boundary | Step visibility, retry and abandon / Retry | Step failed; steps ok | Inspect which steps offer retry | Only the failed step offers retry; ok and pending steps do not | integration | - |
| CR-TC-094 | normal | Step visibility, retry and abandon / Abandon | Run waiting after timeout, CNAME created by this run | Abandon | Run stops; Mock CF receives one delete for the recorded id; run state ABANDONED | integration | - |
| CR-TC-095 | boundary | Step visibility, retry and abandon / Abandon | Abandon before any CNAME was written | Abandon | Run stops; Mock CF log empty (no delete) | integration | - |
| CR-TC-096 | boundary | Step visibility, retry and abandon / Abandon | Abandon from each non-terminal state | Abandon in each | Abandon is available and stops the run in every non-terminal state; CNAME deleted when one was created | integration | - |
| CR-TC-097 | error | Step visibility, retry and abandon / Abandon | Mock CF delete fails during abandon | Abandon | [Rev2 2026-12-18] A warning is shown and the run is still abandoned (state ABANDONED, no further steps run); the failed delete is not reported as a failed run (Clarifications). The user may retry the deletion (Clarifications 2): the retry is offered, see CR-TC-209 and 210 | integration | - |

## 12. Requirement: Expiry reminder

Fake clock and a notification spy. Days remaining = floor((notAfter - now) / 24 h), elapsed time, not calendar days; 0 or less means expired (Clarifications). Only the once-per-day limit uses the local-time day boundary.

| ID | Type | Spec | Preconditions | Steps | Expected | Automation | Skip reason |
|---|---|---|---|---|---|---|---|
| CR-TC-098 | boundary | Expiry reminder / (no scenario; 31 days) | Exactly 744 hours (31 x 24 h) remain, floor = 31 | Run the check | [Rev 2026-12-18] No notification | unit | - |
| CR-TC-099 | boundary | Expiry reminder / Exactly 30 days | Exactly 720 hours (30 x 24 h) remain, floor = 30 | Run the check | [Rev 2026-12-18] One notification is sent, not labelled expired | unit | - |
| CR-TC-100 | boundary | Expiry reminder (no scenario; 29 days) | 29 days remaining | Run the check | One notification | unit | - |
| CR-TC-101 | boundary | Expiry reminder (no scenario; 0 days) | Exactly 12 hours remain (floor = 0) | Run the check | [Rev3 2026-12-18] Days remaining is 0 and the certificate has not expired: one notification with the text "expires today", not "expired" (product ruling; spec scenario "Zero days"). At exactly 0 ms remaining and after expiry the text is "expired" (CR-TC-102) | unit | - |
| CR-TC-102 | boundary | Reminder while locked or expired / Expired | 1 day after expiry (-1 days remaining) | Run the check | One notification labelled expired | unit | - |
| CR-TC-103 | normal | Expiry reminder / Twice in a day | 20 days remaining | Run the check twice on the same local day | Exactly one notification in total | unit | - |
| CR-TC-104 | boundary | Expiry reminder / Twice in a day | Same | Check at 00:01 local and again next day at 00:01 local | One notification per local day: two in total | unit | - |
| CR-TC-105 | boundary | Expiry reminder (no scenario) | Process time zone set so that the local day differs from the UTC day; checks at 23:59 and 00:01 local | Run the check at both times | Day boundary is local time: a notification is sent at each if they fall on different local days; not sent if both fall on the same local day (even when UTC days differ) | unit | - |
| CR-TC-106 | regression | Expiry reminder / Twice in a day | Notification sent; restart the app (new check runner, same stored data) on the same day | Check again | No second notification on that day (the date of the last notification survives restart; design.md only states this, the spec states once per day) | integration | - |
| CR-TC-107 | normal | Expiry reminder / No certificate | No certificate stored | Run the check | Nothing is shown and nothing is sent | unit | - |
| CR-TC-108 | normal | Expiry reminder (no scenario) | meta.json present with expiry date; app locked; secrets store unreadable | Run the check | Date is read from meta.json; no secret/private key read attempted (cipher spy has zero calls) | integration | - |
| CR-TC-109 | boundary | Expiry reminder (no scenario) | Expired certificate, check twice on the same day | Run | [Rev2 2026-12-18] Exactly one notification, labelled expired, for the two checks (Clarifications 2: "The daily reminder rule applies after expiry too"). Next-day and restart variants: CR-TC-212 and 213 | unit | - |

## 13. Requirement: No secret leakage

Credentials in tests are fictional canary strings (for example `NC-KEY-CANARY-1`, `CF-TOKEN-CANARY-1`).

| ID | Type | Spec | Preconditions | Steps | Expected | Automation | Skip reason |
|---|---|---|---|---|---|---|---|
| CR-TC-110 | error | No secret leakage / Failed API call (Namecheap) | Mock NC fails with a message that contains the API key canary | Run the step | Logs and UI/IPC response contain `[REDACTED]` and not the canary | integration | - |
| CR-TC-111 | error | No secret leakage / Failed API call (Cloudflare) | Mock CF error message contains the token canary | Run the step | Logs and UI show `[REDACTED]`; canary absent | integration | - |
| CR-TC-112 | error | No secret leakage / Failed API call (SSH) | Mock SSH error message contains the passphrase canary and key material | Deploy | Logs and UI show `[REDACTED]`; neither canary nor a private-key PEM block appears | integration | - |
| CR-TC-113 | error | No secret leakage (private key content) | Error message contains the PEM body of the generated key | Trigger the error | PEM content absent from logs, UI and IPC responses | integration | - |
| CR-TC-114 | regression | No secret leakage (no scenario) | Full run with logging captured | Run end to end | No Namecheap request URL and no request body appears in any log line (log lines may name the command, certificate id, outcome only) | integration | - |
| CR-TC-115 | regression | No secret leakage (no scenario) | Full run; capture all IPC responses | Run | None contains the Namecheap key, token, SSH keys, passphrases or private-key content | integration | - |
| CR-TC-116 | boundary | No secret leakage (no scenario) | Canary appears twice in one message, in URL-encoded form, and as a substring of a longer word | Trigger the error | [Rev 2026-12-18] Split: (a) the plain canary appearing twice in one message: both occurrences replaced, canary absent from logs and UI/IPC (No secret leakage: no credentials "including inside error messages"). (b) URL-encoded form and substring-of-longer-word: not asserted, spec silent (TBD, OQ-14); record observed behaviour | unit | - |
| CR-TC-117 | normal | No secret leakage (no scenario) | Configuration page; saved secrets | Read configuration through IPC | Secret values are masked in the response (tasks.md 2.1) | integration | - |

## 14. Requirement: Chain trust

| ID | Type | Spec | Preconditions | Steps | Expected | Automation | Skip reason |
|---|---|---|---|---|---|---|---|
| CR-TC-118 | error | Chain trust / Unknown root | Valid chain ending in a root not in the injected roots | Verify | Verification fails; distribution does not start | integration | - |
| CR-TC-119 | normal | Chain trust (no scenario) | Last certificate's issuer is in the injected roots | Verify | Accepted | unit | - |
| CR-TC-120 | boundary | Chain trust (no scenario) | Chain whose last certificate is itself in the root list (self-signed root included) | Verify | Accepted | unit | - |
| CR-TC-121 | boundary | Chain trust (no scenario) | Verification called without injected roots | Call with defaults | The root list used is the runtime built-in list (`tls.rootCertificates`); a test-CA chain is therefore rejected | unit | - [UA2 2026-12-19] Now: only the rejection of a test-CA chain against the built-in list and the built-in list content are asserted. Was: also asserted that the chain check (`precheckChain`) accepts a built-in root and rejects the test chain; that function is removed (spec: Certificate chain check removed). "A built-in root is accepted" has no remaining entry point: NOT ASSERTED (TBD). |
| CR-TC-122 | boundary | Chain trust (no scenario) | A root with the same subject name as a listed root but a different key | Verify | [Rev2 2026-12-18] Fails: chain-to-root matching uses signature and issuer name (Clarifications 2), and the signature does not verify against the impostor's key. Name-mismatch counterpart: CR-TC-211 | unit | - |

## 15. Requirement: Waiting actions

| ID | Type | Spec | Preconditions | Steps | Expected | Automation | Skip reason |
|---|---|---|---|---|---|---|---|
| CR-TC-123 | normal | Waiting actions / Keep waiting | Timed out after 60 minutes, still pending | Choose keep waiting; advance 59:59 then 60:01 | [Rev2 2026-12-18] Polling resumes; it continues for another 60 minutes, then times out again with the two actions offered; the new window restarts the polling rhythm (see CR-TC-214 and 215) | integration | - |
| CR-TC-124 | normal | Waiting actions / Keep waiting | Same; Mock NC returns issued 10 minutes after resuming | Keep waiting | Issuance detected; run proceeds | integration | - |
| CR-TC-125 | normal | Waiting actions / Re-trigger with changed target | Stored record created by this run; Mock NC editDCVMethod returns a different Target | Choose re-trigger validation | editDCVMethod called once; stored HostName/Target replaced; old recorded record deleted by id; new CNAME created with the new target; new id stored | integration | - |
| CR-TC-126 | boundary | Waiting actions (no scenario) | editDCVMethod returns same HostName and Target | Re-trigger | Stored values unchanged; Mock CF log has no delete/create | integration | - |
| CR-TC-127 | boundary | Waiting actions (no scenario) | editDCVMethod returns same Target but different HostName | Re-trigger | Treated as changed ("HostName or Target differs"): stored values replaced, record rewritten | integration | - |
| CR-TC-128 | error | Waiting actions (no scenario) | editDCVMethod response lacks HostName | Re-trigger | Explicit parser error; stored values and Mock CF unchanged | integration | - |

## 16. Requirement: Ambiguous reissue choice

| ID | Type | Spec | Preconditions | Steps | Expected | Automation | Skip reason |
|---|---|---|---|---|---|---|---|
| CR-TC-129 | normal | Ambiguous reissue choice (no scenario) | State undetermined (CR-TC-012 start) | Open the run page | Page offers "send reissue" and "abandon"; Mock NC receives nothing further until a choice is made (wait across a 10 minute fake clock) | integration | - |
| CR-TC-130 | normal | Ambiguous reissue choice / Send | Same | Choose send reissue | Exactly one reissue call is made | integration | - |
| CR-TC-131 | boundary | Ambiguous reissue choice / Send | Same | Choose send reissue twice quickly (double click) | Still exactly one new reissue call | integration | - |
| CR-TC-132 | normal | Ambiguous reissue choice / Abandon | Same; a CNAME (created by this run) exists | Choose abandon | No call to Mock NC; run abandoned; CNAME deleted by id in Mock CF | integration | - |
| CR-TC-133 | boundary | Ambiguous reissue choice / Abandon | Same; no CNAME exists | Choose abandon | No call to Mock NC and none to Mock CF | integration | - |

## 17. Requirement: Command confirmation

[UA3 2026-12-19] Location note: the command confirmation section ("Confirm commands", cards, "Confirm these commands", "Confirmed.", "Copy commands for <host name>") is now in the "Deployment targets" tab (was: the Configuration page/tab); confirmation rules (digest, new confirmation after a change) are unchanged.

| ID | Type | Spec | Preconditions | Steps | Expected | Automation | Skip reason |
|---|---|---|---|---|---|---|---|
| CR-TC-134 | error | Command confirmation / Unconfirmed host | Host with commands not confirmed | Reach the deploy step | Deploy step for that host is blocked; Mock SSH has no connection from the tool to that host | integration | - |
| CR-TC-135 | normal | Command confirmation (no scenario) | Host with commands; confirm | Confirm, then deploy | Stored confirmation is a digest of the confirmed content; deploy proceeds | integration | - |
| CR-TC-136 | regression | Command confirmation / Unconfirmed host | Two hosts, one confirmed, one not | Run | Confirmed host deployed; unconfirmed host untouched and its step blocked (run not DONE) | integration | - |
| CR-TC-137 | normal | Command confirmation (no scenario) | Host paths and commands | Open the confirmation view ([UA3 2026-12-19] was: Configuration tab; now the "Deployment targets" tab) | Commands shown in full (no truncation); visual check | manual-skipped | UI rendering; verify once the UI exists |

## 18. Requirement: Reused records are not deleted

| ID | Type | Spec | Preconditions | Steps | Expected | Automation | Skip reason |
|---|---|---|---|---|---|---|---|
| CR-TC-138 | regression | Reused records are not deleted / Reused record | Mock CF has a CNAME with identical content; the run reuses it | Run through cleanup after issuance | Mock CF log has no delete; the record remains | integration | - |
| CR-TC-139 | regression | Reused records are not deleted (abandon) | Same, run abandoned | Abandon | No delete for the reused record; record remains | integration | - |
| CR-TC-140 | normal | Reused records are not deleted (no scenario) | A record created by this run | Cleanup, and separately abandon | Deleted in both cases, by stored id | integration | - |
| CR-TC-141 | boundary | Reused records are not deleted (no scenario) | Another record with the same name as the reused one is added to Mock CF after reuse | Cleanup | Still no delete (only records created by this tool whose id was stored) | integration | - |

## 19. Requirement: API error mapping

| ID | Type | Spec | Preconditions | Steps | Expected | Automation | Skip reason |
|---|---|---|---|---|---|---|---|
| CR-TC-142 | error | API error mapping / Bad token | Mock CF answers `success=false` with an authentication error code and message | Run the DNS step | Step fails with that Cloudflare code and message; no credentials in the text | integration | - |
| CR-TC-143 | error | API error mapping (no scenario) | Mock CF answers success=false for an unknown zone id | Run | Typed error with the Cloudflare code and message | integration | - |
| CR-TC-144 | error | API error mapping (no scenario) | Mock NC answers an error response (Status not OK, error number and text, fictional) | Run reissue | Typed error carrying the Namecheap error number and text; no credentials | integration | - |
| CR-TC-145 | boundary | API error mapping (no scenario) | Mock CF answers HTTP 429 | Run | Fails as a typed error (design.md says retryable; spec states only typed error) | integration | - |

## 20. Requirement: Reminder while locked or expired

| ID | Type | Spec | Preconditions | Steps | Expected | Automation | Skip reason |
|---|---|---|---|---|---|---|---|
| CR-TC-146 | normal | Reminder while locked or expired / Locked | App locked; 20 days remain | Run the check | A notification is sent [DE 2026-12-20] The first expiry check runs right after every successful unlock (not at application start and not while locked); the test calls the after-unlock hook, with a control that application start alone sends nothing. was: the check ran in the application-start path with the app locked. | integration | - |
| CR-TC-147 | boundary | Reminder while locked or expired (no scenario) | Locked; expired | Run | Notification labelled expired is sent while locked [DE 2026-12-20] Same change: the notification is sent by the after-unlock check; nothing is sent while locked. was: sent while locked. | integration | - |

## 21. Requirement: Bare domain warning

| ID | Type | Spec | Preconditions | Steps | Expected | Automation | Skip reason |
|---|---|---|---|---|---|---|---|
| CR-TC-148 | regression | Bare domain warning / No bare domain | Valid certificate with names `*.example.com` only | Verify and run | A warning is shown; the run continues and reaches deployment | integration | - |
| CR-TC-149 | normal | Bare domain warning (no scenario) | Certificate with names `*.example.com` and `example.com` | Verify | No warning | unit | - |

## 22. Requirement: Deployment edge cases

| ID | Type | Spec | Preconditions | Steps | Expected | Automation | Skip reason |
|---|---|---|---|---|---|---|---|
| CR-TC-150 | error | Deployment edge cases / Owner change fails | Owner configured; Mock SSH chown fails | Deploy | Host failed; no target file replaced (old content in both targets) | integration | - |
| CR-TC-151 | error | Deployment edge cases / Owner change fails | Group configured; chgrp fails | Deploy | Same as above (owner or group) | integration | - |
| CR-TC-152 | normal | Deployment edge cases / Jump-host target | Host reached only through a jump host; TLS endpoint unreachable from this computer | Deploy | No TLS handshake attempted; the check shows "not checked" instead of failing | integration | - |
| CR-TC-153 | normal | Deployment edge cases / Jump-host target | Same; status command exits 0 | Deploy | The host is verified by the status command | integration | - |
| CR-TC-154 | error | Deployment edge cases / Jump-host target | Same; status command exits 1 | Deploy | The host is failed (status still decides) | integration | - |
| CR-TC-155 | normal | Deployment edge cases (no scenario) | Jump-host target with real routing | Deploy to a real jump-host target | TLS check shows "not checked" | manual-skipped | Needs real jump host and hosts; no real SSH is used in this plan |

## 23. Requirement: Out of scope

The scenario "Expired" sits under this Requirement in the spec file; by product decision it is mapped here as written.

| ID | Type | Spec | Preconditions | Steps | Expected | Automation | Skip reason |
|---|---|---|---|---|---|---|---|
| CR-TC-156 | normal | Out of scope / Direct calls only | Environment with a proxy/egress-host setting present | Make a Namecheap request | The client connects directly to the Mock NC address (no proxy/egress hop, no egress-host config key honoured) | integration | - |
| CR-TC-157 | normal | Out of scope / Expired | Certificate expired | Run the check | A notification labelled expired is sent [DE 2026-12-20] Test uses the after-unlock path (was: application-start path). | unit | - |

## 24. Requirement: Ambiguous reissue detection

| ID | Type | Spec | Preconditions | Steps | Expected | Automation | Skip reason |
|---|---|---|---|---|---|---|---|
| CR-TC-158 | error | Ambiguous reissue detection / No replacement found | Resuming in reissue-sending; Mock NC getInfo of the old certificate shows no replacement | Resume | Page offers "send reissue" and "abandon"; no reissue request is made until a choice | integration | - |
| CR-TC-159 | boundary | Ambiguous reissue detection (no scenario) | getInfo on the old certificate fails with a Namecheap error during detection | Resume | [Rev 2026-12-18] No replacement can be detected, so the page offers "send reissue" and "abandon" and no reissue request is made until one is chosen (Requirement "Ambiguous reissue detection") | integration | - |

## 25. Requirement: Re-trigger with reused record

| ID | Type | Spec | Preconditions | Steps | Expected | Automation | Skip reason |
|---|---|---|---|---|---|---|---|
| CR-TC-160 | regression | Re-trigger with reused record / Reused record then changed target | Stored record was reused; editDCVMethod returns the same HostName with a different Target (and, as variant, a changed HostName) | Re-trigger | [Rev3 2026-12-18] Same HostName: the step fails with a conflict showing both values; nothing is written (no create, no delete, no update); the reused record is untouched. Changed HostName: a new record is created, the reused one untouched, the new id stored as created by this run (Requirement "Re-trigger with reused record" and Scenario "Reused record, same name, changed target") | integration | - |
| CR-TC-161 | normal | Re-trigger with reused record (no scenario) | Continue; later cleanup | Cleanup | Only the new record is deleted; the reused one remains | integration | - |

## 26. Requirement: Parser strictness

| ID | Type | Spec | Preconditions | Steps | Expected | Automation | Skip reason |
|---|---|---|---|---|---|---|---|
| CR-TC-162 | error | Parser strictness / Unexpected XML | Each fixture (reissue, getInfo, editDCVMethod) with one required element removed in turn | Parse each variant | Each fails with an error naming the removed element | unit | - |
| CR-TC-163 | error | Parser strictness (no scenario) | Fixtures with elements nested differently | Parse | Explicit error | unit | - |
| CR-TC-164 | error | Parser strictness (no scenario) | Fixtures with an empty value for each required element | Parse | Explicit error; no default substituted | unit | - |
| CR-TC-165 | regression | Parser strictness (no scenario) | Any of the above | Check results | No default value (empty string, 0, "ACTIVE") is returned in any failing case (assert the parser throws and returns nothing) | unit | - |
| CR-TC-166 | error | Parser strictness (no scenario) | Non-XML body (HTML error page) | Parse | Explicit error | unit | - |

## 27. Requirement: Relative record name

| ID | Type | Spec | Preconditions | Steps | Expected | Automation | Skip reason |
|---|---|---|---|---|---|---|---|
| CR-TC-167 | normal | Relative record name / Relative HostName | HostName `_abc123` (relative); zone `example.com` | Create record | Cloudflare record name is `_abc123.example.com` | integration | - |
| CR-TC-168 | boundary | Relative record name (no scenario) | HostName already ends with the zone name (`_abc123.example.com`) | Create | Name is not doubled; stays `_abc123.example.com` | integration | - |
| CR-TC-169 | boundary | Relative record name (no scenario) | Sub-zone-like name `_abc123.sub` | Create | Zone name appended: `_abc123.sub.example.com` | integration | - |

## 28. Requirement: Unverified implementation notice

| ID | Type | Spec | Preconditions | Steps | Expected | Automation | Skip reason |
|---|---|---|---|---|---|---|---|
| CR-TC-170 | normal | Unverified implementation notice / Chain precheck | Fixture of the currently deployed chain (test chain with injected roots) leading to a listed root | Run the precheck with the same verification code | It reports that the chain ends in the root list | unit | - [UA2 2026-12-19] Replaced: the pasted-chain check is removed. Now: a downloaded chain that leads to a listed root (or whose last certificate is a listed root) passes the download verification, and `precheckChain` is neither exported nor registered as a tool action. Was: precheck reports `endsInRoot` true. |
| CR-TC-171 | error | Unverified implementation notice / Chain precheck | Chain not leading to the list | Run precheck | It reports that the chain does not end in the root list | unit | - [UA2 2026-12-19] Replaced: now the download verification fails with a "not in the trusted root list" reason for a chain not leading to the list, for an empty root list and for a chain whose links do not match. Was: precheck reports `endsInRoot` false. |
| CR-TC-172 | normal | Unverified implementation notice (no scenario) | Unverified fixtures only | Produce the change report | Reported as "implemented against assumed response shapes" | unit | - |
| CR-TC-173 | normal | Unverified implementation notice / Chain precheck | The real currently deployed chain | Run precheck (U11) | Reports whether it ends in the built-in root list | manual-skipped | Needs the real deployed chain from the owner; no real host is contacted in this plan [UA2 2026-12-19] Obsolete: the chain check (precheck) is removed. U11 can only be answered by the first real run, which stops at the download verification if the chain is not trusted (spec: Consequence recorded). |

## 29. Requirement: Target hosts protected

| ID | Type | Spec | Preconditions | Steps | Expected | Automation | Skip reason |
|---|---|---|---|---|---|---|---|
| CR-TC-174 | error | Target hosts protected / Delete running target | Active run with host H as target | Delete host H | Deletion is refused; host remains in the inventory | integration | - |
| CR-TC-175 | boundary | Target hosts protected / Delete running target | Run DONE, then ABANDONED; delete H each time | Delete | Deletion allowed (the spec only protects targets of a running run) | integration | - |
| CR-TC-176 | regression | Target hosts protected / Delete running target | Active run; delete a host that is not a target | Delete | Deletion allowed | integration | - |
| CR-TC-177 | normal | Target hosts protected / Commands changed after confirmation | Host confirmed; change one character of a command | Reach deploy | The digest differs and the host must be reconfirmed before deploy; deploy blocked until then; Mock SSH has no connection | integration | - |
| CR-TC-178 | boundary | Target hosts protected / Commands changed after confirmation | Change then change back to the original text | Reach deploy | The digest equals the stored one again; no reconfirmation needed (digest comparison) | unit | - |
| CR-TC-179 | normal | Target hosts protected / Holds per user action | Run waiting for the user; user then retries | Check hold count before and after | No hold while waiting; one new hold after the retry | integration | - |

## 30. Cross-change regression (password-protection)

| ID | Type | Spec | Preconditions | Steps | Expected | Automation | Skip reason |
|---|---|---|---|---|---|---|---|
| CR-TC-180 | regression | Cert private keys after reset (password-protection) / Run after reset | Reset done (new cipher key); old keys unreadable | Start a run | [Rev2 2026-12-18] A new key is generated, a notice says old keys are unreadable; the run proceeds (re-checked against "Cert private keys after reset" and "Reset": private keys of stored certificates are unreadable after reset) [DE 2026-12-20] Harness reset keeps the files; the real reset erases the certificate folder (see PW-TC-140 note). | integration | - |
| CR-TC-181 | regression | Runs in progress at reset (password-protection) / Resume after reset | Run in progress with its key generated; then reset | Resume | [Rev2 2026-12-18] Only abandon is offered (no retry, no resume of steps) [DE 2026-12-20] Same limit as CR-TC-180. | integration | - |
| CR-TC-182 | regression | Runs in progress at reset (password-protection) / Push after reset | Reset done; current version exists | Try to deploy the current version to a new host | [Rev2 2026-12-18] Refused until the next reissue; no SSH connection to the new host [DE 2026-12-20] Same limit as CR-TC-180. | integration | - |
| CR-TC-183 | regression | Expiry reminder (no scenario) | Reset done; meta.json kept | Run the check | [DE 2026-12-20] After a real reset the certificate metadata is erased, so the reminder finds nothing and stays quiet (state "none"). The old test (reminder works from meta.json after a reset) only ran on a harness whose reset kept the files and is not asserted as product behavior any more. was: Reminder still works from meta.json. | unit | - |

## 31. Manual and skipped list

Nothing in this list is executed in the automated suite. Each needs owner credentials or real infrastructure that this plan does not use.

| ID | Type | Spec | Preconditions | Steps | Expected | Automation | Skip reason |
|---|---|---|---|---|---|---|---|
| CR-TC-184 | normal | Sandbox fixtures first / Fixtures exist | Owner sandbox credentials, allowlisted IPv4 | Capture raw responses for getInfo (with and without the certificate flag), reissue with DNS validation, editDCVMethod; replace identifiers with fictional values | Real captured fixtures replace the unverified ones; U1 to U11 answers recorded | manual-skipped | Needs real Namecheap sandbox and owner credentials |
| CR-TC-185 | normal | Unverified implementation notice (no scenario) | Captured fixtures, U1 to U11 filled in | Review before production | Fixtures captured; U1 to U11 filled; the change is no longer reported as "implemented against assumed response shapes" | manual-skipped | Requires U1-U11 confirmation by the owner |
| CR-TC-186 | normal | Download and verification / Normal issuance | Owner Namecheap production API enabled, allowlisted IPv4, real zone | One real renewal | Reissue, DNS record, issuance, download, verification complete | manual-skipped | Real Namecheap production; owner credentials; no real service is contacted here |
| CR-TC-187 | normal | DNS validation record / Create | Real Cloudflare token and zone id | Create and delete a CNAME for the DCV name | Record created DNS-only with TTL 60 and deleted by id | manual-skipped | Real Cloudflare; owner token |
| CR-TC-188 | normal | Distribution / Permissions | Real SSH hosts | Deploy to real hosts | Modes and services as per automated cases | manual-skipped | Real SSH hosts; no real host is contacted |

## 32. Cases added for the Clarifications requirement (first revision)

Source for every expectation below is Requirement "Clarifications" (and the requirement text it refines) in `specs/cert-renew/spec.md`.

| ID | Type | Spec | Preconditions | Steps | Expected | Automation | Skip reason |
|---|---|---|---|---|---|---|---|
| CR-TC-189 | normal | Clarifications (status strings) | Mock NC answers `PURCHASED` on every poll | Poll for 3 intervals | Status is treated as pending: polling continues on schedule, no unknown-status stop, nothing stored | integration | - |
| CR-TC-190 | normal | Clarifications (status strings) | Mock NC answers `ACTIVE` on the 2nd poll | Poll | Status is treated as issued: polling stops after the 2nd poll and the run moves to download and verification | integration | - |
| CR-TC-191 | boundary | Clarifications (status strings) | Mock NC answers `active` (lowercase), and in a second run `Active` | Poll | Both are treated as issued (case-insensitive) | unit | - |
| CR-TC-192 | boundary | Clarifications (60-minute window from first poll) | The run reached the waiting step 10 minutes (fake clock) before the first poll is made; Mock NC always `PURCHASED` | Record the first poll time P; advance to P + 59:59 and then P + 60:01 | Still polling at P + 59:59; timeout state at P + 60:01. The timeout is not reached at run-waiting-start + 60:00 (that instant is P + 50:00 and polling must still run) | integration | - |
| CR-TC-193 | boundary | Clarifications / Zero days | notAfter minus now = 23 h 59 m 59 s | Run the reminder check | [Rev3 2026-12-18] Days remaining is 0; one notification with the text "expires today", not "expired" (Scenario "Zero days": less than 24 hours remain and the certificate has not expired) | unit | - |
| CR-TC-194 | boundary | Clarifications (days remaining arithmetic) | notAfter minus now = exactly 24 h | Run the reminder check | Days remaining is 1; one notification (30 or fewer days) not labelled expired | unit | - |
| CR-TC-195 | boundary | Clarifications (days remaining arithmetic) | notAfter minus now = 31 days minus 1 s | Run the reminder check | floor gives 30; one notification (30 included), not labelled expired | unit | - |
| CR-TC-196 | boundary | Clarifications (expired boundary) | (a) now equals notAfter; (b) now is notAfter plus 1 s; (c) now is notAfter plus 25 h | Run the check for each | Days remaining is 0 for (a), -1 for (b), -2 for (c); each sends one notification labelled expired (0 or less means expired) | unit | - |
| CR-TC-197 | boundary | Clarifications (file modes) | Mock SSH records the mode at creation of each temporary file; no modes configured | Deploy | The temporary certificate file is created with 0644 and the temporary key file with 0600 (not created wider and chmodded later) | integration | - |
| CR-TC-198 | error | Clarifications (multi-service failure restore) | Services A and B on one host; A reload and status pass; B reload runs and B status exits 1 | Deploy | Both target files restored to old content; A's reload-or-restart is run again (2 runs of A in the log); host failed with host and service B named | integration | - |
| CR-TC-199 | error | Clarifications (multi-service failure restore) | Services A, B, C; A and B pass; C status exits 1 | Deploy | Files restored; A and B each have 2 reload runs; host failed naming C; hosts already verified earlier are not touched | integration | - |
| CR-TC-200 | error | Clarifications (chain signature and issuer) | Chain where the leaf's signature verifies against the next certificate's key, but the leaf issuer name differs from the next certificate's subject name | Verify | Verification fails; distribution does not start (both signature and issuer name must match) | unit | - |
| CR-TC-201 | normal | Clarifications (first deployment without old files) | Host with no existing cert or key at the target paths; Mock SSH | Deploy | Files uploaded and renamed into place; no backup files are created (Mock SSH shows no copy-to-backup operation and no backup path exists) | integration | - |
| CR-TC-202 | error | Clarifications / First deployment failure | Same host without old files; services configured; status command exits 1 after reload | Deploy | [Rev2 2026-12-18] The new certificate and key files are removed from the target paths; host failed; after the removal no reload-or-restart command is run (the log contains exactly one reload run, the one before the status check) (Clarifications 2) | integration | - |
| CR-TC-203 | error | Clarifications / First deployment failure | Same host without old files; cert rename succeeds, key rename fails | Deploy | [Rev2 2026-12-18] Neither target path exists afterwards (the new cert is removed, no old file to restore); host failed; no reload-or-restart command is run at all (the rename failed before any reload, and none runs after the removal) | integration | - |
| CR-TC-204 | error | Clarifications (abandon CNAME delete failure) | Run in the ambiguous-reissue state with a CNAME created by this run; Mock CF delete returns an error | Choose abandon | [Rev2 2026-12-18] No call to Mock NC; a warning is shown; the run is abandoned; a retry of the deletion is offered (Clarifications 2) | integration | - |
| CR-TC-205 | regression | Clarifications (abandon CNAME delete failure) | Reused (not created) CNAME; abandon | Abandon | No delete is attempted, so no warning is shown for it; run abandoned (distinguishes the warning from the reused-record rule) | integration | - |
| CR-TC-206 | boundary | Clarifications (days remaining / reminder) | Clock set across a local daylight-saving change so that the elapsed time to notAfter is 24 h but the local calendar days differ by 2 | Run the check | Days remaining follows elapsed 24 h periods (value 1), not calendar days | unit | - |

## 33. Cases added for Requirement "Clarifications 2" and the password-protection hold rules (new in the second revision)

Source: Requirement "Clarifications 2" (and the text it refines) in `specs/cert-renew/spec.md`; for CR-TC-223 to 226 the Requirements "Running operations while locked", "Clarifications" and "Clarifications 2" in `password-protection/specs/app-lock/spec.md`. Times are fake-clock offsets from the first poll (t=0) unless stated.

| ID | Type | Spec | Preconditions | Steps | Expected | Automation | Skip reason |
|---|---|---|---|---|---|---|---|
| CR-TC-207 | boundary | Clarifications 2 / Poll at the boundary | Mock NC answers `PURCHASED` until the poll made at exactly 60:00 after the first poll, where it answers `ACTIVE` | Advance the clock to 60:00 | [Rev2 2026-12-18] A poll attempt is made at exactly 60:00; its `ACTIVE` answer counts: the run proceeds to download and verification and does not enter the timeout state | integration | - |
| CR-TC-208 | boundary | Clarifications 2 (poll at exactly 60:00) | Mock NC always `PURCHASED` | Advance the clock to 60:00, then to 60:01 | [Rev2 2026-12-18] A poll attempt is made at exactly 60:00 (it is not skipped); it answers `PURCHASED`; only after that attempt the run enters the timeout state with the CNAME kept and the two actions offered; no poll is made after 60:00 | integration | - |
| CR-TC-209 | normal | Clarifications 2 (abandon CNAME delete retry) | Run abandoned after Mock CF delete failed (CR-TC-097 state); Mock CF delete now succeeds | Retry the CNAME deletion | [Rev2 2026-12-18] Exactly one more delete request, for the stored record id; it succeeds; the warning is cleared; the run stays ABANDONED; no other step runs | integration | - |
| CR-TC-210 | error | Clarifications 2 (abandon CNAME delete retry) | Same; Mock CF delete fails again on the retry | Retry the deletion | [Rev2 2026-12-18] The warning is still shown, the run stays ABANDONED, and the deletion can be retried again. The exact warning text is not stated in the spec (TBD, not blocking) | integration | - |
| CR-TC-211 | error | Clarifications 2 (chain to root) | The last certificate is signed by the key of a listed root, but its issuer name matches no listed root's subject name | Verify | [Rev2 2026-12-18] Verification fails; distribution does not start (root matching also requires the issuer name) | unit | - [UA2 2026-12-19] The extra assertion on `precheckChain` was dropped (function removed); the verification failure assertion stays. |
| CR-TC-212 | boundary | Clarifications 2 (reminder after expiry) | Expired certificate; notification spy | Check at 10:00 local on day D and again at 10:00 local on day D+1 | [Rev2 2026-12-18] One notification labelled expired on each of the two days (two in total) | unit | - |
| CR-TC-213 | regression | Clarifications 2 (reminder after expiry) | Expired certificate; notification sent on day D; restart the app, same stored data | Check again on day D | [Rev2 2026-12-18] No second notification on day D (the once-per-day limit applies after expiry and survives restart) | integration | - |
| CR-TC-214 | boundary | Clarifications 2 (keep waiting restarts rhythm) | Timed out after 60 minutes; Mock NC always `PURCHASED`; fake clock; record poll times | Choose keep waiting; advance 10 minutes | [Rev2 2026-12-18] In the first 5 minutes after the action polls are 30 s apart; after 5 minutes polls are 2 minutes apart (the rhythm starts again from 30 s, not continuing at 2 minutes) | integration | - |
| CR-TC-215 | boundary | Clarifications 2 (keep waiting restarts rhythm) | As above, timed out a second time after the first keep waiting | Choose keep waiting again; advance 10 minutes | [Rev2 2026-12-18] Again 30 s intervals for the first 5 minutes, then 2 minutes; the new window is 60 minutes long | integration | - |
| CR-TC-216 | error | Clarifications 2 (pre-check counts as service failure) | Host with one service whose pre-check exits non-zero | Deploy | [Rev2 2026-12-18] The failure is recorded as a failure of that service on that host (not of the files step); both files restored to old content; no reload-or-restart run; host failed | integration | - |
| CR-TC-217 | error | Clarifications 2 (first deployment, no reload) | Host without old files; service pre-check exits non-zero | Deploy | [Rev2 2026-12-18] The new certificate and key are removed from the target paths; no backups exist; no reload-or-restart command is run; host failed | integration | - |
| CR-TC-218 | error | Clarifications 2 (first deployment, no reload) | Host without old files; services A and B; A reload and status pass; B status exits 1 | Deploy | [Rev2 2026-12-18] New files removed; host failed naming B; A's reload-or-restart is run exactly once (not run again after the removal); no reload-or-restart is run after the removal | integration | - |
| CR-TC-219 | boundary | Clarifications 2 (backup keeps original mode) | Old certificate file has mode 0600 (non-default, set in Mock SSH); no modes configured | Deploy | [Rev2 2026-12-18] The certificate backup has mode 0600, the mode of its original; the new certificate file is 0644 | integration | - |
| CR-TC-220 | normal | Clarifications 2 (backup keeps original mode) | Old certificate 0644 and old key 0600 | Deploy | [Rev2 2026-12-18] Certificate backup 0644; key backup 0600 | integration | - |
| CR-TC-221 | boundary | Clarifications 2 (configured mode applies to key only) | Key mode configured as 0640; old certificate 0644 | Deploy | [Rev2 2026-12-18] The new key file is 0640; the new certificate file is 0644 (the configured mode is not applied to the certificate); temporary certificate file created with 0644 | integration | - |
| CR-TC-222 | boundary | Clarifications 2 vs Distribution (backup mode conflict) | Old key file has mode 0640 | Deploy | [Rev2 2026-12-18] TBD, not asserted: Distribution says "key backup mode 0600", Clarifications 2 says backups keep the mode of their originals (0640). Record the observed backup mode (OQ-5); not blocking | integration | - |
| CR-TC-223 | boundary | Running operations while locked (password-protection) / Clarifications 2 | A cert run holds the session; app locks | During the hold, a call from a different caller (not the run) tries to read a secret, and the run's own call reads a secret | [Rev2 2026-12-18] The other caller receives "locked"; the run's own call reads the secret successfully | integration | - |
| CR-TC-224 | error | Running operations while locked (password-protection) | App locked; no run in progress | Start a cert run (and a retry of an older run) | [Rev2 2026-12-18] No new operation can start while locked: no state file created, no request in Mock NC or Mock CF logs | integration | - |
| CR-TC-225 | boundary | Running operations while locked (password-protection) / Hold timeout, Clarifications | Hold taken at time H while locked; fake clock | Read a secret at H + 1:59:59, then at H + 2:00:00 | [Rev2 2026-12-18] Read at 1:59:59 succeeds; at exactly 2:00:00 the key is wiped and the read fails with "locked" (2 hours or more; measured from the hold's start) | integration | - |
| CR-TC-226 | boundary | Running operations while locked (password-protection) / Clarifications 2 | Hold 1 taken at H, hold 2 taken at H + 1 h; locked; fake clock | Read a secret at H + 1:59:59 and at H + 2:00:00 | [Rev2 2026-12-18] The 2-hour limit counts from the earliest hold's start: read at H + 1:59:59 succeeds; at H + 2:00:00 the key is wiped and reads fail with "locked" although hold 2 is only 1 hour old | integration | - |

## Traceability

Rebuilt on 2026-12-18 (second revision) from the headings in the current `specs/cert-renew/spec.md`. Scenarios are listed under the Requirement heading where the file places them (three scenarios sit under a Requirement they do not obviously belong to, see OQ-11). "Req-level" lists cases that cover requirement text without a scenario. Password-protection requirements are covered as cross-change checks.

| Requirement | Scenario | Covering cases |
|---|---|---|
| Sandbox fixtures first | Fixtures exist | CR-TC-001, 002, 004, 184 (req-level: 003) |
| Local key and CSR | CSR local only | CR-TC-005 |
| Local key and CSR | Non-wildcard name | CR-TC-009, 010 (req-level: 006, 007, 008, 011) |
| Reissue is never sent twice | Restart before result | CR-TC-012, 015, 016 (req-level: 014) |
| Reissue is never sent twice | Replacement found | CR-TC-013 |
| DNS validation record | Create | CR-TC-017, 187 (req-level: 018, 023, 024, 025) |
| DNS validation record | Conflict | CR-TC-019 |
| DNS validation record | Missing reissue values | CR-TC-020, 021, 022 |
| Waiting for issuance | Timeout | CR-TC-029, 030, 192, 208 (req-level: 026, 027, 028, 031, 189, 190, 191, 207) |
| Waiting for issuance | Unknown status | CR-TC-032, 033, 034 |
| Download and verification | Normal issuance | CR-TC-035, 186 (req-level: 036, 037) |
| Download and verification | Mismatch | CR-TC-038 |
| Download and verification | Wrong name, expired or broken chain | CR-TC-039, 040, 041, 042, 043, 044, 045, 046, 200 |
| Download and verification | Cleanup failure | CR-TC-047, 048 |
| Per-host deployment configuration | Relative path | CR-TC-049, 050, 051 (req-level: 052, 053, 054) |
| Distribution | Key upload fails | CR-TC-056, 057 |
| Distribution | Second rename fails | CR-TC-058, 059 (first-deployment variant: 203) |
| Distribution | One host fails | CR-TC-065, 066 |
| Distribution | Permissions | CR-TC-060, 061, 063, 188 (req-level: 055, 062, 064, 067, 197, 219, 220, 221, 222) |
| Service reload and restore | No services | CR-TC-068 (req-level: 069, 070, 071, 073, 077, 078, 079, 198, 199, 218) |
| Service reload and restore | Pre-check fails | CR-TC-072, 216, 217 |
| Service reload and restore | Reload fails | CR-TC-074, 075 |
| Service reload and restore | Fingerprint mismatch | CR-TC-076 |
| Run completion and session hold | Partial | CR-TC-081, 082 (req-level: 080, 083, 084, 085, 086, 087; password-protection holds: 088, 089, 090) |
| Step visibility, retry and abandon | Retry | CR-TC-092, 093 (req-level: 091) |
| Step visibility, retry and abandon | Abandon | CR-TC-094, 095, 096, 097, 209, 210 |
| Expiry reminder | Exactly 30 days | CR-TC-099 (boundaries: 098, 100, 101, 194, 195) |
| Expiry reminder | Twice in a day | CR-TC-103, 104, 106 (req-level: 105, 108, 109, 183, 212, 213) |
| Expiry reminder | No certificate | CR-TC-107 |
| No secret leakage | Failed API call | CR-TC-110, 111, 112, 113, 116 (req-level: 114, 115, 117) |
| Chain trust | Unknown root | CR-TC-118 (req-level: 119, 120, 121, 122, 211) |
| Waiting actions | Keep waiting | CR-TC-123, 124, 214, 215 |
| Waiting actions | Re-trigger with changed target | CR-TC-125 (req-level: 126, 127, 128) |
| Ambiguous reissue choice | Send | CR-TC-130, 131 (req-level: 129) |
| Ambiguous reissue choice | Abandon | CR-TC-132, 133, 204 |
| Command confirmation | Unconfirmed host | CR-TC-134, 136 (req-level: 135, 137) |
| Reused records are not deleted | Reused record | CR-TC-138, 139 (req-level: 140, 141, 205) |
| API error mapping | Bad token | CR-TC-142 (req-level: 143, 144, 145) |
| Reminder while locked or expired | Locked | CR-TC-146 (req-level: 102, 147) |
| Bare domain warning | No bare domain | CR-TC-148 (req-level: 149) |
| Deployment edge cases | Owner change fails | CR-TC-150, 151 |
| Deployment edge cases | Jump-host target | CR-TC-152, 153, 154, 155 |
| Out of scope | Direct calls only | CR-TC-156 |
| Out of scope | Expired | CR-TC-157, 102, 196 |
| Ambiguous reissue detection | No replacement found | CR-TC-158 (req-level: 159) |
| Re-trigger with reused record | Reused record then changed target | CR-TC-160 (req-level: 161) |
| Parser strictness | Unexpected XML | CR-TC-162 (req-level: 163, 164, 165, 166) |
| Relative record name | Relative HostName | CR-TC-167 (req-level: 168, 169) |
| Unverified implementation notice | Chain precheck | CR-TC-170, 171, 173 (req-level: 172, 185) |
| Target hosts protected | Delete running target | CR-TC-174, 175, 176 |
| Target hosts protected | Commands changed after confirmation | CR-TC-177, 178 |
| Target hosts protected | Holds per user action | CR-TC-179 |
| Clarifications | Zero days | CR-TC-193, 196, 101, 206 |
| Clarifications | First deployment failure | CR-TC-202, 203, 217, 218 |
| Clarifications (no scenario: status strings) | - | CR-TC-034, 189, 190, 191 |
| Clarifications (no scenario: 60-minute window from first poll) | - | CR-TC-192 |
| Clarifications (no scenario: days remaining arithmetic, expired boundary) | - | CR-TC-098, 099, 100, 194, 195, 196, 206 |
| Clarifications (no scenario: cert 0644, key 0600) | - | CR-TC-062, 197 |
| Clarifications (no scenario: multi-service failure restore) | - | CR-TC-078, 198, 199 |
| Clarifications (no scenario: abandon CNAME delete failure) | - | CR-TC-097, 204 |
| Clarifications (no scenario: chain signature and issuer match) | - | CR-TC-043, 044, 122, 200 |
| Clarifications (no scenario: first deployment without old files) | - | CR-TC-201, 202, 203 |
| (password-protection) Cert private keys after reset | Run after reset | CR-TC-180 |
| (password-protection) Runs in progress at reset | Resume after reset | CR-TC-181 |
| (password-protection) Runs in progress at reset | Push after reset | CR-TC-182 |
| (password-protection) Reset | (rows for "Reset" scenarios are not owned by this change) | covered only through CR-TC-180, 183 |
| (password-protection) Running operations while locked | Hold | CR-TC-088, 223, 224 |
| (password-protection) Running operations while locked | After release | CR-TC-089 |
| (password-protection) Running operations while locked | Hold timeout | CR-TC-090, 225, 226 |
| Clarifications 2 | Poll at the boundary | CR-TC-207, 208 (and 031) |
| Clarifications 2 (no scenario: abandon CNAME delete retry) | - | CR-TC-097, 204, 209, 210 |
| Clarifications 2 (no scenario: chain-to-root signature and issuer name) | - | CR-TC-122, 211 |
| Clarifications 2 (no scenario: backup and configured modes) | - | CR-TC-061, 219, 220, 221, 222 |
| Clarifications 2 (no scenario: reminder after expiry) | - | CR-TC-109, 212, 213 |
| Clarifications 2 (no scenario: keep waiting restarts rhythm) | - | CR-TC-123, 214, 215 |
| Clarifications 2 (no scenario: failed pre-check is a service failure) | - | CR-TC-072, 078, 216 |
| Clarifications 2 (no scenario: no reload after first-deployment removal) | - | CR-TC-202, 203, 217, 218 |

Every Requirement and Scenario heading in the current `cert-renew/spec.md` (including "Clarifications 2" and its scenario "Poll at the boundary") appears above; Requirements with no scenario are covered by the req-level cases.

Gaps:

- Manual-skipped (real services or UI), so no automated coverage: CR-TC-002, 054, 137, 155, 173, 184, 185, 186, 187, 188 (credentials branch of "Fixtures exist", jump-host with real routing, chain precheck on the real deployed chain).
- Not asserted because the spec is silent or contradicts itself (marked TBD in the case): whitespace status variants (CR-TC-034, OQ-14); URL-encoded or substring credentials (CR-TC-116 (b), OQ-14); key backup mode when the original key is not 0600 (CR-TC-222, OQ-5); exact poll instants of the schedule (OQ-17); warning text after a failed abandon delete (CR-TC-210); reset while a run holds the session (OQ-18).
- Requirement "Out of scope" holds the scenario "Expired" and "Target hosts protected" holds two scenarios that read as belonging elsewhere (OQ-11); traceability follows the file as written.
- The password-protection scenarios not listed (setup, throttling, change password, scrypt parameters, erase warning, normalization) belong to that change and have no cases here.

## Resolved by spec (previously open questions)

- OQ-1 status strings: pending `PURCHASED`, issued `ACTIVE`, case-insensitive (cases 034, 189, 190, 191). Valid until sandbox capture (U3) says otherwise. (Clarifications)
- OQ-2 window start and boundary: the 60 minutes are measured from the first poll (case 192); the poll at exactly 60:00 is made and an `ACTIVE` answer then counts (Clarifications 2 and scenario "Poll at the boundary"; cases 207, 208, 031).
- OQ-3 days remaining: floor((notAfter - now) / 24 h); 0 or less is expired (Clarifications; cases 101, 193 to 196, 206).
- OQ-4 certificate mode: 0644; key 0600 (Clarifications; cases 062, 197).
- OQ-5 (partly): configured mode applies to the key only, certificate stays 0644; backups keep the mode of their originals (Clarifications 2; cases 061, 219, 220, 221). The remaining conflict is listed below.
- OQ-6 multi-service failure: files restored, every already-reloaded service reloaded again, host failed (Clarifications; cases 078, 198, 199).
- OQ-7 once per day after expiry: the daily reminder rule applies after expiry too (Clarifications 2; cases 109, 212, 213).
- OQ-8 abandon CNAME delete failure: warning, run still abandoned (Clarifications), and the user may retry the deletion (Clarifications 2; cases 097, 204, 209, 210).
- OQ-9 chain matching: signature and issuer name both required, also for chain-to-root (Clarifications and Clarifications 2, Requirement "Chain trust"; cases 043, 044, 122, 200, 211).
- OQ-10 detection failure: read as "no replacement can be detected", so the page asks the user (Requirement "Ambiguous reissue detection"; case 159).
- OQ-12 first deployment without old files: no backups; on failure the new files are removed (Clarifications; cases 201, 202, 203).
- OQ-13 keep waiting: restarts the polling rhythm, 30 s for 5 minutes then 2 minutes (Clarifications 2; cases 123, 214, 215).
- OQ-15 pre-check failure of a later service: counts as a failure of that service, files restored, no reload (Clarifications 2; cases 072, 078, 216).
- OQ-16 reload after first-deployment removal: no reload is run (Clarifications 2; cases 202, 203, 217, 218).

## Open questions for product

Only ambiguities in `specs/cert-renew/spec.md` and the password-protection hold rules. Per product: not assumed, marked TBD, not blocking.

- OQ-5 (remaining): Distribution says the key backup has mode 0600 without condition; Clarifications 2 says backups keep the mode of their originals. If the original key is not 0600 (for example 0640) which applies? CR-TC-222 records the observed mode and asserts nothing. Does a configured mode ever apply to the certificate backup? Not stated.
- OQ-11: spec.md placement: scenario "Expired" sits under Requirement "Out of scope" (mapped as written by product decision); scenarios "Commands changed after confirmation" and "Holds per user action" sit under "Target hosts protected". Behaviour is clear, only the placement looks accidental.
- OQ-14: Status strings with surrounding whitespace, and credentials that appear URL-encoded or inside a longer word in a log line: handled how? Affects CR-TC-034 (whitespace part) and CR-TC-116 (b).
- OQ-17: Exact poll instants: does the first poll happen at t=0 or after 30 s, and with 2-minute steps after 5:00 the schedule does not land on 60:00 by itself (5:00 + 27.5 steps); the spec only says the attempt at exactly 60:00 is included. Assertions use the 60:00 attempt, the 30 s and 2 min interval lengths, and never a full list of instants (CR-TC-026, 027, 207, 208, 214).
- OQ-18: A cert run that holds the session while the user resets (Reset is available while locked): is the run aborted at once, or does the hold keep the key until release? Not stated in either spec; no case asserts it.
- OQ-19: Warning text and count limit for a repeated failed CNAME delete retry after abandon (CR-TC-210 asserts only that the run stays abandoned and the retry stays available).
