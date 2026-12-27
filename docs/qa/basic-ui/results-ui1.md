# Results ui1 (UI-TC-001..050) - change basic-ui

Run date 2026-12-18, scratch workspace /tmp/qa-hangar-ui, Node v22.23.2. Tests: docs/qa/basic-ui/tests/ui1-{harness.ts,shell.test.tsx,hosts.test.tsx,hostkey.test.tsx} (copied to /tmp/qa-hangar-ui/test/qa/).
Method: UI cases render the real `App` (jsdom, @testing-library) against a window.hangar bridge that forwards to the REAL main-process Dispatcher + registerCoreChannels + HostsService + SecretsService (fake crypto backend, tmp dir) + real SshService; shell cases use the dev fake bridge helper (installHangar) only for tool lists/events. Expected results are from test-cases.md only.
Run commands (logs are raw verbose vitest output): `npx vitest run test/qa/ui1-shell.test.tsx|ui1-hosts.test.tsx|ui1-hostkey.test.tsx --reporter=verbose`
Totals: shell 13/13, hosts 27/27, hostkey 9/9 passed. Mutation checks: evidence/ui1-mutations.log (see end of file).

| ID | Result | How verified | Evidence | Notes |
|---|---|---|---|---|
| UI-TC-001 | PASS | ui1-shell.test.tsx > UI-TC-001 | evidence/ui1-shell.log | Clicks tool b, asserts PAGE-B shown and PAGE-A gone. Pages injected into the renderer toolPages map. |
| UI-TC-002 | PASS | ui1-shell.test.tsx > UI-TC-002 | evidence/ui1-shell.log | Asserts 'No tools' inside the Tools nav. |
| UI-TC-003 | PASS | ui1-shell.test.tsx > UI-TC-003 | evidence/ui1-shell.log | Placeholder text observed: 'No page for this tool.' |
| UI-TC-004 | PASS | ui1-shell.test.tsx > UI-TC-004 | evidence/ui1-shell.log | Real Registry with 3 modules behind listTools; 3 sidebar buttons asserted, registry.list() ids a,b,c. |
| UI-TC-005 | PASS | ui1-shell.test.tsx > UI-TC-005 | evidence/ui1-shell.log | Error text 'boom' in tool page and in status bar (status bar text 'Tool "..." failed to start: boom'). Mutation M5 (status not set) fails it. |
| UI-TC-006 | PASS | ui1-shell.test.tsx > UI-TC-006 | evidence/ui1-shell.log | Settings heading, then Logs view (Settings heading gone, text matches /log/i). Mutation M12 fails it. |
| UI-TC-007 | PASS | ui1-shell.test.tsx > UI-TC-007 | evidence/ui1-shell.log | Emits core:status {info,'Saved'}; status bar text equals 'Saved'. |
| UI-TC-008 | PASS | ui1-shell.test.tsx > UI-TC-008 | evidence/ui1-shell.log | Emits First then Second; status bar equals 'Second', 'First' not in document. Mutation M10 fails it. |
| UI-TC-009 | PASS | ui1-shell.test.tsx > UI-TC-009 | evidence/ui1-shell.log | a->b->settings->logs->a, absence of every other target asserted at each step. Mutations M12, M13 fail it. |
| UI-TC-010 | PASS | ui1-shell.test.tsx > UI-TC-010 | evidence/ui1-shell.log | Asserts 'No tools' absent and tool button present. Mutation M4 fails it. |
| UI-TC-011 | PASS | ui1-shell.test.tsx > UI-TC-011 (navigates away to another tool then clicks cert) | evidence/ui1-shell.log | Real cert page text 'Not implemented yet' absent while on other tool, present after click on cert. Mutation M13 fails it. |
| UI-TC-012 | PASS | ui1-shell.test.tsx > UI-TC-012 (real tool-list.ts + real Registry) | evidence/ui1-shell.log | registry.list() contains {id:'cert',status:'ok'} |
| UI-TC-013 | PASS | ui1-shell.test.tsx > UI-TC-013 (real registerCoreChannels, dispatcher.list()) | evidence/ui1-shell.log | At least one channel under each of core:hosts:, core:secrets:, core:logs: |
| UI-TC-014 | SKIPPED (manual) | Not run as specified (needs a real window and a click). | evidence/npm-smoke.log | Partial hint only, not a pass: the developer's smoke run printed rendered text 'Certificates Settings Logs Certificates Not implemented yet Ready' in the real Electron window, but cert is auto-selected there, no click was performed. |
| UI-TC-015 | PASS | ui1-hosts.test.tsx > UI-TC-015/016 (fills the form, saves, row shows name/address/user) | evidence/ui1-hosts.log | Through the real form and real handlers. |
| UI-TC-016 | PASS | ui1-hosts.test.tsx > UI-TC-015/016 (new HostsService on same file) | evidence/ui1-hosts.log | Reloaded host equal in all fields; id is a non-empty generated string. |
| UI-TC-017 | PASS | ui1-hosts.test.tsx > UI-TC-017 (core:hosts:create without port key) | evidence/ui1-hosts.log | Saved with port 22. Form-level omit-vs-empty is TBD (Q16): the form pre-fills 22 (read in HostsTab.tsx), not asserted. |
| UI-TC-018 | PASS | ui1-hosts.test.tsx > UI-TC-018 | evidence/ui1-hosts.log | Error shown inside Name field; nothing saved. |
| UI-TC-019 | PASS | ui1-hosts.test.tsx > UI-TC-019 | evidence/ui1-hosts.log |  |
| UI-TC-020 | PASS | ui1-hosts.test.tsx > UI-TC-020 | evidence/ui1-hosts.log | Stored name length 64. Mutation M3 (limit 65) is caught by UI-TC-021. |
| UI-TC-021 | PASS | ui1-hosts.test.tsx > UI-TC-021 | evidence/ui1-hosts.log | Mutation M3 fails it. |
| UI-TC-022 | PASS | ui1-hosts.test.tsx > UI-TC-022 | evidence/ui1-hosts.log | Error on Name, list still 1 row, 1 stored host. |
| UI-TC-023 | PASS | ui1-hosts.test.tsx > UI-TC-023 | evidence/ui1-hosts.log |  |
| UI-TC-024 | PASS | ui1-hosts.test.tsx > UI-TC-024 | evidence/ui1-hosts.log |  |
| UI-TC-025 | PASS | ui1-hosts.test.tsx > UI-TC-025 | evidence/ui1-hosts.log |  |
| UI-TC-026 | PASS | ui1-hosts.test.tsx > UI-TC-026 | evidence/ui1-hosts.log | Mutation M2 (limit 65536) fails it. |
| UI-TC-027 | PASS | ui1-hosts.test.tsx > UI-TC-027 | evidence/ui1-hosts.log |  |
| UI-TC-028 | PASS | ui1-hosts.test.tsx > UI-TC-028 | evidence/ui1-hosts.log | 192.0.2.10 then example.com both stored. |
| UI-TC-029 | PASS | ui1-hosts.test.tsx > UI-TC-029 | evidence/ui1-hosts.log |  |
| UI-TC-030 | PASS | ui1-hosts.test.tsx > UI-TC-030 | evidence/ui1-hosts.log | Error on Key file path field. Mutation M9b (both keyPath checks removed) fails it. |
| UI-TC-031 | PASS | ui1-hosts.test.tsx > UI-TC-031 | evidence/ui1-hosts.log |  |
| UI-TC-032 | PASS | ui1-hosts.test.tsx > UI-TC-032 | evidence/ui1-hosts.log | UI: errors on Port and User only (Name/Address clean); handler: fields keys exactly [port,user]. |
| UI-TC-033 | PASS | ui1-hosts.test.tsx > UI-TC-033 (fake bridge returns fields {port:'invalid'}) | evidence/ui1-hosts.log | Text 'invalid' appears once, inside the Port label, other fields have no error. |
| UI-TC-034 | PASS | ui1-hosts.test.tsx > UI-TC-034 (dispatcher.dispatch directly) | evidence/ui1-hosts.log | code VALIDATION, fields [port], nothing stored. Mutation M2 fails it. |
| UI-TC-035 | PASS | ui1-hosts.test.tsx > UI-TC-035 | evidence/ui1-hosts.log | Passphrase absent from hosts file; secrets.has/get host.<id>.passphrase true/equal. Mutation M15 fails it. Developer deviation seen: hosts:create takes the secret in payload field 'secret'. |
| UI-TC-036 | PASS | ui1-hosts.test.tsx > UI-TC-036 | evidence/ui1-hosts.log | Persistence checked with a fresh HostsService. |
| UI-TC-037 | PASS | ui1-hosts.test.tsx > UI-TC-037 | evidence/ui1-hosts.log | Dialog text matches /secret/i; secret describe -> {isSet:false}. Mutation M6 fails it. |
| UI-TC-038 | PASS | ui1-hosts.test.tsx > UI-TC-038 | evidence/ui1-hosts.log | Mutation M14 fails it. |
| UI-TC-039 | PASS | ui1-hosts.test.tsx > UI-TC-039 | evidence/ui1-hosts.log | Alert shown; file bytes equal '{not json' after open and after add attempt. Source (HostsTab.tsx) shows the Add host button is not rendered when the list cannot be read, so the add attempt was also made on core:hosts:create directly: returns ok:false. |
| UI-TC-040 | PASS | ui1-hosts.test.tsx > UI-TC-040 | evidence/ui1-hosts.log | 'No hosts yet.', no alert role element. |
| UI-TC-041 | PASS | ui1-hosts.test.tsx > UI-TC-041 | evidence/ui1-hosts.log | Record keys subset of allowed list; form labels contain none of certificate/service/unit. Mutation M15 fails it. |
| UI-TC-042 | PASS | ui1-hosts.test.tsx > UI-TC-042 | evidence/ui1-hosts.log | Single render, create->update->remove, list text changes each time. |
| UI-TC-043 | PASS | ui1-hostkey.test.tsx > UI-TC-043 (real handlers, 43-char fingerprint) and UI-TC-043 literal 'SHA256:abc' via fake bridge | evidence/ui1-hostkey.log | Source read (core-channels.ts, not tested): the real confirmHostKey only accepts /^SHA256:[A-Za-z0-9+/]{43}$/, so the literal 'SHA256:abc' could not be confirmed against real handlers; real SHA-256 fingerprints are always 43 chars. |
| UI-TC-044 | PASS | ui1-hostkey.test.tsx > UI-TC-044 | evidence/ui1-hostkey.log |  |
| UI-TC-045 | PASS | ui1-hostkey.test.tsx > UI-TC-045 | evidence/ui1-hostkey.log | Persisted after restart; list cell exactly 'verified'. |
| UI-TC-046 | PASS | ui1-hostkey.test.tsx > UI-TC-046 | evidence/ui1-hostkey.log | Mutation M7 (Reject confirms) fails it. |
| UI-TC-047 | PASS | ui1-hostkey.test.tsx > UI-TC-047 (real SshService.exec) | evidence/ui1-hostkey.log | Rejects with code NO_FINGERPRINT. Mutation M8 fails it. No network transport was needed or faked (check precedes connect). |
| UI-TC-048 | PASS | ui1-hostkey.test.tsx > UI-TC-048 | evidence/ui1-hostkey.log | Verified first (precondition asserted), then address edit. Observation: after saving an edit that clears the fingerprint the UI immediately opens the host key dialog (re-probe). Mutation M1 fails it. |
| UI-TC-049 | PASS | ui1-hostkey.test.tsx > UI-TC-049 | evidence/ui1-hostkey.log | Only port changed. Mutation M1b fails it. |
| UI-TC-050 | PASS | ui1-hostkey.test.tsx > UI-TC-050 | evidence/ui1-hostkey.log | exec after address edit rejects NO_FINGERPRINT. Mutations M1, M8 fail it. |

