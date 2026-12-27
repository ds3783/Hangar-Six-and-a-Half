# QA results ui2: UI-TC-051 .. UI-TC-100

Run in /tmp/qa-hangar-ui (copy; src untouched). Tests: `docs/qa/basic-ui/tests/ui2-{harness.ts,secrets.test.tsx,logs.test.tsx,hosts.test.tsx}`, copied to `test/qa/`.
Harness: real HostsService, SecretsService (FakeCryptoBackend), LogsService (temp dir), Registry, Dispatcher and `registerCoreChannels`, exposed through a `window.hangar` bridge (jsdom + @testing-library) so the real React components (SecretsTab, LogsView, HostsTab) talk to the real handlers. Only the SSH probe, crypto backend and clock are fakes. Developer tests were not used as proof.

Commands (each from /tmp/qa-hangar-ui):
- `npx vitest run test/qa/ui2-secrets.test.tsx --reporter=verbose` -> 24 passed, 1 failed (062 UI) (evidence/ui2-secrets.log)
- `npx vitest run test/qa/ui2-logs.test.tsx --reporter=verbose` -> 11 passed, 1 failed (079b) (evidence/ui2-logs.log)
- `npx vitest run test/qa/ui2-hosts.test.tsx --reporter=verbose` -> 20 passed (evidence/ui2-hosts.log)
- Mutation checks (temp copy, one mutation each, src restored between): evidence/ui2-mutation.log (M1..M14; each mutation made the intended tests fail: last4 threshold, tag limits, cycle detection, unknown-name acceptance, paging stop rule, remove-with-dependants, ordering, passphrase last4, secret echo in a channel response, min length, encryption-unavailable, input not cleared).
- `gitleaks detect --source docs/qa --no-git --redact`: no finding in ui2-* files. One finding exists in another agent's file `tests/ui3-secrets.test.tsx` line 64 (generic-api-key); not touched.

Totals: 47 PASS, 2 FAIL (UI-TC-062, UI-TC-079), 1 SKIPPED (manual: UI-TC-051), 0 NOT ASSERTED.

