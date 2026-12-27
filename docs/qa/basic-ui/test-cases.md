# QA Test Cases: basic-ui

- Change: `basic-ui`
- Spec files read: `openspec/changes/basic-ui/specs/shell/spec.md` (only source of expected results); `openspec/changes/architecture-scaffold/specs/scaffold/spec.md` (secret status rules, host key probe/check, host removal guards, tool listing, core channels). Also read for test approach only: `proposal.md`, `tasks.md`, `design.md` of `basic-ui`.
- Date: 2026-12-18 (updated for the spec revision below)
- Spec revision read: `shell/spec.md` as of 2026-12-18 including the final requirements "Clarifications" (scenarios "Keep own name", "Probe fails") and "Clarifications 2" (scenario "Last page"); scaffold `scaffold/spec.md` including its "Clarifications" and "Clarifications 2" requirements. No revision id is recorded in the spec files.
- Status: designed, not executed (no app code exists yet)
- Change log: first revision added UI-TC-105..122 and changed 005, 046, 075, 077, 081, 086 (marked "(rev 2026-12-18)" in Maps to). Rev2 (Clarifications 2) added UI-TC-123..147 and changed UI-TC-017, 054, 062, 070, 104, 116, 119, 122 (marked "[Rev2 2026-12-18]" in Expected result).
- [UA4 2026-12-19] ui-adjustments-4 moved host management from Settings > Hosts to Certificates > Deployment targets (Hosts section; Settings has only Secrets and Security). Cases of this document that open the host list or form (UI-TC-015..050, 105..122, 138..139 and the host dialogs) run against the new place; only the location wording of UI-TC-039, 040 and 042 named the tab and was changed (marked "was:"); expected results are unchanged except that the page may show its own load banner next to the Hosts section message (UI-TC-039).
- "TBD" in a case means the spec does not state it; per product it is not assumed and not blocking.

Conventions
- Automation `component/unit test with fakes`: vitest + @testing-library/react + jsdom, `window` bridge replaced by fakes; main-process handlers tested with fake crypto backend, fake file storage and fake ssh service (per design section 8). Not Electron.
- Automation `manual-skipped`: needs a real Electron window, a real SSH server or real OS keychain; skipped in automated runs, reason given.
- Example data uses only `example.com` and `192.0.2.0/24` (scaffold rule "No real infrastructure data in repo").
- "Host fixture" = a valid host: name `web1`, address `192.0.2.10`, port 22, user `deploy`, auth.type `key`, keyPath `/keys/id_example`.

## Requirement: Shell layout

| ID | Type | Maps to | Preconditions | Steps | Expected result | Automation | Skip reason |
|---|---|---|---|---|---|---|---|
| UI-TC-001 | normal | Shell layout / Navigate | listTools fake returns tools `a` and `b`, both with renderer pages | 1. Render shell. 2. Click `b` in sidebar. | The main area shows tool `b`'s page. | component/unit test with fakes | |
| UI-TC-002 | normal | Shell layout / No tools | listTools fake returns `[]` | Render shell. | The sidebar shows "No tools". | component/unit test with fakes | |
| UI-TC-003 | normal | Shell layout / Tool without page | listTools returns tool `x` (status ok) that has no entry in the renderer tool map | Click `x`. | A "no page" placeholder is shown. | component/unit test with fakes | |
| UI-TC-004 | normal | Shell layout (sidebar content) | listTools returns 3 tools | Render shell. | The sidebar shows all 3 registered tools, taken from the main-process registry list. | component/unit test with fakes | |
| UI-TC-005 | error | Shell layout (failed tool); Clarifications (rev 2026-12-18) | listTools returns tool `f` with status `failed` and error text `boom` | Select `f`. | The tool's error (`boom`) is shown for that tool; the status bar also shows the startup failure (text contains `boom`) per Clarifications. | component/unit test with fakes | |
| UI-TC-006 | normal | Shell layout (settings and logs views) | Shell rendered | Open settings view; open logs view. | The main area shows the settings view, then the logs view. | component/unit test with fakes | |
| UI-TC-007 | normal | Shell layout (status bar) | Shell rendered | Emit `core:status` event `{level, text:"Saved"}`. | The bottom status bar shows "Saved". | component/unit test with fakes | |
| UI-TC-008 | boundary | Shell layout (status bar, latest message) | Shell rendered | Emit status "First", then status "Second". | The status bar shows "Second" only (latest message). | component/unit test with fakes | |
| UI-TC-009 | regression | Shell layout / Navigate | Tools `a`, `b`, settings and logs views available | Navigate a -> b -> settings -> logs -> a. | After each click the main area shows exactly the clicked target; returning to `a` shows `a`'s page, not stale content of `b`. | component/unit test with fakes | |
| UI-TC-010 | boundary | Shell layout / No tools vs one tool | listTools returns exactly 1 tool | Render shell. | "No tools" is not shown; the single tool is listed. | component/unit test with fakes | |

## Requirement: Cert placeholder

| ID | Type | Maps to | Preconditions | Steps | Expected result | Automation | Skip reason |
|---|---|---|---|---|---|---|---|
| UI-TC-011 | normal | Cert placeholder / Placeholder | listTools includes `cert`; renderer map has the cert page | Click `cert`. | "Not implemented yet" is shown. | component/unit test with fakes | |
| UI-TC-012 | normal | Cert placeholder (registered tool) | Real registry with the cert tool module | Call listTools. | Result contains an entry with id `cert`. | component/unit test with fakes | |
| UI-TC-013 | regression | Cert placeholder (channels registered) | Dispatcher with this change's registrations | Enumerate registered channels. | Channels under `core:hosts:*`, `core:secrets:*` and `core:logs:*` are registered. | component/unit test with fakes | |
| UI-TC-014 | regression | Cert placeholder / Placeholder (vs. app window) | Packaged app | Launch the app, click `cert` in the sidebar. | The real window shows "Not implemented yet". | manual-skipped | Needs a real Electron window; automated coverage is UI-TC-011. |

## Requirement: Hosts management

