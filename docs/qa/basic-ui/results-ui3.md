# QA results ui3 (UI-TC-101 .. UI-TC-147)

Run in /tmp/qa-hangar-ui (scratch copy). Tests: docs/qa/basic-ui/tests/ui3-*.test.ts(x) + ui3-harness.ts, copied to test/qa/. Run by explicit path (`npx vitest run test/qa/ui3-<name>.test.tsx`).
Harness: real HostsService/SecretsService/LogsService/Registry/Dispatcher/registerCoreChannels/SshService behind a window.hangar bridge (in-process dispatch), real renderer components in jsdom; fake crypto backend and in-process ssh2 server from test/helpers. No developer assertions were reused as proof.
Evidence: evidence/ui3-logs.log (17/17), ui3-secrets.log (9/9), ui3-shell.log (7/8, 1 FAIL), ui3-hosts.log (18/18), ui3-hygiene.log (5/7, 2 FAIL), ui3-mutation.log (14 mutations, each broke the listed tests). gitleaks on docs/qa: "no leaks found".

Counts (47 cases): 44 PASS, 3 FAIL (UI-TC-141, 144, 145), 0 SKIPPED, 0 NOT ASSERTED entirely (TBD sub-parts are noted per row).

| ID | Result | How verified | Evidence | Notes |
|---|---|---|---|---|
| UI-TC-101 | PASS | ui3-logs: "UI-TC-101 selector lists only months..." real LogsService seeded 2026-10 and 2026-12; option values == [2026-10, 2026-12]; 2026-11 absent; selecting 2026-10 lists only its op | ui3-logs.log | |
| UI-TC-102 | PASS | ui3-logs "UI-TC-102": real service, lines L1,L2,L3 written, DOM order L1,L2,L3 | ui3-logs.log | |
| UI-TC-103 | PASS | ui3-logs "UI-TC-103": 200 lines, two pages loaded by scroll, DOM == L1..L200 continuous; reads at offsets [0,100]. Mutation M1 (page 2 prepended) fails it | ui3-logs.log, ui3-mutation.log | |
| UI-TC-104 | PASS | ui3-logs "UI-TC-104 / 132" (real service, no logs dir) and "UI-TC-132 (fake bridge)": no select in DOM, "No logs" shown, 0 listOperations calls. Mutation M2 fails both | ui3-logs.log, ui3-mutation.log | |
| UI-TC-105 | PASS | ui3-hosts "UI-TC-105": edit address of web1 to 192.0.2.11 keeping the name via the form; stored list has 1 host, address updated, no "already used" text. Mutation M4 fails it | ui3-hosts.log | Address change drops the fingerprint and a probe dialog follows (expected by Clarifications) |
| UI-TC-106 | PASS | ui3-hosts "UI-TC-106": rename web2 to web1; alert on Name field matching used/duplicate/exist; stored names remain [web1, web2]. Mutation M8 fails it | ui3-hosts.log | Message text: "name is already used" |
| UI-TC-107 | PASS | ui3-hosts "UI-TC-107": verified host, edit only user, stored fingerprint unchanged, row shows verified (not "not verified"), no Host key dialog. Mutations M4, M5 fail it. Control 107b: address change does drop it | ui3-hosts.log, ui3-mutation.log | |
| UI-TC-108 | PASS | ui3-hosts "UI-TC-108": open edit, change nothing, save; same checks as 107. Mutations M4, M5 fail it | ui3-hosts.log, ui3-mutation.log | |
| UI-TC-109 | PASS | ui3-hosts "UI-TC-109": key host created through the form without passphrase; no field alerts; secrets.has("host.h1.passphrase") false; row has no "+ passphrase" | ui3-hosts.log | |
| UI-TC-110 | PASS | ui3-hosts "UI-TC-110": password host without password accepted; has("host.h1.password") false; row "password (not set)". Control 110b stores it when typed | ui3-hosts.log | |
| UI-TC-111 | PASS | ui3-hosts "UI-TC-111": probe rejects "connection refused"; text "Could not read the host key: connection refused" shown; no fingerprint element / Confirm button; list "not verified"; stored fingerprint "" | ui3-hosts.log | The failure is shown inside the dialog titled "Host key" (no fingerprint in it); read "no fingerprint dialog" as "no fingerprint offered". Observation, not a defect |
| UI-TC-112 | PASS | ui3-hosts "UI-TC-112": host created through UI with failing probe, real SshService.exec rejects with code NO_FINGERPRINT; in-process ssh server received 0 commands | ui3-hosts.log | |
| UI-TC-113 | PASS | ui3-hosts "UI-TC-113": real probe against in-process server, fingerprint shown, Reject clicked: no confirm call, row "not verified", exec rejects NO_FINGERPRINT, server.commands empty. Control in same test: Verify+Confirm then exec runs `echo hi` | ui3-hosts.log | |
| UI-TC-114 | PASS | ui3-hosts "UI-TC-114": port 22.5 rejected, alert on Port field, host list empty, payload port was not 22 | ui3-hosts.log | |
| UI-TC-115 | PASS | ui3-hosts "UI-TC-115": port "abc" same checks | ui3-hosts.log | In-process dispatch: NaN reaches the handler as NaN; real Electron IPC not exercised |
| UI-TC-116 | PASS | ui3-hosts "UI-TC-116": address 2001:db8::1 (assembled at runtime) accepted, stored, listed, no alert | ui3-hosts.log | |
| UI-TC-117 | PASS | ui3-hosts "UI-TC-117": tags "web, web" rejected with alert on Tags field, nothing saved; "web, db" then accepted, stored [web, db] | ui3-hosts.log | |
| UI-TC-118 | PASS | ui3-hosts "UI-TC-118": chain A->B->C->D seeded, edit D with jump host A: alert on Jump host, D has no jumpHostId. Mutation M12 fails it | ui3-hosts.log, ui3-mutation.log | |
| UI-TC-119 | PASS | ui3-logs "UI-TC-119": 100 operations, no `next`: 100 listed, no alert, no request loop (request count stable). Whether a further request is required stays TBD (Q9): none is made | ui3-logs.log | NOT ASSERTED (TBD Q9) only for "further request mandatory" |
| UI-TC-120 | PASS | ui3-logs "UI-TC-120": real service, 237 lines, reads at offsets exactly [0,100,200] after repeated scrolls; 237 lines in order L1..L237; no "More lines" left. Mutation M1 fails it | ui3-logs.log, ui3-mutation.log | |
| UI-TC-121 | PASS | ui3-shell "UI-TC-121" (tool f only) and "121b" (ok tool a first, f never selected): status bar text contains boom | ui3-shell.log | Text: `Tool "F tool" failed to start: boom` |
| UI-TC-122 | PASS | ui3-shell "UI-TC-122": after boom, emit core:status "Saved" -> status bar text exactly "Saved". Mutation M6 fails it | ui3-shell.log, ui3-mutation.log | |
| UI-TC-123 | PASS | ui3-secrets "UI-TC-123": real handler, `abcde`: alert shown, input still abcde, status "not set", nothing stored. Mutation M3 fails it | ui3-secrets.log, ui3-mutation.log | Message wording NOT ASSERTED (TBD Q7) |
| UI-TC-124 | PASS | ui3-secrets "UI-TC-124": crypto unavailable; alert shown, input keeps value, secrets.json not created, names() empty. Mutation M3 fails it | ui3-secrets.log | Wording NOT ASSERTED (TBD Q7) |
| UI-TC-125 | PASS | ui3-secrets "UI-TC-125": 4097 chars: alert, input length still 4097, "not set", not stored. Mutation M10 (cap removed) fails it | ui3-secrets.log, ui3-mutation.log | Wording NOT ASSERTED (TBD Q7) |
| UI-TC-126 | PASS | ui3-secrets "UI-TC-126": step 1 abcde fails (input kept, alert); step 2 abcdefghijkl1234 saved: input "", no alert, status contains 1234 (full text "set (ends with 1234)"). Mutation M3 fails it | ui3-secrets.log | Error-clearing on success asserted as the case says; clearing on edit is TBD |
| UI-TC-127 | PASS | ui3-secrets "UI-TC-127": real `core:secrets:set` for host.h1.passphrase, 4096 chars -> `{isSet:true}` (no last4), stored length 4096; 4097 refused. Mutation M10 fails it | ui3-secrets.log | The Secrets tab has no row for per-host secrets (only tool slots), so "row shows only set / input cleared" was verified on the channel result, not on a UI row. Boundary read as 4096 allowed, 4097 not (Q10) |
| UI-TC-128 | PASS | ui3-secrets "UI-TC-128": UI save of 4096 chars ending wxyz: status "set (ends with wxyz)", input empty, DOM has no run of 20 of the value's characters, stored length 4096 | ui3-secrets.log | |
| UI-TC-129 | PASS | ui3-secrets "UI-TC-129": dispatcher call with 4097 chars -> ok:false, names() empty, slot status isSet false. Mutation M10 fails it | ui3-secrets.log, ui3-mutation.log | |
| UI-TC-130 | PASS | ui3-secrets "UI-TC-130": click Clear on never-saved row: remove call made, no alert, "not set". Mutation M14 fails it | ui3-secrets.log, ui3-mutation.log | |
| UI-TC-131 | PASS | ui3-secrets "UI-TC-131": `core:secrets:remove` on unset cert.apiKey returns `{ok:true,data:{isSet:false}}`; secrets.json bytes identical before/after (file absent case and file-with-other-secret case); control: removing a set secret changes bytes. Mutation M14 fails it | ui3-secrets.log, ui3-mutation.log | |
| UI-TC-132 | PASS | See UI-TC-104 (same two tests; asserts no select, "No logs", 0 listOperations) | ui3-logs.log | |
| UI-TC-133 | PASS | ui3-logs "UI-TC-133": real service, 40 operations: exactly 1 listOperations call, cursor undefined, 40 buttons, no "More operations" | ui3-logs.log | |
| UI-TC-134 | PASS | ui3-logs "UI-TC-134": page of 100 with no `next` (the scaffold's last-page marker is the absence of `next`): 1 request, 100 shown, no more control. Control 134b: same page with `next` offers "More operations" | ui3-logs.log | Marker shape NOT ASSERTED (TBD Q9) |
| UI-TC-135 | PASS | ui3-logs "UI-TC-135": empty first page for a listed month: exactly 1 listOperations call after 5 scrolls and 150 ms; no alert | ui3-logs.log | Display of an empty first page is TBD (Q9), NOT ASSERTED. Observed body text: "LogsMonth 2026-12" (nothing else) |
| UI-TC-136 | PASS | ui3-logs "UI-TC-136" (operations) and "136b" (lines): the next request carries the string "@@opaque-1" / "@@opaque-2" unchanged. Mutation M13 (cursor coerced to number) fails it | ui3-logs.log, ui3-mutation.log | Main-side handler only accepts numeric cursors (reads source: `num()`); the real service emits numeric offsets, so a string cursor is only exercised against the fake |
| UI-TC-137 | PASS | ui3-logs "UI-TC-137": real LogsService via dispatcher, 3 ops: cursor 1000 -> `{ok:true,data:{items:[]}}`; no cursor -> ids newest first [c,b,a], no `next` | ui3-logs.log | |
| UI-TC-138 | PASS | ui3-hosts "UI-TC-138": payload port is "" (empty string), alert on Port field, host list empty. Mutation M9 fails it | ui3-hosts.log, ui3-mutation.log | |
| UI-TC-139 | PASS | ui3-hosts "UI-TC-139": edit web1, clear port, save: alert on Port field, stored port still 22. Mutation M9 fails it | ui3-hosts.log, ui3-mutation.log | |
| UI-TC-140 | PASS | ui3-shell "UI-TC-140": status boom -> Saved -> Done (exact texts, boom gone); at each step sidebar button for f contains "failed" and a does not; clicking f shows alert containing boom. Mutation M6 fails it | ui3-shell.log, ui3-mutation.log | Sidebar mark (TBD Q15) observed as text `(failed: boom)` in f's button |
| UI-TC-141 | FAIL | ui3-shell "UI-TC-141b" (true remount: unmount + render with the same bridge). "UI-TC-141a" (rerender of the same mounted shell) PASSES | ui3-shell.log | See defect D1. Expectation quoted literally: "re-render the shell (remount)... status bar shows the latest message, not boom" |
| UI-TC-142 | PASS | ui3-logs "UI-TC-142": real service, 40 lines: reads at offsets exactly [0] after 3 scrolls; 40 lines in order L1..L40 | ui3-logs.log | |
| UI-TC-143 | PASS | ui3-hygiene "UI-TC-143": temp copy (rsync + symlinked node_modules), fixture with the two 2001:db8 addresses (plus a URL form); gitleaks exit 0 and repo-hygiene tracked-file test exit 0. Control (untouched copy) passes both | ui3-hygiene.log | Weak as a discriminator: the check has no IPv6 rule at all (see D2), so any IPv6 passes |
| UI-TC-144 | FAIL | ui3-hygiene "UI-TC-144 2001:db9::1 ... fails the check": gitleaks exit 0 and tracked-file test exit 0 | ui3-hygiene.log | See defect D2. The harness can detect: control "foreign IPv4" in the same position is flagged |
| UI-TC-145 | FAIL | ui3-hygiene: `host.example.com` passes (PASS); `example.org` as a URL (`https://example.org/x`) is flagged (PASS); `example.org` as a bare host name `{"address":"example.org"}` is NOT flagged (FAIL) | ui3-hygiene.log | See defect D3 |
| UI-TC-146 | PASS | ui3-logs "UI-TC-146": secret saved via core:secrets:set, never read; log line containing it; viewer line shows [REDACTED], value absent from innerHTML and textContent. Control 146b: unregistered secret does appear. Mutation M11 fails it | ui3-logs.log, ui3-mutation.log | |
| UI-TC-147 | PASS | ui3-shell "UI-TC-147": real Registry with redactor, secret saved via core:secrets:set; tool f registers channel a then throws with the value: list entry status failed, error contains [REDACTED] not the value; `tool:f:a` absent from dispatcher.list(); status bar, sidebar button and tool page alert contain [REDACTED]; value absent from DOM. Mutation M7 fails it. Control: without redactor value leaks | ui3-shell.log, ui3-mutation.log | |

## Defects

### D1 (UI-TC-141) status bar re-announces the startup failure after the shell is remounted. Severity S3
- Repro: `cd /tmp/qa-hangar-ui && npx vitest run test/qa/ui3-shell.test.tsx -t "UI-TC-141b"`
- Expected (case): "Emit "Saved", then re-render the shell (remount) without new listTools data change. The sidebar still lists `f` as failed; status bar shows the latest message, not `boom`."
- Actual: `UI-TC-141b observed status after remount: "Tool \"F tool\" failed to start: boom"`; assertion `expected 'Tool "F tool" failed to start: boom' not to contain 'boom'`. The sidebar part holds. Re-render of the same mounted instance (141a) keeps "Saved".
- Cause (read in src/renderer/App.tsx): the latest status lives only in App's React state; a new App instance builds its initial status from listTools again.
- Caveat: the case wording "remount" may mean a re-render (141a passes). Under the literal reading it fails. A renderer reload would also lose "Saved" since main does not resend core:status. Needs a decision whether remount persistence is intended; I did not relax the expectation. Impact: cosmetic. 

### D2 (UI-TC-144) the repo-data check has no IPv6 rule; 2001:db9::1 is not flagged. Severity S3
- Repro: copy the repo (rsync -a --exclude /out --exclude /.vitest --exclude /dist, keep .git), add test/fixtures/ui3-fixture.json with `{"address":"2001:db9::1"}`, run `gitleaks detect --source . --config .gitleaks.toml --no-git --redact --exit-code 2` and `npx vitest run test/repo-hygiene.test.ts` (automated: `npx vitest run test/qa/ui3-hygiene.test.ts`).
- Expected (case): "The check fails and names the offending value."
- Actual: `UI-TC-144 observed: gitleaks exit 0 tracked-file test exit 0`. .gitleaks.toml has only the IPv4 rule `non-documentation-ipv4`; the tracked-file test in test/repo-hygiene.test.ts matches IPv4 only. Any IPv6 address passes, so the "2001:db8::/32 only" restriction is not enforced.
- Impact: real IPv6 infrastructure addresses in fixtures would not be caught.

### D3 (UI-TC-145) `example.org` is not flagged when it appears as a bare host name. Severity S3
- Repro: same copy as D2, fixture `{"address":"example.org"}`; automated: `npx vitest run test/qa/ui3-hygiene.test.ts -t "bare host name"`.
- Expected (case): "`host.example.com` passes; `example.org` fails the check." (scaffold: "gitleaks custom rules plus a test enumerating tracked files SHALL check for other domains/IPs in fixtures")
- Actual: `UI-TC-145 bare observed: gitleaks exit 0 tracked-file test exit 0`. Only host names in `http(s)://` URLs are checked by the tracked-file test (`https://example.org/x` is flagged, exit 1); gitleaks has no domain rule. Host fixtures store names in an `address` field, not a URL, so a real domain there passes.
- Impact: real domains in fixtures would not be caught.

## Observations (not defects)
- Developer-declared deviations seen working as described: update payload is `{id, ...input}` (HostsTab sends it; handler `str(payload,'id')`), core:hosts:list returns HostView with secretIsSet, confirmHostKey needs the fingerprint from the last probe, core:logs:listMonths exists.
- Secrets tab shows only tool slots; per-host secrets have no row there (UI-TC-127 verified at channel level).
- Host update also drops the fingerprint when jumpHostId changes (read in src/main/core/hosts.ts, `changedRoute`; not run). The spec text names only address and port; no case in my range covers it.
- Per-host secret over 4096 characters on the host form (create path removes the host again; update path saves the host first, then rejects the secret): read in source (core-channels.ts), not run, so partial-save on update is unverified.
- TBD items not asserted: message wording (Q7), last-page marker shape / mandatory further request / empty-first-page display (Q9), sidebar failure marking (Q15).

## Test-infrastructure concerns
- Bridge is in-process (Dispatcher.dispatch called directly), so Electron structured-clone behaviour of NaN, "" and large strings (4096/4097 chars) and the preload whitelist are not exercised. `npm run smoke` was not run by me (no manual-only cases in my range).
- Crypto is the fake XOR backend; "encryption unavailable" is simulated by a flag.
- UI-TC-143..145 run in a temp copy with node_modules symlinked and test/qa excluded; the copy runs repo-hygiene.test.ts filtered with -t. The control (untouched copy passes) is in the same file.
- One gitleaks scan of docs/qa during my run reported "leaks found: 1" once; the immediate re-run (and the final one) said "no leaks found". Not reproducible; likely another agent's file mid-write, not identified.
- Other QA agents share /tmp/qa-hangar-ui/test/qa; I ran by explicit path only.