| ID | Result | How verified | Evidence | Notes |
|---|---|---|---|---|
| UI-TC-051 | SKIPPED (manual) | Needs a real SSH server and `ssh-keygen -lf`; none available. Not run. | - | Case file marks manual-skipped. |
| UI-TC-052 | PASS | ui2-secrets: "052 initial: not set" (status cell text is exactly `not set`) | evidence/ui2-secrets.log |  |
| UI-TC-053 | PASS | ui2-secrets: "053 16 chars ..." (status `set (ends with 1234)`; input empty; value absent from innerHTML, textContent and all input values) | evidence/ui2-secrets.log |  |
| UI-TC-054 | PASS | ui2-secrets: "054 5 chars rejected" and "054b" (status unchanged, input keeps `abcde`, role=alert shown, nothing stored) | evidence/ui2-secrets.log | Wording TBD, only presence asserted. Mutation M12 fails it. |
| UI-TC-055 | PASS | ui2-secrets: "055 6 chars -> exactly set" | evidence/ui2-secrets.log |  |
| UI-TC-056 | PASS | ui2-secrets: "056 8 chars -> exactly set" | evidence/ui2-secrets.log | Mutation M1 fails it. |
| UI-TC-057 | PASS | ui2-secrets: "057 11 chars -> exactly set" | evidence/ui2-secrets.log | Mutation M1 fails it. |
| UI-TC-058 | PASS | ui2-secrets: "058 12 chars ending wxyz" (`set (ends with wxyz)`) | evidence/ui2-secrets.log |  |
| UI-TC-059 | PASS | ui2-secrets: "059" (channel `core:secrets:set` on `host.h1.passphrase`, response exactly `{isSet:true}`, host list `secretIsSet` true) and "059b" (passphrase-kind row in the UI shows `set`) | evidence/ui2-secrets.log | Host secrets have no row in the Secrets tab (only declared tool slots do), so the UI part uses a passphrase-kind tool slot. Mutation M9 fails it. |
| UI-TC-060 | PASS | ui2-secrets: "060" (host password 6 then 20 chars, both `{isSet:true}`) | evidence/ui2-secrets.log | Verified at channel level (no UI row for host secrets). |
| UI-TC-061 | PASS | ui2-secrets: "061" (tool passphrase-kind slot, 20 chars, UI status exactly `set`, `wxyz` not in DOM) | evidence/ui2-secrets.log |  |
| UI-TC-062 | FAIL | ui2-secrets: "062 UI: clicking Save with empty input shows an error ..." fails; "062b channel: empty value rejected" passes | evidence/ui2-secrets.log | See defect D1. |
| UI-TC-063 | PASS | ui2-secrets: "063" (`core:secrets:set` name `evil.name` returns ok:false; secrets store has no names) | evidence/ui2-secrets.log | Mutation M5 fails it. |
| UI-TC-064 | PASS | ui2-secrets: "064" (`host.nope.passphrase`) | evidence/ui2-secrets.log | Mutation M5 fails it. |
| UI-TC-065 | PASS | ui2-secrets: "065" (`host.h1.token` for an existing host) | evidence/ui2-secrets.log | Mutation M5 fails it. |
| UI-TC-066 | PASS | ui2-secrets: "066" (`cert.other`) | evidence/ui2-secrets.log | Mutation M5 fails it. |
| UI-TC-067 | PASS | ui2-secrets: "067" (`host.h1.passphrase` accepted and stored) | evidence/ui2-secrets.log |  |
| UI-TC-068 | PASS | ui2-secrets: "068" (16 chars -> `1234` shown; overwrite 8 chars -> exactly `set`; Clear -> `not set`; store empty) | evidence/ui2-secrets.log |  |
| UI-TC-069 | PASS | ui2-secrets: "069" (two tools, 3 slots: 2 sections with headings Certificates and DNS, 2 and 1 rows) | evidence/ui2-secrets.log |  |
| UI-TC-070 | PASS | ui2-secrets: "070" (crypto unavailable: role=alert shown, input keeps typed value, status `not set`, secret names empty, secrets.json does not contain the value) | evidence/ui2-secrets.log | Mutation M13 fails it. |
| UI-TC-071 | PASS | ui2-secrets: "071" (all 12 registered channels from `dispatcher.list()` x 12 payload shapes, including set/create with the secret; no JSON response contains `S3cretValue-XYZ`; logs response does contain `[REDACTED]`, proving data was scanned) | evidence/ui2-secrets.log | Mutation M11 (set echoes value) fails it. Channels listed by the dispatcher were core only (no tool channels in this harness). |
| UI-TC-072 | PASS | ui2-secrets: "072" (full outerHTML, every attribute value and every input value free of the secret; status `set (ends with -XYZ)`) | evidence/ui2-secrets.log | Component internal state/props not inspectable from outside; DOM and input values checked. Mutation M14 fails it. |
| UI-TC-073 | PASS | ui2-secrets: "073" (slots response for passphrase slot has isSet true and no `last4` key; set response exactly `{isSet:true}`) | evidence/ui2-secrets.log | Mutation M9 fails it. |
| UI-TC-074 | PASS | ui2-logs: "074" (3 ops at 08:00, 09:00, 10:00, rendered order third, second, first) | evidence/ui2-logs.log | Mutation M8 fails it. |
| UI-TC-075 | PASS | ui2-logs: "075" (250 ops; request 1 cursor undefined, 100 items; request 2 cursor = returned `next`; list 100 -> 200 -> 250; 3 requests total) | evidence/ui2-logs.log | Operations load through a "More operations" button, not scroll (jsdom has no layout); the case wording "scroll" was exercised via that control. Mutation M6 fails it. |
| UI-TC-076 | PASS | ui2-logs: "076" (line with a registered secret is returned as `[REDACTED]` and displayed; secret not in DOM) | evidence/ui2-logs.log |  |
| UI-TC-077 | PASS | ui2-logs: "077" (250 lines: select -> 1 read, offset 0, lines 1..100; one scroll event -> exactly 1 more read, offset 100, lines 101..200; offset 0 requested once) | evidence/ui2-logs.log | Mutation M10 fails it. |
| UI-TC-078 | PASS | ui2-logs: "078" (open, switch month twice, select, page: every call channel matches `core:logs:*`, payload keys only month/cursor/limit/operationId/offset, no path-like strings) | evidence/ui2-logs.log |  |
| UI-TC-079 | FAIL | ui2-logs: "079a" passes (no months at all -> "No logs"); "079b a month is listed but it returns zero operations" fails | evidence/ui2-logs.log | See defect D2. |
| UI-TC-080 | PASS | ui2-logs: "080a" (read fails -> alert with message, no "No logs"), "080b" (listOperations fails), "080c" (listMonths fails) | evidence/ui2-logs.log | Failures are injected at the bridge (equivalent to the fake in the case). |
| UI-TC-081 | PASS | ui2-logs: "081" (99 lines: 99 shown, 1 read call offset 0, two scroll events produce no more requests) | evidence/ui2-logs.log | Mutation M6 fails it. |
| UI-TC-082 | PASS | ui2-hosts: "082" (update A with jumpHostId B -> ok, persisted) | evidence/ui2-hosts.log |  |
| UI-TC-083 | PASS | ui2-hosts: "083" (self -> ok:false with fields.jumpHostId; host unchanged) | evidence/ui2-hosts.log |  |
| UI-TC-084 | PASS | ui2-hosts: "084" (unknown id -> fields.jumpHostId) | evidence/ui2-hosts.log |  |
| UI-TC-085 | PASS | ui2-hosts: "085" | evidence/ui2-hosts.log | Mutation M4 fails it. |
| UI-TC-086 | PASS | ui2-hosts: "086" (A->B, B->C saved, C->A rejected) | evidence/ui2-hosts.log | Mutation M4 fails it. |
| UI-TC-087 | PASS | ui2-hosts: "087" (10 distinct valid tags accepted and persisted) | evidence/ui2-hosts.log | Mutation M2 would not fail 087 (it relaxes the limit); 088 covers the limit. |
| UI-TC-088 | PASS | ui2-hosts: "088" (11 tags -> fields.tags, none stored) | evidence/ui2-hosts.log | Mutation M2 fails it. |
| UI-TC-089 | PASS | ui2-hosts: "089" (`a b`) | evidence/ui2-hosts.log |  |
| UI-TC-090 | PASS | ui2-hosts: "090" (`a`, 32x`b`, and both together accepted) | evidence/ui2-hosts.log |  |
| UI-TC-091 | PASS | ui2-hosts: "091" (33 chars rejected) | evidence/ui2-hosts.log | Mutation M3 fails it. |
| UI-TC-092 | PASS | ui2-hosts: "092" (empty tag rejected) | evidence/ui2-hosts.log |  |
| UI-TC-093 | PASS | ui2-hosts: "093" (`web-1_x`) | evidence/ui2-hosts.log |  |
| UI-TC-094 | PASS | ui2-hosts: "094" x3 (`Web`, `a.b`, `a/b`, each rejected separately) | evidence/ui2-hosts.log |  |
| UI-TC-095 | PASS | ui2-hosts: "095" (create and update with no `tags` key accepted; stored tags `[]`) | evidence/ui2-hosts.log |  |
| UI-TC-096 | PASS | ui2-hosts: "096" (HostsTab: Remove B -> Confirm; role=alert matches /jump host/; B row still shown; store still has A and B) | evidence/ui2-hosts.log | Mutation M7 fails it. |
| UI-TC-097 | PASS | ui2-hosts: "097" (real removal guard registered via `addRemovalGuard` returning "cert run active"; alert contains it; host remains) | evidence/ui2-hosts.log | Guard is a fake as the case states; real cert guard out of scope. |
| UI-TC-098 | PASS | ui2-hosts: "098" (jump cleared via update, then Remove B succeeds, no alert, store has only A) | evidence/ui2-hosts.log |  |
| UI-TC-099 | PASS | ui2-hosts: "099" (self jump + 11 tags -> both fields.jumpHostId and fields.tags) | evidence/ui2-hosts.log |  |
| UI-TC-100 | PASS | ui2-logs: "100" (months list `2026-12, 2026-11`; select 2026-11 -> nov-b, nov-a only; no dec- text) | evidence/ui2-logs.log | Mutation M8 fails it. |