| ID | Type | Maps to | Preconditions | Steps | Expected result | Automation | Skip reason |
|---|---|---|---|---|---|---|---|
| UI-TC-015 | normal | Hosts management / Add host | Empty hosts file | Submit the host fixture. | It appears in the list. | component/unit test with fakes | |
| UI-TC-016 | normal | Hosts management / Add host (persists after restart) | UI-TC-015 done | Re-create the hosts service on the same storage (simulated restart); list hosts. | The host is loaded unchanged and has a generated `id`. | component/unit test with fakes | |
| UI-TC-017 | normal | Hosts management (port default) | Empty hosts file | Submit a host with port omitted (field absent from the payload, not an empty string). | It is saved with port 22. [Rev2 2026-12-18] An empty-string port is a different input and is rejected (UI-TC-138); how the form distinguishes "omitted" from "empty" is TBD (Q16). | component/unit test with fakes | |
| UI-TC-018 | boundary | Hosts management (name 1-64) / Invalid host | Empty hosts file | Submit host with name length 0. | Rejected with a message on the `name` field. | component/unit test with fakes | |
| UI-TC-019 | boundary | Hosts management (name 1-64) | Empty hosts file | Submit host with name length 1 (`a`). | Accepted. | component/unit test with fakes | |
| UI-TC-020 | boundary | Hosts management (name 1-64) | Empty hosts file | Submit host with name length 64. | Accepted. | component/unit test with fakes | |
| UI-TC-021 | boundary | Hosts management (name 1-64) / Invalid host | Empty hosts file | Submit host with name length 65. | Rejected with a message on the `name` field. | component/unit test with fakes | |
| UI-TC-022 | error | Hosts management / Invalid host (duplicate name) | Host `web1` exists | Submit another host named `web1`. | Rejected with a message on the `name` field; list unchanged. | component/unit test with fakes | |
| UI-TC-023 | boundary | Hosts management (port 1-65535) / Invalid host | Empty hosts file | Submit port 0. | Rejected with a message on the `port` field. | component/unit test with fakes | |
| UI-TC-024 | boundary | Hosts management (port 1-65535) | Empty hosts file | Submit port 1. | Accepted. | component/unit test with fakes | |
| UI-TC-025 | boundary | Hosts management (port 1-65535) | Empty hosts file | Submit port 65535. | Accepted. | component/unit test with fakes | |
| UI-TC-026 | boundary | Hosts management (port 1-65535) / Invalid host | Empty hosts file | Submit port 65536. | Rejected with a message on the `port` field. | component/unit test with fakes | |
| UI-TC-027 | error | Hosts management / Invalid host (address) | Empty hosts file | Submit address `a b`. | Rejected with a message on the `address` field. | component/unit test with fakes | |
| UI-TC-028 | normal | Hosts management (address: any IP allowed) | Empty hosts file | Submit address `192.0.2.10`; then a second host with address `example.com`. | Both accepted. | component/unit test with fakes | |
| UI-TC-029 | error | Hosts management / Invalid host (user) | Empty hosts file | Submit empty `user`. | Rejected with a message on the `user` field. | component/unit test with fakes | |
| UI-TC-030 | error | Hosts management / Invalid host (key without path) | Empty hosts file | Submit auth.type `key` with empty `keyPath`. | Rejected with a message on the `keyPath` field. | component/unit test with fakes | |
| UI-TC-031 | normal | Hosts management (keyPath required only when key) | Empty hosts file | Submit auth.type `password` with no `keyPath`. | Accepted. | component/unit test with fakes | |
| UI-TC-032 | error | Hosts management (errors per field) | Empty hosts file | Submit a host with port 0 and empty user at once. | Both errors returned, each keyed to its own field (`port`, `user`). | component/unit test with fakes | |
| UI-TC-033 | normal | Hosts management (errors displayed next to the field) | Hosts form with fake bridge returning `{port: "invalid"}` | Submit the form. | The error message is rendered next to the port field, not elsewhere. | component/unit test with fakes | |
| UI-TC-034 | regression | Hosts management (validation in main process) | Handler invoked directly (bypassing the form) | Send a payload with port 65536. | Handler returns the per-field validation error; nothing saved. | component/unit test with fakes | |
| UI-TC-035 | normal | Hosts management (secret not in record) | Empty hosts file; fake secrets store | Create a key host with passphrase `passphrase-1`. | The persisted hosts file text does not contain `passphrase-1`; the passphrase is stored as secret `host.<id>.passphrase`. | component/unit test with fakes | |
| UI-TC-036 | normal | Hosts management / Edit and delete (edit) | Host `web1` exists | Edit user to `ops` and save. | List shows `ops`; persists after simulated restart. | component/unit test with fakes | |
| UI-TC-037 | normal | Hosts management / Edit and delete (delete) | Host `web1` exists with secret `host.<id>.passphrase` set | Click remove, confirm the dialog. | Dialog states secrets are also removed; host disappears from list; persists after restart; secret `host.<id>.passphrase` is gone (status not set). | component/unit test with fakes | |
| UI-TC-038 | boundary | Hosts management / Edit and delete (confirmation required) | Same as UI-TC-037 | Click remove, cancel the dialog. | Host and its secret remain. | component/unit test with fakes | |
| UI-TC-039 | error | Hosts management / Corrupt hosts file | Hosts file content `{not json` | Open Certificates > Deployment targets (Hosts section); then try to add a host. [UA4 2026-12-19] was: Open hosts tab (Settings > Hosts). | An error is shown; the file bytes are identical to the original after both actions. | component/unit test with fakes | |
| UI-TC-040 | boundary | Hosts management (missing file = empty) | No hosts file | Open Certificates > Deployment targets (Hosts section). [UA4 2026-12-19] was: Open hosts tab (Settings > Hosts). | Empty list, no error. | component/unit test with fakes | |
| UI-TC-041 | regression | Hosts management (cert settings not in host record) | Create a host | Inspect the saved record and form fields. | Record has only: id, name, address, port, user, auth (type), keyPath, optional jumpHostId, optional tags (and the fingerprint field per host key requirement); no certificate path, key path for cert, services or unit names. | component/unit test with fakes | |
| UI-TC-042 | normal | Hosts management (list refresh after create, update, remove) | Certificates > Deployment targets open (Hosts section) [UA4 2026-12-19] was: Hosts tab open (Settings > Hosts) | Create, update, then remove a host. | List refreshes after each action without reload. | component/unit test with fakes | |

## Requirement: Host key confirmation

