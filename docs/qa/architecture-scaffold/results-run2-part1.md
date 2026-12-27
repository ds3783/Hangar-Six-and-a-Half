# Results run 2, part 1: AS-TC-001 to AS-TC-080 (change `architecture-scaffold`)

Run date: 2026-12-18. Scratch workspace `/tmp/qa-hangar-uOxQGC` (Node 22.23.2) plus temp copies (with `.git`, `node_modules`) for cases needing another repo state. QA tests are `tests/part1-*` copied unchanged into `test/qa/` (no test was edited; no expectation changed). Expected results come only from `test-cases.md`. Evidence: `evidence/run2/part1-*.log`.

Main run: `npx vitest run test/qa/part1-index-wiring.test.ts test/qa/part1-dispatcher-registry.test.ts test/qa/part1-redactor-secrets.test.ts test/qa/part1-no-electron.test.ts test/qa/part1-core.test.ts --reporter=verbose` -> 70 passed, 1 failed (AS-TC-074); log `evidence/run2/part1-vitest-main.log` (cited as MAIN-run log in rows). Mutation sanity was not re-run this time; the "mutation" remarks in run 1 are not re-verified.

Counts: PASS 73, FAIL 3 (AS-TC-049, AS-TC-065, AS-TC-074), SKIPPED (manual) 3 (AS-TC-020, 021, 048), NOT ASSERTED (TBD) 1 (AS-TC-073). Total 80.

