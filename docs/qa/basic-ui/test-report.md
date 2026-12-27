# Test report: basic-ui (run 1)

Conclusion: NOT PASSED. 5 failing cases, all severity S3 (no secret leak found). Two of them (UI-TC-141, UI-TC-144) need a product decision on what the case should mean. The change is not blocked by any S1/S2 defect.

Date: 2026-12-18. Workspace snapshot of the uncommitted workspace taken before password-protection work began, copied to a scratch directory (Node v22.23.2). The real repo was not modified; only docs/qa/ was written.

## Standard commands (scratch copy)
| Command | Result | Evidence |
|---|---|---|
| npm test | exit 0, 18 files, 168 tests passed | evidence/npm-test.log |
| npm run lint | exit 0 | evidence/npm-lint.log |
| npm run typecheck | exit 0 | evidence/npm-typecheck.log |
| npm run build | exit 0 | evidence/npm-build.log |
| npm run scan | exit 0, no leaks found | evidence/npm-scan.log |
| npm run smoke | exit 0; real Electron renders Certificates, Settings, Logs, "Not implemented yet", status "Ready"; node and process undefined | evidence/npm-smoke.log |

## Case results (147 cases)
PASS 140, FAIL 5, SKIPPED (manual) 2, NOT ASSERTED (TBD) 0 (TBD sub-parts such as message wording are noted per row). Detail: results-ui1.md (UI-TC-001..050), results-ui2.md (051..100), results-ui3.md (101..147). QA test code: tests/ui*. Raw output: evidence/ui*.log. Mutation checks: 15 mutants (ui1), 14 (ui2), 14 (ui3); each intended mutant made the matching test fail (evidence/ui1-mutations.log, ui2-mutation.log, ui3-mutation.log).

### Failed (all S3)
| ID | Defect | Summary |
|---|---|---|
| UI-TC-062 | D-UI-1 | The Save button in SecretsTab is disabled when the input is empty, so clicking it does nothing and no error message appears. The case and spec require an error message after a failed save; the channel does reject an empty value, so no data is at risk. Repro: `npx vitest run test/qa/ui2-secrets.test.tsx -t "062 UI"`. |
| UI-TC-079 | D-UI-2 | When a month exists but listOperations returns zero items, the log pane is blank and "No logs" is not shown. The no-months case passes. With the real service this is reachable only through a damaged month index. Repro: `npx vitest run test/qa/ui2-logs.test.tsx -t "079b"`. |
| UI-TC-141 | D-UI-3 | After the status bar shows "Saved", a real unmount and remount of App shows the tool-startup failure message again, because the latest status lives only in React state. A re-render of the same mounted shell keeps "Saved". The case says remount; product to confirm whether the case means remount or re-render. |
| UI-TC-144 | D-UI-4 | A fixture with `2001:db9::1` (IPv6 outside 2001:db8::/32) is not flagged: gitleaks exit 0 and the tracked-file test exit 0, because the repo-data check has no IPv6 rule. A foreign IPv4 in the same position is flagged. Related to AS-TC-159 (which the scaffold spec leaves TBD). Product to confirm whether non-documentation IPv6 must be flagged. |
| UI-TC-145 | D-UI-5 | `host.example.com` passes; `example.org` inside an `https://` URL is flagged; a bare `{"address":"example.org"}` (how host fixtures hold names) is not flagged. Only http(s) URLs are checked for foreign domains. |

Exact repro, quoted expected and actual, and evidence path for each: defect blocks in results-ui2.md and results-ui3.md.

### Skipped (manual)
- UI-TC-014 (real window and click): the smoke run shows the real window rendering "Not implemented yet" for cert, but nothing was clicked; not counted as pass.
- UI-TC-051 (real SSH server and `ssh-keygen -lf` fingerprint format).

## Notes
- The tests render the real renderer components in jsdom against a window.hangar bridge that forwards to the real dispatcher, core channels, hosts, secrets, logs and ssh services (fake crypto and a fake SSH probe). Real Electron IPC, preload whitelist and real scrolling are not exercised by these cases; jsdom has no layout.
- No secret value reached any renderer response in any case (UI-TC-035, 041, 059 and the channel enumeration case pass; mutants that echo a secret fail them).
- Observed beyond the case texts (not asserted): editing the jump host also clears the confirmed fingerprint (spec names only address and port); a per-host secret over 4096 characters entered on the host form saves the host first and then rejects the secret; the real confirmHostKey accepts only `SHA256:` plus 43 characters; the Secrets tab has no row for per-host passphrases or passwords (those cases are checked at channel level).
- Developer deviations behaved as declared: core:hosts:list returns HostView with secretIsSet, confirmHostKey requires the exact fingerprint from the last probe, update payload is {id, ...input}, core:logs:listMonths exists.

## Product rulings (2026-12-18, after run 1)
- D-UI-3 (UI-TC-141): accepted; the case is read as re-render, not unmount/remount. Re-render keeps "Saved" and passes; to be recorded as pass on re-test.
- D-UI-4 (UI-TC-144) and D-UI-5 (UI-TC-145): must be blocked (non-documentation IPv6 and bare foreign domains in fixtures). Defects stay open.
- D-UI-1, D-UI-2, D-UI-4, D-UI-5: sent to the developer; QA re-tests on product's notice.
- Editing the jump host clears the confirmed fingerprint: now written into the spec; the earlier observation is no longer a deviation.

## Run 2 (retest, 2026-12-18)

Detail: results-run2.md; evidence: evidence/run2/.

- D-UI-1 (UI-TC-062) closed: Save is clickable with an empty input, an error alert is shown, status and input unchanged. Control: old behaviour (Save disabled when empty) fails the test.
- D-UI-2 (UI-TC-079) closed: a month with zero operations shows "No logs". Control: removing that line fails the test.
- D-UI-3 (UI-TC-141) closed per product ruling: re-render keeps the sidebar failure mark and shows "Saved" in the status bar. A true remount still shows the startup failure again; reported as observation, outside the accepted reading.
- D-UI-4 (UI-TC-144) closed: an IPv6 address just outside 2001:db8::/32 is flagged by the new rule. D-UI-5 (UI-TC-145) closed: bare `example.org` host values and URLs are flagged, `host.example.com` passes. Control: with the new rules removed, both tests fail again.
- Regression: 164 of 165 QA tests pass; the one failing is UI-TC-141b (true remount), which is outside the accepted reading and not counted. Skipped (manual): UI-TC-014, UI-TC-051.
- Product gates on the current workspace snapshot: test 271/271, lint, typecheck, build, scan and smoke all pass; gitleaks over docs/qa is clean.
- Fixture fix: the QA hygiene test used literals that the new rules flag when copied outside docs/qa; they are now assembled at run time. QA test UI-TC-012/013 updated for the workspace's new lazy tool list.
- Observations: host secrets over 4096 characters are now rejected before the host is saved; jump host fingerprint clearing is now in the spec; QA files have 44 type-strictness errors under noUncheckedIndexedAccess that do not affect the product (only relevant if QA tests are moved under test/).

Conclusion: PASSED. Every retested case passes, the regression has no failures other than the accepted remount observation, UI-TC-014 and UI-TC-051 are honestly SKIPPED (manual), and all five defects are closed.