| ID | Type | Maps to | Preconditions | Steps | Expected result | Automation | Skip reason |
|---|---|---|---|---|---|---|---|
| UI-TC-043 | normal | Host key confirmation (shown after saving) | Fake probe returns `SHA256:abc` | Save a new host. | The UI shows the fingerprint `SHA256:abc` presented by the server. | component/unit test with fakes | |
| UI-TC-044 | normal | Host key confirmation (stored only after confirm) | Same as UI-TC-043; fingerprint shown | Check stored host before confirming. | Stored host has no fingerprint; list shows "not verified". | component/unit test with fakes | |
| UI-TC-045 | normal | Host key confirmation / Confirm | Fingerprint shown | Click confirm. | Fingerprint stored on the host; host shows verified. | component/unit test with fakes | |
| UI-TC-046 | boundary | Host key confirmation (stored only after confirm); Clarifications "rejecting the fingerprint leaves it unverified" (rev 2026-12-18) | Fingerprint shown | Reject (or close) the fingerprint dialog without confirming. | Nothing stored; host remains "not verified" in the list; no error dialog is required by the spec. | component/unit test with fakes | |
| UI-TC-047 | normal | Host key confirmation (not usable by ssh) | Host without confirmed fingerprint; real ssh service logic with fake transport | Call exec on the host. | Refused (scaffold "Mandatory host key check / No fingerprint"). | component/unit test with fakes | |
| UI-TC-048 | normal | Host key confirmation / Address change | Verified host | Edit address, save. | Fingerprint cleared; host shows "not verified". | component/unit test with fakes | |
| UI-TC-049 | regression | Host key confirmation / Address change (port) | Verified host | Edit port only, save. | Fingerprint cleared; host shows "not verified". | component/unit test with fakes | |
| UI-TC-050 | regression | Host key confirmation (address change then ssh) | Verified host; address edited | Call exec on the host. | Refused (no fingerprint). | component/unit test with fakes | |
| UI-TC-051 | normal | Host key confirmation (probe against real server) | Real SSH server on a lab address | Save a host pointing to it; compare shown fingerprint with `ssh-keygen -lf` of the server key. | Shown SHA-256 fingerprint equals the server's key fingerprint; no command was executed on the server. | manual-skipped | Needs a real SSH server; no such environment in the repo. |

## Requirement: Secret entry

| ID | Type | Maps to | Preconditions | Steps | Expected result | Automation | Skip reason |
|---|---|---|---|---|---|---|---|
| UI-TC-052 | normal | Secret entry (initial state) | Tool slot `cert.apiKey` (kind apiKey) declared, nothing stored | Open secrets tab. | Row shows "not set". | component/unit test with fakes | |
| UI-TC-053 | normal | Secret entry / After saving | Slot `cert.apiKey` | Type `abcdefghijkl1234` (16 chars), save. | Input is empty; row shows the last four characters `1234`; the full value is not rendered anywhere. | component/unit test with fakes | |
| UI-TC-054 | boundary | Secret entry (min 6) | Slot `cert.apiKey` | Save a 5-character value. | Rejected; row state unchanged. [Rev2 2026-12-18] The input keeps the typed 5 characters and an error message is shown (see UI-TC-123; message wording TBD). | component/unit test with fakes | |
| UI-TC-055 | boundary | Secret entry (min 6) / Short API key | Slot `cert.apiKey` | Save a 6-character value. | Accepted; row shows only "set". | component/unit test with fakes | |
| UI-TC-056 | boundary | Secret entry / Short API key | Slot `cert.apiKey` | Save an 8-character value. | Row shows only "set". | component/unit test with fakes | |
| UI-TC-057 | boundary | Secret entry / Short API key | Slot `cert.apiKey` | Save an 11-character value. | Row shows only "set" (no last four). | component/unit test with fakes | |
| UI-TC-058 | boundary | Secret entry (>= 12 shows last 4) | Slot `cert.apiKey` | Save a 12-character value ending `wxyz`. | Row shows `wxyz`. | component/unit test with fakes | |
| UI-TC-059 | boundary | Secret entry (passphrase shows only "set") | Host `web1` exists | Save `host.<id>.passphrase` with a 12-character value. | Row shows only "set"; no last four. | component/unit test with fakes | |
| UI-TC-060 | boundary | Secret entry (passphrase/password) | Host `web1` exists | Save `host.<id>.password` with a 6-character value, then a 20-character value. | Both accepted; row shows only "set" each time. | component/unit test with fakes | |
| UI-TC-061 | boundary | Secret entry (tool slot of kind passphrase) | Tool declares a passphrase-kind slot | Save a 20-character value. | Shows only "set". | component/unit test with fakes | |
| UI-TC-062 | error | Secret entry (empty input rejected) | Slot `cert.apiKey` | Save an empty value. | Rejected; status unchanged. [Rev2 2026-12-18] An error message is shown; the input stays (empty). | component/unit test with fakes | |
| UI-TC-063 | error | Secret entry / Unknown name | Dispatcher/handler under test | Invoke `core:secrets:set` with name `evil.name`. | Rejected; nothing stored. | component/unit test with fakes | |
| UI-TC-064 | error | Secret entry / Unknown name (unknown host id) | Handler under test; no host with id `nope` | Set `host.nope.passphrase`. | Rejected. | component/unit test with fakes | |
| UI-TC-065 | error | Secret entry (arbitrary names rejected) | Host `web1` exists | Set `host.<id>.token` (suffix other than passphrase/password). | Rejected. | component/unit test with fakes | |
| UI-TC-066 | error | Secret entry / Unknown name (unknown slot key) | Tool `cert` declares only `apiKey` | Set `cert.other`. | Rejected. | component/unit test with fakes | |
| UI-TC-067 | normal | Secret entry (per host name accepted) | Host `web1` exists | Set `host.<id>.passphrase` with a valid value. | Accepted. | component/unit test with fakes | |
| UI-TC-068 | normal | Secret entry / Overwrite and clear | Slot `cert.apiKey` set with a 16-character value | Overwrite with an 8-character value; then clear. | Status shows "set" after overwrite, then "not set" after clear. | component/unit test with fakes | |
| UI-TC-069 | normal | Secret entry (secrets grouped per declared slot) | Two tools declare slots | Open secrets tab. | A row per declared slot, grouped by tool. | component/unit test with fakes | |
| UI-TC-070 | error | Secret entry (encryption unavailable; scaffold Secret storage / Encryption unavailable) | Fake crypto backend reports unavailable | Save a valid secret. | Save refused; nothing written to storage. [Rev2 2026-12-18] The typed value stays in the input and an error message is shown (see UI-TC-124). | component/unit test with fakes | |
| UI-TC-071 | regression | Secret entry (no channel returns a secret value; Acceptance) | Write secret `S3cretValue-XYZ` through `core:secrets:set`; all dispatcher channels registered with fakes | Enumerate every registered channel, invoke each with plausible payloads, scan each response. | No response contains `S3cretValue-XYZ`. | component/unit test with fakes | |
| UI-TC-072 | regression | Secret entry / After saving (renderer state) | Slot `cert.apiKey` | Save `S3cretValue-XYZ`; inspect rendered DOM and component state/props. | Value appears nowhere in the DOM, including input value attribute. | component/unit test with fakes | |
| UI-TC-073 | regression | Secret entry (status response shape) | Passphrase secret stored | Call `core:secrets:slots` / status for a passphrase slot. | Response contains `isSet` and no `last4` key. | component/unit test with fakes | |

