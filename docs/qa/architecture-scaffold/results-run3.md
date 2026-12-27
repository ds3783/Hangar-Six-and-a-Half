# Results run 3 (change `architecture-scaffold`), AS-TC-001 to AS-TC-160

Run date: 2026-12-18. Snapshot (final): ONE fresh copy of the current workspace (taken after the product changes that unlocked the app flow and fixed lint; Node v22.23.2, `.git` and `node_modules` included, `rsync -a` with anchored excludes). Every result in the table below comes from this snapshot: all QA test files, the four defect re-checks with their controls, the standard commands, and the special-case copies (all derived from it). An earlier run-3 pass used an older snapshot; its results were superseded and its logs overwritten. The real repo was not modified (only `docs/qa/architecture-scaffold/` is written). Expected results come only from `test-cases.md`; nothing was relaxed. QA test files: `tests/` (new in run 3: `part1-049-lazy-r3`, `part1-009-unlisted-r3`, `part1-index-wiring-r3`, `part1-index-wiring-r3unlocked`, `part1-dispatcher-registry-r3`, `part2-index-r3`, `part2-index-r3unlocked`, `part2-bridge-defaults-r3`, `part2-157-boundary-r3`). Evidence: `evidence/run3/`. `gitleaks detect --source docs/qa --no-git --redact`: no leaks.

## Counts

| Result | Run 3 | Run 2 |
|---|---|---|
| PASS | 153 | 149 |
| FAIL | 0 | 5 |
| FAIL? | 0 | 0 |
| n/a (superseded: core channels are registered by basic-ui) | 1 (AS-TC-074) | 0 (was FAIL) |
| SKIPPED (manual) | 4 (AS-TC-020, 021, 048, 112) | 4 |
| NOT ASSERTED (TBD) | 2 (AS-TC-073, 159) | 2 |
| Total | 160 | 160 |

Changed vs run 2: AS-TC-049, 065, 149, 157 FAIL -> PASS; AS-TC-074 FAIL -> n/a (superseded). AS-TC-044, 122, 123, 124, 132 were FAIL? in the first run-3 pass (app starts locked) and are PASS after the re-run described below, so they equal run 2. No other case changed.

### Resolution of the five FAIL? cases
Fresh copy of the current workspace (`rsync -a` with anchored excludes). The tests unlock through the real `core:auth:setup` channel first and then assert the original expectations (`tests/part1-index-wiring-r3unlocked.test.ts`, `tests/part2-index-r3unlocked.test.ts`, `tests/part2-bridge-defaults-r3.test.ts`; log `evidence/run3/final-unlocked.log`). AS-TC-044, 122, 123, 132 pass wired and each has a control that can fail. AS-TC-124: product ruling: assert against the scaffold unit-level default `ToolContext.cipher` (pass-through); app-level real DEK encryption belongs to password-protection cases, not a conflict. So no case is NOT ASSERTED (needs product ruling). The same log shows two expected non-passes that are not results: the wired AS-TC-124 (real cipher, per ruling out of scope) and AS-TC-074 (superseded).

## The four fixed defects

| Defect | Case | Run 2 | Run 3 | Control that can fail | Evidence |
|---|---|---|---|---|---|
| D-AS-1 (S2) tool module that throws at import stops the app | AS-TC-049 | FAIL | PASS | Same fixture with a static `import { bad }` in `tool-list.ts` (run-2 design): app does not start (`windowCreated= false`, `expected false to be true`) | evidence/run3/part1-049-lazy.log, evidence/run3/part1-049-control-static-import.log |
| D-AS-2 (S2) tool can import `ipcMain` unnoticed | AS-TC-065 | FAIL | PASS | Without the fixture `npx eslint src` exit 0 and vitest 336/336; with it eslint exit 1 and `import-boundary.test.ts` fails | evidence/run3/part1-065-lint.log, evidence/run3/part1-065-variants.log |
| D-AS-3 (S3) operations not newest-first by `startedAt` | AS-TC-149 | FAIL | PASS | Copy with the old `.reverse()` only: same test fails (`expected [ '2026-12-11', '2026-12-12', …(1) ] to deeply equal [ '2026-12-12', '2026-12-11', …(1) ]`) | evidence/run3/part2-core-index.log, evidence/run3/part2-149-control-mutated.log |
| D-AS-4 (S3) `"version": "10.20.30.40"` flagged as foreign IP | AS-TC-157 | FAIL | PASS | Copy with the version exemption removed from `.gitleaks.toml` and `test/repo-hygiene.test.ts`: fixture A fails (`A (version string) must pass: expected true to be false`); fixture B (`host=10.20.30.40`) fails in the real snapshot too | evidence/run3/part2-hygiene.log, evidence/run3/part2-157-control-mutated.log |

### D-AS-1 detail (AS-TC-049)
Fixture in a copy: `toolLoaders` in `src/main/tool-list.ts` got the entries `bad` (`load` imports `src/tools/bad`, whose top level is `throw new Error('bad tool failed at import')`), `badload` (`load` itself throws), `badreg` (`register()` registers channel `a`, then throws) and `good` (channel `ping`). Observed (`part1-049-lazy.log`): `importError= undefined exitCode= undefined windowCreated= true`; `core:tools:list` = `cert ok, badreg failed ("badreg failed in register"), good ok, bad failed ("bad tool failed at import"), badload failed ("badload load() threw")`; `tool:good:ping` returns `{ok:true,data:"pong"}`; `tool:bad:a`, `tool:badload:a`, `tool:badreg:a` are UNKNOWN_CHANNEL; console.error received `tool <id> failed ...` for each of the three. The test adaptation: fake electron has `powerMonitor` and the test unlocks through `core:auth:setup` first (other channels return LOCKED); expectation is unchanged. Observation: the protection exists for entries in `toolLoaders`; the control shows that a static top-level import of a throwing tool in `tool-list.ts` still stops the app.

### D-AS-2 detail (AS-TC-065)
What I ran, in a copy of the snapshot: (1) control, no fixture: `npm run lint` exit 0 (clean); `npx eslint src` exit 0; `npx vitest run` 26 files, 336 tests passed. (2) fixture `src/tools/rogue/index.ts` with `import { ipcMain } from 'electron'` and `ipcMain.handle(...)`: `npm run lint` reports `src/tools/rogue/index.ts 1:1 error 'electron' import is restricted from being used. Tools must not import electron; use the ToolContext (ctx.ipc)  no-restricted-imports` (its only error); `npx eslint src` exit 1 with only that error; `npx vitest run`: `test/import-boundary.test.ts > the real source tree has no violations` fails with `src/tools/rogue/index.ts: tool imports electron (use ctx.ipc instead of ipcMain)`.

