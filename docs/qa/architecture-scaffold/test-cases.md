# Test cases: architecture-scaffold

- Change: `architecture-scaffold`
- Spec files read: `openspec/changes/architecture-scaffold/specs/scaffold/spec.md` (only source of expected results); also read `proposal.md`, `tasks.md`, `design.md` (used only for how to test)
- Date: 2026-12-18 (updated for the spec revisions that added the "Clarifications" and "Clarifications 2" requirements)
- Spec revision read: current `specs/scaffold/spec.md` in full (232 lines, 22 requirements, the last two being "Clarifications" with scenarios "Saved but never read" and "Core collision", and "Clarifications 2" with scenarios "Duplicate tool id" and "Colon in action"), read on 2026-12-18 (Rev2)
- Marker: cases new or changed in the second clarification round carry `[Rev2 2026-12-18]` in the Expected result column. IDs are stable; new IDs are appended (AS-TC-142 to AS-TC-160). Where the spec still states nothing, the expectation says "TBD" (product: do not assume, not blocking).
- Status: designed, not executed (no application code exists yet)

Conventions:
- Automation levels: `unit` (pure logic in Node, no Electron), `integration (mocks)` (fake Electron APIs, temp directories, in-process `ssh2` server, fake crypto backend), `manual/skipped` (needs a real OS service or real tooling; not run in `npm test`).
- All test data is fabricated: domains only `example.com`, addresses only in `192.0.2.0/24`. Fake secrets are generated at run time or kept in temp directories, never committed.
- Where `design.md` and the spec differ, the case states the spec expectation and the difference is recorded in "Open questions for product".
- "Dispatcher" means the single IPC dispatcher inside the registry. "Fake backend" means the test crypto backend from the "Replaceable crypto backend" requirement.

---

## Requirement: Isolated renderer

| ID | Type | Maps to | Preconditions | Steps | Expected result | Automation | Manual-skip reason |
|---|---|---|---|---|---|---|---|
| AS-TC-001 | normal | Isolated renderer / Renderer isolation flags | Window factory takes an injected `BrowserWindow` constructor (spy) | Run the main-window creation code; read the `webPreferences` passed to the spy | `contextIsolation` is true and `nodeIntegration` is false | integration (mocks) | - |
| AS-TC-002 | error | Isolated renderer / Unknown channel | Dispatcher with one registered channel `tool:cert:start` and a handler spy | Invoke `tool:cert:nope` | The call is rejected and no handler spy was called | unit | - |
| AS-TC-003 | error | Isolated renderer / Unknown channel | Preload `invoke` function loaded with a fake `ipcRenderer` spy | Call `invoke('fs:readFile', {})` and `invoke('', {})` | Both calls are rejected and the fake `ipcRenderer.invoke` is never called | unit | - |
| AS-TC-004 | boundary | Isolated renderer / Unknown channel | Dispatcher with registered `tool:cert:start` | Invoke the lookalike names `tool:cert:start ` (trailing space), `TOOL:CERT:START`, `tool:cert`, `core:hosts:list` (not registered) | Every call is rejected; nothing executes | unit | - |
| AS-TC-005 | regression | Isolated renderer (no direct fs/network/secrets) | Import-boundary test scans import statements under `src/renderer/**` and `src/tools/*/ui/**` | Add a temporary fixture file in the renderer tree that imports `fs`; run the boundary test; remove the fixture | Boundary test fails while the fixture is present and passes after removal; the same for `electron`, `net`, `child_process`, `ssh2` | unit | - |
| AS-TC-006 | regression | Isolated renderer (no direct fs/network/secrets) | Real Electron app running on the developer OS | In the renderer dev console evaluate `typeof require`, `typeof process`, `typeof window.fs` | Renderer has no Node `require`, no `process`, no fs object; only the preload bridge is reachable | manual/skipped | Needs a real Electron renderer; design says no Electron launch in `npm test` |

## Requirement: Tool registry

| ID | Type | Maps to | Preconditions | Steps | Expected result | Automation | Manual-skip reason |
|---|---|---|---|---|---|---|---|
| AS-TC-007 | normal | Tool registry / Register a tool | Registry array explicitly lists one test tool module that registers action `start` | Start the registry; call the registry list; invoke `tool:<id>:start` | The tool appears in the registry list and its channel is callable | unit | - |
| AS-TC-008 | normal | Tool registry / Register a tool | Two test tool modules A and B in the explicit list | Register both | Both appear in the list and both channels are callable; no file of tool A was edited to add B | unit | - |
| AS-TC-009 | boundary | Tool registry (no directory scanning) | A tool directory exists on disk under `src/tools/` but is not in the registry array | Start the registry | The unlisted tool does not appear in the list and none of its channels exist | unit | - |

## Requirement: Secret storage

| ID | Type | Maps to | Preconditions | Steps | Expected result | Automation | Manual-skip reason |
|---|---|---|---|---|---|---|---|
| AS-TC-010 | boundary | Secret storage / Long secret | Fake backend; secrets service in temp dir | Set an API-key secret of exactly 12 characters `abcdefgh1234`; call `describe` | Result is `isSet` true and `last4` equals `1234` (the last four characters) | unit | - |
| AS-TC-011 | boundary | Secret storage / Short secret | As above | Set an API-key secret of exactly 11 characters `abcdefg1234`; call `describe` | `isSet` true and no `last4` property | unit | - |
| AS-TC-012 | normal | Secret storage / Long secret | As above | Set an API-key secret of 40 characters; call `describe` | `isSet` true and `last4` equals the last four characters | unit | - |
| AS-TC-013 | normal | Secret storage / Short secret | As above | Set a passphrase-kind secret of 30 characters; call `describe` | `isSet` true and no `last4` (passphrase never gets `last4`, even when long) | unit | - |
| AS-TC-014 | boundary | Secret storage / Short secret | As above | Set an API-key secret of exactly 6 characters (minimum allowed); call `describe` | Save succeeds; `isSet` true and no `last4` | unit | - |
| AS-TC-015 | error | Secret storage / Encryption unavailable | Fake backend with `isEncryptionAvailable()` returning false; empty temp userData dir | Call `set` with a valid 20-character value | The save is refused (error), and the temp dir contains no secrets file or any new file | integration (mocks) | - |
| AS-TC-016 | error | Secret storage / Encryption unavailable | As AS-TC-015 but a secrets file already exists from an earlier save | Attempt a second `set` while encryption is unavailable | Save refused; the existing file is byte-for-byte unchanged; no plaintext written anywhere in the dir | integration (mocks) | - |
| AS-TC-017 | regression | Secret storage (encrypted, never returned over IPC) | Fake backend that transforms bytes (for example reverses and base64-encodes) | Set a 20-character secret; read the raw secrets file from disk | The file content does not contain the plain value | integration (mocks) | - |
| AS-TC-018 | regression | Secret storage (never returned over IPC) | Dispatcher plus a test channel that wraps `describe`; one stored secret `Zq9-secret-VALUE-77` | Invoke the channel; also call `listTools()`; also enumerate all channels; serialize every result to JSON | No serialized result contains `Zq9-secret-VALUE-77`; the channel list contains no channel that returns a secret value (no `secrets:get`) | integration (mocks) | - |
| AS-TC-019 | regression | Secret storage (never returned over IPC) | Same as AS-TC-018 | Inspect the returned status object keys for a 20-character API-key secret | Keys are only `isSet` and `last4`; no other key (no `value`, no ciphertext) | unit | - |
| AS-TC-020 | normal | Secret storage (safeStorage) | Real macOS Electron app with real keychain | Save, restart the app, `describe` the same secret | `isSet` true after restart; secrets file on disk has no plain value | manual/skipped | Needs real Electron `safeStorage` and OS keychain |
| AS-TC-021 | error | Secret storage / Encryption unavailable | Real OS where `safeStorage.isEncryptionAvailable()` is false (for example Linux without keyring) | Try to save a secret | Save refused; nothing written to disk | manual/skipped | Needs a real OS configuration where encryption is unavailable; not reproducible on macOS |