## Requirement: Log viewer

| ID | Type | Maps to | Preconditions | Steps | Expected result | Automation | Skip reason |
|---|---|---|---|---|---|---|---|
| UI-TC-074 | normal | Log viewer (operations newest first) | Fake logs service with 3 operations in the selected month with different times | Open logs view. | Operations listed newest first. | component/unit test with fakes | |
| UI-TC-075 | normal | Log viewer (operations loaded page by page); Clarifications page size 100 (rev 2026-12-18) | Fake with 250 operations in the month | Open logs view; scroll to the end of the list twice. | First request has no cursor and returns 100 items; the next request uses the returned cursor; the list then holds 200, then 250 items. | component/unit test with fakes | |
| UI-TC-076 | normal | Log viewer (selecting shows redacted lines) | Operation whose fake lines include `[REDACTED]` | Select the operation. | The redacted lines are shown as returned (`[REDACTED]` visible). | component/unit test with fakes | |
| UI-TC-077 | normal | Log viewer / Paging; Clarifications page size 100 (rev 2026-12-18) | Operation with 250 lines | Select operation, scroll to next page. | Selection loads lines 1..100 (offset 0); scrolling adds exactly one more `core:logs:read` call, with offset 100, returning lines 101..200; page one is not requested again. | component/unit test with fakes | |
| UI-TC-078 | regression | Log viewer (never requests raw files) | Spy on all bridge calls | Open logs, switch month, select operation, page through. | Only log channels (`core:logs:*`) are called; no call requests a raw file or path. | component/unit test with fakes | |
| UI-TC-079 | boundary | Log viewer / Empty or unreadable (no operations) | Fake returns zero operations | Open logs view. | "No logs" is shown. | component/unit test with fakes | |
| UI-TC-080 | error | Log viewer / Empty or unreadable (unreadable) | Fake log read rejects with an error | Open logs view / select operation. | An error message is shown (not "No logs"). | component/unit test with fakes | |
| UI-TC-081 | boundary | Log viewer (paging, single page); Clarifications "last page is the one with fewer" (rev 2026-12-18) | Operation with 99 lines | Select operation; scroll to the end. | 99 lines shown; exactly one `core:logs:read` call (offset 0); scrolling issues no further request because a page with fewer than 100 items is the last page. | component/unit test with fakes | |

## Requirement: Jump host and tags validation

| ID | Type | Maps to | Preconditions | Steps | Expected result | Automation | Skip reason |
|---|---|---|---|---|---|---|---|
| UI-TC-082 | normal | Jump host and tags validation (valid jump host) | Hosts A and B exist | Set A.jumpHostId = B. | Accepted. | component/unit test with fakes | |
| UI-TC-083 | error | Jump host / Self or missing jump host | Host A exists | Set A.jumpHostId = A.id. | Rejected. | component/unit test with fakes | |
| UI-TC-084 | error | Jump host / Self or missing jump host | Host A exists | Set jumpHostId to an id that names no host. | Rejected. | component/unit test with fakes | |
| UI-TC-085 | error | Jump host / Cycle | A.jumpHostId = B already saved | Save B with jumpHostId = A. | The second save is rejected. | component/unit test with fakes | |
| UI-TC-086 | boundary | Jump host / Cycle (3 hosts); Clarifications (rev 2026-12-18) | A->B, B->C saved | Save C with jumpHostId = A. | Rejected (cycle). Clarifications (rev 2026-12-18): "jump-host cycles of any length are rejected". | component/unit test with fakes | |
| UI-TC-087 | boundary | Tags (at most 10) | Host A | Submit exactly 10 valid tags. | Accepted. | component/unit test with fakes | |
| UI-TC-088 | error | Jump host and tags / Bad tags | Host A | Submit 11 valid tags. | Rejected. | component/unit test with fakes | |
| UI-TC-089 | error | Jump host and tags / Bad tags | Host A | Submit a tag `a b`. | Rejected. | component/unit test with fakes | |
| UI-TC-090 | boundary | Tags (1-32 chars) | Host A | Submit tags of length 1 and length 32 (`a`...). | Both accepted. | component/unit test with fakes | |
| UI-TC-091 | boundary | Tags (1-32 chars) | Host A | Submit a tag of length 33. | Rejected. | component/unit test with fakes | |
| UI-TC-092 | boundary | Tags (1-32 chars) | Host A | Submit an empty tag (length 0). | Rejected. | component/unit test with fakes | |
| UI-TC-093 | normal | Tags (charset a-z 0-9 - _) | Host A | Submit tag `web-1_x`. | Accepted. | component/unit test with fakes | |
| UI-TC-094 | error | Tags (charset) | Host A | Submit tags `Web` (uppercase), `a.b`, `a/b` separately. | Each rejected. | component/unit test with fakes | |
| UI-TC-095 | normal | Tags (optional) | Host A | Submit host with no `tags`. | Accepted. | component/unit test with fakes | |
| UI-TC-096 | error | Jump host / Remove in use | A.jumpHostId = B | Remove B. | Removal rejected with a message; B still listed. | component/unit test with fakes | |
| UI-TC-097 | error | Jump host and tags (active cert run guard) | Fake removal guard registered that refuses host `web1` with reason "cert run active" | Remove `web1`. | Removal rejected with the guard's reason shown. | component/unit test with fakes | |
| UI-TC-098 | normal | Jump host (removal after dependency gone) | A.jumpHostId = B; then A.jumpHostId cleared | Remove B. | Removal succeeds. | component/unit test with fakes | |
| UI-TC-099 | error | Jump host and tags (errors per field) | Host A | Submit jumpHostId = self and 11 tags together. | Both errors returned, on `jumpHostId` and `tags`. | component/unit test with fakes | |