| ID | Result | Change vs run 1 | How verified | Evidence | Notes |
|---|---|---|---|---|---|
|AS-TC-001| PASS |none| `part1-index-wiring.test.ts` "AS-TC-001": runs the real `src/main/index.ts` against a fake `electron` whose `BrowserWindow` constructor records options; asserts `contextIsolation` true, `nodeIntegration` false. Mutation M6 (nodeIntegration true) makes it fail |evidence/run2/part1-vitest-main.log| Window code is not an injectable factory; I drove the whole main entry instead |
|AS-TC-002| PASS |none| `part1-dispatcher-registry.test.ts` "AS-TC-002"; mutation M3 makes it fail |evidence/run2/part1-vitest-main.log| |
|AS-TC-003| PASS |none| `part1-index-wiring.test.ts` "AS-TC-003" (real `src/preload/index.ts`, fake `ipcRenderer`; plus control showing a valid channel does reach `ipcRenderer.invoke`) |evidence/run2/part1-vitest-main.log| Rejection is a resolved `{ok:false}` result, not a thrown error |
|AS-TC-004| PASS |none| `part1-dispatcher-registry.test.ts` "AS-TC-004" (with control that the exact name works); mutation M3 |evidence/run2/part1-vitest-main.log| |
|AS-TC-005| PASS |none| Temp copy (include .git): fixture `src/renderer/QaBad.ts` importing each of fs, electron, net, child_process, ssh2, and `src/tools/cert/ui/Bad.tsx` importing fs, electron, ssh2; `npx vitest run test/import-boundary.test.ts` fails with the fixture and passes after removal; `npx eslint` also flags the renderer fixture |evidence/run2/part1-005-boundary-fixture.log| Uses the developer's boundary test against my fixtures |
|AS-TC-006| PASS |SKIPPED (manual) -> PASS| Temp copy where the smoke script's `executeJavaScript` was extended (in the copy only) to also report `typeof window.fs` and any of fs/require/module/Buffer/electron/ipcRenderer present on `window`; `npm run smoke` in real Electron printed `"node":"undefined","fsType":"undefined","fsKeys":[]` plus `"process":"undefined"` and `"bridge":"object"` |evidence/run2/part1-006-window-fs.log, evidence/run2/part1-smoke.log| Real Electron renderer, scripted, not the interactive dev console. Unmodified repo smoke still does not print window.fs |
|AS-TC-007| PASS |none| `part1-dispatcher-registry.test.ts` "AS-TC-007" |evidence/run2/part1-vitest-main.log| |
|AS-TC-008| PASS |none| same file "AS-TC-008" |evidence/run2/part1-vitest-main.log| |
|AS-TC-009| PASS |none| Temp copy with `src/tools/unlisted/` on disk and only `listed` in `tool-list.ts`; `npx vitest run test/qa/part1-009-unlisted.test.ts`; also `grep -rnE "readdir\|glob" src` shows only the logs service reading its own log dir |evidence/run2/part1-009-unlisted.log| |
|AS-TC-010| PASS |none| `part1-redactor-secrets.test.ts` "AS-TC-010" |evidence/run2/part1-vitest-main.log| `describe` takes a `kind` argument (declared deviation) |
|AS-TC-011| PASS |none| "AS-TC-011" (`'last4' in s` is false); mutation M2 (threshold 11) fails it |evidence/run2/part1-vitest-main.log| |
|AS-TC-012| PASS |none| "AS-TC-012" |evidence/run2/part1-vitest-main.log| |
|AS-TC-013| PASS |none| "AS-TC-013" |evidence/run2/part1-vitest-main.log| |
|AS-TC-014| PASS |none| "AS-TC-014" |evidence/run2/part1-vitest-main.log| |
|AS-TC-015| PASS |none| "AS-TC-015" (dir listing empty before and after); mutation M1 fails it |evidence/run2/part1-vitest-main.log| |
|AS-TC-016| PASS |none| "AS-TC-016" (bytes equal, dir listing equal, no plaintext in any file); mutation M1 fails it |evidence/run2/part1-vitest-main.log| |
|AS-TC-017| PASS |none| "AS-TC-017" (raw file lacks plain value and its base64) |evidence/run2/part1-vitest-main.log| |
|AS-TC-018| PASS |none| "AS-TC-018" (dispatcher with a channel wrapping `describe`, `d.list()`, registry list serialised; no secret value, no get/value/read/reveal channel) |evidence/run2/part1-vitest-main.log| |
|AS-TC-019| PASS |none| "AS-TC-019" (keys exactly `isSet`, `last4`) |evidence/run2/part1-vitest-main.log| |
|AS-TC-020| SKIPPED (manual) |none| Needs real Electron `safeStorage` and the macOS keychain; not run | -| |
|AS-TC-021| SKIPPED (manual) |none| Needs an OS where `isEncryptionAvailable()` is false; not reproducible here | -| |
|AS-TC-022| PASS |none| `part1-redactor-secrets.test.ts` "AS-TC-022" |evidence/run2/part1-vitest-main.log| |
|AS-TC-023| PASS |none| "AS-TC-023" (no body line, no BEGIN/END text left) |evidence/run2/part1-vitest-main.log| |
|AS-TC-024| PASS |none| "AS-TC-024" |evidence/run2/part1-vitest-main.log| |
|AS-TC-025| PASS |none| "AS-TC-025" (exactly two markers, `between` kept) |evidence/run2/part1-vitest-main.log| |
|AS-TC-026| PASS |none| "AS-TC-026" (secret stored via `SecretsService.set`; output equals `deploy used [REDACTED] ok`) |evidence/run2/part1-vitest-main.log| |
|AS-TC-027| PASS |none| "AS-TC-027" |evidence/run2/part1-vitest-main.log| |
|AS-TC-028| PASS |none| "AS-TC-028" |evidence/run2/part1-vitest-main.log| |
|AS-TC-029| PASS |none| "AS-TC-029" |evidence/run2/part1-vitest-main.log| |
|AS-TC-030| PASS |none| "AS-TC-030" (`Bearer` also gone) |evidence/run2/part1-vitest-main.log| Not mutation-checked (M5 did not apply) |
|AS-TC-031| PASS |none| "AS-TC-031" |evidence/run2/part1-vitest-main.log| |
|AS-TC-032| PASS |none| "AS-TC-032" (<= 3 markers) |evidence/run2/part1-vitest-main.log| |
|AS-TC-033| PASS |none| "AS-TC-033" (real `LogsService` writing to a temp dir; every file under it read) |evidence/run2/part1-vitest-main.log| |
|AS-TC-034| PASS |none| "AS-TC-034" plus a control showing an unaware redactor leaves the value |evidence/run2/part1-vitest-main.log| |
|AS-TC-035| PASS |none| "AS-TC-035" (7 rule inputs; each contains exactly `[REDACTED]`, no `***`, `[redacted]`, `<redacted>`, no other bracket tag) |evidence/run2/part1-vitest-main.log| |
|AS-TC-036| PASS |none| `npm run scan` in a clean copy without `test/qa` and `docs/qa` (exit 0, "no leaks found"); also `gitleaks detect --source docs/qa --no-git --redact` clean |evidence/run2/part1-gitleaks.log| |
|AS-TC-037| PASS |none| Clean copy plus fixture built at runtime by `tests/part1-gitleaks-fixture.mjs` (key-shaped string and a private-key block): `npm run scan` printed "leaks found: 1" rule `private-key`, exit 1 |evidence/run2/part1-gitleaks.log| Only the key block was detected this run; the AWS-shaped string was not (run 1 reported 2) |
|AS-TC-038| PASS |none| Same copy after removing the fixture: "no leaks found", exit 0 |evidence/run2/part1-gitleaks.log| |
|AS-TC-039| PASS |none| `git check-ignore -v` for all 9 paths in the scratch repo: all ignored |evidence/run2/part1-gitignore.log| |
|AS-TC-040| PASS |none| `git check-ignore -v`: `sub/dir/a.pem`, `sub/.env.local`, `sub/certs/x`, `src/main/userData/y` all ignored |evidence/run2/part1-gitignore.log| Actual outcome recorded: all four ignored |
|AS-TC-041| PASS |none| `git check-ignore -v`: `a.pem.txt`, `pem`, `env`, `a.keys` not ignored |evidence/run2/part1-gitignore.log| |
|AS-TC-042| PASS |none| `part1-core.test.ts` "AS-TC-042" (new `HostsService` instance on same path; `toEqual` the saved record; file exists at injected path) |evidence/run2/part1-vitest-main.log| |
|AS-TC-043| PASS |none| "AS-TC-043" |evidence/run2/part1-vitest-main.log| |
|AS-TC-044| PASS |none| `part1-index-wiring.test.ts` "AS-TC-044" (real wiring: test tool calls `ctx.notify.notify('Renewed','cert ok')`; fake `Notification` constructor received `{title:'Renewed', body:'cert ok'}`) and unit test in `part1-core.test.ts` |evidence/run2/part1-vitest-main.log| |
|AS-TC-045| PASS |none| "AS-TC-045" (in-process ssh2 server, fingerprint computed independently with `SHA256:` + base64, `=` stripped; result `{code:3, stdout:'hi\n', stderr:'warn'}`) |evidence/run2/part1-vitest-main.log| Fingerprint format is the declared deviation (trailing `=` stripped) |
|AS-TC-046| PASS |none| "AS-TC-046" (bytes equal, mode 0600) |evidence/run2/part1-vitest-main.log| |
|AS-TC-047| PASS |none| `npx tsc --noEmit -p tsconfig.json` with only the good sample tool: exit 0; adding the bad sample (numbers where strings are required) gives two TS2345 errors, exit 2 |evidence/run2/part1-047-typecheck.log| |
|AS-TC-048| SKIPPED (manual) |none| Needs a real OS notification center; not run | -| AS-TC-044 covers only the constructor call |
|AS-TC-049| FAIL |none (still FAIL)| Register-time throw passes (`part1-dispatcher-registry.test.ts` "AS-TC-049 (register-time variant)"). Import-time throw: temp copy with `src/tools/bad/index.ts` throwing at top level, `src/tools/good/index.ts`, and `tool-list.ts` statically importing both; `npx vitest run test/qa/part1-049-import-throw.test.ts` |evidence/run2/part1-049-import-throw.log| See defect D1. Registry and tool-list.ts show no change that handles an import-time throw |
|AS-TC-050| PASS |none| "AS-TC-050"; mutation M4 fails it |evidence/run2/part1-vitest-main.log| |
|AS-TC-051| PASS |none| "AS-TC-051" (`tool:bad:a` absent from list and rejected on dispatch; good tool callable); M3 and M4 fail it |evidence/run2/part1-vitest-main.log| |
|AS-TC-052| PASS |none| "AS-TC-052" |evidence/run2/part1-vitest-main.log| |
|AS-TC-053| PASS |none| "AS-TC-053" |evidence/run2/part1-vitest-main.log| |
|AS-TC-054| PASS |none| "AS-TC-054" |evidence/run2/part1-vitest-main.log| |
|AS-TC-055| PASS |none| "AS-TC-055"; M3 fails it |evidence/run2/part1-vitest-main.log| |
|AS-TC-056| PASS |none| "AS-TC-056": `engines.node` is `>=22 <23`, electron `45.8.2` exact |evidence/run2/part1-vitest-main.log| |
|AS-TC-057| PASS |none| "AS-TC-057" (range evaluator: 22.x true; 18, 20, 21, 23, 24, 25 false) |evidence/run2/part1-vitest-main.log| Evaluator is my own, limited to `>=A <B` ranges |
|AS-TC-058| PASS |SKIPPED (manual) -> PASS| Fresh temp dir (rsync of the repo without node_modules, out, .git): `npm install` completed, `npm ls --depth=0` exit 0, re-run `npm install` exit 0, `npm run build` exit 0 |evidence/run2/part1-058-clean-install.log| The exit code of the very first install was lost by my shell pipeline; its tail shows no error and the follow-up checks passed. npm reported 4 blocked install scripts (cpu-features, electron-winstaller, fsevents, ssh2) and the electron binary dir was absent, which does not affect the case |
|AS-TC-059| PASS |none| "AS-TC-059" |evidence/run2/part1-vitest-main.log| |
|AS-TC-060| PASS |none| "AS-TC-060" |evidence/run2/part1-vitest-main.log| |
|AS-TC-061| PASS |none| "AS-TC-061" |evidence/run2/part1-vitest-main.log| |
|AS-TC-062| PASS |none| "AS-TC-062" (error code surfaced) |evidence/run2/part1-vitest-main.log| |
|AS-TC-063| PASS |none| "AS-TC-063" |evidence/run2/part1-vitest-main.log| |
|AS-TC-064| PASS |none| "AS-TC-064" |evidence/run2/part1-vitest-main.log| |
|AS-TC-065| FAIL |none (still FAIL)| Temp copy without `test/qa`: control and with fixture `src/tools/rogue/index.ts` calling `ipcMain.handle`; `npx eslint .`, `npx vitest run` (142 passed both times), `npx tsc --noEmit`; `grep -rn ipcMain src` |evidence/run2/part1-065-ipcmain-fixture.log| See defect D2 |
|AS-TC-066| PASS |none| `part1-no-electron.test.ts` (`vi.mock('electron')` throws; control proves import throws; dispatcher whitelist, guard and registry run) |evidence/run2/part1-vitest-main.log| |
|AS-TC-067| PASS |none| "AS-TC-067": `handle('core:hosts:list')` throws, no channel exists; via registry the tool is listed failed with error `invalid action name: core:hosts:list` |evidence/run2/part1-vitest-main.log| Only the asserted part: how the rejection surfaces is TBD (observed: tool marked failed) |
|AS-TC-068| PASS |none| "AS-TC-068" |evidence/run2/part1-vitest-main.log| |
|AS-TC-069| PASS |none| "AS-TC-069" (functions exist on the three services) |evidence/run2/part1-vitest-main.log| Weak case by nature: checks construction and presence of methods only |
|AS-TC-070| PASS |none| "AS-TC-070" (5 operations, pages 2/2/1, newest first, cursor passed back untouched) |evidence/run2/part1-vitest-main.log| |
|AS-TC-071| PASS |none| "AS-TC-071" |evidence/run2/part1-vitest-main.log| |
|AS-TC-072| PASS |none| "AS-TC-072": `read` with offset 500 returns empty items, no `next`, no error. Empty month returns `{"items":[]}` without error |evidence/run2/part1-vitest-main.log| Empty-month form and offset-vs-cursor addressing are TBD; only "no error" and the out-of-range read were asserted |
|AS-TC-073| NOT ASSERTED (TBD) |none| Observation run with limit 1000000 on 3 operations returned all 3; `logs.ts` has `MAX_PAGE_SIZE = 200` (read from source, not exercised above 200 items) |evidence/run2/part1-vitest-main.log| Maximum not in spec |
|AS-TC-074| FAIL |PASS -> FAIL| `part1-index-wiring.test.ts` "AS-TC-074": 60 probe names through the real `hangar:invoke` handler; 9 are no longer UNKNOWN_CHANNEL |evidence/run2/part1-vitest-main.log| See defect D3 (new, regression) |
|AS-TC-075| PASS |none| `part1-no-electron.test.ts` (secrets with fake backend while `electron` import throws) and a source check that `secrets.ts` does not import electron |evidence/run2/part1-vitest-main.log| |
|AS-TC-076| PASS |none| "AS-TC-076" (stub `isAvailable`, `encrypt`, `decrypt` all called) |evidence/run2/part1-vitest-main.log| |
|AS-TC-077| PASS |none| "AS-TC-077" (015 and 010 behaviors under available false/true, toggled at run time); M1 fails it |evidence/run2/part1-vitest-main.log| |
|AS-TC-078| PASS |none| "AS-TC-078" |evidence/run2/part1-vitest-main.log| |
|AS-TC-079| PASS |none| "AS-TC-079" |evidence/run2/part1-vitest-main.log| |
|AS-TC-080| PASS |none| "AS-TC-080" (Basic and Digest, header names `Authorization`, `authorization`, `AUTHORIZATION`) |evidence/run2/part1-vitest-main.log| |

