# Results part 1: AS-TC-001 to AS-TC-080 (change `architecture-scaffold`)

Run date: 2026-12-18. Scratch workspace: `/tmp/qa-hangar-uOxQGC` (Node 22.23.2, vitest 5.1.2). All QA tests are my own (`tests/part1-*.test.ts`); no developer test was used as the basis for a PASS. Raw output is under `evidence/part1-*.log`.

Main run: `npx vitest run test/qa/part1-index-wiring.test.ts test/qa/part1-dispatcher-registry.test.ts test/qa/part1-redactor-secrets.test.ts test/qa/part1-no-electron.test.ts test/qa/part1-core.test.ts --reporter=verbose` -> 71 passed, log `evidence/part1-vitest-main.log` (abbreviated below as MAIN).
Mutation sanity (does the test fail when the behavior is broken): `evidence/part1-mutation-sanity.log` (5 of 6 mutations applied and detected; mutation M5 (redactor keeps the auth scheme) did NOT apply because my sed expression errored, so AS-TC-030/078/080 were not mutation-checked).

Counts: PASS 72, FAIL 2, SKIPPED (manual) 5, NOT ASSERTED (TBD) 1 (80 cases).

| ID | Result | How verified | Evidence | Notes |
|---|---|---|---|---|
| AS-TC-001 | PASS | `part1-index-wiring.test.ts` "AS-TC-001": runs the real `src/main/index.ts` against a fake `electron` whose `BrowserWindow` constructor records options; asserts `contextIsolation` true, `nodeIntegration` false. Mutation M6 (nodeIntegration true) makes it fail | part1-vitest-main.log, part1-mutation-sanity.log | Window code is not an injectable factory; I drove the whole main entry instead |
| AS-TC-002 | PASS | `part1-dispatcher-registry.test.ts` "AS-TC-002"; mutation M3 makes it fail | MAIN, mutation log | |
| AS-TC-003 | PASS | `part1-index-wiring.test.ts` "AS-TC-003" (real `src/preload/index.ts`, fake `ipcRenderer`; plus control showing a valid channel does reach `ipcRenderer.invoke`) | MAIN | Rejection is a resolved `{ok:false}` result, not a thrown error |
| AS-TC-004 | PASS | `part1-dispatcher-registry.test.ts` "AS-TC-004" (with control that the exact name works); mutation M3 | MAIN | |
| AS-TC-005 | PASS | Temp copy `/tmp/qa-p1-065`: fixture `src/renderer/QaBad.ts` importing each of fs, electron, net, child_process, ssh2 and `src/tools/cert/ui/Bad.tsx` importing fs; ran `npx vitest run test/import-boundary.test.ts` (fails with fixture, passes after removal) | part1-005-boundary-fixture.log | Case row uses the developer's existing boundary test run against my fixtures (the fixtures are mine); ESLint also flags the renderer fixtures |
| AS-TC-006 | SKIPPED (manual) | Needs a renderer dev console. Partial: `npm run smoke` printed `SMOKE {"bridge":"object","tools":[],"node":"undefined","process":"undefined",...}` | part1-smoke.log | `typeof require` and `typeof process` are undefined; `typeof window.fs` was not evaluated by the smoke script, so I do not claim PASS |
| AS-TC-007 | PASS | `part1-dispatcher-registry.test.ts` "AS-TC-007" | MAIN | |
| AS-TC-008 | PASS | same file "AS-TC-008" | MAIN | |
| AS-TC-009 | PASS | Temp copy with `src/tools/unlisted/` on disk and only `listed` in `tool-list.ts`; `part1-009-unlisted.test.ts` (real index.ts, fake electron): `tool:unlisted:ping` rejected, `core:tools:list` returns only `listed`, control `tool:listed:ping` works. Also `grep readdir\|glob src` finds nothing | part1-009-unlisted.log | |
| AS-TC-010 | PASS | `part1-redactor-secrets.test.ts` "AS-TC-010" | MAIN | `describe` takes a `kind` argument (declared deviation) |
| AS-TC-011 | PASS | "AS-TC-011" (`'last4' in s` is false); mutation M2 (threshold 11) fails it | MAIN, mutation log | |
| AS-TC-012 | PASS | "AS-TC-012" | MAIN | |
| AS-TC-013 | PASS | "AS-TC-013" | MAIN | |
| AS-TC-014 | PASS | "AS-TC-014" | MAIN | |
| AS-TC-015 | PASS | "AS-TC-015" (dir listing empty before and after); mutation M1 fails it | MAIN, mutation log | |
| AS-TC-016 | PASS | "AS-TC-016" (bytes equal, dir listing equal, no plaintext in any file); mutation M1 fails it | MAIN, mutation log | |
| AS-TC-017 | PASS | "AS-TC-017" (raw file lacks plain value and its base64) | MAIN | |
| AS-TC-018 | PASS | "AS-TC-018" (dispatcher with a channel wrapping `describe`, `d.list()`, registry list serialised; no secret value, no get/value/read/reveal channel) | MAIN | |
| AS-TC-019 | PASS | "AS-TC-019" (keys exactly `isSet`, `last4`) | MAIN | |
| AS-TC-020 | SKIPPED (manual) | Needs real Electron `safeStorage` and the macOS keychain; not run | - | |
| AS-TC-021 | SKIPPED (manual) | Needs an OS where `isEncryptionAvailable()` is false; not reproducible here | - | |
| AS-TC-022 | PASS | `part1-redactor-secrets.test.ts` "AS-TC-022" | MAIN | |
| AS-TC-023 | PASS | "AS-TC-023" (no body line, no BEGIN/END text left) | MAIN | |
| AS-TC-024 | PASS | "AS-TC-024" | MAIN | |
| AS-TC-025 | PASS | "AS-TC-025" (exactly two markers, `between` kept) | MAIN | |
| AS-TC-026 | PASS | "AS-TC-026" (secret stored via `SecretsService.set`; output equals `deploy used [REDACTED] ok`) | MAIN | |
| AS-TC-027 | PASS | "AS-TC-027" | MAIN | |
| AS-TC-028 | PASS | "AS-TC-028" | MAIN | |
| AS-TC-029 | PASS | "AS-TC-029" | MAIN | |
| AS-TC-030 | PASS | "AS-TC-030" (`Bearer` also gone) | MAIN | Not mutation-checked (M5 did not apply) |
| AS-TC-031 | PASS | "AS-TC-031" | MAIN | |
| AS-TC-032 | PASS | "AS-TC-032" (<= 3 markers) | MAIN | |
| AS-TC-033 | PASS | "AS-TC-033" (real `LogsService` writing to a temp dir; every file under it read) | MAIN | |
| AS-TC-034 | PASS | "AS-TC-034" plus a control showing an unaware redactor leaves the value | MAIN | |
| AS-TC-035 | PASS | "AS-TC-035" (7 rule inputs; each contains exactly `[REDACTED]`, no `***`, `[redacted]`, `<redacted>`, no other bracket tag) | MAIN | |
| AS-TC-036 | PASS | `npm run scan` (gitleaks detect, config `.gitleaks.toml`) in scratch: "no leaks found", exit=0 | part1-gitleaks-clean.log | |
| AS-TC-037 | PASS | Temp copy `/tmp/qa-p1-gl` (outside the repo) with a fabricated AWS-style key and a fabricated PEM block added; gitleaks reported "leaks found: 2" | part1-gitleaks-negative.log | Exit code of this run was not captured (my shell expression printed it blank); the finding count is in the log |
| AS-TC-038 | PASS | Same temp copy: clean baseline before the fixture, "no leaks found" again after removing it | part1-gitleaks-negative.log | Same exit-code note |
| AS-TC-039 | PASS | `git check-ignore -v` for all 9 paths in the scratch repo copy: all ignored, matching rules `*.pem`, `*.key`, `*.csr`, `*.p12`, `.env*`, `userData/`, `certs/`, `logs/` | part1-gitignore.log | |
| AS-TC-040 | PASS | `git check-ignore -v`: `sub/dir/a.pem`, `sub/.env.local`, `sub/certs/x`, `src/main/userData/y` all ignored | part1-gitignore.log | Case asks to record actual outcome: all four nested paths are ignored |
| AS-TC-041 | PASS | `git check-ignore -v`: `a.pem.txt`, `pem`, `env`, `a.keys` not ignored | part1-gitignore.log | |
| AS-TC-042 | PASS | `part1-core.test.ts` "AS-TC-042" (new `HostsService` instance on same path; `toEqual` the saved record; file exists at injected path) | MAIN | |
| AS-TC-043 | PASS | "AS-TC-043" | MAIN | |
| AS-TC-044 | PASS | `part1-index-wiring.test.ts` "AS-TC-044" (real wiring: test tool calls `ctx.notify.notify('Renewed','cert ok')`; fake `Notification` constructor received `{title:'Renewed', body:'cert ok'}`) and unit test in `part1-core.test.ts` | MAIN | |
| AS-TC-045 | PASS | "AS-TC-045" (in-process ssh2 server, fingerprint computed independently with `SHA256:` + base64, `=` stripped; result `{code:3, stdout:'hi\n', stderr:'warn'}`) | MAIN | Fingerprint format is the declared deviation (trailing `=` stripped) |
| AS-TC-046 | PASS | "AS-TC-046" (bytes equal, mode 0600) | MAIN | |
| AS-TC-047 | PASS | `tsc --noEmit` with a sample tool: good version exit 0; bad version (number passed to `exec` command and `notify` title) gives two TS2345 errors, exit 2 | part1-047-typecheck.log | |
| AS-TC-048 | SKIPPED (manual) | Needs a real OS notification center; not run | - | AS-TC-044 covers only the constructor call |
| AS-TC-049 | FAIL | Register-time throw passes (`part1-dispatcher-registry.test.ts` "AS-TC-049 (register-time variant)"). Import-time throw: temp copy where `tool-list.ts` imports a tool module that throws at top level plus a good tool; `part1-049-import-throw.test.ts` | part1-049-import-throw.log | See defect D1. The case text says "throws when loaded" (distinguished from AS-TC-050 "inside its register step instead of at import") |
| AS-TC-050 | PASS | "AS-TC-050"; mutation M4 fails it | MAIN, mutation log | |
| AS-TC-051 | PASS | "AS-TC-051" (`tool:bad:a` absent from list and rejected on dispatch; good tool callable); M3 and M4 fail it | MAIN, mutation log | |
| AS-TC-052 | PASS | "AS-TC-052" | MAIN | |
| AS-TC-053 | PASS | "AS-TC-053" | MAIN | |
| AS-TC-054 | PASS | "AS-TC-054" | MAIN | |
| AS-TC-055 | PASS | "AS-TC-055"; M3 fails it | MAIN, mutation log | |
| AS-TC-056 | PASS | "AS-TC-056": `engines.node` is `>=22 <23`, electron `45.8.2` exact | MAIN | |
| AS-TC-057 | PASS | "AS-TC-057" (range evaluator: 22.x true; 18, 20, 21, 23, 24, 25 false) | MAIN | Evaluator is my own, limited to `>=A <B` ranges |
| AS-TC-058 | SKIPPED (manual) | Needs a clean checkout, network and `npm install`; not run. Partial: `electron-vite build` ran successfully inside `npm run smoke` in scratch | part1-smoke.log | Not a pass for the case |
| AS-TC-059 | PASS | "AS-TC-059" | MAIN | |
| AS-TC-060 | PASS | "AS-TC-060" | MAIN | |
| AS-TC-061 | PASS | "AS-TC-061" | MAIN | |
| AS-TC-062 | PASS | "AS-TC-062" (error code surfaced) | MAIN | |
| AS-TC-063 | PASS | "AS-TC-063" | MAIN | |
| AS-TC-064 | PASS | "AS-TC-064" | MAIN | |
| AS-TC-065 | FAIL | Temp copy: fixture `src/tools/rogue/index.ts` doing `import { ipcMain } from 'electron'` + `ipcMain.handle(...)`; ran `npx eslint .`, `npx vitest run`, `npx tsc --noEmit` | part1-065-ipcmain-fixture.log | See defect D2 |
| AS-TC-066 | PASS | `part1-no-electron.test.ts` (`vi.mock('electron')` throws; control proves import throws; dispatcher whitelist, guard and registry run) | MAIN | |
| AS-TC-067 | PASS | "AS-TC-067": `handle('core:hosts:list')` throws, no channel exists; via registry the tool is listed failed with error `invalid action name: core:hosts:list` | MAIN | Only the asserted part: how the rejection surfaces is TBD (observed: tool marked failed) |
| AS-TC-068 | PASS | "AS-TC-068" | MAIN | |
| AS-TC-069 | PASS | "AS-TC-069" (functions exist on the three services) | MAIN | Weak case by nature: checks construction and presence of methods only |
| AS-TC-070 | PASS | "AS-TC-070" (5 operations, pages 2/2/1, newest first, cursor passed back untouched) | MAIN | |
| AS-TC-071 | PASS | "AS-TC-071" | MAIN | |
| AS-TC-072 | PASS | "AS-TC-072": `read` with offset 500 returns empty items, no `next`, no error. Empty month returns `{"items":[]}` without error | MAIN | Empty-month form and offset-vs-cursor addressing are TBD; only "no error" and the out-of-range read were asserted |
| AS-TC-073 | NOT ASSERTED (TBD) | Observation run with limit 1000000 on 3 operations returned all 3; `logs.ts` has `MAX_PAGE_SIZE = 200` (read from source, not exercised above 200 items) | MAIN (stdout) | Maximum not in spec |
| AS-TC-074 | PASS | "AS-TC-074": through the real `hangar:invoke` handler, 60 probe names `core:{hosts,secrets,logs,auth}:*` all return UNKNOWN_CHANNEL; control `core:tools:list` succeeds | MAIN | Probe-based (dispatcher is not exposed), not a full enumeration; `core:tools:list` is the declared extra channel |
| AS-TC-075 | PASS | `part1-no-electron.test.ts` (secrets with fake backend while `electron` import throws) and a source check that `secrets.ts` does not import electron | MAIN | |
| AS-TC-076 | PASS | "AS-TC-076" (stub `isAvailable`, `encrypt`, `decrypt` all called) | MAIN | |
| AS-TC-077 | PASS | "AS-TC-077" (015 and 010 behaviors under available false/true, toggled at run time); M1 fails it | MAIN, mutation log | |
| AS-TC-078 | PASS | "AS-TC-078" | MAIN | |
| AS-TC-079 | PASS | "AS-TC-079" | MAIN | |
| AS-TC-080 | PASS | "AS-TC-080" (Basic and Digest, header names `Authorization`, `authorization`, `AUTHORIZATION`) | MAIN | |