## Requirement: Log viewing order

| ID | Type | Maps to | Preconditions | Steps | Expected result | Automation | Skip reason |
|---|---|---|---|---|---|---|---|
| UI-TC-100 | normal | Log viewing order / Select month | Operations exist in 2026-11 and 2026-12 | Select 2026-11. | Only 2026-11 operations are listed, newest first. | component/unit test with fakes | |
| UI-TC-101 | normal | Log viewing order (month selector) | Operations only in 2026-10 and 2026-12 | Open month selector. | Lists 2026-10 and 2026-12 only; 2026-11 is not listed. | component/unit test with fakes | |
| UI-TC-102 | normal | Log viewing order (lines oldest first) | Operation with lines written L1, L2, L3 | Select the operation. | Lines shown in order L1, L2, L3. | component/unit test with fakes | |
| UI-TC-103 | boundary | Log viewing order (lines order across pages) | Operation with lines L1..L2N over 2 pages | Load both pages. | Order is L1..L2N continuous; page two follows page one. | component/unit test with fakes | |
| UI-TC-104 | boundary | Log viewing order (month selector, no months) | listMonths returns `[]` | Open logs view. | [Rev2 2026-12-18] The month selector is hidden (not in the DOM or not visible) and "No logs" is shown (Clarifications 2). Replaces the earlier "empty selector" reading; see UI-TC-132. | component/unit test with fakes | |

## Requirement: Clarifications (added in spec revision 2026-12-18)

Cases below cover the "Clarifications" requirement and its scenarios. IDs continue after UI-TC-104.

| ID | Type | Maps to | Preconditions | Steps | Expected result | Automation | Skip reason |
|---|---|---|---|---|---|---|---|
| UI-TC-105 | normal | Clarifications / Keep own name | Host `web1` exists | Edit its address to `192.0.2.11`, leave name `web1`, save. | Saved; no duplicate-name error on `name`; list shows one `web1` with the new address. | component/unit test with fakes | |
| UI-TC-106 | error | Clarifications (own name only; regression for Hosts management / Invalid host duplicate) | Hosts `web1` and `web2` exist | Edit `web2`, change its name to `web1`, save. | Rejected with a message on the `name` field (duplicate of another host); `web2` unchanged. | component/unit test with fakes | |
| UI-TC-107 | normal | Clarifications (fingerprint kept unless address or port changes) | Verified host `web1` | Edit only `user` to `ops`, save. | Fingerprint is still stored; host still shows verified. | component/unit test with fakes | |
| UI-TC-108 | regression | Clarifications (fingerprint kept unless address or port changes) | Verified host `web1` | Open edit, re-submit the same address and port, change nothing else, save. | Fingerprint is still stored; host still shows verified. | component/unit test with fakes | |
| UI-TC-109 | normal | Clarifications (passphrase optional) | Empty hosts file; fake secrets store | Save a key host without entering a passphrase. | Accepted; no error on any passphrase field; secret `host.<id>.passphrase` status is "not set". | component/unit test with fakes | |
| UI-TC-110 | normal | Clarifications (password optional) | Empty hosts file; fake secrets store | Save a host with auth.type `password` without entering a password. | Accepted; secret `host.<id>.password` status is "not set". | component/unit test with fakes | |
| UI-TC-111 | error | Clarifications / Probe fails | Fake probe rejects with a connection error | Save a new host. | An error is shown; no fingerprint dialog appears; the list shows the host as "not verified"; no fingerprint stored. | component/unit test with fakes | |
| UI-TC-112 | regression | Clarifications / Probe fails (stays unusable) | Same as UI-TC-111 | Call exec on that host through the real ssh service logic with fake transport. | Refused (scaffold "Mandatory host key check / No fingerprint"). | component/unit test with fakes | |
| UI-TC-113 | regression | Clarifications (rejecting the fingerprint leaves it unverified) | Fingerprint shown | Reject it, then call exec on the host. | Host shows "not verified"; exec refused. | component/unit test with fakes | |
| UI-TC-114 | error | Clarifications (port must be an integer) | Empty hosts file | Submit port `22.5`. | Rejected with a message on the `port` field. | component/unit test with fakes | |
| UI-TC-115 | error | Clarifications (port must be an integer) | Empty hosts file | Submit port `abc`. | Rejected with a message on the `port` field. | component/unit test with fakes | |
| UI-TC-116 | normal | Clarifications (IPv6 accepted) | Empty hosts file | Submit address `2001:db8::1`. | Accepted; no error on `address`. [Rev2 2026-12-18] The fixture `2001:db8::1` is inside 2001:db8::/32, which Clarifications 2 allows in fixtures, so the repo-data check does not flag it (UI-TC-143). | component/unit test with fakes | |
| UI-TC-117 | error | Clarifications (duplicate tags rejected) | Host A | Submit tags `["web","web"]`. | Rejected with a message on the `tags` field; `["web","db"]` is accepted. | component/unit test with fakes | |
| UI-TC-118 | boundary | Clarifications (cycles of any length) | A->B, B->C, C->D saved | Save D with jumpHostId = A. | Rejected (4-host cycle). | component/unit test with fakes | |
| UI-TC-119 | boundary | Clarifications (log pages hold 100; last page has fewer) | Fake month with exactly 100 operations | Open logs view; scroll to the end of the list. | First page returns 100 items with no last-page marker. [Rev2 2026-12-18] The spec stops requesting only on fewer than 100 items or a server last-page marker, so a full unmarked page is not a stop condition: a further request is allowed (fake returns 0 items); list shows 100 items, no error, no further request after the empty page. Whether the further request is mandatory is TBD (Q9). | component/unit test with fakes | |
| UI-TC-120 | boundary | Clarifications (last page is the one with fewer) | Operation with 237 lines | Select operation; scroll to the end repeatedly. | Requests at offsets 0, 100, 200; the third returns 37 lines and no fourth request is made; all 237 lines shown in written order. | component/unit test with fakes | |
| UI-TC-121 | normal | Clarifications (startup failure shown in status bar) | listTools returns tool `f` with status `failed`, error `boom` | Render shell. | Status bar text contains `boom` without selecting the tool. | component/unit test with fakes | |
| UI-TC-122 | normal | Clarifications (startup failure in status bar); Shell layout (status bar, latest message) | After UI-TC-121, emit `core:status` "Saved" | Observe status bar. | [Rev2 2026-12-18] Status bar shows "Saved": a tool failure message in the status bar is replaced by later messages (Clarifications 2). The sidebar entry for `f` is unaffected (UI-TC-140). | component/unit test with fakes | |