## Defects

### D1 (AS-TC-049, still open): a tool module that throws when imported takes down the whole app
- Severity: S2 (the app does not start at all; workaround: remove the tool from `src/main/tool-list.ts`)
- Repro (temp copy of repo with `.git` and `node_modules`):
  1. Create `src/tools/bad/index.ts` whose top level is `throw new Error('bad tool failed at import')`, and `src/tools/good/index.ts` exporting a `ToolModule` `good` that registers `ping`.
  2. Set `src/main/tool-list.ts` to `import { bad } from '../tools/bad'; import { good } from '../tools/good'; export const tools: ToolModule[] = [bad, good]`.
  3. `npx vitest run test/qa/part1-049-import-throw.test.ts`
- Expected (AS-TC-049): "An error is logged mentioning `bad`; `bad` is skipped (none of its channels exist); `good` is registered and its channel callable; startup does not abort".
- Actual: `importError= Error: bad tool failed at import exitCode= undefined windowCreated= false`; `hangar:invoke` is never registered; assertion `expected false to be true`.
- Note: `src/main/registry.ts` only isolates throws inside `register()`/`onAppStart` and malformed module shapes; static imports in `tool-list.ts` run before the registry exists. If the spec's "load" is meant to be only the `register` step, this is not a defect (AS-TC-050 covers that and passes).
- Evidence: `evidence/run2/part1-049-import-throw.log`