## Requirement: Log redaction

| ID | Type | Maps to | Preconditions | Steps | Expected result | Automation | Manual-skip reason |
|---|---|---|---|---|---|---|---|
| AS-TC-022 | normal | Log redaction / Credentialed URL | Redactor | Log `https://u:s3cretPw@example.com/x?ApiKey=abc123` | Output line contains `[REDACTED]` and contains neither `s3cretPw` nor `abc123` | unit | - |
| AS-TC-023 | normal | Log redaction / PEM block | Redactor | Log a message containing a fabricated block `-----BEGIN RSA PRIVATE KEY-----` + 3 lines of fake base64 + `-----END RSA PRIVATE KEY-----` | The whole block (BEGIN line, body lines, END line) is replaced by `[REDACTED]`; none of the body lines appear | unit | - |
| AS-TC-024 | boundary | Log redaction / PEM block | Redactor | Repeat AS-TC-023 for `BEGIN PRIVATE KEY`, `BEGIN EC PRIVATE KEY`, `BEGIN OPENSSH PRIVATE KEY` | Each whole block is replaced by `[REDACTED]` | unit | - |
| AS-TC-025 | boundary | Log redaction / PEM block | Redactor | Log two separate PEM private key blocks in one message with the text `between` between them | Both blocks are replaced; text `between` is still present | unit | - |
| AS-TC-026 | normal | Log redaction / Password and exact secret | Secrets service holds the secret `Mn82-exact-SECRET`; redactor knows it | Log `deploy used Mn82-exact-SECRET ok` | Secret is replaced by `[REDACTED]`; line does not contain `Mn82-exact-SECRET` | unit | - |
| AS-TC-027 | normal | Log redaction / Password and exact secret; Clarifications (redactor register function) | Redactor; the app password `Pw-app-4455` is registered by calling the redactor's register function (as password-protection will) | Log `unlock with Pw-app-4455` | App password is replaced by `[REDACTED]`; line does not contain `Pw-app-4455` | unit | - |
| AS-TC-028 | normal | Log redaction (rule: query parameter `api_key`) | Redactor | Log `https://example.com/p?api_key=kk99zz88&x=1` | `kk99zz88` absent, `[REDACTED]` present | unit | - |
| AS-TC-029 | normal | Log redaction (rule: query parameter `token`) | Redactor | Log `https://example.com/p?token=tt77yy66` | `tt77yy66` absent, `[REDACTED]` present | unit | - |
| AS-TC-030 | normal | Log redaction (rule: `Authorization` header values); Clarifications (entire header value) | Redactor | Log `Authorization: Bearer hdrValue12345` | The entire value is replaced: `hdrValue12345` and also `Bearer` are absent from the output; `[REDACTED]` present | unit | - |
| AS-TC-031 | normal | Log redaction (rule: `user:pass@` in URLs) | Redactor | Log `ssh://deploy:PwInUrl99@192.0.2.10/path` | `PwInUrl99` absent, `[REDACTED]` present | unit | - |
| AS-TC-032 | boundary | Log redaction (combined rules) | Redactor with held secret `Held-Value-123`; fabricated PEM block | Log one message containing a held secret, a PEM block and a URL with `ApiKey=zz11` | All three values are removed; three or fewer `[REDACTED]` markers; none of the three raw values appear | unit | - |
| AS-TC-033 | regression | Log redaction (written log file) | Logs service writing to a temp dir with redactor and a held secret `Held-Value-123` | Write a log line with the held secret; read the log file bytes | The file on disk contains `[REDACTED]` and does not contain `Held-Value-123` | integration (mocks) | - |
| AS-TC-034 | regression | Log redaction (exact secret held by the secrets service) | Secrets service with a secret stored via `set` but never read via `get` | Log a line containing that exact value | Value is replaced by `[REDACTED]` (spec Clarifications: secret values are registered with the redactor when saved). See also AS-TC-134 | unit | - |
| AS-TC-035 | regression | Log redaction (fixed replacement string) | Redactor | Apply every rule (AS-TC-022 to AS-TC-031) and compare the replacement text | The replacement is exactly `[REDACTED]` in every case, with no variant such as `***` or `[redacted]` | unit | - |

## Requirement: Repository hygiene

| ID | Type | Maps to | Preconditions | Steps | Expected result | Automation | Manual-skip reason |
|---|---|---|---|---|---|---|---|
| AS-TC-036 | normal | Repository hygiene / Clean repo | `gitleaks` binary installed; repo checkout | Run the documented scan command (task 1.2) on the repo | Exit code 0 and reports no findings | manual/skipped | Needs the real `gitleaks` binary, which is not an npm dependency |
| AS-TC-037 | regression | Repository hygiene / Scan is effective | `gitleaks` installed; temp copy of the repo outside the working tree | In the temp copy only, add a fabricated secret fixture; run the scan | Scan reports at least one finding (if it reports none, the check is invalid); the real repo is untouched | manual/skipped | Needs the real `gitleaks` binary |
| AS-TC-038 | regression | Repository hygiene / Scan is effective | Same as AS-TC-037, but the temp copy is made from a clean checkout and the fixture is removed afterwards | Run the scan on the temp copy after removing the fixture | No findings (shows the finding in AS-TC-037 was caused by the fixture) | manual/skipped | Needs the real `gitleaks` binary |
| AS-TC-039 | normal | Repository hygiene (ignore list) | Repo with `.gitignore`; use `git check-ignore -v` on throwaway paths (no files need to exist) | Check `a.pem`, `a.key`, `a.csr`, `a.p12`, `.env`, `.env.dev`, `userData/x`, `certs/x`, `logs/x` | Every path is reported as ignored | integration (mocks) | - |
| AS-TC-040 | boundary | Repository hygiene (ignore list) | As AS-TC-039 | Check nested paths `sub/dir/a.pem`, `sub/.env.local`, `sub/certs/x`, `src/main/userData/y` | Matches the entries as the ignore patterns are written; record actual outcome for each (spec lists patterns only; whether nested directory entries match is as git evaluates them) | integration (mocks) | - |
| AS-TC-041 | boundary | Repository hygiene (ignore list) | As AS-TC-039 | Check near-miss names `a.pem.txt`, `pem`, `env`, `a.keys` | Not ignored by the listed patterns (only listed patterns apply) | integration (mocks) | - |

## Requirement: Core services

| ID | Type | Maps to | Preconditions | Steps | Expected result | Automation | Manual-skip reason |
|---|---|---|---|---|---|---|---|
| AS-TC-042 | normal | Core services / Host persistence | Hosts service with temp `userData`; host record using `example.com` and `192.0.2.10` | Save a host; create a new hosts service instance on the same dir (simulates restart); read the host | Host is loaded unchanged (deep-equal to the saved record); the file lives under the injected `userData` path | integration (mocks) | - |
| AS-TC-043 | boundary | Core services / Host persistence | As above | Save 3 hosts, including one with a jump host reference; restart; list | All 3 loaded unchanged, with the jump host reference intact | integration (mocks) | - |
| AS-TC-044 | normal | Core services / Notification | Notify service built with a fake `Notification` constructor spy | Call `notify('Renewed', 'cert ok')` | Spy was called to show a notification with title `Renewed` and body `cert ok` | unit | - |
| AS-TC-045 | normal | Core services (ssh exec) | In-process `ssh2` server; host stored with the server's real SHA-256 fingerprint | `exec(hostId, 'echo hi')` | Command runs on the server; result returns exit code, stdout and stderr as typed fields | integration (mocks) | - |
| AS-TC-046 | normal | Core services (ssh upload) | As AS-TC-045; server accepts SFTP | `upload(hostId, buffer, '/tmp/x', 0o600)` | The server receives exactly the buffer bytes at the given path | integration (mocks) | - |
| AS-TC-047 | regression | Core services (typed interface used by tools) | Project sources | Run the TypeScript type check over a sample tool that calls `hosts`, `ssh`, `notify` through its context | Type check passes; a call with a wrong argument type fails the type check | unit | - |
| AS-TC-048 | normal | Core services / Notification | Real macOS app | Trigger `notify` from a tool | A real system notification appears with the given title and body | manual/skipped | Needs a real OS notification center |

