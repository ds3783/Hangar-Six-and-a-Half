# QA ui-adjustments-6, group W (main process: save, credentials in the save, run entries)

[UA6 2026-12-22] Spec used: `openspec/changes/ui-adjustments-6/specs/cert-config-saving/spec.md` (all rulings; later supersede earlier). design.md only for the request/answer shape and entry list.

Snapshot (identical at start and end): src 6b3c45ad9b110410, test 36acc6c6788db016, scripts db56f7a831e851d7, merged 92cbc2bc464b04e5, snap id 004c45fd6bf0, README.md 1683019f654cb816, architecture.md 066eaafc6ef105fe.

Method: scratch copies `/tmp/qa-hangar-ua6-W-*` (deleted at the end); tests under `test/qa/`, canonical copies in `docs/qa/ui-adjustments-6/tests/W-*`. Real certificate tool behind the real registry, dispatcher, lock guard, secrets, hosts, logs of one app (harness `W-harness.ts` = tool-secrets `S-harness.ts` plus an ssh spy that records and fails any use besides the host-key probe). Fake provider servers on 127.0.0.1 record every request. Run records are seeded as sealed files in the states each entry needs (hand-built; the real run path is used in UA6-W-035a and the controls UA6-W-031). Real keychain not run (the test app uses the fake crypto backend). Migration fixture UA6-W-026 is hand-built.

Result: 313 tests: 312 PASS, 1 expected-fail (UA6-W-035b = defect D-UA6-W1), 0 unexpected FAIL, 0 manual. Full run: `evidence/W/W-all-run.txt` (exit 0, 55 s).

## Results

