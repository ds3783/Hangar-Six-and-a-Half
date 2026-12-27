# QA results: tool-secrets, group S (secrets surface)

Expected results come from `openspec/changes/tool-secrets/specs/tool-secrets/spec.md` only (all sections, later rulings supersede earlier);
`design.md` only for stop-position names, channel names and stored names; `tasks.md` and `review.md` for the changed tests and the developer's deviations.

## Snapshot

| | at start | at end |
|---|---|---|
| src | 168c8b54a15a114f | 168c8b54a15a114f |
| test | 1a14508606e84d05 | 1a14508606e84d05 |
| scripts | 13adda547641bebc | 13adda547641bebc |
| merged | 3e0cb0635a246174 | 3e0cb0635a246174 |
| snap id (`docs/qa/final/snap-hash.sh`) | 9842f7729f4b | 9842f7729f4b |

Scratch copy `/tmp/qa-hangar-ts-S-Q0EZ` (deleted at the end). The scratch copy had the same merged hash before QA files were added. The repo was never edited outside `docs/qa/tool-secrets/`.

## Summary

- PASS: 58 cases (50 vitest cases = 69 test executions, because TS-S-030 has 20 parameter rows; 8 real-Electron cases = 157 checks). FAIL: 0. TBD (spec silent, not asserted): 5. SKIPPED (manual): 2.
- Defects: 1 (D-TS-S1, S3). No S1 or S2 defect found.
- Mutation controls: 31 run, 31 killed, 0 survived on the final run. The first run had 1 survivor (M22), a test gap that is now closed (see Mutation controls).
- Stability: the full group S suite was run 3 times in a row on the final tests: 69/69, 69/69, 69/69 (evidence/S/S-all-run1..3.txt).
- Migration results appear nowhere in group S except TS-S-004 and TS-S-080/081, which use old-shape fixtures: **fixtures hand-built** (the frozen old code path is not available; names `cert.namecheapApiKey`, `cert.cloudflareToken` and the version 1 configuration are written by the test).
- Real keychain and real old installations: manual, not run.

## Cases

Evidence column: file under `docs/qa/tool-secrets/evidence/S/` (`S-all-run3.txt` = verbose output of the last of three runs; test titles carry the ID). Test sources: `docs/qa/tool-secrets/tests/S-*.ts(x)`.

### Canary scan (S-canary.test.ts)

Canary values are ordinary words: Namecheap key `canary-pelican-ledger` (21 chars), Cloudflare token `canary-otter-harbor`, host passphrase `canary-heron-anchor`, a too-short value `zq-k9` (5 chars), a too-long value prefix `canary-longword-`. Searched in five forms (plain, base64, hex, URL-encoded, JSON-escaped).

| ID | spec ref | expectation | result | evidence |
|---|---|---|---|---|
| TS-S-001 | Rulings on QA and developer review, Write-only form | The scanner itself can fail: a planted canary is found in a text, in its base64 form and in a file of the data folder | PASS | S-all-run3.txt (TS-S-001) |
| TS-S-002 | Write-only secrets: "no channel, event, log line or error message SHALL contain it" | Both credentials stored through `tool:cert:setCredential`, real registry and real cert tool; then 106 channel replies (all 32 registered channels called with empty and with canary-bearing payloads, plus a real run whose fake providers echo the key in their error texts, plus too-short, too-long, unknown account, unknown provider, non-string value, a write failure whose message quotes both values, locked, and inside a migration window), 4 events, status texts, notifications, the decrypted run log (via `core:logs:read`), and all 8 files of the data folder in 5 forms: 0 hits. The canaries are proven stored (`secrets.get` returns them), the provider really received the key, and the run error shows `[REDACTED]` where the echo was. `secrets.json` and `.enc` files are not JSON; 4 files carry the `H6ENC` seal header. Counters: `S-SCAN {"replies":106,"events":4,"statusTexts":0,"notes":0,"channelsCalled":32,"filesScanned":8,"sealedFiles":2,"sealedByHeader":4}` | PASS | S-all-run3.txt (TS-S-002 and the S-SCAN line) |
| TS-S-003 | same | The decrypted log of the run and the run record hold no canary although the provider echoed the key; the log has real lines (`reissue`) and a `[REDACTED]` marker, so the zero is the redaction's work | PASS | S-all-run3.txt (TS-S-003) |
| TS-S-004 | Rulings on architect review (conversion fails without crash); Rulings on delivery | Conversion with old-shape fixtures (**fixtures hand-built**) whose write is refused with a message quoting both canaries: auth status shows count and item names only, tool channels answer NOT_CONVERTED with the exact sentence, 0 canary hits in replies, events, status texts; old name untouched; the next unlock converts; files hold no canary | PASS | S-all-run3.txt (TS-S-004) |

