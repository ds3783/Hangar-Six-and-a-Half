# Results run 2 (retest of D-UI-1, D-UI-2, D-UI-3, D-UI-4, D-UI-5) - change basic-ui

Run date 2026-12-18. Scratch copy of the then-current workspace: /tmp/qa-hangar-ui2.JQlH (`rsync -a --exclude /out --exclude /.vitest --exclude /dist`, node_modules kept). QA tests from docs/qa/basic-ui/tests/ copied to test/qa/ in that copy (same as run 1). Product gates were run in a second copy without test/qa (/tmp/qa-hangar-ui2-gates.8adw) so QA files do not influence them. Evidence: docs/qa/basic-ui/evidence/run2/.
No business code, openspec, or config touched. Controls (mutations) were applied only in the scratch copy and reverted.

## Retested cases

| ID | Defect | Result | How verified | Control (can still fail) | Evidence |
|---|---|---|---|---|---|
| UI-TC-062 | D-UI-1 | PASS | ui2-secrets "062 UI": Save clicked with empty input, role=alert error shown, status stays 'not set', input stays empty. 062b (channel rejects empty) also passes | Mutation: Save disabled when value is empty (old behaviour) -> 062 UI fails, 062b still passes | evidence/run2/ui2-secrets.log, controls.log |
| UI-TC-079 | D-UI-2 | PASS | ui2-logs 079b: month listed, zero operations -> 'No logs' shown. 079a (no months) passes | Mutation: the 'No logs' line for an empty month removed (old behaviour) -> 079b fails, 079a, 080a-c pass | evidence/run2/ui2-logs.log, controls.log |
| UI-TC-141 | D-UI-3 | PASS (re-render reading, per product ruling) | ui3-shell 141a: after 'Saved', re-render of the same mounted App: sidebar keeps f failed, status bar is 'Saved', not boom | 141b (true remount) still fails as in run 1 (status shows the startup failure again); it is outside the accepted reading and is reported as observation only, not counted. It shows the harness can fail | evidence/run2/ui3-shell.log |
| UI-TC-144 | D-UI-4 | PASS | ui3-hygiene: fixture holding an IPv6 address just outside 2001:db8::/32 (assembled at run time as db9) -> check fails and output names the value. UI-TC-143 (2001:db8::1 and the full-length db8 address) still pass | Mutation: IPv6 rule removed from .gitleaks.toml and the tracked-file test's IPv6 regex neutralised (old behaviour) -> 144 fails (both halves exit 0); foreign IPv4 control flagged both with and without | evidence/run2/ui3-hygiene.log, controls-hygiene.log |
| UI-TC-145 | D-UI-5 | PASS | ui3-hygiene: host.example.com passes; bare `{"address":"example.org"}` flagged (gitleaks rule non-example-hostname, exit 2); example.org inside an https URL flagged | Same mutation as 144: bare example.org no longer flagged (145 bare fails); URL form still flagged by the tracked-file test | evidence/run2/ui3-hygiene.log, controls-hygiene.log |

## Full regression of the QA suites (docs/qa/basic-ui/tests, 165 cases/tests in 11 files, per-file logs in evidence/run2/)

| Suite | Tests | Passed | Failed |
|---|---|---|---|
| ui1-shell | 13 | 13 | 0 |
| ui1-hosts | 27 | 27 | 0 |
| ui1-hostkey | 9 | 9 | 0 |
| ui2-hosts | 20 | 20 | 0 |
| ui2-logs | 12 | 12 | 0 |
| ui2-secrets | 25 | 25 | 0 |
| ui3-hosts | 18 | 18 | 0 |
| ui3-hygiene | 7 | 7 | 0 |
| ui3-logs | 17 | 17 | 0 |
| ui3-secrets | 9 | 9 | 0 |
| ui3-shell | 8 | 7 | 1 (141b true remount; observation outside the accepted reading, see above) |
| Total | 165 | 164 | 1 |

SKIPPED (manual), unchanged from run 1: UI-TC-014 (real window and click), UI-TC-051 (real SSH server, ssh-keygen -lf format). Not counted as pass.

## Product gates (clean copy without test/qa; logs evidence/run2/npm-*.log)
- npm test: 23 files, 271 tests passed.
- npm run lint: clean. npm run typecheck: clean. npm run build: ok.
- npm run scan (gitleaks, custom rules): no leaks found.
- npm run smoke: exit 0; real Electron window now shows the "Set a password" screen (password-protection work in the workspace); lockedCall returns LOCKED; SMOKE-FLOW setup, wrong unlock (WRONG_PASSWORD), unlock and tools list [cert] ok, screen "Certificates ... Not implemented yet". The smoke screen no longer matches run 1's text because of the password gate: unrelated to the five defects.
- `gitleaks detect --source docs/qa --no-git --redact`: no leaks found (evidence/run2/gitleaks-docs-qa.log).

## Attribution of failures seen on the way
1. First npm test in the copy WITH test/qa: repo-hygiene.test.ts failed 2 tests and `npm run scan` found 2 leaks, both in my own fixture test/qa/ui3-hygiene.test.ts (a literal db9 IPv6 in a test title and literal example.org host values). In docs/qa the rules are exempt (path allowlist), but once copied to test/qa they are scanned and the new rules correctly flag them. Cause: QA fixture, not product. Fixed in docs/qa/basic-ui/tests/ui3-hygiene.test.ts (title reworded, example.org assembled at run time); rerun clean (evidence/run2/npm-test-with-qa.log; its only failure is 141b). Logs of the first, failing attempt: evidence/run2/withqa-first/.
2. ui1-shell UI-TC-012 failed with `this.tools is not iterable` and the typecheck reported no export `tools` in tool-list: the workspace's tool-list.ts now exports lazy `toolLoaders` (loaded through loadTools) instead of a `tools` array. Cause: product refactor in flux; my test used the old export. Test updated to load modules through loadTools(toolLoaders); note that UI-TC-013 previously passed with an undefined tool list (registry defaulted to []), now it loads the real modules too. Both pass.
3. Lint (7 unused-variable errors) and typecheck errors (44 in test/qa) in QA files only (noUncheckedIndexedAccess strictness in ui2-logs, ui2-secrets, ui2-hosts). Lint errors fixed in the QA files; the remaining typecheck errors are test-code strictness only, none in product src, not run-time failures. They matter only if QA tests are ever committed under test/ (evidence/run2/qa-files-typecheck.log).
4. The live workspace has moved on since the copy was taken (src/main/index.ts, registry.ts, tools.ts now carry a dataDir tool context; src/tools/cert has new files). The run above reflects the snapshot taken at the start of this retest.

## Observations (report only)
- Host form secret longer than 4096 characters: in this snapshot the secret length is checked before anything is saved. Create with 4097 chars returns VALIDATION with a `secret` field error and stores no host and no secret; update with 4097 chars fails and leaves the host record unchanged; 4096 chars is accepted (control). This differs from run 1's note (host saved first, then secret rejected). Test: docs/qa/basic-ui/tests/run2-longsecret.test.tsx, evidence/run2/run2-longsecret.log.
- Jump host edit clears the confirmed fingerprint: now stated in openspec/changes/basic-ui/specs/shell/spec.md (both the host-key paragraph and the host-edit paragraph name "address, port or jump host"). Matches the behaviour tested in UI-TC-048/049; no longer a deviation.
- D-UI-3 true-remount behaviour (141b) unchanged: status bar shows the startup failure again after a full remount.

## Defect verdicts
D-UI-1 closed. D-UI-2 closed. D-UI-3 closed (accepted, re-render reading). D-UI-4 closed. D-UI-5 closed. No open defects.