## Requirement: Registry failure handling

| ID | Type | Maps to | Preconditions | Steps | Expected result | Automation | Manual-skip reason |
|---|---|---|---|---|---|---|---|
| AS-TC-049 | error | Registry failure handling / Tool load throws | Registry list: tool `bad` (throws when loaded), tool `good`; logger spy | Start the registry | An error is logged mentioning `bad`; `bad` is skipped (none of its channels exist); `good` is registered and its channel callable; startup does not abort | unit | - |
| AS-TC-050 | error | Registry failure handling / Tool load throws | Tool `bad` throws inside its `register` step instead of at import | Start the registry | Same as AS-TC-049 | unit | - |
| AS-TC-051 | boundary | Registry failure handling / Tool load throws | Tool `bad` registers channel `a` and then throws before registering `b` | Start the registry; enumerate channels | [Rev2 2026-12-18] The channel `tool:bad:a` registered before the throw is removed: it does not appear in the enumerated channel list; `good` still registers and its channel is callable (spec "Clarifications 2": a tool that throws on load has any channels it registered removed) | unit | - |
| AS-TC-052 | boundary | Registry failure handling / Tool load throws | All listed tools throw | Start the registry | Error logged for each; startup does not crash; list shows every tool as skipped/failed | unit | - |
| AS-TC-053 | error | Registry failure handling / Duplicate channel | Test registers the same channel `core:hosts:list` twice via the dispatcher | Register twice | Startup fails with an error whose message contains `core:hosts:list` | unit | - |
| AS-TC-054 | error | Registry failure handling / Duplicate channel | Tool `cert` registers action `start` twice | Start the registry | Startup fails with an error whose message contains `tool:cert:start` | unit | - |
| AS-TC-055 | regression | Registry failure handling / Duplicate channel (whitelist derived solely from registered handlers) | Dispatcher with handlers `core:a:x` and `tool:cert:start` | Enumerate channels; invoke an unregistered name that matches a valid prefix such as `tool:cert:other` | Enumerated list equals exactly the registered handlers; the unregistered name is rejected | unit | - |

## Requirement: Pinned toolchain

| ID | Type | Maps to | Preconditions | Steps | Expected result | Automation | Manual-skip reason |
|---|---|---|---|---|---|---|---|
| AS-TC-056 | normal | Pinned toolchain (package.json) | `package.json` | Read `engines.node` and the `electron` version | `engines.node` pins major 22; `electron` is a specific version (no `^`, `~`, `latest`, or `*`) | unit | - |
| AS-TC-057 | regression | Pinned toolchain (package.json) | `package.json` | Check that `engines.node` does not allow other majors (for example does not accept 20 or 24) | Only Node 22 satisfies `engines.node` | unit | - |
| AS-TC-058 | normal | Pinned toolchain / Reproducible build | Clean checkout; Node 22; network access | Run `npm install && npm run build` | Both commands succeed (exit code 0) | manual/skipped | Needs network, a real Node 22 install and the real Electron download |

## Requirement: Single IPC dispatcher

| ID | Type | Maps to | Preconditions | Steps | Expected result | Automation | Manual-skip reason |
|---|---|---|---|---|---|---|---|
| AS-TC-059 | normal | Single IPC dispatcher / Enumerate | Dispatcher with a core channel `core:hosts:list` and tool channels `tool:cert:start`, `tool:cert:stop` | Call the enumeration function | The list contains all three channels and no others | unit | - |
| AS-TC-060 | boundary | Single IPC dispatcher / Enumerate | Dispatcher with zero registrations | Enumerate | Empty list | unit | - |
| AS-TC-061 | normal | Single IPC dispatcher / Guard rejects | Dispatcher with a guard that rejects channel `tool:cert:start`; handler spy | Invoke `tool:cert:start` | The handler spy is not called | unit | - |
| AS-TC-062 | error | Single IPC dispatcher / Guard rejects | Guard that throws a typed error | Invoke the channel | Handler spy is not called | unit | - |
| AS-TC-063 | boundary | Single IPC dispatcher / Guard rejects | Guard that allows the channel `tool:cert:a` but rejects `tool:cert:b` | Invoke both | `a` handler runs; `b` handler does not | unit | - |
| AS-TC-064 | normal | Single IPC dispatcher / Prefixing | Tool `cert` registers short action `start` | Enumerate channels | Channel is `tool:cert:start`; the bare name `start` is not a channel | unit | - |
| AS-TC-065 | regression | Single IPC dispatcher (tools cannot call ipcMain directly) | Static scan of `src/tools/**` and `src/main/**` | Search for imports or uses of `ipcMain` outside the dispatcher module; add a fixture tool that uses it | Only the dispatcher references `ipcMain`; the fixture causes the scan or lint to fail | unit | - |
| AS-TC-066 | regression | Single IPC dispatcher (pure logic testable without Electron) | Test runner environment where importing `electron` throws | Run all dispatcher whitelist and guard tests | All pass without importing Electron | unit | - |
| AS-TC-067 | boundary | Single IPC dispatcher (tool prefix) | Tool `cert` tries to register an action that tries to escape the prefix, for example `core:hosts:list` | Register it | [Rev2 2026-12-18] The registration is rejected (the action contains `:`); no channel is created for it, neither `core:hosts:list` nor `tool:cert:core:hosts:list`. How the rejection surfaces (exception, skipped tool, startup failure) is TBD. See AS-TC-147, AS-TC-148 | unit | - |

## Requirement: Core channels