## Defects

### D1 (UI-TC-062) Empty value cannot be submitted, so no error message is shown. Severity S3
- Repro: `cd /tmp/qa-hangar-ui && npx vitest run test/qa/ui2-secrets.test.tsx -t "062 UI"`
- Expected (case UI-TC-062, Rev2): "Rejected; status unchanged. [Rev2 2026-12-18] An error message is shown; the input stays (empty)." Spec Clarifications 2: "After a failed secret save the input is kept and an error message is shown."
- Actual: in `src/renderer/SecretsTab.tsx` the Save button has `disabled={busy || value === ''}`, so clicking Save with an empty input does nothing: status stays `not set`, input stays empty, but `screen.queryByRole('alert')` is null. Output: `AssertionError: expected null not to be null` at ui2-secrets.test.tsx:119. The channel does reject an empty value (062b passes). A developer may argue the disabled button is an intentional prevention; the case text still requires a visible message.
- Impact: no data or secret risk; user gets no feedback (button is just inert). S3.

### D2 (UI-TC-079) "No logs" is not shown when a month exists but returns zero operations. Severity S3
- Repro: `npx vitest run test/qa/ui2-logs.test.tsx -t "079b"`
- Expected (case UI-TC-079 / spec Log viewer): "No operations shows "No logs"" (fake returns zero operations).
- Actual: `src/renderer/LogsView.tsx` shows "No logs" only when `core:logs:listMonths` returns an empty list. With months `['2026-12']` and `core:logs:listOperations` returning `{items: []}`, the view renders the Logs heading, the month selector and an empty list, with no "No logs" text (`expect(screen.queryByText(/No logs/)).not.toBeNull()` fails). The no-months case (079a) passes. Reachable with the real service only if a month index exists with size > 0 but holds no parseable start entries (for example a damaged index); otherwise the real service never lists an empty month.
- Impact: blank pane instead of a message in a rare edge case. S3.

## Observations and test-infrastructure notes
- Developer deviations seen and consistent with tests: `core:hosts:list` returns HostView with `secretIsSet`; update payload `{id, ...input}`; new channel `core:logs:listMonths` (needed by LogsView).
- Secrets tab has no rows for host passphrase/password; UI-TC-059/060 per-host secret checks are therefore at channel level plus a passphrase-kind tool slot row.
- Operation list paging is button-driven ("More operations"); lines paging is scroll-driven. jsdom has zero layout, so the scroll handler condition (`scrollTop + clientHeight >= scrollHeight - 20`) is trivially true there; real scroll behavior is not verified.
- First mutation attempt in the temp copy was contaminated because the copy has no tracked `src` for `git checkout`; mutations were re-run with per-file restore plus a diff of `src` against the scratch workspace (log shows the clean run).
- `gitleaks` reports one finding in another QA agent's `docs/qa/basic-ui/tests/ui3-secrets.test.tsx` line 64 (not mine, not changed).