### D2 (AS-TC-065, still open): nothing prevents a tool from calling `ipcMain` directly
- Severity: S2 (the single-dispatcher guarantee can be bypassed by one tool file with no lint, type or test failure)
- Repro (temp copy without `test/qa`): add `src/tools/rogue/index.ts` with `import { ipcMain } from 'electron'` and `ipcMain.handle('rogue:direct', () => 'bypass')` in `register()`; run `npx eslint .`, `npx vitest run`, `npx tsc --noEmit -p tsconfig.json`.
- Expected (AS-TC-065): "Only the dispatcher references `ipcMain`; the fixture causes the scan or lint to fail".
- Actual: eslint exit 0, vitest 15 files / 142 tests passed (same as control), tsc exit 0. `grep -rn ipcMain src` outside the fixture shows only `src/main/index.ts` (its own `hangar:invoke` handler), not `dispatcher.ts`.
- Evidence: `evidence/run2/part1-065-ipcmain-fixture.log`

### D3 (AS-TC-074, new in run 2): the scaffold now registers `core:hosts:*`, `core:secrets:*`, `core:logs:*` channels
- Severity: S3 (case/spec mismatch; probably the new `src/main/core-channels.ts` pulled in from the basic-ui change; no user-visible breakage)
- Repro: `npx vitest run test/qa/part1-index-wiring.test.ts -t AS-TC-074` (drives the real `src/main/index.ts` with a fake `electron`, probes 60 names through `hangar:invoke`).
- Expected (AS-TC-074): "No `core:hosts:*`, `core:secrets:*`, `core:logs:*` or `core:auth:*` channel is registered by the scaffold" (spec "Core channels": those channels are registered by `basic-ui` and `password-protection`).
- Actual: `expected [ 'core:hosts:list', ...(8) ] to deeply equal []`; non-UNKNOWN_CHANNEL: `core:hosts:list`, `create`, `update`, `remove`, `core:secrets:remove`, `set`, `slots`, `core:logs:listOperations`, `read`. `src/main/index.ts` calls `registerCoreChannels(...)`; the file also registers `core:hosts:probeHostKey`, `confirmHostKey`, `core:logs:listMonths`.
- If the spec was intentionally changed to include these channels, the case needs updating by whoever owns the spec; I did not weaken the test.
- Evidence: `evidence/run2/part1-vitest-main.log`

## Test infrastructure notes
- `test/qa/*` files trip the repo's own `npm run lint` (explicit `any`) and the `npm run scan` (gitleaks) when left in a repo copy; I ran lint/scan/065 on copies without `test/qa`. `eslint.config.mjs` ignores `docs/qa/**` only.
- The AWS-shaped fixture string is no longer detected by the repo's `.gitleaks.toml` (run 1 found 2 leaks, now 1: the private-key block). Not a failure for AS-TC-037 (at least one finding), but worth knowing.
- AS-TC-006 and AS-TC-058 were run for real this time (instrumented smoke copy; fresh-dir `npm install`).