## Defects

### D1 (AS-TC-049): a tool module that throws when imported takes down the whole app instead of being skipped
- Severity: S2 (wrong behavior; workaround is removing the tool from `tool-list.ts`)
- Repro (temp copy of the repo, node_modules linked):
  1. Add `src/tools/bad/index.ts` whose top level is `throw new Error('bad tool failed at import')` and `src/tools/good/index.ts` registering `ping`.
  2. Set `src/main/tool-list.ts` to `import { bad } from '../tools/bad'; import { good } from '../tools/good'; export const tools = [bad, good]`.
  3. `npx vitest run test/qa/part1-049-import-throw.test.ts` (fake electron, imports `src/main/index.ts`).
- Expected (case AS-TC-049, spec "Registry failure handling / Tool load throws"): "The error is logged, that tool is skipped, other tools still register"; `bad` skipped, `good` callable, startup does not abort.
- Actual: importing the main entry rejects with `Error: bad tool failed at import`; no window is created and `hangar:invoke` is never registered (`importError= Error: bad tool failed at import exitCode= undefined windowCreated= false`). Control run with only `good` in the list passes.
- Cause (read from source): `Registry` accepts already-imported `ToolModule[]`; `tool-list.ts` uses static imports, so an import-time throw happens before the registry exists. A throw inside `register()` is handled correctly (AS-TC-049 register-time variant, AS-TC-050, AS-TC-051 pass).
- Caveat: if the spec's "load" is meant to mean only the `register` call, this is not a defect; the case text separates "at import" (049) from "inside register" (050).
- Evidence: `evidence/part1-049-import-throw.log`