## Defects
None found in range.

## Mutation sanity checks (temp copy, log: evidence/ui1-mutations.log)
M1 address change no longer clears fingerprint: 048, 050 fail (the first mutant version only disabled the address part; 049 still passed as port still cleared, so M1b disabled the port part: 049 fails). M2 port limit 65536: 026, 034 fail. M3 name limit 65: 021 fails. M4 'No tools' condition changed: 002, 010 fail. M5 failed-tool status removed: 005 fails. M6 host removal no longer deletes secrets: 037 fails. M7 Reject confirms: 046 fails. M8 NO_FINGERPRINT check removed: 047, 050 fail. M9b keyPath checks removed: 030 fails. M10 status bar keeps first message: 008 fails. M12 Logs button opens Settings: 006, 009 fail. M13 tool click always selects first tool: 001, 009, 011 fail. M14 Cancel confirms removal: 038 fails. M15 secret written into hosts record: 035, 041 fail.
Not caught (equivalent or untested): M9 (only the empty-check removed; the absolute-path check still rejects '' on keyPath, so the test correctly passes), M11 (removing key on ToolPage; page components differ per tool so remount happens anyway).

## Observations and infrastructure notes
- Developer deviations observed as declared: hosts:list returns HostView (secretIsSet), confirmHostKey needs the exact last-probed fingerprint (source-read), update payload {id,...input}, logs:listMonths. None contradicts a case expectation.
- gitleaks on docs/qa reports 1 finding (generic-api-key) in docs/qa/basic-ui/tests/ui3-secrets.test.tsx line 64, not my file; my ui1-* files are clean.
- Another agent's file docs/qa/basic-ui/tests/ui2-harness.ts and ui3-* exist; shared scratch dir /tmp/qa-hangar-ui/test/qa is used by all agents (I only ran by explicit path).
- Tests mutate the exported renderer toolPages map to add fake tool pages (cleaned in afterEach); no src files edited.