Other import forms (each as a single file under `src/tools/rogue/`, `npx eslint --format json`; evidence `part1-065-variants.log`; vitest column from `part1-065-lint.log` for dynamic, require, subpath):

| Form | eslint | `import-boundary` vitest test |
|---|---|---|
| `import { ipcMain } from 'electron'` | blocked (`no-restricted-imports`, line 1) | blocked |
| `import * as e from 'electron'` | blocked | not run separately |
| `import electron from 'electron'` | blocked | not run separately |
| `import 'electron'` (side effect) | blocked | not run separately |
| `import ... from 'electron/main'` | blocked (pattern) | blocked |
| `export { ipcMain } from 'electron'` | blocked | not run separately |
| `import type { IpcMain } from 'electron'` | blocked | not run separately |
| `require('electron')` | not blocked by `no-restricted-imports`; blocked only by `@typescript-eslint/no-require-imports` unless the line has an `eslint-disable` comment (with the comment: no error, `npx eslint src` exit 0) | blocked |
| dynamic `await import('electron')` | NOT blocked by eslint (`npx eslint src` exit 0) | blocked |

So eslint alone does not stop `require('electron')` (with a disable comment) or dynamic `import('electron')`; the vitest boundary test (part of `npm test`) does stop both. The case text says "the scan or lint fails", which is satisfied for the case fixture by both. Recorded as an observation; not a failure.

### D-AS-3 detail (AS-TC-149)
`part2-core.test.ts` "AS-TC-149" in the snapshot passes (`part2-149-real.log`); in a copy with `listOperations` reverted to `[...byId.values()].reverse()` it fails as quoted above (`part2-149-control-mutated.log`). Current code sorts by `startedAt` descending; ties keep the later-created operation first (code comment; not asserted).

### D-AS-4 detail (AS-TC-157) and observed exemption boundary
A (`{ "version": "10.20.30.40" }`): gitleaks exit 0, tracked-file test exit 0, check passes. B (`host=10.20.30.40`): gitleaks exit 2, tracked-file test exit 1, check fails. Boundary probes from `part2-157-boundary-r3.test.ts` (recorded only; the case says the general rule is TBD, NOT ASSERTED). "Check fails" = either mechanism fails. Fixtures use the same address with another field name:

| Fixture | check |
|---|---|
| `{ "engines": "X" }`, `{ "engines": { "node": "X" } }` | fails (both mechanisms) |
| `// X`, `# X`, `// version of host X` (bare IP in comment) | fails (both) |
| `{ "versionName": "X" }` | fails (both) |
| `{ "appVersion": "X" }`, `{ "node_version": "X" }` | fails (gitleaks passes, tracked-file test fails) |
| `{ "dependencies": { "x": "X" } }`, `{ "host": "X" }`, `version "X"` (no `:` or `=`) | fails (both) |
| `{ "version": "X", "host": "Y" }` on one line, or `Y` on the next line | fails (both; the second address is flagged) |
| `{ "VERSION": "X" }`, `version: X`, `VERSION=vX`, `{"version":"X"}`, `{ "version": X }` (unquoted), `"version":` newline `"X"` | passes (both) |

Observed boundary: the exemption applies to an address immediately preceded by a key named exactly `version` (any case, optional quote, `:` or `=`, optional `v`); other keys that merely contain "version" and comments/other fields are not exempt. Evidence: `evidence/run3/part2-157-boundary.log`.

## Standard commands (clean copy without `test/qa`; logs in evidence/run3/)

| Command | Result | Evidence |
|---|---|---|
| npm test | exit 0, 26 files, 336 tests passed | evidence/run3/npm-test.log |
| npm run typecheck | exit 0 | evidence/run3/npm-typecheck.log |
| npm run build | exit 0 | evidence/run3/npm-build.log |
| npm run scan | exit 0 | evidence/run3/npm-scan.log |
| npm run lint | exit 0 (clean) | evidence/run3/npm-lint.log |
| npm run smoke | exit 0; `SMOKE` line: bridge object, node and process undefined, csp true, screen "Set a password"; `SMOKE-FLOW`: setupOk true, wrong password gives WRONG_PASSWORD, unlockOk true, tool list `cert ok` | evidence/run3/npm-smoke.log |

## Observations (not scaffold results)
- Lint: `npm run lint` is clean (exit 0) on this snapshot; the earlier `no-explicit-any` in `test/auth-channels.test.ts` is gone.
- Smoke: now runs the full flow (set password, wrong password, unlock, tool list) and exits 0; the earlier "app is locked" smoke output is gone. The app still starts locked by design (no password set: every channel except `core:auth:*` returns LOCKED), which is why QA wiring tests unlock through `core:auth:setup`.
- Test-harness effects of the in-progress work (not product failures): `src/main/index.ts` now imports `powerMonitor` from electron and `src/main/tool-list.ts` exports `toolLoaders` instead of `tools`. Unmodified run-2 QA tests therefore fail in `part1-vitest-main.log` (AS-TC-001, AS-TC-009 trailing `console.log`, AS-TC-044, AS-TC-074) and in `part2-core-index.log` (AS-TC-122, 123, 124, 132, with `The app is locked`). QA adapted copies (`*-r3.test.ts`) add `powerMonitor` to the fake and read `toolLoaders`; an unlock diagnostic (`*-r3unlocked`) calls the real `core:auth:setup` channel first.
- Mutation sanity checks from run 1 (cited in some "How verified" cells) were not re-run in run 3.
- AS-TC-037: only the private-key block is detected by gitleaks (same as run 2).

## Defects
No FAIL and no FAIL? in run 3.

## Case table

