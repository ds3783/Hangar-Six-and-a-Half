# QA results E (data-encryption, service level)

Snapshot under test: 646f8b04003f (snap-hash at start and end of the final run; the previous run was on 4babad9fe215). Scratch copies of the repo under /tmp/qa-hangar-ua2-*; tests in `docs/qa/data-encryption/tests/E-*.ts`, copied to `test/qa/` of the scratch copy and run with `TZ=UTC npx vitest run test/qa/<file>`. Temp data folders only; the real app data folder was never touched.
Expected results come from `openspec/changes/data-encryption/specs/data-at-rest/spec.md` (all rulings); `design.md` only for byte layouts and how to test. Wiring: real `AuthService`, `DataCipher`, `HostsService`, `SecretsService`, `LogsService`, real certificate tool (`buildCert`, `Registry`, `Dispatcher` with the lock guard and core channels), repo fakes only for Namecheap, Cloudflare and SSH (`test/helpers/cert-harness.ts`), scrypt with N=16. Independent decryption (`E-indep.ts`) imports only `node:crypto`, `node:fs`, `node:path`.

Note: an earlier draft ran on snapshot 4c682ba48660 and found two defects (damaged reminder state shown nowhere; damaged run file read as "no run", a second run could start). Both are fixed in 4babad9fe215 and the same tests are green there (DE-E-180, DE-E-190). Everything below was re-run on 4babad9fe215.

## Delta vs 4babad9fe215
Everything was re-run from scratch on a fresh copy of 646f8b04003f: same 155 cases, all PASS; 15 of 15 mutations killed (hold-not-expiring now fails 3 tests, locked-store-still-reads 13; the rest unchanged). Files under src that differ between my scratch copy of 4babad9fe215 and 646f8b04003f (diff -rq): src/main/core/migration.ts, src/renderer/App.tsx, src/renderer/LogsView.tsx, src/shared/api-types.ts, src/shared/ui/HostsPanel.tsx, src/tools/cert/ui/Page.tsx. No test of group E needed a change. The new status-bar display (G1) is renderer code and is not covered by group E (UI, still manual). M1 (migration temp cleanup) is migration behaviour (not in group E). Earlier text below that names 4babad9fe215 describes the previous run; the first-page timings below are from the new run.

## Totals
155 test cases in 4 files: 155 PASS, 0 FAIL. Mutation controls: 15 of 15 killed. TBD / not asserted: 5 (list below). Manual: 2.

## Case table
Evidence: `evidence/E/E-flow.txt`, `E-failclosed.txt`, `E-locked.txt`, `E-logs.txt` (verbose vitest output, last lines show totals), `E-mutate.txt`.