| ID | Type | Maps to | Preconditions | Steps | Expected result | Automation | Manual-skip reason |
|---|---|---|---|---|---|---|---|
| AS-TC-068 | normal | Core channels / Secrets channel | Secrets service with a stored 20-character API-key secret | Call `describe` | Returns only the status object (`isSet` and `last4`), nothing else | unit | - |
| AS-TC-069 | normal | Core channels (services exist) | Scaffold sources | Instantiate `hosts`, `secrets`, `logs` services with fakes | Each service constructs and exposes a typed interface | unit | - |
| AS-TC-070 | normal | Core channels (paged operation listing) | Logs service with temp dir; 5 operations in month `2026-12` | `listOperations({month:'2026-12', limit:2})`, then continue with the returned cursor | [Rev2 2026-12-18] Pages of 2, 2, 1 operations, newest operation first (page 1 holds the two newest); no operation repeated or missing; the cursor is passed back exactly as returned and the test does not parse or construct it (opaque cursor) | integration (mocks) | - |
| AS-TC-071 | normal | Core channels (line reading) | Logs service with one operation of 10 lines | `read(id, {offset:0, limit:4})`, then `{offset:4, limit:4}`, then `{offset:8, limit:4}` | Lines 1 to 4, 5 to 8, 9 to 10 | integration (mocks) | - |
| AS-TC-072 | boundary | Core channels (paged listing/reading) | As above | `listOperations` for a month with no operations; `read` with offset beyond the last line | [Rev2 2026-12-18] `read` beyond the last line returns an empty page and no error (spec: out-of-range returns an empty page). Empty month for `listOperations`: no error, expected empty result; exact empty form (empty array vs object with empty items) is TBD. Whether line reading is addressed by offset or by cursor is TBD (the case uses the interface's native form) | integration (mocks) | - |
| AS-TC-073 | boundary | Core channels (paged listing/reading) | As above | Request limit larger than any documented maximum (for example 1000000) | The request does not load an unbounded result; behavior and maximum value are not stated in the spec: see Q8 | integration (mocks) | - |
| AS-TC-074 | regression | Core channels (`core:*` channels are registered by other changes) | Scaffold bootstrap with no `basic-ui` or `password-protection` code | Start the app composition in a test and enumerate channels | No `core:hosts:*`, `core:secrets:*`, `core:logs:*` or `core:auth:*` channel is registered by the scaffold. Compare with AS-TC-059: see Q6 | integration (mocks) | - |

## Requirement: Replaceable crypto backend

| ID | Type | Maps to | Preconditions | Steps | Expected result | Automation | Manual-skip reason |
|---|---|---|---|---|---|---|---|
| AS-TC-075 | normal | Replaceable crypto backend / Unit test | Test environment where importing `electron` throws | Run the secrets tests with `npm test` | Tests use the fake backend and pass; no Electron runtime needed | unit | - |
| AS-TC-076 | normal | Replaceable crypto backend | Secrets service constructed with a custom stub implementing the backend interface | Set and describe a secret | The stub's encrypt and availability methods are called; the service never touches `safeStorage` directly | unit | - |
| AS-TC-077 | regression | Replaceable crypto backend | Fake backend with availability false and true | Run AS-TC-015 and AS-TC-010 against both fake states | Behavior follows the backend's availability result, not any global | unit | - |

## Requirement: Redaction details

| ID | Type | Maps to | Preconditions | Steps | Expected result | Automation | Manual-skip reason |
|---|---|---|---|---|---|---|---|
| AS-TC-078 | normal | Redaction details / Case and header | Redactor | Log `apikey=x1y2z3w4` and `Authorization: Bearer tok123456` | Both `x1y2z3w4` and `tok123456` are replaced by `[REDACTED]`; `Bearer` is also gone from the header line (entire header value) | unit | - |
| AS-TC-079 | boundary | Redaction details (case-insensitive names) | Redactor | Log `?APIKEY=aa11bb22`, `?ApiKey=cc33dd44`, `?API_KEY=ee55ff66`, `?Api_Key=gg77hh88`, `?TOKEN=ii99jj00`, `?Token=kk11ll22` | All six values replaced | unit | - |
| AS-TC-080 | boundary | Redaction details (header value) | Redactor | Log `Authorization: Basic dXNlcjpwYXNz` and `Authorization: Digest user="a", nonce="n0nce99"` | In both lines the whole value after the colon is replaced by `[REDACTED]`: `Basic`, `dXNlcjpwYXNz`, `Digest`, `n0nce99` are all absent. [Rev2 2026-12-18] Header names are matched case-insensitively: the same two lines written with `authorization:` and `AUTHORIZATION:` are also fully redacted (spec "Clarifications 2"). See AS-TC-144 | unit | - |
| AS-TC-081 | boundary | Redaction details / Too-short secret rejected | Secrets service, fake backend | `set` with a 5-character value `ab123` | The save is rejected; no file written; `describe` shows `isSet` false (spec Clarifications: never-saved secret has isSet=false) | unit | - |
| AS-TC-082 | boundary | Redaction details / Too-short secret rejected | As above | `set` with 1 character and with an empty string | Both rejected | unit | - |
| AS-TC-083 | boundary | Redaction details (minimum length 6) | As above | `set` with a 6-character value `ab1234`, then log it | Save accepted; logged value replaced by `[REDACTED]` | unit | - |
| AS-TC-084 | boundary | Redaction details (minimum length 6) | As above | `set` with a 7-character value | Accepted | unit | - |
| AS-TC-085 | boundary | Redaction details (last4 threshold) | As above | API-key slot with lengths 6, 11, 12, 13; call `describe` for each | `last4` returned only for 12 and 13 (the last four characters); absent for 6 and 11 | unit | - |
| AS-TC-086 | regression | Redaction details (every stored secret is redacted) | Secrets set with lengths 6, 12, 40 | Log lines containing each value | All three replaced by `[REDACTED]` | unit | - |

## Requirement: No real infrastructure data in repo

| ID | Type | Maps to | Preconditions | Steps | Expected result | Automation | Manual-skip reason |
|---|---|---|---|---|---|---|---|
| AS-TC-087 | error | No real infrastructure data / Foreign IP in fixture | Fixture-check test that enumerates tracked files (use a temp list containing a fixture) | Add a fixture containing `198.51.100.7` | The check fails | unit | - |
| AS-TC-088 | boundary | No real infrastructure data / Foreign IP in fixture | As above | Fixtures containing `192.0.2.0`, `192.0.2.1`, `192.0.2.255` | The check passes for all three | unit | - |
| AS-TC-089 | boundary | No real infrastructure data / Foreign IP in fixture | As above | Fixtures containing `192.0.1.255` and `192.0.3.0` | The check fails for both | unit | - |
| AS-TC-090 | error | No real infrastructure data (other domains) | As above | Fixture containing `https://corp.realcompany.org/x` | The check fails | unit | - |
| AS-TC-091 | normal | No real infrastructure data (allowed values) | As above | Fixture containing only `example.com` and `192.0.2.10` | The check passes | unit | - |
| AS-TC-092 | regression | No real infrastructure data (negative test proves the check can fail) | The check run against the real repo, then against the real repo plus an added bad fixture | Run twice | First run passes; second run fails (a check that never fails is invalid) | unit | - |
| AS-TC-093 | error | No real infrastructure data (gitleaks custom rules) | `gitleaks` installed; temp copy; custom rules in `.gitleaks.toml` | Add a fixture with a foreign IP in the temp copy; run gitleaks | A finding is reported | manual/skipped | Needs the real `gitleaks` binary |

## Requirement: Channel naming and duplicates

| ID | Type | Maps to | Preconditions | Steps | Expected result | Automation | Manual-skip reason |
|---|---|---|---|---|---|---|---|
| AS-TC-094 | normal | Channel naming and duplicates / Tool channel name | Tool `cert` registers action `start` | Enumerate | Channel is `tool:cert:start` | unit | - |
| AS-TC-095 | normal | Channel naming and duplicates (shell service naming) | Shell service registers `hosts` action `list` | Enumerate | Channel is `core:hosts:list` | unit | - |
| AS-TC-096 | error | Channel naming and duplicates / Duplicate | A channel registered twice | Start up | Startup fails with an error naming that channel (the explicit channel name is in the message) | unit | - |
| AS-TC-097 | boundary | Channel naming and duplicates / Duplicate | Tools `cert` and `dns` both register short action `start` | Start up | No error; channels `tool:cert:start` and `tool:dns:start` both exist (spec Clarifications: a duplicate is the same tool registering the same action twice or a collision with `core:*`; different tools with the same action are neither) | unit | - |
| AS-TC-098 | boundary | Channel naming and duplicates / Duplicate | Core service registers `core:hosts:list`; a tool channel is made to resolve to the same full name (test via the dispatcher's registration entry used for tools) | Start up | Startup fails with an error naming `core:hosts:list` (spec Clarifications: any collision with a `core:*` channel is a duplicate). See also AS-TC-136 | unit | - |

## Requirement: Secret status by slot kind

| ID | Type | Maps to | Preconditions | Steps | Expected result | Automation | Manual-skip reason |
|---|---|---|---|---|---|---|---|
| AS-TC-099 | normal | Secret status by slot kind / Passphrase | Slot of kind passphrase with a 20-character value | Request status | Only `isSet` is returned (no `last4` key at all) | unit | - |
| AS-TC-100 | normal | Secret status by slot kind (password slot) | Slot of kind password | Request status | Only `isSet` | unit | - |
| AS-TC-101 | boundary | Secret status by slot kind | API-key slot with 12 characters | Request status | `last4` present | unit | - |
| AS-TC-102 | boundary | Secret status by slot kind | API-key slot with 11 characters | Request status | `last4` absent | unit | - |
| AS-TC-103 | regression | Secret status by slot kind | Passphrase slot with 100 characters | Request status | `last4` absent (length alone never gives `last4` to non-API-key slots) | unit | - |

## Requirement: Mandatory host key check

| ID | Type | Maps to | Preconditions | Steps | Expected result | Automation | Manual-skip reason |
|---|---|---|---|---|---|---|---|
| AS-TC-104 | error | Mandatory host key check / No fingerprint | In-process `ssh2` server recording auth attempts, exec requests, SFTP sessions; host record with no `hostKeyFingerprint` | `exec(hostId, 'id')` | Connection is refused with an error; the server recorded no authentication, no exec | integration (mocks) | - |
| AS-TC-105 | error | Mandatory host key check / No fingerprint | Same host record | `upload(hostId, buffer, '/tmp/x', 0o600)` | Refused; server received no SFTP session or file | integration (mocks) | - |
| AS-TC-106 | error | Mandatory host key check / Changed fingerprint | Host record has fingerprint F1; server presents a key with fingerprint F2 | `exec` | Connection is refused; no command executed | integration (mocks) | - |
| AS-TC-107 | error | Mandatory host key check / Changed fingerprint | As AS-TC-106 | `upload` | Refused; no file transferred | integration (mocks) | - |
| AS-TC-108 | boundary | Mandatory host key check | Stored fingerprint differs from the presented one only in the last character | `exec` | Refused | integration (mocks) | - |
| AS-TC-109 | boundary | Mandatory host key check | Stored fingerprint is an empty string | `exec` | Refused (treated as absent) | integration (mocks) | - |
| AS-TC-110 | normal | Mandatory host key check (control) | Stored fingerprint, written as `SHA256:<base64>`, equals the presented SHA-256 fingerprint | `exec` | Succeeds (shows the refusals above are caused by the fingerprint) | integration (mocks) | - |

## Requirement: Tool secret slots

| ID | Type | Maps to | Preconditions | Steps | Expected result | Automation | Manual-skip reason |
|---|---|---|---|---|---|---|---|
| AS-TC-111 | normal | Tool secret slots / Declared slots | Test tool declares `secretSlots`: one slot of kind `apiKey`, one `passphrase`, one `password` | Load the registry; read the declared slots as exposed by the registry | All three slots are returned with their names and exactly those kinds | unit | - |
| AS-TC-112 | normal | Tool secret slots / Declared slots (secrets slots channel) | App with `basic-ui` secrets channels | Call the secrets slots channel | Declared slots returned by that channel | manual/skipped | The channel is registered by `basic-ui`, not by this change; cannot be run here. See Q7 |
| AS-TC-113 | boundary | Tool secret slots (MAY declare) | Tool without `secretSlots` | Load registry | Tool loads normally; zero slots | unit | - |
| AS-TC-114 | boundary | Tool secret slots (kind `password`) | Tool declaring a slot of kind `password` | Load registry | Slot is accepted and returned with kind `password` (spec Clarifications: slot kinds are `apiKey`, `passphrase`, `password`) | unit | - |

## Requirement: Host key probe exception

| ID | Type | Maps to | Preconditions | Steps | Expected result | Automation | Manual-skip reason |
|---|---|---|---|---|---|---|---|
| AS-TC-115 | normal | Host key probe exception / Probe | In-process `ssh2` server recording auth, exec, SFTP; host with no stored fingerprint | `probeHostKey(hostId)` | Returns the server's SHA-256 fingerprint as a string `SHA256:<base64>` (starts with `SHA256:`, remainder is base64 characters; equals the fingerprint computed independently from the test server's host key); the server saw no authentication, no exec, no SFTP; connection closed afterwards | integration (mocks) | - |
| AS-TC-116 | error | Host key probe exception / Probe needs no confirmed fingerprint | Same host and server after the probe | `exec(hostId, 'id')` and `upload(hostId, buffer, '/tmp/x', 0o600)` | Both are refused | integration (mocks) | - |
| AS-TC-117 | boundary | Host key probe exception | Host with a stored fingerprint that is different from the server's | `probeHostKey(hostId)` | Probe returns the presented fingerprint (probe is the only exception to the check); no auth/exec/upload | integration (mocks) | - |
| AS-TC-118 | regression | Host key probe exception | Probe called, then the returned fingerprint is not stored automatically | Read the host record after probe | Host record still has no confirmed fingerprint (spec: probe returns a fingerprint; storing is not part of probe). `exec` afterwards is still refused | integration (mocks) | - |
| AS-TC-119 | error | Host key probe exception | No server listening on the host address | `probeHostKey(hostId)` | A clear error; no hang beyond the explicit timeout; nothing stored | integration (mocks) | - |

## Requirement: Tool listing and context

| ID | Type | Maps to | Preconditions | Steps | Expected result | Automation | Manual-skip reason |
|---|---|---|---|---|---|---|---|
| AS-TC-120 | normal | Tool listing and context / Failed tool listed | Tools `good` and `bad` (throws `boom-1` at load) | `listTools()` | `bad` entry has status `failed` and an `error` containing the error text; `good` has status `ok` | unit | - |
| AS-TC-121 | boundary | Tool listing and context | As above | Inspect the entry shapes | Each entry has `id`, `title`, `status` (`ok` or `failed` only); `error` is present only for failed tools | unit | - |
| AS-TC-122 | normal | Tool listing and context / Hold before password-protection | ToolContext produced by the scaffold | Call `session.hold('renew')` | Returns a function; calling it does not throw; no state changes and no other effect | unit | - |
| AS-TC-123 | boundary | Tool listing and context / Hold before password-protection | As above | Call `hold` twice, then the release functions in reverse order and twice each | Never throws; nothing happens | unit | - |
| AS-TC-124 | normal | Tool listing and context (`cipher`) | ToolContext from the scaffold | `cipher.encrypt('x', data)` then `cipher.decrypt('x', result)` | Round trip returns `data`; pass-through behavior (identity-like) | unit | - |
| AS-TC-125 | regression | Tool listing and context (error text of failed tool) | `bad` tool whose load error contains a held secret value | `listTools()` | [Rev2 2026-12-18] The `error` text in the returned entry does not contain the held secret value; it contains `[REDACTED]` in its place (spec "Clarifications 2": error text from a failed tool is redacted). See AS-TC-152 | unit | - |

## Requirement: Host removal guards

| ID | Type | Maps to | Preconditions | Steps | Expected result | Automation | Manual-skip reason |
|---|---|---|---|---|---|---|---|
| AS-TC-126 | error | Host removal guards / Guard refuses | Hosts service; host H; guard registered via `hosts.addRemovalGuard` returning the reason `in active run` for H | Remove H | Removal fails with the reason `in active run`; H is still present | unit | - |
| AS-TC-127 | error | Host removal guards (jump host) | Host A has `jumpHostId` pointing to host J; no guards | Remove J | Removal refused; J still present | unit | - |
| AS-TC-128 | normal | Host removal guards | Same as AS-TC-127 | Remove A, then remove J | Both removals succeed (J is no longer a jump host after A is gone) | unit | - |
| AS-TC-129 | boundary | Host removal guards | A guard that accepts for host X and a second guard that refuses for X | Remove X | Removal fails with the refusing guard's reason | unit | - |
| AS-TC-130 | normal | Host removal guards | A guard that accepts | Remove an unrelated host | Removal succeeds | unit | - |
| AS-TC-131 | regression | Host removal guards (core does not depend on any tool) | Static import scan | Scan imports in the hosts service module | No import from `src/tools/**` | unit | - |

## Requirement: Clarifications

| ID | Type | Maps to | Preconditions | Steps | Expected result | Automation | Manual-skip reason |
|---|---|---|---|---|---|---|---|
| AS-TC-134 | normal | Clarifications / Saved but never read | Secrets service and redactor wired together; fake backend; passphrase-kind secret `Pp-saved-8812` | `set` the secret; never call `get`; log `value Pp-saved-8812 end` | Output does not contain `Pp-saved-8812` and contains `[REDACTED]` | unit | - |
| AS-TC-135 | normal | Clarifications (registered when read) | Secret `Rd-read-4417` already stored by an earlier service instance on the same temp dir; new service instance and new redactor, `get` not yet called | Call `get` for the secret; log `x Rd-read-4417 y` | Output does not contain `Rd-read-4417` and contains `[REDACTED]` | integration (mocks) | - |
| AS-TC-136 | error | Clarifications / Core collision | Core channel `core:hosts:list` registered; a tool registers a channel whose full name resolves to `core:hosts:list` | Start the registry | Startup fails (and, by the Duplicate scenario, the error names `core:hosts:list`); no handler of the colliding tool runs | unit | - |
| AS-TC-137 | normal | Clarifications (never-saved secret) | Fake backend; slot `acme-key` never saved | `describe` for `acme-key` | Result has `isSet` false and no `last4` | unit | - |
| AS-TC-138 | boundary | Clarifications (fingerprints compared exactly) | In-process `ssh2` server with fingerprint F = `SHA256:<base64>`; stored value is F with letter case of one base64 letter changed | `exec` | Refused; server recorded no auth and no exec | integration (mocks) | - |
| AS-TC-139 | boundary | Clarifications (fingerprint format `SHA256:<base64>`) | Same server; stored value is the same key's fingerprint written in a different format (hex digest, or base64 without the `SHA256:` prefix) | `exec` | Refused; server recorded no auth and no exec | integration (mocks) | - |
| AS-TC-140 | regression | Clarifications (redactor register function) | Redactor with no registered values | Log `a Pw-app-4455 b`; then call the register function with `Pw-app-4455`; log the same line again | First output still contains `Pw-app-4455` (control: nothing is redacted without registration); second output does not contain it and contains `[REDACTED]` | unit | - |
| AS-TC-141 | boundary | Clarifications (entire `Authorization` header value) | Redactor | Log `Authorization: Bearer aaa bbb ccc` | Output is `Authorization: [REDACTED]` (the full value `Bearer aaa bbb ccc` replaced, none of `Bearer`, `aaa`, `bbb`, `ccc` remains) | unit | - |

## Requirement: Clarifications 2

| ID | Type | Maps to | Preconditions | Steps | Expected result | Automation | Manual-skip reason |
|---|---|---|---|---|---|---|---|
| AS-TC-142 | error | Clarifications 2 / Duplicate tool id | Registry list contains the same tool module twice (tool id `cert` twice) | Start the registry | [Rev2 2026-12-18] Startup fails. Whether the message names the id `cert` is TBD | unit | - |
| AS-TC-143 | error | Clarifications 2 / Duplicate tool id | Two different modules both declare id `cert`; the first registers only action `a`, the second only action `b` (so no channel name collides) | Start the registry | [Rev2 2026-12-18] Startup fails although no channel collides (the duplicate id alone is enough) | unit | - |
| AS-TC-144 | normal | Clarifications 2 (header names case-insensitive) | Redactor | Log `Authorization: Bearer h1h1h1`, `authorization: Bearer h2h2h2`, `AUTHORIZATION: Bearer h3h3h3`, `AuThOrIzAtIoN: Bearer h4h4h4` as four lines | [Rev2 2026-12-18] In all four lines the whole value is replaced by `[REDACTED]`; none of `h1h1h1`, `h2h2h2`, `h3h3h3`, `h4h4h4`, `Bearer` appears | unit | - |
| AS-TC-145 | normal | Clarifications 2 (parameter `password`, case-insensitive) | Redactor | Log `https://example.com/p?password=pw1pw1&PASSWORD=pw2pw2&Password=pw3pw3` | [Rev2 2026-12-18] `pw1pw1`, `pw2pw2`, `pw3pw3` are all absent; `[REDACTED]` is present | unit | - |
| AS-TC-146 | boundary | Clarifications 2 (all four names redacted) | Redactor | Log one line `Authorization: Bearer v1v1v1 https://example.com/p?password=v2v2v2&apikey=v3v3v3&token=v4v4v4` | [Rev2 2026-12-18] None of `v1v1v1`, `v2v2v2`, `v3v3v3`, `v4v4v4` appears; the line contains `[REDACTED]` | unit | - |
| AS-TC-147 | error | Clarifications 2 / Colon in action | Tool `cert` registers action `a:b` | Start the registry; enumerate channels | [Rev2 2026-12-18] The registration is rejected; no channel `tool:cert:a:b` exists and invoking it is rejected as unknown. How the rejection surfaces is TBD | unit | - |
| AS-TC-148 | boundary | Clarifications 2 / Colon in action | Tool `cert` registers each of the actions `:a`, `a:`, `:` in turn (fresh registry each time) | Register | [Rev2 2026-12-18] Each is rejected (every name containing `:` is rejected); no channel is created | unit | - |
| AS-TC-149 | normal | Clarifications 2 (operations newest first) | Logs service; 3 operations with start times 2026-12-10, 2026-12-12, 2026-12-11, created in that order (creation order differs from time order) | `listOperations` with limit 3 | [Rev2 2026-12-18] Operations come back as 2026-12-12, 2026-12-11, 2026-12-10 (newest first) | integration (mocks) | - |
| AS-TC-150 | boundary | Clarifications 2 (out-of-range cursor) | Service A with 5 operations; service B (separate temp dir) with 1 operation | Get a cursor from service A after reading 4 operations; pass it to service B | [Rev2 2026-12-18] Service B returns an empty page, no error and no exception | integration (mocks) | - |
| AS-TC-151 | boundary | Clarifications 2 (out-of-range cursor) | Service with zero operations; cursor taken from a service with operations (as AS-TC-150) | `listOperations` with that cursor | [Rev2 2026-12-18] Empty page, no error. A malformed cursor (not produced by the service) is TBD | integration (mocks) | - |
| AS-TC-152 | error | Clarifications 2 (error text of failed tool redacted) | Tool `bad` throws at load with message `load failed for https://example.com/p?token=tk55tk55 at stage 2` (pattern-based, not a held secret) | `listTools()` | [Rev2 2026-12-18] The `error` text does not contain `tk55tk55`, contains `[REDACTED]`, and still contains `load failed for` and `at stage 2` | unit | - |
| AS-TC-153 | regression | Clarifications 2 (failed load revokes channels) | Tool `bad` registers `a` then throws; `good` registered | After startup, invoke `tool:bad:a` through the dispatcher | [Rev2 2026-12-18] The call is rejected as an unknown channel and the handler spy of `bad` is not called | unit | - |
| AS-TC-154 | boundary | Clarifications 2 (failed load revokes channels) | Tool `bad` registers `a`, `b`, `c` and throws after `c`; tool `good` listed before and after `bad` | Start; enumerate channels | [Rev2 2026-12-18] No channel starting with `tool:bad:` exists; the channels of both `good` tools are unchanged and callable | unit | - |
| AS-TC-155 | normal | Clarifications 2 (example.com subdomains exempt) | Repo-data check with a temp tracked-file list | Fixtures containing `https://host.example.com/x` and `https://a.b.example.com/x` | [Rev2 2026-12-18] The check passes for both | unit | - |
| AS-TC-156 | boundary | Clarifications 2 (only example.com and its subdomains exempt) | As above | Fixtures containing `https://notexample.com/x`, `https://example.com.evil.org/x`, `https://example.org/x` | [Rev2 2026-12-18] The check fails for each (none is `example.com` or a subdomain of it) | unit | - |
| AS-TC-157 | boundary | Clarifications 2 (version strings exempt) | As above | Fixture A: `"version": "10.20.30.40"`; fixture B: `host=10.20.30.40` | [Rev2 2026-12-18] A passes (version string); B fails (foreign IP). The general rule for telling a version string from an IP outside a `version` field is TBD | unit | - |
| AS-TC-158 | boundary | Clarifications 2 (2001:db8::/32 allowed) | As above | Fixtures containing `2001:db8::1`, `2001:0db8:ffff:ffff::1`, `2001:db8:1:2:3:4:5:6` | [Rev2 2026-12-18] The check passes for all three | unit | - |
| AS-TC-159 | boundary | Clarifications 2 (IPv6 outside 2001:db8::/32) | As above | Fixtures containing `2001:db9::1`, `2001:db7:ffff::1`, `2001:4860:4860::8888` | [Rev2 2026-12-18] TBD: the spec states only that 2001:db8::/32 is allowed, not whether other IPv6 addresses fail. Record the outcome; do not assert pass or fail | unit | - |
| AS-TC-160 | normal | Clarifications 2 (scan covers tracked files) | Check input is a tracked-file list including `src/main/x.ts`, `src/tools/cert/y.test.ts`, `docs/z.md`, each in a separate run with the content `198.51.100.7` | Run the check on each | [Rev2 2026-12-18] The check fails for each file (every tracked file is scanned, not only fixture directories) | unit | - |

## Cross-cutting regression: renderer never receives secret values

| ID | Type | Maps to | Preconditions | Steps | Expected result | Automation | Manual-skip reason |
|---|---|---|---|---|---|---|---|
| AS-TC-132 | regression | Secret storage (never returned over IPC); Core channels / Secrets channel | Dispatcher with every available service wrapper channel; a stored secret `Zq9-secret-VALUE-77` | Invoke every registered channel with every payload shape; serialize responses and events passed to `on` listeners | No response or event contains `Zq9-secret-VALUE-77` | integration (mocks) | - |
| AS-TC-133 | regression | Log redaction (command output) | `ssh` exec against in-process server that prints a held secret | Run the command; inspect returned stdout and log file | Output returned to the renderer side and the log contain `[REDACTED]`, not the raw value (design 6.4; spec rule: any held secret) | integration (mocks) | - |

---

## Traceability

Every Requirement and Scenario heading of the current spec (22 requirements) is listed; Rev2 additions are in the last rows and in rows that name AS-TC-142 or later. "(requirement text)" rows cover rules stated in the requirement body.

| Requirement | Scenario | Case IDs |
|---|---|---|
| Isolated renderer | (requirement text) | AS-TC-005, AS-TC-006 |
| Isolated renderer | Renderer isolation flags | AS-TC-001 |
| Isolated renderer | Unknown channel | AS-TC-002, AS-TC-003, AS-TC-004 |
| Tool registry | (requirement text) | AS-TC-009 |
| Tool registry | Register a tool | AS-TC-007, AS-TC-008 |
| Secret storage | (requirement text) | AS-TC-017, AS-TC-018, AS-TC-019, AS-TC-020, AS-TC-137 |
| Secret storage | Long secret | AS-TC-010, AS-TC-012 |
| Secret storage | Short secret | AS-TC-011, AS-TC-013, AS-TC-014 |
| Secret storage | Encryption unavailable | AS-TC-015, AS-TC-016, AS-TC-021 |
| Log redaction | (requirement text, each rule) | AS-TC-028, AS-TC-029, AS-TC-030, AS-TC-031, AS-TC-032, AS-TC-033, AS-TC-034, AS-TC-035, AS-TC-133 |
| Log redaction | Credentialed URL | AS-TC-022 |
| Log redaction | PEM block | AS-TC-023, AS-TC-024, AS-TC-025 |
| Log redaction | Password and exact secret | AS-TC-026, AS-TC-027, AS-TC-140 |
| Repository hygiene | (requirement text) | AS-TC-039, AS-TC-040, AS-TC-041 |
| Repository hygiene | Clean repo | AS-TC-036 |
| Repository hygiene | Scan is effective | AS-TC-037, AS-TC-038 |
| Core services | (requirement text) | AS-TC-045, AS-TC-046, AS-TC-047 |
| Core services | Host persistence | AS-TC-042, AS-TC-043 |
| Core services | Notification | AS-TC-044, AS-TC-048 |
| Registry failure handling | (requirement text) | AS-TC-052 |
| Registry failure handling | Tool load throws | AS-TC-049, AS-TC-050, AS-TC-051, AS-TC-153, AS-TC-154 |
| Registry failure handling | Duplicate channel | AS-TC-053, AS-TC-054, AS-TC-055, AS-TC-097, AS-TC-136 |
| Pinned toolchain | (requirement text) | AS-TC-056, AS-TC-057 |
| Pinned toolchain | Reproducible build | AS-TC-058 |
| Single IPC dispatcher | (requirement text) | AS-TC-065, AS-TC-066, AS-TC-067, AS-TC-147, AS-TC-148 |
| Single IPC dispatcher | Enumerate | AS-TC-059, AS-TC-060 |
| Single IPC dispatcher | Guard rejects | AS-TC-061, AS-TC-062, AS-TC-063 |
| Single IPC dispatcher | Prefixing | AS-TC-064 |
| Core channels | (requirement text) | AS-TC-069, AS-TC-070, AS-TC-071, AS-TC-072, AS-TC-073, AS-TC-074, AS-TC-149, AS-TC-150, AS-TC-151 |
| Core channels | Secrets channel | AS-TC-068, AS-TC-132 |
| Replaceable crypto backend | (requirement text) | AS-TC-076, AS-TC-077 |
| Replaceable crypto backend | Unit test | AS-TC-075 |
| Redaction details | (requirement text) | AS-TC-079, AS-TC-080, AS-TC-083, AS-TC-084, AS-TC-085, AS-TC-086, AS-TC-141 |
| Redaction details | Case and header | AS-TC-078, AS-TC-144 |
| Redaction details | Too-short secret rejected | AS-TC-081, AS-TC-082 |
| No real infrastructure data in repo | (requirement text) | AS-TC-088, AS-TC-089, AS-TC-090, AS-TC-091, AS-TC-092, AS-TC-093, AS-TC-155, AS-TC-156, AS-TC-157, AS-TC-158, AS-TC-159, AS-TC-160 |
| No real infrastructure data in repo | Foreign IP in fixture | AS-TC-087, AS-TC-160 |
| Channel naming and duplicates | (requirement text) | AS-TC-095, AS-TC-097, AS-TC-098 |
| Channel naming and duplicates | Tool channel name | AS-TC-094 |
| Channel naming and duplicates | Duplicate | AS-TC-096, AS-TC-098, AS-TC-136 |
| Secret status by slot kind | (requirement text) | AS-TC-100, AS-TC-101, AS-TC-102, AS-TC-103 |
| Secret status by slot kind | Passphrase | AS-TC-099 |
| Mandatory host key check | (requirement text) | AS-TC-108, AS-TC-109, AS-TC-110, AS-TC-138, AS-TC-139 |
| Mandatory host key check | No fingerprint | AS-TC-104, AS-TC-105 |
| Mandatory host key check | Changed fingerprint | AS-TC-106, AS-TC-107 |
| Tool secret slots | (requirement text) | AS-TC-113, AS-TC-114 |
| Tool secret slots | Declared slots | AS-TC-111 (registry level), AS-TC-112 (channel level, manual/skipped) |
| Host key probe exception | (requirement text) | AS-TC-117, AS-TC-118, AS-TC-119 |
| Host key probe exception | Probe | AS-TC-115 |
| Host key probe exception | Probe needs no confirmed fingerprint | AS-TC-116 |
| Tool listing and context | (requirement text) | AS-TC-121, AS-TC-124, AS-TC-125, AS-TC-152 |
| Tool listing and context | Failed tool listed | AS-TC-120, AS-TC-152 |
| Tool listing and context | Hold before password-protection | AS-TC-122, AS-TC-123 |
| Host removal guards | (requirement text) | AS-TC-127, AS-TC-128, AS-TC-129, AS-TC-130, AS-TC-131 |
| Host removal guards | Guard refuses | AS-TC-126 |
| Clarifications | (requirement text) | AS-TC-027, AS-TC-030, AS-TC-081, AS-TC-097, AS-TC-111, AS-TC-114, AS-TC-115, AS-TC-135, AS-TC-137, AS-TC-138, AS-TC-139, AS-TC-140, AS-TC-141 |
| Clarifications | Saved but never read | AS-TC-034, AS-TC-134 |
| Clarifications | Core collision | AS-TC-136, AS-TC-098 |
| Clarifications 2 | (requirement text: duplicate tool id) | AS-TC-142, AS-TC-143 |
| Clarifications 2 | (requirement text: header and parameter names, case-insensitive, all redacted) | AS-TC-079, AS-TC-080, AS-TC-144, AS-TC-145, AS-TC-146 |
| Clarifications 2 | (requirement text: action name containing `:`) | AS-TC-067, AS-TC-147, AS-TC-148 |
| Clarifications 2 | (requirement text: paged reads, opaque cursor, newest first, out-of-range cursor) | AS-TC-070, AS-TC-072, AS-TC-149, AS-TC-150, AS-TC-151 |
| Clarifications 2 | (requirement text: failed tool error text redacted) | AS-TC-125, AS-TC-152 |
| Clarifications 2 | (requirement text: failed load removes registered channels) | AS-TC-051, AS-TC-153, AS-TC-154 |
| Clarifications 2 | (requirement text: repo-data check scope and exemptions) | AS-TC-155, AS-TC-156, AS-TC-157, AS-TC-158, AS-TC-159, AS-TC-160 |
| Clarifications 2 | Duplicate tool id | AS-TC-142, AS-TC-143 |
| Clarifications 2 | Colon in action | AS-TC-147, AS-TC-148 |

Gaps (scenarios with no runnable case in this change):
- Clarifications 2, TBD points with no firm assertion: the error message for a duplicate tool id (AS-TC-142), how a colon action rejection surfaces (AS-TC-147), a malformed cursor (AS-TC-151), IPv6 outside 2001:db8::/32 (AS-TC-159), the general rule for version strings (AS-TC-157). See open questions.
- Tool secret slots / Declared slots, channel level: the "secrets slots channel" is not part of this change (see Q7). AS-TC-112 is manual/skipped and cannot run until `basic-ui` exists. Registry-level coverage is AS-TC-111.
- Pinned toolchain / Reproducible build: only runnable manually or in CI with Node 22 and network (AS-TC-058).
- Repository hygiene / Clean repo and Scan is effective: only runnable with the real `gitleaks` binary (AS-TC-036, AS-TC-037, AS-TC-038).
- Clarifications / "password-protection can register the app password": only the redactor's register function is testable here (AS-TC-027, AS-TC-140); the actual call from password-protection belongs to that change.
- No other Requirement or Scenario is without a case.

---

## Resolved by spec

Questions from the previous revision that the spec now answers (requirement "Clarifications" unless noted). The cases named were added or corrected.

- Q1 (secret saved but never read): answered by "Clarifications" (values are registered with the redactor when saved and when read) and scenario "Saved but never read". AS-TC-034 corrected, AS-TC-134 and AS-TC-135 added.
- Q2 (meaning of duplicate channel), first part: answered by "Clarifications" (same tool registering the same action twice, or any collision with a `core:*` channel) and scenario "Core collision". AS-TC-097 and AS-TC-098 changed to real assertions, AS-TC-136 added. The part about a duplicate tool id stays open (Q2 below).
- Q3 (is `password` a slot kind): answered by "Clarifications" (kinds are `apiKey`, `passphrase`, `password`). AS-TC-111 and AS-TC-114 changed to real assertions.
- Q4 (Authorization redaction), first part: answered by "Clarifications" (covers the entire header value). AS-TC-030, AS-TC-078, AS-TC-080 changed, AS-TC-141 added. Header-name case and the `password` query parameter stay open (Q4 below).
- Q5 (how the redactor learns the app password), first part: answered by "Clarifications" (the redactor exposes a register function). AS-TC-027 changed, AS-TC-140 added. The prefix-escape part stays open (Q5 below).
- Q12 (status of a never-saved secret): answered by "Clarifications" (isSet=false). AS-TC-081 changed to a real assertion, AS-TC-137 added.
- Q13 (fingerprint format and comparison): answered by "Clarifications" (`SHA256:<base64>`, compared exactly). AS-TC-110 and AS-TC-115 changed, AS-TC-138 and AS-TC-139 added. Whether base64 padding `=` is present is not stated; AS-TC-115 accepts either.

Resolved in the second round (requirement "Clarifications 2"):

- Q2 (duplicate tool id): answered by "Clarifications 2" and scenario "Duplicate tool id" (startup fails). AS-TC-142 and AS-TC-143 added. Only the error message content stays TBD.
- Q4 (header-name case and `password` parameter): answered by "Clarifications 2" (header names and parameter names `Authorization`, `password`, `apikey`, `token` match case-insensitively and are all redacted). AS-TC-080 changed, AS-TC-144, AS-TC-145, AS-TC-146 added.
- Q5 (action containing `:`): answered by "Clarifications 2" and scenario "Colon in action" (rejected). AS-TC-067 changed, AS-TC-147 and AS-TC-148 added. How the rejection surfaces is TBD (Q5 below).
- Q8, ordering and out-of-range part: answered by "Clarifications 2" (opaque cursor, operations newest first, empty page for out-of-range cursor). AS-TC-070 and AS-TC-072 changed, AS-TC-149, AS-TC-150, AS-TC-151 added. Page size maximum and the empty form stay open (Q8 below).
- Q9 (error text of a failed tool): answered by "Clarifications 2" (redacted). AS-TC-125 changed, AS-TC-152 added.
- Q10 (partial registrations): answered by "Clarifications 2" (channels registered by a tool that throws on load are removed). AS-TC-051 changed, AS-TC-153 and AS-TC-154 added.
- Q11, first part (scan scope, subdomains, versions, IPv6): answered by "Clarifications 2" (tracked files are scanned; `example.com`, its subdomains and version strings are exempt; 2001:db8::/32 is allowed). AS-TC-155 to AS-TC-160 added. Remaining detail stays open (Q11 below).

---

## Open questions for product

All items are TBD and not blocking (product: do not assume).

Q2. TBD: does the startup error for a duplicate tool id name the id? (AS-TC-142 does not assert the message.) Is id comparison case-sensitive (`cert` vs `Cert`)? (No case.)

Q5. TBD: how is a rejected action name reported: exception from the registration call, tool skipped like a load failure, or startup failure? Are other odd names (empty string, spaces, uppercase) accepted? Spec rejects only names containing `:`. (AS-TC-147, AS-TC-148; AS-TC-136 still uses a test-side registration that resolves to a core name.)

Q6. Single IPC dispatcher / Enumerate says the list includes "core ones", while Core channels says the scaffold registers no `core:*` channels (basic-ui and password-protection do). Confirm that Enumerate is tested with a test-registered core channel only. (AS-TC-059, AS-TC-074.)

Q7. Tool secret slots / Declared slots refers to "the secrets slots channel", which this change does not register. Confirm the scenario is verified in `basic-ui` and that only registry-level exposure is in scope here. (AS-TC-111, AS-TC-112.)

Q8. TBD: page size maximum and the result when `limit` is huge; exact form of an empty page; whether line reading is addressed by offset or cursor and in which order lines are returned; what the last page returns as next cursor; the result for a malformed (not out-of-range) cursor. (AS-TC-071 to AS-TC-073, AS-TC-151.)

Q11. TBD: does the repo-data check also reject other IPv6 addresses outside 2001:db8::/32 (spec only says it is allowed)? What exactly is a "version string" (a field named `version`, any dotted number in a lock file, a `^`-prefixed range)? Do the gitleaks custom rules apply the same exemptions as the test? (AS-TC-157, AS-TC-159.)

## [UA2 2026-12-19] Fixture notes (change ui-adjustments-2)
- The fake `electron.app` objects in the part1-* and part2-* test files gained `setPath()` because the main process now pins the user data folder with `app.setPath('userData', ...)` (spec: Rulings on architect review). The `-r3unlocked`, `-r3` setup passwords were shortened to the 6 to 20 range. No case expectation changed.