| ID | Result | Change vs run 2 | How verified | Evidence | Notes |
|---|---|---|---|---|---|
| AS-TC-001 | PASS | none | Fake-electron wiring test, run with the QA fake `electron` extended by `powerMonitor` (main now imports it): `part1-index-wiring-r3.test.ts` "AS-TC-001": real `src/main/index.ts` creates the window; `contextIsolation` true, `nodeIntegration` false | evidence/run3/adapted-wiring.log | The unmodified run-2 test (`part1-index-wiring.test.ts`) fails in the main run because its fake electron has no `powerMonitor` (harness incompatibility, not a product failure): evidence/run3/part1-vitest-main.log. Only the fake was extended; expectation unchanged |
| AS-TC-002 | PASS | none | Re-run: `part1-dispatcher-registry.test.ts` "AS-TC-002"; mutation M3 makes it fail | evidence/run3/part1-vitest-main.log |  |
| AS-TC-003 | PASS | none | Re-run: `part1-index-wiring.test.ts` "AS-TC-003" (real `src/preload/index.ts`, fake `ipcRenderer`; plus control showing a valid channel does reach `ipcRenderer.invoke`) | evidence/run3/part1-vitest-main.log | Rejection is a resolved `{ok:false}` result, not a thrown error |
| AS-TC-004 | PASS | none | Re-run: `part1-dispatcher-registry.test.ts` "AS-TC-004" (with control that the exact name works); mutation M3 | evidence/run3/part1-vitest-main.log |  |
| AS-TC-005 | PASS | none | Copy of snapshot: renderer fixture `src/renderer/QaBad.ts` importing each of fs, electron, net, child_process, ssh2, and `src/tools/cert/ui/QaBad.ts` importing fs, electron, ssh2; `npx vitest run test/import-boundary.test.ts` fails with each fixture (1 failed, 6 passed) and passes (7) after removal; `npx eslint` flags each with `no-restricted-imports` | evidence/run3/part1-005-boundary-fixture.log | Uses the developer boundary test against QA fixtures |
| AS-TC-006 | PASS | none | Copy of the snapshot with the smoke probe extended (copy only) to report `typeof window.fs` and which of fs/require/module/Buffer/electron/ipcRenderer exist on `window`; `npm run smoke` in real Electron printed `"bridge":"object","fsType":"undefined","fsKeys":[],"node":"undefined","process":"undefined","csp":true` | evidence/run3/part1-006-window-fs.log | Real Electron renderer, scripted; the smoke now shows the lock screen ("Set a password") in the same line, isolation facts unaffected |
| AS-TC-007 | PASS | none | Re-run: `part1-dispatcher-registry.test.ts` "AS-TC-007" | evidence/run3/part1-vitest-main.log |  |
| AS-TC-008 | PASS | none | Re-run: same file "AS-TC-008" | evidence/run3/part1-vitest-main.log |  |
| AS-TC-009 | PASS | none | Copy of snapshot with `src/tools/unlisted/` on disk and only `listed` in `toolLoaders`; adapted test `part1-009-unlisted-r3.test.ts` (fake electron + `powerMonitor`, unlocks through the real `core:auth:setup` channel because other channels now return LOCKED): listed tool answers, `tool:unlisted:ping` rejected, `core:tools:list` ids = [listed]. Control: adding `unlisted` to `toolLoaders` makes the same test fail (`expected true to be false`). Unit variant in `part1-dispatcher-registry-r3.test.ts` also passes | evidence/run3/part1-009-unlisted.log, evidence/run3/adapted-wiring.log | Unmodified `part1-dispatcher-registry.test.ts` "AS-TC-009" fails in evidence/run3/part1-vitest-main.log only on its trailing `console.log` that reads the old export `real.tools` (now `toolLoaders`): harness, not product. `grep -rnE "readdir\|glob" src` shows only the logs service reading its own log directory |
| AS-TC-010 | PASS | none | Re-run: `part1-redactor-secrets.test.ts` "AS-TC-010" | evidence/run3/part1-vitest-main.log | `describe` takes a `kind` argument (declared deviation) |
| AS-TC-011 | PASS | none | Re-run: "AS-TC-011" (`'last4' in s` is false); mutation M2 (threshold 11) fails it | evidence/run3/part1-vitest-main.log |  |
| AS-TC-012 | PASS | none | Re-run: "AS-TC-012" | evidence/run3/part1-vitest-main.log |  |
| AS-TC-013 | PASS | none | Re-run: "AS-TC-013" | evidence/run3/part1-vitest-main.log |  |
| AS-TC-014 | PASS | none | Re-run: "AS-TC-014" | evidence/run3/part1-vitest-main.log |  |
| AS-TC-015 | PASS | none | Re-run: "AS-TC-015" (dir listing empty before and after); mutation M1 fails it | evidence/run3/part1-vitest-main.log |  |
| AS-TC-016 | PASS | none | Re-run: "AS-TC-016" (bytes equal, dir listing equal, no plaintext in any file); mutation M1 fails it | evidence/run3/part1-vitest-main.log |  |
| AS-TC-017 | PASS | none | Re-run: "AS-TC-017" (raw file lacks plain value and its base64) | evidence/run3/part1-vitest-main.log |  |
| AS-TC-018 | PASS | none | Re-run: "AS-TC-018" (dispatcher with a channel wrapping `describe`, `d.list()`, registry list serialised; no secret value, no get/value/read/reveal channel) | evidence/run3/part1-vitest-main.log |  |
| AS-TC-019 | PASS | none | Re-run: "AS-TC-019" (keys exactly `isSet`, `last4`) | evidence/run3/part1-vitest-main.log |  |
| AS-TC-020 | SKIPPED (manual) | none (not run) | Needs real Electron `safeStorage` and the macOS keychain; not run | - |  |
| AS-TC-021 | SKIPPED (manual) | none (not run) | Needs an OS where `isEncryptionAvailable()` is false; not reproducible here | - |  |
| AS-TC-022 | PASS | none | Re-run: `part1-redactor-secrets.test.ts` "AS-TC-022" | evidence/run3/part1-vitest-main.log |  |
| AS-TC-023 | PASS | none | Re-run: "AS-TC-023" (no body line, no BEGIN/END text left) | evidence/run3/part1-vitest-main.log |  |
| AS-TC-024 | PASS | none | Re-run: "AS-TC-024" | evidence/run3/part1-vitest-main.log |  |
| AS-TC-025 | PASS | none | Re-run: "AS-TC-025" (exactly two markers, `between` kept) | evidence/run3/part1-vitest-main.log |  |
| AS-TC-026 | PASS | none | Re-run: "AS-TC-026" (secret stored via `SecretsService.set`; output equals `deploy used [REDACTED] ok`) | evidence/run3/part1-vitest-main.log |  |
| AS-TC-027 | PASS | none | Re-run: "AS-TC-027" | evidence/run3/part1-vitest-main.log |  |
| AS-TC-028 | PASS | none | Re-run: "AS-TC-028" | evidence/run3/part1-vitest-main.log |  |
| AS-TC-029 | PASS | none | Re-run: "AS-TC-029" | evidence/run3/part1-vitest-main.log |  |
| AS-TC-030 | PASS | none | Re-run: "AS-TC-030" (`Bearer` also gone) | evidence/run3/part1-vitest-main.log | Not mutation-checked (M5 did not apply) |
| AS-TC-031 | PASS | none | Re-run: "AS-TC-031" | evidence/run3/part1-vitest-main.log |  |
| AS-TC-032 | PASS | none | Re-run: "AS-TC-032" (<= 3 markers) | evidence/run3/part1-vitest-main.log |  |
| AS-TC-033 | PASS | none | Re-run: "AS-TC-033" (real `LogsService` writing to a temp dir; every file under it read) | evidence/run3/part1-vitest-main.log |  |
| AS-TC-034 | PASS | none | Re-run: "AS-TC-034" plus a control showing an unaware redactor leaves the value | evidence/run3/part1-vitest-main.log |  |
| AS-TC-035 | PASS | none | Re-run: "AS-TC-035" (7 rule inputs; each contains exactly `[REDACTED]`, no `***`, `[redacted]`, `<redacted>`, no other bracket tag) | evidence/run3/part1-vitest-main.log |  |
| AS-TC-036 | PASS | none | Clean copy of snapshot (no test/qa): `npm run scan` exit 0, "no leaks found"; `gitleaks detect --source docs/qa --no-git --redact`: no leaks | evidence/run3/part1-gitleaks.log, evidence/run3/npm-scan.log |  |
| AS-TC-037 | PASS | none | Same copy plus fixture built at runtime by `tests/part1-gitleaks-fixture.mjs`: `npm run scan` printed `RuleID: private-key`, `leaks found: 1`, exit 1 | evidence/run3/part1-gitleaks.log | Only the private-key block is detected; the AWS-shaped string is not (same as run 2) |
| AS-TC-038 | PASS | none | Same copy after removing the fixture: "no leaks found", exit 0 | evidence/run3/part1-gitleaks.log |  |
| AS-TC-039 | PASS | none | `git check-ignore -q` for 9 paths in the copy: all ignored | evidence/run3/part1-gitignore.log |  |
| AS-TC-040 | PASS | none | `git check-ignore -q`: sub/dir/a.pem, sub/.env.local, sub/certs/x, src/main/userData/y all ignored | evidence/run3/part1-gitignore.log | Actual outcome recorded: all four ignored |
| AS-TC-041 | PASS | none | `git check-ignore -q`: a.pem.txt, pem, env, a.keys not ignored | evidence/run3/part1-gitignore.log |  |
| AS-TC-042 | PASS | none | Re-run: `part1-core.test.ts` "AS-TC-042" (new `HostsService` instance on same path; `toEqual` the saved record; file exists at injected path) | evidence/run3/part1-vitest-main.log |  |
| AS-TC-043 | PASS | none | Re-run: "AS-TC-043" | evidence/run3/part1-vitest-main.log |  |
| AS-TC-044 | PASS | PASS -> FAIL? -> PASS (final; run 2: PASS, so no change vs run 2) | Fresh copy of the current workspace; unlock through the real `core:auth:setup` ({ok:true}), then `tool:qa:notify` via the real `hangar:invoke`: returns `{ok:true,data:"done"}` and the fake `Notification` constructor received `{title:"Renewed",body:"cert ok"}`. Control: the notification list is empty/without that entry before the call | evidence/run3/final-unlocked.log, evidence/run3/part2-bridge-defaults.log |  |
| AS-TC-045 | PASS | none | Re-run: "AS-TC-045" (in-process ssh2 server, fingerprint computed independently with `SHA256:` + base64, `=` stripped; result `{code:3, stdout:'hi\n', stderr:'warn'}`) | evidence/run3/part1-vitest-main.log | Fingerprint format is the declared deviation (trailing `=` stripped) |
| AS-TC-046 | PASS | none | Re-run: "AS-TC-046" (bytes equal, mode 0600) | evidence/run3/part1-vitest-main.log |  |
| AS-TC-047 | PASS | none | `npx tsc --noEmit -p tsconfig.json` with only the good sample tool: exit 0; adding the bad sample: two TS2345 errors, exit 2 | evidence/run3/part1-047-typecheck.log |  |
| AS-TC-048 | SKIPPED (manual) | none (not run) | Needs a real OS notification center; not run | - | AS-TC-044 covers only the constructor call |
| AS-TC-049 | PASS | FAIL -> PASS | Copy of snapshot where `toolLoaders` has extra entries: `bad` (load imports `src/tools/bad`, top level throws), `badload` (load() throws), `badreg` (register() registers `a` then throws), `good`. `part1-049-lazy-r3.test.ts`: `hangar:invoke` registered, window created, no exit; `tool:good:ping` = `{ok:true,data:"pong"}`; `core:tools:list` shows bad, badload, badreg as `failed` with their error text and good/cert as `ok`; console.error got `tool <id> failed` for each; `tool:bad:a`, `tool:badload:a`, `tool:badreg:a` = UNKNOWN_CHANNEL. Control (static `import { bad }` in tool-list.ts as in run 2): `importError= Error: bad tool failed at import ... windowCreated= false`, assertion `expected false to be true`. Register-time variant also passes in the main run | evidence/run3/part1-049-lazy.log, evidence/run3/part1-049-control-static-import.log, evidence/run3/part1-vitest-main.log | See D-AS-1 table. Observation: protection applies to entries in `toolLoaders`; a static top-level `import` of a throwing tool in tool-list.ts would still stop the app (control) |
| AS-TC-050 | PASS | none | Re-run: "AS-TC-050"; mutation M4 fails it | evidence/run3/part1-vitest-main.log |  |
| AS-TC-051 | PASS | none | Re-run: "AS-TC-051" (`tool:bad:a` absent from list and rejected on dispatch; good tool callable); M3 and M4 fail it | evidence/run3/part1-vitest-main.log |  |
| AS-TC-052 | PASS | none | Re-run: "AS-TC-052" | evidence/run3/part1-vitest-main.log |  |
| AS-TC-053 | PASS | none | Re-run: "AS-TC-053" | evidence/run3/part1-vitest-main.log |  |
| AS-TC-054 | PASS | none | Re-run: "AS-TC-054" | evidence/run3/part1-vitest-main.log |  |
| AS-TC-055 | PASS | none | Re-run: "AS-TC-055"; M3 fails it | evidence/run3/part1-vitest-main.log |  |
| AS-TC-056 | PASS | none | Re-run: "AS-TC-056": `engines.node` is `>=22 <23`, electron `45.8.2` exact | evidence/run3/part1-vitest-main.log |  |
| AS-TC-057 | PASS | none | Re-run: "AS-TC-057" (range evaluator: 22.x true; 18, 20, 21, 23, 24, 25 false) | evidence/run3/part1-vitest-main.log | Evaluator is my own, limited to `>=A <B` ranges |
| AS-TC-058 | PASS | none | Fresh directory (rsync without node_modules, out, .git): `npm install` exit 0, `npm ls --depth=0` exit 0, second `npm install` exit 0, `npm run build` exit 0 | evidence/run3/part1-058-clean-install.log |  |
| AS-TC-059 | PASS | none | Re-run: "AS-TC-059" | evidence/run3/part1-vitest-main.log |  |
| AS-TC-060 | PASS | none | Re-run: "AS-TC-060" | evidence/run3/part1-vitest-main.log |  |
| AS-TC-061 | PASS | none | Re-run: "AS-TC-061" | evidence/run3/part1-vitest-main.log |  |
| AS-TC-062 | PASS | none | Re-run: "AS-TC-062" (error code surfaced) | evidence/run3/part1-vitest-main.log |  |
| AS-TC-063 | PASS | none | Re-run: "AS-TC-063" | evidence/run3/part1-vitest-main.log |  |
| AS-TC-064 | PASS | none | Re-run: "AS-TC-064" | evidence/run3/part1-vitest-main.log |  |
| AS-TC-065 | PASS | FAIL -> PASS | Copy of snapshot, fixture `src/tools/rogue/index.ts` = `import { ipcMain } from 'electron'` + `ipcMain.handle(...)`: `npm run lint` reports `src/tools/rogue/index.ts 1:1 error 'electron' import is restricted ... no-restricted-imports`; `npx eslint src` exit 1 (only this error); `npx vitest run` fails `import-boundary.test.ts` with `src/tools/rogue/index.ts: tool imports electron`. Control without fixture: `npm run lint` exit 0, `npx eslint src` exit 0, vitest 336/336 | evidence/run3/part1-065-lint.log, evidence/run3/part1-065-variants.log | See D-AS-2 table for the other import forms. Control: `npm run lint` exit 0 without the fixture (with the fixture, `npm run lint` exit 1 and its only error is the rogue import) |
| AS-TC-066 | PASS | none | Re-run: `part1-no-electron.test.ts` (`vi.mock('electron')` throws; control proves import throws; dispatcher whitelist, guard and registry run) | evidence/run3/part1-vitest-main.log |  |
| AS-TC-067 | PASS | none | Re-run: "AS-TC-067": `handle('core:hosts:list')` throws, no channel exists; via registry the tool is listed failed with error `invalid action name: core:hosts:list` | evidence/run3/part1-vitest-main.log | Only the asserted part: how the rejection surfaces is TBD (observed: tool marked failed) |
| AS-TC-068 | PASS | none | Re-run: "AS-TC-068" | evidence/run3/part1-vitest-main.log |  |
| AS-TC-069 | PASS | none | Re-run: "AS-TC-069" (functions exist on the three services) | evidence/run3/part1-vitest-main.log | Weak case by nature: checks construction and presence of methods only |
| AS-TC-070 | PASS | none | Re-run: "AS-TC-070" (5 operations, pages 2/2/1, newest first, cursor passed back untouched) | evidence/run3/part1-vitest-main.log |  |
| AS-TC-071 | PASS | none | Re-run: "AS-TC-071" | evidence/run3/part1-vitest-main.log |  |
| AS-TC-072 | PASS | none | Re-run: "AS-TC-072": `read` with offset 500 returns empty items, no `next`, no error. Empty month returns `{"items":[]}` without error | evidence/run3/part1-vitest-main.log | Empty-month form and offset-vs-cursor addressing are TBD; only "no error" and the out-of-range read were asserted |
| AS-TC-073 | NOT ASSERTED (TBD) | none | Observation run with limit 1000000 on 3 operations returned all 3; `logs.ts` has `MAX_PAGE_SIZE = 200` (read from source, not exercised above 200 items) | evidence/run3/part1-vitest-main.log | Maximum not in spec |
| AS-TC-074 | n/a (superseded: core channels are registered by basic-ui) | FAIL -> n/a | Not asserted in run 3. Product decision: `core:hosts/secrets/logs` channels belong to basic-ui and `core:auth:*` to password-protection. Observed (adapted wiring test): 12 of the probed names are not UNKNOWN_CHANNEL | evidence/run3/adapted-wiring.log | Result recorded as superseded, not FAIL |
| AS-TC-075 | PASS | none | Re-run: `part1-no-electron.test.ts` (secrets with fake backend while `electron` import throws) and a source check that `secrets.ts` does not import electron | evidence/run3/part1-vitest-main.log |  |
| AS-TC-076 | PASS | none | Re-run: "AS-TC-076" (stub `isAvailable`, `encrypt`, `decrypt` all called) | evidence/run3/part1-vitest-main.log |  |
| AS-TC-077 | PASS | none | Re-run: "AS-TC-077" (015 and 010 behaviors under available false/true, toggled at run time); M1 fails it | evidence/run3/part1-vitest-main.log |  |
| AS-TC-078 | PASS | none | Re-run: "AS-TC-078" | evidence/run3/part1-vitest-main.log |  |
| AS-TC-079 | PASS | none | Re-run: "AS-TC-079" | evidence/run3/part1-vitest-main.log |  |
| AS-TC-080 | PASS | none | Re-run: "AS-TC-080" (Basic and Digest, header names `Authorization`, `authorization`, `AUTHORIZATION`) | evidence/run3/part1-vitest-main.log |  |
| AS-TC-081 | PASS | none | Re-run: CORE: part2-core "AS-TC-081": set 'ab123' rejects with SecretsError, secrets file not created, describe = {isSet:false} | evidence/run3/part2-core-index.log |  |
| AS-TC-082 | PASS | none | Re-run: CORE: "AS-TC-082": 'a' and '' both rejected, no file | evidence/run3/part2-core-index.log |  |
| AS-TC-083 | PASS | none | Re-run: CORE: "AS-TC-083": 6 chars accepted; logged value replaced by [REDACTED] | evidence/run3/part2-core-index.log |  |
| AS-TC-084 | PASS | none | Re-run: CORE: "AS-TC-084": 7 chars accepted | evidence/run3/part2-core-index.log |  |
| AS-TC-085 | PASS | none | Re-run: CORE: "AS-TC-085": apiKey lengths 6/11 -> {isSet:true} with no last4 key; 12/13 -> last4 = last four chars | evidence/run3/part2-core-index.log |  |
| AS-TC-086 | PASS | none | Re-run: CORE: "AS-TC-086": values of length 6, 12, 40 all redacted | evidence/run3/part2-core-index.log |  |
| AS-TC-087 | PASS | none | Re-run: HYG: "AS-TC-087": 198.51.100.7 -> gitleaks exit 2 and tracked-file test exit 1 | evidence/run3/part2-hygiene.log |  |
| AS-TC-088 | PASS | none | Re-run: HYG: "AS-TC-088": 192.0.2.0 / .1 / .255 -> both mechanisms exit 0 | evidence/run3/part2-hygiene.log |  |
| AS-TC-089 | PASS | none | Re-run: HYG: "AS-TC-089": 192.0.1.255 and 192.0.3.0 -> both mechanisms fail | evidence/run3/part2-hygiene.log |  |
| AS-TC-090 | PASS | none | Re-run: HYG: "AS-TC-090": corp.realcompany.org URL | evidence/run3/part2-hygiene.log | Caught only by the tracked-file test (exit 1); gitleaks exit 0 (the .gitleaks.toml has no domain rule, only the IPv4 rule). Check as a whole fails, as expected. Spec text says "gitleaks custom rules plus a test"; the domain half is test-only. |
| AS-TC-091 | PASS | none | Re-run: HYG: "AS-TC-091": example.com + 192.0.2.10 -> both exit 0 | evidence/run3/part2-hygiene.log |  |
| AS-TC-092 | PASS | none | Re-run: HYG: "AS-TC-092": clean copy of repo -> gitleaks 0 and tracked-file test 0; same copy plus bad fixture -> check fails | evidence/run3/part2-hygiene.log | Negative control proves the check can fail. |
| AS-TC-093 | PASS | none | gitleaks on a temp copy of `src/main` + `.gitleaks.toml`: no leaks before; after adding a file with 198.51.100.7 (built at runtime): leaks found: 1, exit 2 | evidence/run3/part2-gitleaks-093.log | Ran the real binary (case marked manual) |
| AS-TC-094 | PASS | none | Re-run: CORE: "AS-TC-094": dispatcher.list() = ['tool:cert:start'] | evidence/run3/part2-core-index.log |  |
| AS-TC-095 | PASS | none | Re-run: CORE: "AS-TC-095": registerCore('core:hosts:list') listed as core:hosts:list | evidence/run3/part2-core-index.log |  |
| AS-TC-096 | PASS | none | Re-run: CORE: "AS-TC-096": tool registers 'start' twice -> registerAll throws, message contains tool:cert:start | evidence/run3/part2-core-index.log |  |
| AS-TC-097 | PASS | none | Re-run: CORE: "AS-TC-097": tools cert and dns both register start -> no throw, both channels exist | evidence/run3/part2-core-index.log |  |
| AS-TC-098 | PASS | none | Re-run: CORE: "AS-TC-098/136" (2 tests) | evidence/run3/part2-core-index.log | A tool cannot build a core:* name through the public API (prefix is always tool:). I used the Dispatcher private add (the single entry used for both core and tool channels) via a cast to force core:hosts:list a second time: throws DuplicateChannelError naming core:hosts:list, original handler stays and the colliding handler is never called. Also registerCore twice throws naming it. |
| AS-TC-099 | PASS | none | Re-run: CORE: "AS-TC-099": passphrase 20 chars -> Object.keys = ['isSet'] | evidence/run3/part2-core-index.log |  |
| AS-TC-100 | PASS | none | Re-run: CORE: "AS-TC-100" | evidence/run3/part2-core-index.log |  |
| AS-TC-101 | PASS | none | Re-run: CORE: "AS-TC-101" | evidence/run3/part2-core-index.log |  |
| AS-TC-102 | PASS | none | Re-run: CORE: "AS-TC-102" | evidence/run3/part2-core-index.log |  |
| AS-TC-103 | PASS | none | Re-run: CORE: "AS-TC-103": 100-char passphrase and password -> no last4 | evidence/run3/part2-core-index.log |  |
| AS-TC-104 | PASS | none | Re-run: SSH: part2-ssh "AS-TC-104": exec rejects; QA ssh2 server saw 0 auth attempts, 0 exec, 0 sftp | evidence/run3/part2-ssh.log | Own server helper records auth attempts (the developer's helper does not). |
| AS-TC-105 | PASS | none | Re-run: SSH: "AS-TC-105": upload rejects; no auth, no sftp session | evidence/run3/part2-ssh.log |  |
| AS-TC-106 | PASS | none | Re-run: SSH: "AS-TC-106": different fingerprint -> exec rejects, 0 auth/exec/sftp | evidence/run3/part2-ssh.log |  |
| AS-TC-107 | PASS | none | Re-run: SSH: "AS-TC-107" | evidence/run3/part2-ssh.log |  |
| AS-TC-108 | PASS | none | Re-run: SSH: "AS-TC-108": last char changed -> refused | evidence/run3/part2-ssh.log |  |
| AS-TC-109 | PASS | none | Re-run: SSH: "AS-TC-109": '' -> refused | evidence/run3/part2-ssh.log |  |
| AS-TC-110 | PASS | none | Re-run: SSH: "AS-TC-110": matching SHA256:<base64> -> exec ok, server recorded the command | evidence/run3/part2-ssh.log | Control. |
| AS-TC-111 | PASS | none | Re-run: CORE: "AS-TC-111": registry.slots() returns the 3 slots with names and kinds | evidence/run3/part2-core-index.log |  |
| AS-TC-112 | SKIPPED (manual) | none (not run) | Not run | - | The channel is registered by basic-ui, not by this change (case's own skip reason, Q7). Observed in run 3: the workspace now registers more core channels (see AS-TC-074 and AS-TC-132) |
| AS-TC-113 | PASS | none | Re-run: CORE: "AS-TC-113" | evidence/run3/part2-core-index.log |  |
| AS-TC-114 | PASS | none | Re-run: CORE: "AS-TC-114" | evidence/run3/part2-core-index.log |  |
| AS-TC-115 | PASS | none | Re-run: SSH: "AS-TC-115": probe returns SHA256:<base64> equal to a fingerprint computed independently in the test from the server host key; server saw 0 auth/exec/sftp; server has 0 open connections afterwards | evidence/run3/part2-ssh.log |  |
| AS-TC-116 | PASS | none | Re-run: SSH: "AS-TC-116": exec and upload rejected after probe | evidence/run3/part2-ssh.log |  |
| AS-TC-117 | PASS | none | Re-run: SSH: "AS-TC-117" | evidence/run3/part2-ssh.log |  |
| AS-TC-118 | PASS | none | Re-run: SSH: "AS-TC-118": host record unchanged (fingerprint still ''); exec still refused | evidence/run3/part2-ssh.log |  |
| AS-TC-119 | PASS | none | Re-run: SSH: "AS-TC-119": ECONNREFUSED SshError in 1 ms, host record unchanged | evidence/run3/part2-ssh.log | The explicit-timeout path (silent, non-answering server) was not exercised; only connection refused. |
| AS-TC-120 | PASS | none | Re-run: CORE: "AS-TC-120" | evidence/run3/part2-core-index.log |  |
| AS-TC-121 | PASS | none | Re-run: CORE: "AS-TC-121": keys of ok entry = id,status,title; error only on failed | evidence/run3/part2-core-index.log |  |
| AS-TC-122 | PASS | PASS -> FAIL? -> PASS (final; run 2: PASS, so no change vs run 2) | Fresh copy, unlocked via `core:auth:setup`; captured ToolContext `session.hold("renew")` returns a function, calling it does not throw and returns undefined. Scaffold default objects (`createContextBridge()`) give the same. Control: a hold implementation that throws is detected by the same assertion form (`toThrow`) | evidence/run3/final-unlocked.log, evidence/run3/part2-bridge-defaults.log | Unlock is the only change to the original test |
| AS-TC-123 | PASS | PASS -> FAIL? -> PASS (final; run 2: PASS, so no change vs run 2) | Fresh copy, unlocked: hold twice, release in reverse order and twice each: no throw. Scaffold default objects: same. Control as AS-TC-122 | evidence/run3/final-unlocked.log, evidence/run3/part2-bridge-defaults.log |  |
| AS-TC-124 | PASS | PASS -> FAIL? -> PASS (final; run 2: PASS, so no change vs run 2) | Asserted against the scaffold default `ToolContext.cipher` (`createContextBridge()` before a plug-in): encrypt output byte-equals input, decrypt returns input. Control: after `setCipher` with a non-identity cipher the same assertion fails (output differs) | evidence/run3/final-unlocked.log, evidence/run3/part2-bridge-defaults.log | Product ruling: AS-TC-124 is asserted at the unit-level scaffold default; app-level real DEK encryption belongs to password-protection cases and is not a conflict. The app-level cipher (unlocked) is not pass-through (`expected 1 to be +0`), recorded as information only |
| AS-TC-125 | PASS | none | Re-run: CORE: "AS-TC-125": registered secret in load error text replaced by [REDACTED] | evidence/run3/part2-core-index.log |  |
| AS-TC-126 | PASS | none | Re-run: CORE: "AS-TC-126": remove rejects with HostRemovalError 'in active run'; host still listed | evidence/run3/part2-core-index.log |  |
| AS-TC-127 | PASS | none | Re-run: CORE: "AS-TC-127" | evidence/run3/part2-core-index.log |  |
| AS-TC-128 | PASS | none | Re-run: CORE: "AS-TC-128" | evidence/run3/part2-core-index.log |  |
| AS-TC-129 | PASS | none | Re-run: CORE: "AS-TC-129" | evidence/run3/part2-core-index.log |  |
| AS-TC-130 | PASS | none | Re-run: CORE: "AS-TC-130" | evidence/run3/part2-core-index.log |  |
| AS-TC-131 | PASS | none | Re-run: CORE: "AS-TC-131": import specifiers of src/main/core/hosts.ts (non-empty list) contain nothing matching 'tools' | evidence/run3/part2-core-index.log |  |
| AS-TC-132 | PASS | PASS -> FAIL? -> PASS (final; run 2: PASS, so no change vs run 2) | Fresh copy, unlocked via `core:auth:setup`; secret stored through the shared secrets service (control: `get` returns it); every dispatcher channel x 9 payload shapes through the real `hangar:invoke`, plus events: none contains `Zq9-secret-VALUE-77`. Control: a test channel that echoes the secret is detected by the same scan form | evidence/run3/final-unlocked.log, evidence/run3/part2-bridge-defaults.log | Channel set is larger than in run 2 (core hosts/secrets/logs/auth channels exist) |
| AS-TC-133 | PASS | none | Re-run: SSH: "AS-TC-133": exec against server printing a held secret; returned stdout has [REDACTED] and not the value; log file written through LogsService also has no raw value. Control test shows output is raw when the secret is not registered | evidence/run3/part2-ssh.log | SshService itself does not write logs; the log-file part is checked by logging the result through the real LogsService. |
| AS-TC-134 | PASS | none | Re-run: CORE: "AS-TC-134" | evidence/run3/part2-core-index.log |  |
| AS-TC-135 | PASS | none | Re-run: CORE: "AS-TC-135": new service + new redactor on same dir; control shows value NOT redacted before get(); redacted after get() | evidence/run3/part2-core-index.log |  |
| AS-TC-136 | PASS | none | Re-run: CORE: "AS-TC-098/136" and "AS-TC-136 can a tool channel ever resolve to core:*" | evidence/run3/part2-core-index.log | Same method and caveat as AS-TC-098. Additionally tool id 'core' with action 'hosts:list' does not create core:hosts:list. |
| AS-TC-137 | PASS | none | Re-run: CORE: "AS-TC-137": {isSet:false}, no last4 key | evidence/run3/part2-core-index.log |  |
| AS-TC-138 | PASS | none | Re-run: SSH: "AS-TC-138": stored fingerprint with one letter's case flipped (equal ignoring case, not equal exactly) -> refused, no auth/exec | evidence/run3/part2-ssh.log |  |
| AS-TC-139 | PASS | none | Re-run: SSH: "AS-TC-139": hex digest, base64 without SHA256: prefix, and padded (trailing '=') variants -> each refused with 0 auth/exec | evidence/run3/part2-ssh.log | The padded variant is an extra of mine. |
| AS-TC-140 | PASS | none | Re-run: CORE: "AS-TC-140" | evidence/run3/part2-core-index.log |  |
| AS-TC-141 | PASS | none | Re-run: CORE: "AS-TC-141": output toBe 'Authorization: [REDACTED]' | evidence/run3/part2-core-index.log |  |
| AS-TC-142 | PASS | none | Re-run: CORE: "AS-TC-142": same module twice -> registerAll throws | evidence/run3/part2-core-index.log | Message naming the id is TBD (NOT ASSERTED). Observed message: "IPC channel registered twice: tool:cert:*" (names the id inside a channel wildcard). |
| AS-TC-143 | PASS | none | Re-run: CORE: "AS-TC-143": two modules id cert with actions a and b -> registerAll throws | evidence/run3/part2-core-index.log |  |
| AS-TC-144 | PASS | none | Re-run: CORE: "AS-TC-144": four case variants; no h1h1h1..h4h4h4 and no Bearer; 4 x [REDACTED] | evidence/run3/part2-core-index.log |  |
| AS-TC-145 | PASS | none | Re-run: CORE: "AS-TC-145" | evidence/run3/part2-core-index.log |  |
| AS-TC-146 | PASS | none | Re-run: CORE: "AS-TC-146" | evidence/run3/part2-core-index.log |  |
| AS-TC-147 | PASS | none | Re-run: CORE: "AS-TC-147": action a:b -> dispatcher has no channel at all, dispatch('tool:cert:a:b') = UNKNOWN_CHANNEL | evidence/run3/part2-core-index.log | How rejection surfaces is TBD (NOT ASSERTED). Observed: registerAll does not throw; tool cert is listed as failed with error "invalid action name: a:b". |
| AS-TC-148 | PASS | none | Re-run: CORE: "AS-TC-148": ':a', 'a:', ':' each through a fresh registry -> no channel; also scoped().handle() throws for each (and a:b) | evidence/run3/part2-core-index.log |  |
| AS-TC-149 | PASS | FAIL -> PASS | `part2-core.test.ts` "AS-TC-149": 3 operations started with times 12-10, 12-12, 12-11 created in that order; `listOperations({month:"2026-12",limit:3})` returns 12-12, 12-11, 12-10. Control: in a copy with `listOperations` reverted to `[...byId.values()].reverse()` the same test fails with `expected [ '2026-12-11', '2026-12-12', …(1) ] to deeply equal [ '2026-12-12', '2026-12-11', …(1) ]` | evidence/run3/part2-core-index.log, evidence/run3/part2-149-real.log, evidence/run3/part2-149-control-mutated.log | See D-AS-3 table |
| AS-TC-150 | PASS | none | Re-run: CORE: "AS-TC-150": cursor (next=4) from a 5-op service passed to a 1-op service -> items [] and no error | evidence/run3/part2-core-index.log |  |
| AS-TC-151 | PASS | none | Re-run: CORE: "AS-TC-151": zero-op service + foreign cursor -> empty page, no error | evidence/run3/part2-core-index.log | Malformed cursor is TBD, NOT ASSERTED. Observed: 'garbage' and NaN -> empty page; -5 -> all 5 items; 1.5 -> items from index 1 (fractional start accepted). Raw output in the log. |
| AS-TC-152 | PASS | none | Re-run: CORE: "AS-TC-152": error has no tk55tk55, has [REDACTED], keeps 'load failed for' and 'at stage 2' | evidence/run3/part2-core-index.log |  |
| AS-TC-153 | PASS | none | Re-run: CORE: "AS-TC-153": dispatch tool:bad:a = UNKNOWN_CHANNEL, handler spy not called | evidence/run3/part2-core-index.log |  |
| AS-TC-154 | PASS | none | Re-run: CORE: "AS-TC-154": no tool:bad:* channels; channel list is exactly the two good tools; both callable | evidence/run3/part2-core-index.log |  |
| AS-TC-155 | PASS | none | Re-run: HYG: "AS-TC-155": host.example.com and a.b.example.com -> both mechanisms exit 0 | evidence/run3/part2-hygiene.log |  |
| AS-TC-156 | PASS | none | Re-run: HYG: "AS-TC-156": notexample.com, example.com.evil.org, example.org -> check fails each | evidence/run3/part2-hygiene.log | Caught by the tracked-file test only; gitleaks has no domain rule. |
| AS-TC-157 | PASS | FAIL -> PASS | `part2-hygiene.test.ts` "AS-TC-157": fixture A `{"version": "10.20.30.40"}` -> gitleaks exit 0 and tracked-file test exit 0 (check passes); fixture B `host=10.20.30.40` -> gitleaks exit 2, tracked-file test exit 1 (check fails). Control: in a copy with the version exemption removed from `.gitleaks.toml` and `test/repo-hygiene.test.ts` fixture A fails (`A (version string) must pass: expected true to be false`) | evidence/run3/part2-hygiene.log, evidence/run3/part2-157-boundary.log, evidence/run3/part2-157-control-mutated.log | See D-AS-4 table for the observed exemption boundary (not asserted beyond A and B) |
| AS-TC-158 | PASS | none | Re-run: HYG: "AS-TC-158": three 2001:db8::/32 addresses -> both exit 0 | evidence/run3/part2-hygiene.log | Neither mechanism looks at IPv6 at all (see 159), so this passes trivially; it cannot fail for the right reason. |
| AS-TC-159 | NOT ASSERTED (TBD) | none | HYG: "AS-TC-159" (records only) | evidence/run3/part2-hygiene.log | Observed: 2001:db9::1, 2001:db7:ffff::1, 2001:4860:4860::8888 all PASS (gitleaks 0, tracked-file test 0): IPv6 outside 2001:db8::/32 is not checked. |
| AS-TC-160 | PASS | none | Re-run: HYG: "AS-TC-160": 198.51.100.7 in src/main/x.ts, src/tools/cert/y.test.ts, docs/z.md -> check fails for each | evidence/run3/part2-hygiene.log | docs/z.md is caught by gitleaks only (tracked-file test exit 0; it only reads src, test, scripts, .githooks, hosts.example.json). docs/qa, openspec, architecture.md, README.md are exempt from the IP rule in .gitleaks.toml (declared deviation). |