| ID | Spec ref | Expectation | Result | Evidence |
|---|---|---|---|---|
| DE-E-001 | All app data encrypted | A full flow (password, 2 hosts, secrets, cert configuration, simulated renewal to DONE, reminder, logs) wrote every kind of file | PASS | E-flow.txt |
| DE-E-002 | Scenario "No readable app data" | Zero hits for every canary (host names, addresses, user names, tag, domain, zone, cert/key paths, commands, log message and field, secret, secret redacted in a log, key and certificate PEM fragments) in the content of any file and in any path segment, in UTF-8, UTF-16LE, base64 (3 alignments), JSON, URL, hex | PASS | E-flow.txt |
| DE-E-003 | (scanner control) | The scanner finds planted canaries in each encoding and in a folder name | PASS | E-flow.txt |
| DE-E-004 | Opaque names, accepted residual exposure | Every file and folder name is in the allowed set (fixed role names, 32-hex domain ids, version time stamps, run ids, month folders, operation ids); no other name | PASS (no other name found) | E-flow.txt |
| DE-E-005 | auth.json exempt | `auth.json` has only version, kdf (name, N, r, p, salt), wrappedDek, throttle, settings, dataFormat=2; no canary, no password | PASS | E-flow.txt |
| DE-E-006 | "not even temporarily" | With a failed write (beforeRename hook) the temp file is sealed (header, mode 0600, no canary), removed afterwards, target unchanged; a stale copy left by a kill holds no canary | PASS | E-flow.txt |
| DE-E-007 | same | A run in progress (run file + run key file present) leaves no canary; run key decrypts to the key; run file equals what the service loads | PASS | E-flow.txt |
| DE-E-010 | Architect ruling (format bound to wrap) | Data key recovered from auth.json with the password (format 2 AAD); wrong password fails; treating it as format 1 fails | PASS | E-flow.txt |
| DE-E-011 | QA ruling: exact layout | Every sealed file, key file, secret entry and log line opens independently (AAD header+role, `H6LOG1 op <id> <n>`, `H6LOG1 index <month>`) and equals what the services return | PASS | E-flow.txt |
| DE-E-012 | Logs: redaction before encryption | Registered secret canary is `[REDACTED]` inside the independently decrypted content, in every log file | PASS | E-flow.txt |
| DE-E-013 | Opaque names | Folder id = first 16 bytes hex of HMAC-SHA-256(HKDF-SHA-256(data key, empty salt, `hangar6/name-id/v1`, 32), normalized domain) verified independently; name key differs from data key | PASS | E-flow.txt |
| DE-E-014 | Names (normalization) | Case, trailing dot, spaces give one folder; `*.` kept as written (own folder); IDN to ASCII; index maps ids to normalized names; no domain text in any name | PASS | E-flow.txt |
| DE-E-015 | QA ruling: layout | Header `H6ENC` + version 1 on every sealed file, size at least 34 | PASS | E-flow.txt |
| DE-E-016 | Canary scan method | Entropy after the 18-byte header above 7.5 bits/byte for files of 1 KiB or more; smaller files above the statistical bound for their size; log lines base64-decoded first | PASS (see TBD 4) | E-flow.txt |
| DE-E-017 | Final: all files 0600 | Every file 0600 (auth.json too), every folder 0700 | PASS | E-flow.txt |
| DE-E-020 | "fresh random nonce per write" | Same content written twice gives different bytes and nonces; both open to the same plaintext | PASS | E-flow.txt |
| DE-E-021 | same | 2,000 file writes plus 3,000 identical log lines: 5,002 nonces all unique | PASS | E-flow.txt |
| DE-E-1<store>-<damage> (88 cases: hosts, secrets, config, run, meta, current marker, index, reminder x flip ciphertext, flip tag, flip nonce, flip magic, truncate 5 bytes, truncate to 20 bytes, empty file, plain JSON after format 2, version byte 2, version byte 0, copy of another role's sealed file) | Fail closed | Read fails with the design 7 text `<store> data cannot be read (damaged or altered). A reset erases all data and is the only way to start again.` (code CORRUPT, or UNKNOWN_VERSION for a version byte other than 1); write attempts refused; damaged file bytes unchanged; every other file unchanged; other stores keep reading | PASS (88/88) | E-failclosed.txt |
| DE-E-130 | Scenario "Plain file after migration" | Plain hosts.json at format 2: error, never migrated by a later unlock, auth.json stays format 2, no temp file | PASS | E-failclosed.txt |
| DE-E-131 | Fail closed (swapped file) | hosts.json and cert/config.json swapped: both error, neither overwritten, other stores work | PASS | E-failclosed.txt |
| DE-E-132 | same | meta.json and current.json swapped: both error | PASS | E-failclosed.txt |
| DE-E-133 | same | Damaged fullchain.pem.enc, or cert.pem.enc copied over it: error with the certificate text; new versions never touch it; cert.pem.enc damage detected by the sealed-file reader | PASS (see TBD 3) | E-failclosed.txt |
| DE-E-134 | Fail closed (higher version) | Version byte 2: UNKNOWN_VERSION, never overwritten, same after lock and unlock | PASS | E-failclosed.txt |
| DE-E-14x (4 cases) | Scenario "Format number edited by hand" | dataFormat 2 to 1, removed, 3, 99: unlock with the correct password fails as WRONG_PASSWORD, state LOCKED, key not loaded, a planted plain hosts.json is not read | PASS | E-failclosed.txt |
| DE-E-14y (6 cases) | same | dataFormat 0, -1, 2.5, "2", null, true: unlock fails (WRONG_PASSWORD or CORRUPT_AUTH), no plain file read | PASS (code NOT ASSERTED, TBD 2) | E-failclosed.txt |
| DE-E-14z | (control) | Unedited auth.json unlocks and data reads | PASS | E-failclosed.txt |
| DE-E-150 to 154 | Logs (QA rulings) | Changed line, middle line removed, two lines swapped, line duplicated, foreign line moved in: that operation reads as the `Log data cannot be read ...` error; pages before the damage still read; other operations and the month index fine | PASS | E-failclosed.txt |
| DE-E-155 | Known limit (cut off the end) | KNOWN LIMIT: lines cut off the end are not detected; the shorter log reads without error (asserted as documented behaviour) | PASS (KNOWN LIMIT) | E-failclosed.txt |
| DE-E-156 | Fail closed | A plain line inside a sealed operation file after format 2: error | PASS | E-failclosed.txt |
| DE-E-160, 161 | Month index (QA re-review) | A changed index line, or a line from another month, fails the listing; other month and operation files fine | PASS | E-failclosed.txt |
| DE-E-162 | Known limit | KNOWN LIMIT: removing or reordering whole index lines is not detected (asserted actual behaviour) | PASS (KNOWN LIMIT) | E-failclosed.txt |
| DE-E-170 | Known limits | KNOWN LIMIT: replacing a file by an older valid copy is not detected | PASS (KNOWN LIMIT) | E-failclosed.txt |
| DE-E-171 | Known limits | KNOWN LIMIT: a deleted file reads as empty (hosts, config, index, run) | PASS (KNOWN LIMIT) | E-failclosed.txt |
| DE-E-180 | Fail closed "shown to the user"; review.md deviation 5 | Damaged reminder state: the text `Reminder data cannot be read (damaged or altered)...` reaches the status bar (`ctx.status`) once per unlock, file untouched, no notification | PASS | E-failclosed.txt |
| DE-E-190 | Fail closed "never treated as empty" | Damaged file of a run in progress: `load`, `activeRun`, `latestRun` and `startRun` all fail with the run text; no second run starts; file untouched | PASS | E-failclosed.txt |
| DE-E-200 | Locked means unreadable | 25 service calls (hosts, secrets, config, logs, certificate store, workflow, cipher) answer LOCKED; with every data file unreadable no EACCES surfaces; the file-read probe records no read, open or stream of any data file; the after-unlock hook while locked does nothing | PASS | E-locked.txt |
| DE-E-201 | same | Every registered channel that needs unlock answers LOCKED through the dispatcher; no data file read | PASS | E-locked.txt |
| DE-E-202 | (probe control) | The probe records a hosts.json read when unlocked | PASS | E-locked.txt |
| DE-E-203 | Design 5: log write while locked | `startOperation`, a line write and `finish` fail as LOCKED, no file created or appended, no temp file | PASS | E-locked.txt |
| DE-E-204 | QA ruling (events while locked not logged) | A failed unlock and lock events change no data file | PASS | E-locked.txt |
| DE-E-210 | QA re-review (no password) | Without a password every store call answers LOCKED and the data folder stays empty | PASS | E-locked.txt |
| DE-E-220 | Rulings (hold) | While locked, the holder's call chain reads and writes hosts, config, logs, certificate data; callers outside the hold and all channels are refused; after release the holder is refused | PASS | E-locked.txt |
| DE-E-221 | Architect: hold expiry | At exactly 2 hours the next access is LOCKED and the key is gone (valid 1 s before) | PASS | E-locked.txt |
| DE-E-222 | Hold end | Hold released while unlocked, then lock: no key kept | PASS | E-locked.txt |
| DE-E-223 | Scenario "Hold expires during a run" | Lock plus 2 h pass during polling: run stops at its saved state (not DONE), app LOCKED; after unlock `resumeRun` finishes it with no second reissue request | PASS | E-locked.txt |
| DE-E-230 | After-unlock hook | `onUnlock` not at app start, not while locked, not after a wrong password, once per successful unlock | PASS | E-locked.txt |
| DE-E-231 | same | Called once after setup, after the migration of a plain file (hosts.json already sealed when it runs); format 2 | PASS | E-locked.txt |
| DE-E-232 | Scenario "Expiry check after unlock" | Expiry checked at unlock (one notification, tray warning, sealed reminder state with today's local date); not at start; second unlock same day: no second notification | PASS | E-locked.txt |
| DE-E-233 | Once-per-day rule | Same day twice: one notification; next local day: one more; state sealed | PASS | E-locked.txt |
| DE-E-234 | Locked tray | LOCKED state event resets the tray to normal in the wiring; `src/main/index.ts` contains that line | PASS (service level only; real tray SKIPPED (manual)) | E-locked.txt |
| DE-E-240 | Change password | Every data file byte-identical (hash map), no data file read during the change (probe + unreadable files), old password fails, new reads everything, data key identical (independent unwrap), folder ids kept | PASS | E-locked.txt |
| DE-E-300 | Final: 10,000-line first page within 500 ms | First page through `LogsService.read`: 2.0, 0.6, 0.5, 0.5, 1.0 ms (max 2.0 ms, limit 500); seal + open 10,000 lines 72 ms (limit 5 s); whole log pages back as 10,000 lines; lines open independently | PASS | E-logs.txt |
| DE-E-301 | Logs "paging as before" | Offsets, limits, `next` only when more remain, cap 200, default 50, path-like id rejected, unknown id empty | PASS | E-logs.txt |
| DE-E-302 | same | Operations newest first with outcome, cursor paging, months newest first, empty month, invalid month rejected | PASS | E-logs.txt |
| DE-E-303 | Redaction unchanged | Secret, URL credentials, ApiKey query value, PEM block, secret as object key and nested, outcome in index: all `[REDACTED]` in independently decrypted lines | PASS | E-logs.txt |

## Defects
None open on 4babad9fe215. Found on the earlier snapshot 4c682ba48660 and fixed since (re-verified here):
- D-DE-E1 (S3): a damaged reminder state stopped the reminder with no message anywhere. Now DE-E-180 passes.
- D-DE-E2 (S2): a damaged run file read as "no run", so `startRun` could start a second run (reissue again). Now DE-E-190 passes.

## TBD / NOT ASSERTED
1. Spec does not state what a status-bar message for a damaged store looks like in the interface; only the service-level text and `ctx.status` call are asserted (UI display SKIPPED (manual)).
2. Error code for `dataFormat` values that are not whole numbers of 1 or more (0, -1, 2.5, string, null, true): design says wrong password; the app reports CORRUPT_AUTH or WRONG_PASSWORD. Only "unlock fails, nothing plain read" asserted.
3. `cert.pem.enc` is written but no service reads it; damage to it is detected only by the sealed-file reader. Spec silent on whether it must be read.
4. Entropy bound: the spec's "above 7.5 bits/byte for files over 256 bytes" cannot hold for perfectly random data below about 370 bytes (expected value is 8 - 255/(2 n ln 2)). The test uses 7.5 from 1 KiB and the expected-value bound minus 0.35 below that.
5. Run key, private key and secret entries use the earlier name-bound format (nonce, ciphertext, tag, no `H6ENC` header) per design 4.4; spec silent. Asserted: no header, decrypts independently with the name as AAD, high entropy.

## Not tested here (SKIPPED (manual))
Real tray icon colour after lock; the status bar text as rendered in the window.

## Mutation controls (scratch copy of src, each restored after the run; `tests/E-mutate.sh`, `E-mutate.mjs`)
All 15 killed (red tests with the mutation, green without). Details in `evidence/E/E-mutate.txt`. Some mutations stop a top-level-await suite from loading, so the count of failing tests is not comparable between rows; each row names at least one specific failing case.
| Mutation | Result | First failing cases |
|---|---|---|
| AAD without role | KILLED | DE-E-011, 006, 007, 232 |
| AAD without line number | KILLED | DE-E-011, 012, 300, 303 |
| Nonce fixed | KILLED | DE-E-020, 021 and 1 more |
| Plain temp file written | KILLED | DE-E-006 |
| Plain file accepted at format 2 | KILLED | 10 cases (plain JSON after format 2, DE-E-130, 14x) |
| Format number not bound to wrap | KILLED | DE-E-010, 14x, 240 |
| Folder id without normalization | KILLED | DE-E-014 |
| Hash key = data key | KILLED | DE-E-013 and 1 more |
| Mode 0644 | KILLED | DE-E-017 and 1 more |
| Index written plain | KILLED | DE-E-002, 006, 011, 012 |
| Reminder written plain | KILLED | DE-E-232, 233, 011, 012 |
| Log message not redacted before seal | KILLED | DE-E-012, 303 |
| Change password rewrites files (deletes secrets.json) | KILLED | DE-E-240 |
| Locked store still reads | KILLED | DE-E-200 and 11 more |
| Hold not expiring | KILLED | DE-E-221, 223 |

## Commands run
- `bash docs/qa/final/snap-hash.sh <repo>` at start and end: 646f8b04003f.
- `rsync -a --exclude /out --exclude /.vitest --exclude /dist <repo>/ $D/` then `cp docs/qa/data-encryption/tests/E-*.ts $D/test/qa/`.
- `TZ=UTC npx vitest run test/qa/E-flow.test.ts` (17), `E-failclosed.test.ts` (118), `E-locked.test.ts` (16), `E-logs.test.ts` (4), each with `--reporter=verbose` into `evidence/E/`.
- `bash docs/qa/data-encryption/tests/E-mutate.sh <second scratch copy>` into `evidence/E/E-mutate.txt`.
- `gitleaks detect --source docs/qa --no-git --redact --config .gitleaks.toml` (exit 0).