## Requirement: Clarifications 2 (added in spec revision Rev2 2026-12-18)

Cases below cover the shell spec's "Clarifications 2" requirement and its scenario "Last page". IDs continue after UI-TC-122. In this section "the viewer" means the log viewer; "page" applies to both the operations list and the lines list unless stated.

| ID | Type | Maps to | Preconditions | Steps | Expected result | Automation | Skip reason |
|---|---|---|---|---|---|---|---|
| UI-TC-123 | error | Clarifications 2 (failed secret save keeps input and shows error) | Slot `cert.apiKey` | Type `abcde` (5 characters), save. | [Rev2 2026-12-18] Save is rejected; the input still contains `abcde`; an error message is visible near the row; row state unchanged. Message wording is TBD (Q7). | component/unit test with fakes | |
| UI-TC-124 | error | Clarifications 2 (failed secret save keeps input); Secret entry (encryption unavailable) | Fake crypto backend reports unavailable; slot `cert.apiKey` | Type `validvalue12345`, save. | [Rev2 2026-12-18] Nothing is written; the input still contains `validvalue12345`; an error message is shown. Message wording TBD (Q7). | component/unit test with fakes | |
| UI-TC-125 | error | Clarifications 2 (failed save keeps input; 4096 limit) | Slot `cert.apiKey` | Type a 4097-character value, save. | [Rev2 2026-12-18] Save is not accepted; the input still holds the 4097 characters; an error message is shown; row state unchanged. Message wording TBD (Q7). | component/unit test with fakes | |
| UI-TC-126 | regression | Clarifications 2 + Secret entry / After saving (state walk) | Slot `cert.apiKey` | 1. Save `abcde` (fails, input kept). 2. Replace the input with `abcdefghijkl1234`, save. | [Rev2 2026-12-18] After step 1 input = `abcde` and an error is visible; after step 2 the input is empty, the error is gone, the row shows `1234`. Checks that keeping the input on failure does not stop the clear-on-success rule. | component/unit test with fakes | |
| UI-TC-127 | boundary | Clarifications 2 (maximum secret length 4096) | Host `web1` exists | Save `host.<id>.passphrase` with exactly 4096 characters. | [Rev2 2026-12-18] Accepted; row shows only "set"; input cleared. (Reading "limited to 4096" as "4096 allowed, 4097 not"; confirm in Q10.) | component/unit test with fakes | |
| UI-TC-128 | boundary | Clarifications 2 (maximum 4096) / Secret entry (API key last four) | Slot `cert.apiKey` | Save a 4096-character value ending `wxyz`. | [Rev2 2026-12-18] Accepted; row shows `wxyz`; the full value is not rendered. | component/unit test with fakes | |
| UI-TC-129 | boundary | Clarifications 2 (maximum 4096, validation in main process) | Handler invoked directly (bypassing the form) | Call `core:secrets:set` for `cert.apiKey` with 4097 characters. | [Rev2 2026-12-18] Handler rejects; nothing stored; status stays "not set". | component/unit test with fakes | |
| UI-TC-130 | normal | Clarifications 2 (clearing an unset secret is a no-op success) | Slot `cert.apiKey` never saved | Click clear on the row. | [Rev2 2026-12-18] No error message is shown; the row still shows "not set". | component/unit test with fakes | |
| UI-TC-131 | normal | Clarifications 2 (clearing an unset secret) | Handler invoked directly; secret storage empty | Call the clear operation of `core:secrets` for `cert.apiKey`. | [Rev2 2026-12-18] Returns success (no rejection); storage content is byte-identical before and after. | component/unit test with fakes | |
| UI-TC-132 | boundary | Clarifications 2 (no months: selector hidden, "No logs") | listMonths fake returns `[]` | Open logs view. | [Rev2 2026-12-18] The month selector is not shown; "No logs" is shown; no operations request is made for a month. | component/unit test with fakes | |
| UI-TC-133 | boundary | Clarifications 2 / Last page | Fake month with 40 operations in one page | Open logs view; scroll to the end of the list. | [Rev2 2026-12-18] Exactly one operations request is made (no cursor); 40 items listed; no further request. | component/unit test with fakes | |
| UI-TC-134 | boundary | Clarifications 2 (server marks the last page) | Fake returns a page of 100 operations flagged as the last page | Open logs view; scroll to the end. | [Rev2 2026-12-18] No further request; 100 items shown. The name and shape of the last-page marker are TBD (Q9); the fake uses whatever the scaffold paging result defines. | component/unit test with fakes | |
| UI-TC-135 | regression | Clarifications 2 (fewer than 100 includes zero) | Fake returns an empty page (0 items) for the first request | Open logs view; scroll repeatedly. | [Rev2 2026-12-18] Exactly one request; no repeated requests (no request loop). What is displayed for an empty first page of a listed month is TBD (Q9); no error is expected. | component/unit test with fakes | |
| UI-TC-136 | regression | Clarifications 2 (opaque cursor; scaffold Clarifications 2 "opaque cursor") | Fake returns cursor `"@@opaque-1"` for page one | Open logs view; scroll to next page. | [Rev2 2026-12-18] The second request carries exactly `"@@opaque-1"` unchanged. | component/unit test with fakes | |
| UI-TC-137 | boundary | Scaffold Clarifications 2 (out-of-range cursor returns an empty page; newest first) | Real logs service over fake storage with 3 operations | Request operations with a cursor beyond the end; request without cursor. | [Rev2 2026-12-18] Out-of-range cursor returns an empty page, no error; request without cursor returns the 3 operations newest first. | component/unit test with fakes | |
| UI-TC-138 | error | Clarifications 2 (empty port rejected) | Empty hosts file | Submit a new host with `port` set to the empty string. | [Rev2 2026-12-18] Rejected with a message on the `port` field; nothing saved (does not become 22). | component/unit test with fakes | |
| UI-TC-139 | error | Clarifications 2 (empty port rejected) | Host `web1` (port 22) exists | Edit `web1`, clear the port field, save. | [Rev2 2026-12-18] Rejected with a message on the `port` field; stored port stays 22. | component/unit test with fakes | |
| UI-TC-140 | regression | Clarifications 2 (failure message replaced in status bar, sidebar keeps the failed tool) | listTools returns tool `f` status `failed`, error `boom`, plus ok tool `a` | 1. Render shell (status bar shows `boom`). 2. Emit `core:status` "Saved". 3. Emit `core:status` "Done". 4. Click `f`. | [Rev2 2026-12-18] After step 2 and 3 the status bar shows "Saved" then "Done" and no longer `boom`; in every step the sidebar still lists `f` with a failed indication distinguishable from `a`; step 4 shows `f`'s error `boom`. How the sidebar marks a failed tool visually is TBD (Q15). | component/unit test with fakes | |
| UI-TC-141 | boundary | Clarifications 2 (failure persists in sidebar after the message is replaced) | Same as UI-TC-140 | Emit "Saved", then re-render the shell (remount) without new listTools data change. | [Rev2 2026-12-18] The sidebar still lists `f` as failed; status bar shows the latest message, not `boom`. | component/unit test with fakes | |
| UI-TC-142 | normal | Clarifications 2 / Last page (lines) | Operation with 40 lines | Select the operation; scroll to the end. | [Rev2 2026-12-18] Exactly one `core:logs:read` call (offset 0); 40 lines shown in written order; no further request. | component/unit test with fakes | |
| UI-TC-143 | normal | Clarifications 2 (2001:db8::/32 exempt from fixture rule); scaffold "No real infrastructure data in repo" | Temp copy of repo test fixtures; tracked-file check enabled | Add fixtures containing `2001:db8::1` and `2001:db8:ffff:ffff:ffff:ffff:ffff:ffff`; run the check. | [Rev2 2026-12-18] The check does not fail for either address. | component/unit test with fakes | |
| UI-TC-144 | error | Clarifications 2 (exemption limited to 2001:db8::/32) | Same as UI-TC-143 | Add a fixture containing `2001:db9::1` (just outside the range); run the check. | [Rev2 2026-12-18] The check fails and names the offending value (scaffold "Foreign IP in fixture": any IP outside the allowed ranges fails). | component/unit test with fakes | |
| UI-TC-145 | normal | Scaffold Clarifications 2 (`example.com` and subdomains exempt) | Same as UI-TC-143 | Add fixtures containing `host.example.com`, then separately `example.org`. | [Rev2 2026-12-18] `host.example.com` passes; `example.org` fails the check. | component/unit test with fakes | |
| UI-TC-146 | regression | Scaffold Clarifications ("saved but never read" secret is redacted) applied in log viewer | Real redactor and logs service over fakes; secret `S3cretValue-XYZ` saved via `core:secrets:set`, never read; a log line containing it is written | Open the viewer, select that operation. | [Rev2 2026-12-18] The line shows `[REDACTED]` and the viewer DOM does not contain `S3cretValue-XYZ`. | component/unit test with fakes | |
| UI-TC-147 | regression | Scaffold Clarifications 2 (error text of a failed tool is redacted; a tool that throws on load has its channels removed) | Real registry; saved secret `S3cretValue-XYZ`; tool `f` throws on load with message containing that value, after registering channel `a` | Call listTools and enumerate channels; render shell. | [Rev2 2026-12-18] Entry `f` has status `failed` and its error text contains `[REDACTED]` instead of the value, in the sidebar, the tool page and the status bar; channel `tool:f:a` is not in the enumerated channels. | component/unit test with fakes | |