| ID (count) | Spec ref | Expectation | Result | Evidence |
|---|---|---|---|---|
| UA6-W-001 | Rulings on QA review (a) | Absent credentials: no value field, stored values unchanged, `result` = `{kept: [], credentials: {}}`, status = `isSet` only | PASS | W-all-run.txt |
| UA6-W-002, 003 | Stored credentials show a mask; QA review (b) | set both providers stored; `******` stored as value; six spaces stored as typed (no trim) | PASS | same |
| UA6-W-004 (4) | Credential too short/long | 5 refused (old value kept, config still saved, message "a secret needs at least 6 characters"), 6 and 4096 stored, 4097 refused ("... at most 4096 characters"); refused value not in the answer | PASS | same |
| UA6-W-005 | Rulings on QA second review | remove stored: removed; remove unstored: outcome removed, no error, nothing changes | PASS | same |
| UA6-W-006 | Rulings on architect design | unknown account: that credential `failed` ("The account does not exist."), config saved, other provider stored | PASS | same |
| UA6-W-007 | Rulings on developer review | 13 wrong-shaped credential parts (unknown provider, list, null, string, unknown action, set without/with number/with null value, remove with value, empty/numeric account id, change not an object, mixed) and 6 wrong-shaped configs refused BAD_REQUEST/VALIDATION; config file bytes and secrets file bytes unchanged; no credential written | PASS | same |
| UA6-W-008 | Never returned | answers hold `isSet` only; no value, no last four, no `last4`, no `******` in any reply | PASS | same |
| UA6-W-010..012, 011b | QA review "Order and failure" | stale id, injected config write error, locked (LOCKED), migrating (MIGRATING): no credential written, secrets file unchanged; an error quoting an already stored value is masked | PASS | same |
| UA6-W-013 | same | too short Namecheap + valid Cloudflare: Cloudflare stored, old Namecheap kept, config not undone | PASS | same |
| UA6-W-014 | Rulings on developer review (run in progress) | during an unfinished run removal refused with the exact text "A run is not finished. This credential can be removed after the run is finished or abandoned." (both providers, value unchanged); replacement allowed; after abandon removal works | PASS | same |
| UA6-W-015, 016 | existing rule for a run in progress | wildcard/zone/zone id kept and named in `result.kept`; accounts used by the run re-added to the lists, references kept | PASS | same |
| UA6-W-020 (28) | Saving is not blocked by validation | one test per violation of each `validateConfig` message (28 violations covering all keys: wildcard x2, zone x3, zone id, api user, command user name, client IP, both URLs (https rule, also "not a URL"), certificate id, cert/key path relative, paths equal, control characters in both paths, owner, group, mode, service kind/reload/status, TLS endpoint address/server name/port 0/port 70000): save succeeds, a second read gives the same values, `warnings` holds exactly that one key with the original message | PASS | same |
| UA6-W-021 | same | all violations together stored; reopen gives the same warnings | PASS | same |
| UA6-W-022 | Rulings on developer review | invalid wildcard name stored as typed; valid one trimmed and lower-cased | PASS | same |
| UA6-W-023, 025 | Never saved / Reload after partial save | never saved: no file, no warnings; after partial save a new read and after lock/unlock give values and the same warnings | PASS | same |
| UA6-W-024 (8) | Rulings on architect design / QA second review | empty list (both), malformed id (upper case, dot, 37 chars), duplicate id, dangling reference (both): VALIDATION, message exactly "The configuration is not valid: <part>", config and secrets bytes unchanged, a credential sent along not written | PASS | same |
| UA6-W-026 | tool-secrets NOT_CONVERTED | not converted (hand-built v1 fixture, conversion refused): setConfig answers NOT_CONVERTED with the exact text, nothing written | PASS | same |
| UA6-W-030 (196) | Validation split | matrix 28 rules x 7 entries (startRun, resumeRun, retryStep, retryHost, sendReissue, keepWaiting, retriggerValidation): refused with code CONFIG and exactly "The configuration is incomplete: <original message>"; run record bytes, config bytes and secrets bytes unchanged; fake Namecheap/Cloudflare servers see 0 requests; ssh spy 0 calls | PASS | same |
| UA6-W-031 (7) | control | with a valid configuration the same seeded states are accepted (so the matrix can fail) | PASS | same |
| UA6-W-032 (2) | Run start keeps refusing with existing messages | zone name empty -> "The configuration is incomplete: Enter the zone name, ..."; "The Namecheap API key is not set"; "The Cloudflare token is not set"; "Enter the current Namecheap certificate id first"; continue entry with a removed key -> "The Namecheap API key is not set"; no network call | PASS | same |
| UA6-W-033 (4) | design 3.3 | retryCleanup with invalid Cloudflare URL accepted, no request, cleanup failure recorded ("... Enter an https URL ..."); abandonRun with every rule violated works (state ABANDONED, no request, failure recorded); abandon without record works; control: valid configuration sends the delete with the bearer token | PASS | same |
| UA6-W-034 (3) | Rulings on architect design | confirm of a target with warnings refused with "Correct the values of this host before confirming." and nothing stored; invalid edit -> not confirmed, restored text -> confirmed again by the old digest; a target with a stored digest of its invalid text is not deployed (host result failed with the "not confirmed ... no connection was made" text, ssh spy 0 calls) | PASS | same |
| UA6-W-035a | Validation split ("never sent to an address that fails the HTTPS rule") | real run polling; Namecheap URL made non-https during the wait: no fetch to the invalid address, every ApiKey seen equals the canary only at the validated address, no canary in any reply | PASS | W-poll-D1.txt |
| UA6-W-035b | design.md section 7 "the next poll builds no client and makes no request" | after the edit the next poll must send nothing and the run must record the configuration message | EXPECTED FAIL (it.fails): 1 request goes out after the edit, no failure is recorded: defect D-UA6-W1 | W-poll-D1.txt |
| UA6-W-035c | design 3.3 layer 3 | entry passed, then the step reads an invalid URL: no client, no fetch, no request, failure "The configuration is incomplete: Enter an https URL", no canary | PASS | W-all-run.txt |
| UA6-W-035 (last) | never sent to a non-https address | both URLs invalid: all 7 entries refused, servers see nothing | PASS | same |
| UA6-W-036 (21) | Validation split / "A run can stop ... continue after correction" | every editable rule saved while an unfinished run exists (not refused, `kept` empty), the continue entry is refused with the exact message and the run record is unchanged, after correction the same entry is accepted | PASS | same |
| UA6-W-040 (5) | QA review (a)(b), touch rule | page payload (jsdom, real tool): untouched/focus-only: keys are `config`, `loadedCertificateId` only, no "value", no mask, no "credentials"; typed: only that provider as `set`; `******` and six spaces sent as values and stored; type then empty: `remove` without a value field (stored and unstored), no error shown; stale config: typed text kept, no credential written | PASS | same |
| UA6-W-041 | texts to confirm | banner text captured (see verdict below) | PASS | same (console line UA6-W-BANNER) |
| UA6-W-050 (3), 051 | QA review (c); tool-secrets canary | canary through the new request form including failure answers (short, long, unknown account, unknown provider, wrong type, remove with value, empty account list, write failure quoting the values, keychain refusal quoting the value, locked), every channel called with a canary payload, provider echo in a run: 0 hits in replies, events, status texts, notifications, logs, run failure, every file (raw bytes) ; positive controls of the scanner; mask text `******`: 0 hits in replies, events, status texts, provider requests, files, no stored secret equal to the mask unless typed (control: typed stars are stored) | PASS | same |
| UA6-W-060 (5) | Rulings on architect design | own source scan of src: `new NamecheapClient(`/`new CloudflareClient(` only in the two default factories of `src/tools/cert/index.ts`; the two factory call sites (`d.makeNamecheap(`, `d.makeCloudflare(`) only inside the two private Workflow functions, each calling the account check before the factory; no other src file names the client classes or factories; network calls (fetch) only in the two client files; scanner control | PASS | same |
| UA6-W-061 (2) | Rulings on developer review | `tool:cert:setCredential` / `clearCredential` answer UNKNOWN_CHANNEL and are not registered; no occurrence of either name in src, README.md, architecture.md | PASS | same |