### D2 (AS-TC-065): nothing prevents a tool from calling `ipcMain` directly
- Severity: S2 (the single-dispatcher / whitelist guarantee can be bypassed by one tool file with no lint or test failure)
- Repro (temp copy): add `src/tools/rogue/index.ts` containing `import { ipcMain } from 'electron'` and `ipcMain.handle('rogue:direct', () => 'bypass')` inside `register()`; run `npx eslint .`, `npx vitest run`, `npx tsc --noEmit`.
- Expected (case AS-TC-065): "Only the dispatcher references `ipcMain`; the fixture causes the scan or lint to fail". Spec: "tools cannot call `ipcMain` directly".
- Actual: `eslint exit=0`, vitest 96 passed (same as control without fixture), `tsc exit=0`. The ESLint `no-restricted-imports` rules restrict `electron` only for renderer/tool-ui paths, not for `src/tools/**` main-side code, and no test scans for `ipcMain`.
- Also observed: the only current reference to `ipcMain` is in `src/main/index.ts` (the single raw `hangar:invoke` handler), not in `dispatcher.ts`. That is consistent with the design (the dispatcher is Electron-free), but the case wording "only the dispatcher" is not literally true.
- Evidence: `evidence/part1-065-ipcmain-fixture.log`

## Summary counts
PASS 72, FAIL 2 (AS-TC-049, AS-TC-065), SKIPPED (manual) 5 (AS-TC-006, 020, 021, 048, 058), NOT ASSERTED (TBD) 1 (AS-TC-073).