## Traceability

Every Requirement and Scenario heading in `specs/shell/spec.md` (current revision, including Clarifications 2), with covering cases. Cases marked in Rev2 are in the "Cases" column too.

| Requirement / Scenario | Cases |
|---|---|
| Shell layout | UI-TC-001..010, 121, 140, 141 |
| - Scenario: Navigate | UI-TC-001, 009 |
| - Scenario: No tools | UI-TC-002, 010 |
| - Scenario: Tool without page | UI-TC-003 |
| Cert placeholder | UI-TC-011..014 |
| - Scenario: Placeholder | UI-TC-011, 014 |
| Hosts management | UI-TC-015..042, 138, 139 |
| - Scenario: Add host | UI-TC-015, 016 |
| - Scenario: Invalid host | UI-TC-018, 021, 022, 023, 026, 027, 029, 030, 032, 138 |
| - Scenario: Edit and delete | UI-TC-036, 037, 038 |
| - Scenario: Corrupt hosts file | UI-TC-039 |
| Host key confirmation | UI-TC-043..051 |
| - Scenario: Confirm | UI-TC-045 |
| - Scenario: Address change | UI-TC-048, 049, 050 |
| Secret entry | UI-TC-052..073, 123..131 |
| - Scenario: After saving | UI-TC-053, 072, 126 |
| - Scenario: Short API key | UI-TC-055, 056, 057 |
| - Scenario: Unknown name | UI-TC-063, 064, 065, 066 |
| - Scenario: Overwrite and clear | UI-TC-068, 130, 131 |
| Log viewer | UI-TC-074..081, 132..136, 142 |
| - Scenario: Paging | UI-TC-075, 077, 136 |
| - Scenario: Empty or unreadable | UI-TC-079, 080, 132 |
| Jump host and tags validation | UI-TC-082..099 |
| - Scenario: Self or missing jump host | UI-TC-083, 084 |
| - Scenario: Cycle | UI-TC-085, 086, 118 |
| - Scenario: Bad tags | UI-TC-088, 089 |
| - Scenario: Remove in use | UI-TC-096 |
| Log viewing order | UI-TC-100..104 |
| - Scenario: Select month | UI-TC-100, 101 |
| Clarifications | UI-TC-105..122; also 005, 046, 075, 077, 081, 086 |
| - Scenario: Keep own name | UI-TC-105, 106 |
| - Scenario: Probe fails | UI-TC-111, 112 |
| Clarifications 2 | UI-TC-123..147; also 017, 054, 062, 070, 104, 116, 119, 122 |
| - Scenario: Last page | UI-TC-133, 134, 135, 142 (40 items -> no further request) |