## Defects

**D-UA6-W1 (S3).** A background poll of a waiting run keeps using the client built before an edit that makes the account URL invalid.
- Repro: `UA6-W-035b` (real run, first getInfo goes out, save the Namecheap URL as `http://api.example.com/xml.response`, wait for the next 30-second poll). Evidence `evidence/W/W-poll-D1.txt`: `{"requestsAfterEdit":1,"fetchedBad":[],"failure":undefined}`.
- Expected (design.md section 7): "with an account URL changed to a non-https address during a waiting run, the next poll builds no client and makes no request"; the page shows the warning, so the owner expects the run to stop.
- Actual: `Workflow.poll` creates the client once at the start of the poll step (the step lasts up to 60 minutes) and reuses it for every poll in the loop. The poll after the edit still goes to the old address (which passed the rule when the client was built); no failure is recorded; the new value takes effect only at the next step or entry.
- Security effect: none found. The credential was only sent to the address that passed the rule (no fetch to the invalid address, W-035a passes), so the spec sentence "A credential is never sent to an address that fails the HTTPS rule" holds. The gap is against design.md section 7 only (and a corrected URL is not picked up mid-poll either). Layer 3 does work at the start of every step (UA6-W-035c).

## Observation (not asserted, spec silent)

**UA6-W-O1.** When the configuration write fails first, the typed credential value is not yet known to the redactor, so an error text that quoted it would not be masked (the real write errors do not contain the value; with a stored value, UA6-W-011b shows the masking). Evidence line `UA6-W-O1` in W-all-run.txt.

## Verdict on the two proposed texts (QA decision)

Captured from the real page after a save with warnings on both tabs (UA6-W-041):
`Saved with values that need correction before a run:` followed by items such as `wildcardName: The certificate name must start with "*." (a wildcard)`, `namecheap.main.apiUser: Required`, `targets.<host uuid>.certPath: The path must be absolute`, then ` Some fields on the Deployment targets tab show warnings.`
- "Some fields on the Deployment targets tab show warnings." (and the "... Configuration tab ..." direction): CONFIRMED. Plain words, same sentence frame as the existing "Some fields on the ... tab are not valid.", says "warnings" so it differs from the error hint; it is shown only when a warning is on the other tab.
- Banner "Saved with values that need correction before a run:": CONFIRMED. Plain, says what to do and when it matters; it is a `status` banner with the warning tone, the error banner uses `alert`, so they are distinguishable.
- Item form `<field key>: <original message>`: CONFIRMED WITH A RECOMMENDATION (S3, text only). The message is the original text as the spec requires, but the key is an internal name (`namecheap.main.apiUser`, `targets.7a41...certPath`, `...services.0.tlsEndpoint`) that includes a host id and a list index. Recommend a field label and host name instead of the key. Not blocking: the same warning is also shown beside the field.
- Developer remarks: command user name warning hidden while the checkbox is off: consistent (the banner filters that key; the user name field carries its own warning); not asserted at W level (group P). Failed credential text kept and sent again: consistent with the spec ("keeps the typed text"); W-040 shows the request carries it again.