### Write rules and name family (S-rules.test.ts)

| ID | spec ref | expectation | result | evidence |
|---|---|---|---|---|
| TS-S-010 | Behaviour of the inputs: "refused with the existing message 'a secret needs at least 6 characters'"; design 3.2 (6 to 4096) | Tool path: 5 characters gives TOO_SHORT "a secret needs at least 6 characters"; 4097 gives TOO_LONG "a secret can have at most 4096 characters"; nothing stored; 6 and 4096 accepted; a refused value keeps the stored one | PASS | S-all-run3.txt (TS-S-010) |
| TS-S-011 | "The minimum length of the Cloudflare token is the same 6 characters" | Same four boundaries for the Cloudflare token | PASS | TS-S-011 |
| TS-S-012 | "text is not trimmed" | Six spaces accepted and stored as six spaces; `"   abc"` (3 after trimming, 6 raw) accepted verbatim; padded canary stored verbatim, last four taken from the untrimmed value | PASS | TS-S-012 |
| TS-S-013 | Texts: last four "under the existing rule (12 or more characters)" | 11 characters answer `{isSet:true}`; 12 answer with `last4`; both providers; `getConfig` shows the same | PASS | TS-S-013 |
| TS-S-014 | "clearing an unset credential keeps 'not set' without an error" | Clear of unset: ok `{isSet:false}` for both providers; Clear of set gives "not set" | PASS | TS-S-014 |
| TS-S-015 | "Save and Clear of one provider never change the other" | Six sequences of Save, replace, Clear and a refused Save on both providers; the other value is byte-equal after each step | PASS | TS-S-015 |
| TS-S-016 | "Saving and clearing SHALL work only while the app is unlocked (and not during a migration), with the existing messages" | Locked: `LOCKED` "The app is locked"; in a migration window: `MIGRATING` "Data migration in progress. Try again in a moment."; stored value unchanged | PASS | TS-S-016 |
| TS-S-017 | design 3.3 (unknown provider, unknown account) | 10 refusals (provider `godaddy`, `" namecheap"`, account `second`, `Main`, `../main`, empty account, value missing, array, no payload): codes BAD_REQUEST / UNKNOWN_ACCOUNT "The account does not exist."; nothing stored; no value in any answer | PASS | TS-S-017 |
| TS-S-018 | Write-only: "receives only 'set' or 'not set' and ... the last four" | Exact key sets: Save answers `isSet,last4`; Clear answers `isSet`; `getConfig` has exactly `config,credentials,targets` and each status exactly `isSet,last4` | PASS | TS-S-018 |
| TS-S-019 | "text is not trimmed" (fidelity) | Cyrillic, CJK, emoji, combining accents, non-breaking spaces and a tab are stored byte-exact; no normalisation | PASS | TS-S-019 |
| TS-S-020 | Length rule, host path | Host passphrase through `core:hosts:create`: 5 and 4097 refused (VALIDATION, no host left behind), 6 spaces and 4096 accepted, stored as `host.<id>.passphrase`, `secretIsSet` true, no value in the answer | PASS | TS-S-020 |
| TS-S-021 | design 3.2 "one implementation" | The service enforces 5/6/4096/4097 identically for `set` on a host name and `write` on a tool name | PASS | TS-S-021 |
| TS-S-030 | design 3.1 name rule | 20 rows refused with BAD_NAME on all five methods and nothing stored: empty name, empty segment, leading dot, trailing dot, only a dot, segment of 65, segment starting with `-`, segment starting with `_`, space, `/`, `\`, `:`, newline, NUL, non-ASCII letter, `*`, null, undefined, number, object | PASS | TS-S-030 rows |
| TS-S-031 | "at most 160 characters", "1 to 64 characters" | Stored name of 160 accepted, 161 refused; segment 64 accepted, 65 refused; `deleteByPrefix` honours the bound | PASS | TS-S-031 |
| TS-S-032 | "A foreign tool name / host.* name cannot be expressed" | `host.h1.password`, `host.h1.passphrase`, `other.k` cannot be read, cleared or deleted by prefix through the cert object; they survive; a write of `host.h1.password` creates `cert.host.h1.password` only | PASS | TS-S-032 |
| TS-S-033 | design 3.1 "tool id plus dot" | A tool `cert-two` does not share the family of `cert`; `deleteByPrefix` of `cert` leaves `cert-two.*` | PASS | TS-S-033 |
| TS-S-034 | "`deleteByPrefix` requires the prefix to end with a dot" | 12 malformed prefixes (no dot, empty, `.`, `..`, leading dot, space, wildcard, null, undefined, number) refused BAD_NAME; nothing deleted | PASS | TS-S-034 |
| TS-S-035 | "Second account is possible ... without touching the first"; "removal by prefix" | `removeAccountCredentials('namecheap','main')` leaves `namecheap.main2.*`, `namecheap.ma.*`, `cloudflare.main.*`; `credentialNames` build provider and id | PASS | TS-S-035 |
| TS-S-036 | design 3.1 | `__proto__` refused (starts with `_`); `constructor`, `toString`, `hasOwnProperty`, `proto` are ordinary names under the owner prefix; `Object.prototype` untouched | PASS | TS-S-036 |
| TS-S-040 | "Registry reserves tool ids host and core" | Tools `host` and `core` are marked failed ("tool id is reserved"); a normal tool still registers | PASS | TS-S-040 |
| TS-S-041 | "secretSlots removed" | No `secretSlots` on the cert tool, no `slots` method on the registry, no `secretSlots`/`SecretSlot` text in `src` | PASS | TS-S-041 |
| TS-S-042 | design 3.1 per-tool object | A tool gets exactly `clear, deleteByPrefix, describe, get, has, write`; it cannot read `host.*` or another tool's names; its writes and prefix deletes stay under its own id | PASS | TS-S-042 |

### Removal, E1 (S-removal.test.ts)

| ID | spec ref | expectation | result | evidence |
|---|---|---|---|---|
| TS-S-050 | Rulings on QA second review (a) | `core:secrets:slots`, `core:secrets:set`, `core:secrets:remove` answer `UNKNOWN_CHANNEL` "unknown channel", unlocked and locked, with 4 payload shapes | PASS | TS-S-050 |
| TS-S-051 | (a) "preload allow list" (design 7: the dispatcher list is the window's list) | No channel with `secrets` in its name; the two credential channels exist; both credential channels and `getConfig`/`setConfig` have access `requires-unlock` | PASS | TS-S-051 |
| TS-S-052 | (a) | No `core:secrets` text in `src/preload`, `src/shared`, `src/main` | PASS | TS-S-052 |
| TS-S-053 | (b) "no renderer source refers to them (scan)"; Removal scope | grep of `src` and `scripts` for `core:secrets`, `SecretsTab`, `secrets:slots/set/remove`: 0 hits; `SecretsTab.tsx` and `test/ui/secrets.test.tsx` absent; the only test that names the channels is `test/core-channels.test.ts` (the refusal test) | PASS | TS-S-053 |
| TS-S-054 | Removal scope: "the capture scenario `secrets` and its screenshot" | No scenario `secrets` in `scripts/capture`; no `secrets-*.png` in the developer output `/tmp/screens-ts` | PASS | TS-S-054 |
| TS-S-055 | (c) "host passphrases still save and clear through the host channels and are never returned" | Create with passphrase, switch to password auth (passphrase removed, password stored), list shows `secretIsSet`, remove host deletes every secret; no reply or event contains either canary | PASS | TS-S-055 |
| TS-S-056 | Settings > Secrets removed; README/architecture | `src`, `README.md`, `architecture.md` mention a Secrets tab/page only in "Settings has no Secrets tab" sentences | PASS | TS-S-056 |

### Real certificate tool integration (S-integration.test.ts)

Real registry, real cert tool, real core, real local HTTP servers for Namecheap (answers `test/fixtures/namecheap/reissue-ok.xml`) and Cloudflare; the config points `baseUrl` at them.

| ID | spec ref | expectation | result | evidence |
|---|---|---|---|---|
| TS-S-060 | Rulings on developer second review: "stores both credentials through the real tool channels, and shows that the workflow reads the same value back" | Without credentials the run refuses ("The Namecheap API key is not set", then "The Cloudflare token is not set"); after both are stored through the channels the stored names are exactly `cert.namecheap.main.apiKey` and `cert.cloudflare.main.token`; the first Namecheap request has `ApiKey` equal to the stored key, `Command=namecheap.ssl.reissue`, `ApiUser=apiuser`; the first Cloudflare request has `Authorization: Bearer <stored token>` | PASS | TS-S-060 |
| TS-S-061 | "afterwards only the new names are read" | A changed key is the key of the next run (no cache); after Clear the run refuses to start; status "not set" | PASS | TS-S-061 |
| TS-S-062 | Scenario "Key stored before configuration" | Before any configuration: `getConfig` lists `main` for both providers as not set; the key is stored for `main` and shown "set"; the later configuration keeps it | PASS | TS-S-062 |
| TS-S-063 | Scenario "Second account is possible" | Config with accounts `main` and `second`, reference `second`: separate names; Clear of `main` leaves `second`; the run sends the second account's key and API user to the second server and nothing to the first | PASS | TS-S-063 |

### Page, jsdom, real CertPage and Root over the real backend (S-ui.test.tsx)

| ID | spec ref | expectation | result | evidence |
|---|---|---|---|---|
| TS-S-070 | Credentials are entered in the tool page | Two password inputs "Namecheap API key" (under heading Namecheap) and "Cloudflare token" (under Cloudflare), each with a show/hide toggle (type switches and hides again), buttons "Save" and "Clear", status lines "... : not set"; old texts ("Secrets tab", "Both are entered", "Enter or change it") absent | PASS | TS-S-070 |
| TS-S-071 | Scenario "Enter the key" | 21-character key: status "Namecheap API key: set (ends with dger)", input emptied and hidden again, Cloudflare unchanged, payload exactly `{provider, accountId:'main', value}`, the DOM holds no copy of the value | PASS | TS-S-071 |
| TS-S-072 | Texts | `set` for 11 characters, `set (ends with ...)` for 12, verbatim, both providers; a newly opened page shows the same | PASS | TS-S-072 |
| TS-S-073 | Scenario "Failed save keeps input and hides the value"; "Short value" | 4 and 5 characters: alert "a secret needs at least 6 characters", typed text stays, status "not set", nothing stored; 4097 characters: "a secret can have at most 4096 characters", text stays; a later valid save clears error and input | PASS | TS-S-073 |
| TS-S-074 | "existing messages" for locked and migration | Locked: Save and Clear show "The app is locked", text and status kept; inside a migration window: "Data migration in progress. Try again in a moment."; stored value intact | PASS | TS-S-074 |
| TS-S-075 | Write-only (write failure) | A write failure whose message quotes the key: the alert shows the message with the key masked; typed text kept; status unchanged; the body text holds no canary | PASS | TS-S-075 |
| TS-S-076 | Scenario "Clear the key" | Clear without confirmation (no dialog), status "not set"; Clear of unset shows no alert; Cloudflare stays | PASS | TS-S-076 |
| TS-S-077 | Independence from the configuration | A credential Save leaves the edited zone name, the configuration load count, the host list load count and `setConfig` count unchanged and creates no stale state; a stale warning (certificate id changed in the store) and its banner survive a credential Save and Clear; "Save configuration" never carries a typed credential and does not clear the credential input | PASS | TS-S-077 |
| TS-S-078 | Scenario "Key stored before configuration" | New installation: key stored for `main` with status "set (ends with y-12)"; no `setConfig`; `cert/config.json` still not created | PASS | TS-S-078 |
| TS-S-079 | "Save and Clear are disabled only while a request is running" | Enabled at start (also with empty input); while a Save runs, that provider's Save and Clear are disabled and the other provider's are enabled; enabled again after success and after failure | PASS | TS-S-079 |
| TS-S-080 | Page while not converted; status bar sentence | Failed conversion (hand-built old data): the status bar is "Some data could not be converted. It will be retried at the next unlock." only after unlock; the page shows the exact NOT_CONVERTED sentence on the Run and Configuration tabs; no "damaged", "reset", "altered"; no inputs; no canary | PASS | TS-S-080 |
| TS-S-081 | Rulings on architect review (retried at next unlock) | After the retry converts (hand-built old data), the page shows both inputs with the carried-over status "set (ends with dger/rbor)" and the note is gone | PASS | TS-S-081 |
| TS-S-082 | Scenario "No Secrets tab" | `SettingsView` and the real shell: the only tab is "Security", no text matching /secrets/i; the status bar holds no credential text | PASS | TS-S-082 |

### Real Electron (S-electron.cjs)

Unpackaged scratch build, real main process, real preload and IPC, real renderer, driven over the DevTools protocol; temp userData. Deviation from the app under test, in the scratch copy only (`evidence/S/electron-scratch-patch.diff`): the OS keychain primitive is a reversible byte mask and `HANGAR_QA_USERDATA` is mandatory, so the real keychain was never touched. Viewports are set with `Emulation.setDeviceMetricsOverride` (900x600 and 1280x800) and the theme with `prefers-color-scheme`. 157 checks, 0 failures (evidence/S/S-electron-output.txt, S-electron-result.json); 26 screenshots in evidence/S/screens/.

| ID | spec ref | expectation | result | evidence |
|---|---|---|---|---|
| TS-S-090 | Credentials are entered in the tool page; layout | At 900x600 and 1280x800, light and dark, not set and set: no horizontal scroll; both inputs are password fields inside the viewport; the show/hide control sits inside the input at its right end (as in Settings > Security); Save and Clear have the same size, below the input; the status line is below the buttons with text contrast 11.6 (light) and 14.4 (dark) against its background (>= 4.5); input font size and height equal the other text inputs (12px, 30px). I viewed `S-900x600-light-notset-full.png`, `S-1280x800-dark-set-full.png`, `S-900x600-dark-set-cloudflare.png`, `S-1280x800-light-set-namecheap.png`: Configuration tab with sections Certificate, Namecheap, Cloudflare; the Namecheap key input with eye icon, buttons "Save" and "Clear" and the line "Namecheap API key: not set" / "set (ends with dger)" under the IPv4 and URL fields; the Cloudflare section the same with "Cloudflare token: ... (ends with rbor)"; the orange "Save configuration" button below. Layout is consistent in light and dark | PASS | S-electron-output.txt, screens/S-*-full.png |
| TS-S-091 | Failed save | A 5-character value in the real window: message "a secret needs at least 6 characters", typed text kept (shown as 5 dots, screens/S-1280-error-state-namecheap.png), status "not set" | PASS | S-electron-output.txt |
| TS-S-092 | Scenario "Enter the key" with the real bridge | Save of both credentials: lines "Namecheap API key: set (ends with dger)" and "Cloudflare token: set (ends with rbor)", inputs emptied, error gone, the other status unchanged; the rendered DOM holds no canary | PASS | S-electron-output.txt |
| TS-S-093 | Write-only | The real `tool:cert:getConfig` reply has exactly `{namecheap:{main:{isSet,last4}}, cloudflare:{main:{isSet,last4}}}` and no canary | PASS | S-electron-output.txt |
| TS-S-094 | Channel removal acceptance (a) | The three removed channels answer UNKNOWN_CHANNEL through the real preload and main process | PASS | S-electron-output.txt |
| TS-S-095 | No Secrets tab | Settings has exactly one tab, Security (screens/S-settings-1280x800.png: Auto-lock and Change password cards, no Secrets tab) | PASS | S-electron-output.txt |
| TS-S-096 | Write-only, sealed files; persistence | After lock and quit, no canary in any app file (`secrets.json`, `auth.json`, `hosts.json`, `cert/`, `logs/`) in 4 forms; `secrets.json` is not JSON; after restart and unlock both credentials are still set under the account names | PASS | S-electron-output.txt |
| TS-S-097 | Scenario "Clear the key" | Clear in the real window: "not set", Cloudflare stays set; a second Clear shows no error; no canary in files after the second quit nor in the app's console output | PASS | S-electron-output.txt |

### Skipped

| ID | what | result | why |
|---|---|---|---|
| TS-S-098 | Save and Clear against the real OS keychain (`safeStorage`) | SKIPPED (manual) | brief: real keychain is manual; the Electron run above used the real main process with a masked-byte primitive instead |
| TS-S-099 | Real old installations and real old key names | SKIPPED (manual) | brief; migration fixtures are hand-built (group M owns the migration matrix) |

## Defects

**D-TS-S1 (S3, cosmetic, pre-existing code path): the "last four characters" can start with a lone surrogate.**
- Repro: store through `tool:cert:setCredential` the 13-unit value `abcdefgh` + two key emoji (U+1F511) + `x` (test TS-S-019, `S-OBS` line in evidence/S/S-all-run3.txt).
- Expected (spec, "Credentials are entered in the tool page"): the status line shows "set (ends with <last four>)", the last four characters of the key.
- Actual: the answer is `last4 = "\udd11🔑x"`: the second half of a surrogate pair, one emoji and `x`; the page would show a replacement character at the start. `SecretsService.describe` uses `value.slice(-4)` on UTF-16 units.
- Impact: the shown fragment is still within the last four units, no extra part of the key is revealed; display only. Fix nothing (QA).

## TBD (spec silent, NOT ASSERTED)

1. Host path text: the host form's refusal says "A secret needs at least 6 characters" (capital A, `fields.secret`), the tool path says "a secret needs at least 6 characters". The spec calls both "the existing message" without text for the host form. Also `core:hosts:create/update` run their own length pre-check (so no host is created) before the shared `SecretsService.set` rule; the spec says one shared implementation. Observable behaviour is the same for 5/6/4096/4097 (TS-S-020, TS-S-021); only the capitalisation differs. Evidence: `S-OBS host path message` line.
2. "Characters" for the length rule: counted as UTF-16 units. Three emoji (6 units) are accepted (`S-OBS three astral characters` line). Spec does not say units or code points (the app password uses code points).
3. Accessible names of the buttons are "Save Namecheap API key" and "Clear Namecheap API key" while the visible text is "Save" and "Clear"; the spec names only the visible actions.
4. Whether the show/hide state of a credential input should reset after a failed save: spec silent (it resets after a successful save when the input becomes empty, as in the other password fields).
5. Nothing on the page tells the owner that the credential Save acts at once and separately from the orange "Save configuration" button (spec requires the independence, not a hint text).

Known and accepted by the brief or the spec (not re-tested here): a call answered "locked" while the check runs; the Cloudflare default client's HTTP call beyond name and value (TS-S-060 does show the Bearer token reaches a real HTTP server); migration fixtures hand-built.

## Mutation controls (`S-mutate.mjs`, scratch copy of the source, restored after each)

Final run: 31 mutations, 31 killed, 0 survived; restored source gives a green suite (evidence/S/S-mutations.json, S-mutations-output.txt). First run: 30 killed, 1 survived.

| # | mutation | killed by |
|---|---|---|
| M01 | `deleteByPrefix` without the trailing-dot check | TS-S-034 |
| M02 | foreign (host) prefix allowed through the tool object | TS-S-032 |
| M03 | minimum length rule skipped in the service (tool path) | TS-S-010 (7 red) |
| M04 | maximum length rule skipped in the service (tool path) | TS-S-002 (5 red) |
| M05 | value leaked into the too-short error text | TS-S-002 (2 red) |
| M06 | `setCredential` returns the value | TS-S-002 (6 red) |
| M07 | `getConfig` returns the stored key | TS-S-002 (3 red) |
| M08 | last four shown from 8 characters | TS-S-013 |
| M09 | status line text "ends" instead of "ends with" | TS-S-071 (9 red) |
| M10 | typed key cleared on a failed save | TS-S-073 |
| M11 | typed key not cleared after a successful save | TS-S-071 |
| M12 | Secrets tab restored in Settings | TS-S-082 |
| M13 | core secret channel restored | TS-S-050 (4 red) |
| M14 | saving one provider clears the other | TS-S-015 (10 red) |
| M15 | clearing an unset credential is an error | TS-S-014 |
| M16 | handler trims the value | TS-S-012 |
| M17 | reserved tool ids not refused | TS-S-040 |
| M18 | unknown account accepted | TS-S-002 (2 red) |
| M19 | different stored name layout | TS-S-002 (13 red) |
| M20 | dispatcher no longer masks generic error texts | TS-S-002 (2 red) |
| M21 | value not registered with the redactor before the write | TS-S-075 |
| M22 | credential channels callable while locked (access `always`) | TS-S-051 (after the fix below) |
| M23 | NOT_CONVERTED answer removed | TS-S-004 (2 red) |
| M24 | Cloudflare input label changed | TS-S-070 (7 red) |
| M25 | credential Save reloads the configuration | TS-S-077 |
| M26 | Save disabled while the input is empty | TS-S-079 |
| M27 | account removal prefix without the dot | TS-S-035 |
| M28 | segment may start with `_` | TS-S-030 |
| M29 | stored name limit 161 | TS-S-031 |
| M30 | provider check removed | TS-S-017 |
| M31 | host secrets stored under another prefix | TS-S-020 |

Survivor of the first run: M22. With `access: 'always'` a call while locked still answered `LOCKED` "The app is locked" from the data gate underneath (the secrets store refuses without the key), so every answer-based check stayed green; observable behaviour was identical. Gap closed by asserting the channel metadata (`requires-unlock`) of the two credential channels in TS-S-051; re-run of M22 alone is red (evidence/S/S-mutation-M22-first-run-gap-rerun.json), then the full run above.

## Commands

```
D=$(mktemp -d /tmp/qa-hangar-ts-S-XXXX); rsync -a --exclude /out --exclude /.vitest --exclude /dist <repo>/ $D/.
cp docs/qa/tool-secrets/tests/S-* $D/test/qa/
docs/qa/tool-secrets/tests/S-run.sh $D docs/qa/tool-secrets/evidence/S 3        # 3 x 69/69 passed (TZ=UTC npx vitest run test/qa/S-*.test.ts(x))
node docs/qa/tool-secrets/tests/S-mutate.mjs <repo> $D docs/qa/tool-secrets/evidence/S   # 31 killed, 0 survived
# real Electron (scratch copy with the keychain/userData patch, evidence/S/electron-scratch-patch.diff):
(cd $D && npx electron-vite build) && node docs/qa/tool-secrets/tests/S-electron.cjs $D <out-dir>   # 157 checks, 0 failures, 26 PNG
gitleaks detect --source docs/qa/tool-secrets --no-git --redact   # no leaks found
```

Files: `tests/S-harness.ts` (real wiring and bridge), `S-canary.test.ts`, `S-rules.test.ts`, `S-removal.test.ts`, `S-integration.test.ts`, `S-ui.test.tsx`, `S-electron.cjs`, `S-mutate.mjs`, `S-run.sh`. Imports in the test files are relative to `test/qa/` of the scratch copy.