Scaffold requirements that basic-ui depends on (only those exercised by cases above):

| Scaffold Requirement / Scenario | Cases |
|---|---|
| Secret storage (Encryption unavailable; Long/Short secret) | UI-TC-070, 124, 053, 055..058 |
| Secret status by slot kind / Passphrase | UI-TC-059..061, 073 |
| Redaction details / Too-short secret rejected | UI-TC-054 |
| Mandatory host key check / No fingerprint | UI-TC-047, 050, 112, 113 |
| Host key probe exception / Probe; Probe needs no confirmed fingerprint | UI-TC-043, 047 (probe only), 051 |
| Tool listing and context / Failed tool listed | UI-TC-005, 121, 140, 147 |
| Host removal guards / Guard refuses | UI-TC-096, 097 |
| Tool secret slots / Declared slots | UI-TC-069 |
| Core channels / Secrets channel | UI-TC-071, 073 |
| Single IPC dispatcher / Enumerate | UI-TC-013, 071 |
| No real infrastructure data in repo / Foreign IP in fixture | UI-TC-143, 144 |
| Clarifications (scaffold): saved but never read is redacted | UI-TC-146 |
| Clarifications 2 (scaffold): cursor, redacted tool error, load-throw channel removal, `example.com` exemption, 2001:db8::/32 | UI-TC-136, 137, 147, 145, 143 |

Gaps:
- Every shell Requirement and Scenario has at least one automated case. Manual-only supplementary cases: UI-TC-014, UI-TC-051.
- Partial: the "active cert run" removal guard is tested only with a fake guard (UI-TC-097); `cert-auto-renew` provides real runs.
- Not covered by this file (scaffold-internal, outside basic-ui behavior): Isolated renderer scenarios, Repository hygiene, Pinned toolchain, Log redaction scenarios (apart from UI-TC-146), Duplicate channel / duplicate tool id / colon in action, Notification, Replaceable crypto backend, Tool channel prefixing. They belong to the architecture-scaffold case set.
- Clarification sentences without a Scenario: covered by UI-TC-107..110, 113..121, 123..131, 138..141, 143.
- TBD items with a case asserting only the stated part: see open questions below.

## Resolved by spec (formerly open questions)

Original question numbers are kept for the remaining open items below.

- Q1 (own name on edit): Clarifications / Keep own name -> UI-TC-105, 106.
- Q2 (fingerprint kept on other edits): Clarifications ("kept unless address or port changes") -> UI-TC-107, 108.
- Q3 (empty port): resolved by Clarifications 2 ("An empty port is rejected") -> UI-TC-138, 139; non-integer by Clarifications ("Port must be an integer") -> UI-TC-114, 115.
- Q4 (IPv6): partly resolved by Clarifications ("IPv6 addresses are accepted") -> UI-TC-116. Remaining address questions stay open.
- Q5 (passphrase/password mandatory): Clarifications ("optional when saving a host") -> UI-TC-109, 110.
- Q6 (probe failure, rejected fingerprint): Clarifications / Probe fails -> UI-TC-111, 112, 113, 046.
- Q7 (failed secret save): resolved by Clarifications 2 ("After a failed secret save the input is kept and an error message is shown") -> UI-TC-123, 124, 125, 126. Message wording stays TBD (Q7 below).
- Q8 (no months): resolved by Clarifications 2 ("the month selector is hidden and "No logs" is shown") -> UI-TC-104, 132.
- Q9 (paging stop rule): partly resolved by Clarifications ("100 items", "last page is the one with fewer") and Clarifications 2 ("stops requesting when a page returns fewer than 100 items or the server marks the last page"; scenario Last page) -> UI-TC-075, 077, 081, 119, 120, 133, 134, 135, 142. Remaining items stay open (Q9 below).
- Q10 (clear unset; max length): resolved by Clarifications 2 ("Clearing an unset secret is a no-op success", "limited to 4096 characters") -> UI-TC-127..131. Details stay TBD (Q10 below).
- Q11 (duplicate tags): Clarifications ("duplicate tags are rejected") -> UI-TC-117.
- Q12 (failed tool location): Clarifications ("startup failure of a tool is shown in the status bar") -> UI-TC-005, 121.
- Q13 (cycle length): Clarifications ("cycles of any length") -> UI-TC-086, 118.
- Q14 (IPv6 fixture): resolved by Clarifications 2 ("2001:db8::/32 are allowed in fixtures") and scaffold Clarifications 2 ("2001:db8::/32 is allowed") -> UI-TC-116, 143, 144.
- Q15 (status bar replacement): resolved by Clarifications 2 ("replaced by later messages but stays visible in the sidebar entry") -> UI-TC-122, 140, 141. Wording and sidebar look stay TBD (Q15 below).

## Open questions for product (TBD, not blocking)

3. (closed, see above)
4. Address validation beyond "hostname or IP", IPv6 and rejecting `a b`: maximum length, trailing dot, underscore in hostnames, bracketed IPv6 (`[::1]`) are unspecified. TBD.
7. Exact wording or location of the error message after a failed secret save (UI-TC-123..125 assert only that an error message is visible and the input is kept). Also unspecified: whether the error disappears when the user edits the input or after a later success (UI-TC-126 asserts it is gone after success). TBD.
9. Last-page marker: its name and shape are unspecified (UI-TC-134 uses whatever the scaffold paging result defines). Whether a full page of exactly 100 items without a marker must trigger a further request (UI-TC-119 allows but does not require it). Whether the next page is requested eagerly or only on scroll. What is shown for an empty first page (UI-TC-135). TBD.
10. Secret limit details: whether 4096 itself is accepted (UI-TC-127, 128 assume yes), whether "characters" means UTF-16 code units or Unicode characters, and the rejection message for 4097. TBD.
15. Exact status bar wording for a tool startup failure (UI-TC-005, 121 assert only that the text contains the error text) and how the sidebar entry marks a failed tool (UI-TC-140 asserts only "distinguishable from an ok tool"). TBD.
16. Whether an empty port field and an omitted port are distinguishable on create (UI-TC-017 vs UI-TC-138): the spec says default 22 and also says empty is rejected. TBD.