## TBD (spec silent, NOT ASSERTED)

- Whether a continue entry should ignore warnings of hosts unrelated to the run: spec accepts "validates the whole configuration" (QA second review), asserted as is.
- Order of messages when several rules fail: tests use single violations; "first message" is the first key in `validateConfig` order.
- Behaviour of the page for an `outcome: failed` message of a removal during a run (group P).

## Mutation controls (40 mutations of the SOURCE in a scratch copy, W suites without the 36-second poll scenario)

First run `evidence/W/W-mutations-run1.txt`: 36 killed, 4 survived. Survivors analysed and fixed in the tests, rerun `W-mutations-run2.txt`: W15 (empty account list rule dropped; the dangling-reference rule still refused it, so the test now asserts the exact part name), W22 (my mutation was equivalent: kind `passphrase` gives no last four; mutation changed to kind `apiKey`), W39 (new test UA6-W-026), W40 (new test UA6-W-016): all 4 killed. Final: 40 killed, 0 survived, 0 errors; source restored and suite green afterwards.

Killed: W01 startRun without config check; W02 resumeRun, W03 sendReissue, W04 keepWaiting, W05 retriggerValidation, W06 retryHost, W07 retryStep without the gate (each of the six entries separately); W08, W09 Namecheap/Cloudflare client built without the account check; W10 deployOne ignores confirmation; W11 isConfirmed ignores warnings; W12 confirm accepts a target with warnings; W13 duplicate-id rule, W14 dangling-reference rule, W15 empty-list rule dropped; W16 save validates values again; W17 invalid wildcard not stored as typed; W18 warnings lost; W19 warnings for a never-saved configuration; W20 removal allowed during a run; W21 answer includes the value; W22 status carries last four; W23 value trimmed; W24 unknown account accepted; W25 removal of unstored credential is an error; W26 failed credential stops the next; W27 credentials written before the configuration; W28 `kept` not reported; W29 retryCleanup gated; W30 abandonRun gated; W31 continue entries skip the credential check; W32 https rule accepts any http address; W33 validation text changed; W34 page sends the mask for untouched; W35 page treats typed stars as untouched; W36 page sends an empty credentials object; W37 page trims the typed text; W38 old setCredential channel restored; W39 NOT_CONVERTED guard removed; W40 run's accounts not re-added.

## Commands

```
D=$(mktemp -d /tmp/qa-hangar-ua6-W-XXXX); rsync -a --exclude /out --exclude /.vitest --exclude /dist --exclude /node_modules <repo>/ $D/; ln -s <repo>/node_modules $D/node_modules
cp docs/qa/ui-adjustments-6/tests/W-* $D/test/qa/
cd $D && TZ=UTC npx vitest run test/qa/W-save.test.ts test/qa/W-run.test.ts test/qa/W-canary.test.ts test/qa/W-scan.test.ts test/qa/W-page.test.tsx --reporter=verbose
node docs/qa/ui-adjustments-6/tests/W-mutate.mjs <repo> $D docs/qa/ui-adjustments-6/evidence/W      # ONLY=W15,... to select
```
Files: tests `docs/qa/ui-adjustments-6/tests/W-harness.ts, W-kit.ts, W-save.test.ts, W-run.test.ts, W-canary.test.ts, W-scan.test.ts, W-page.test.tsx, W-mutate.mjs`; evidence `docs/qa/ui-adjustments-6/evidence/W/`.
