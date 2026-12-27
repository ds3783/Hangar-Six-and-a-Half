# host-page-redesign test report (2026-12-27)

## Verdict: 通过

D-HPR-1 and D-HPR-2 are closed. Re-check scope: review items 23 to 26 and the project tests.

Snapshot: src 0300efecd25e7d88, test fa3b7aabb40aa009, all 56d7e7d1cf3ea67a (`evidence/recheck-snapshot.txt`).

- `TZ=UTC npm test`: 63 files, 1270 tests passed (`evidence/recheck-npm-test.log`).
- Type check and lint: exit 0 (`evidence/recheck-gates.log`).
- QA scenarios: 31 passed (`evidence/recheck-scenarios.log`).

| Review item | Result | Evidence |
|---|---|---|
| 23 redaction of the secret field | closed: the field shows `[REDACTED]` in place of the secret, for create and update | project test in `test/data/host-page-storage.test.ts` |
| 24 D-HPR-1 | closed: the page says nothing was stored, neither connection nor deployment settings, then the reason | HPR-06 add and edit |
| 25 D-HPR-2 | closed: the margin rule is gone; badge position matches the mockup within 1 px | `evidence/recheck-D-HPR-2-app.png` against `evidence/D-HPR-2-mockup.png` (developer's new screenshot) |
| 26 secret cannot be removed | closed: removal succeeds, dialog closes, list is read again, deployment settings removed, leftover removed at next unlock | HPR-26, HPR-28 |

Still not verified: a real Electron run, packaging, smoke start and screenshot capture (developer's scope); real keychain; real hosts; the button bar while scrolling. The screen comparison of the first round was by eye on reduced images.

## First round (before the fixes, result 不通过)
### Snapshot

Handed over: src 5cc3157fcdf32953, test 43c8189ea02f74e9, all c6e9cc7c917e806b. The source changed at 20:17 (review item 23: field values are redacted too). Final runs are on src 8669dcbf0085bf60, test f7a265020dd46fcb, all 7da33e93ff25c48e (`evidence/snapshot.txt`).

### Results

- `TZ=UTC npm test`: 63 files, 1266 tests passed (`evidence/npm-test.log`).
- Type check and lint: exit 0 (`evidence/gates.log`).
- QA scenarios: 28 passed, 2 failed, both HPR-06 (`evidence/scenarios.log`).
- Screen comparison: all 59 pair images viewed, light and dark. One difference not in R1-R11 (D-HPR-2). R1-R11 fall within what the spec allows (R6, R10, R11 come from how the images were taken).

### Defects

### D-HPR-1 (S3): a failed connection save does not say which part was not stored

- Spec: "A part cannot be stored": the page says which part was not stored.
- Steps: open Add host or Edit host; make `hosts.json` unwritable (`chflags uchg hosts.json`); press "Save host".
- Expected: the sub-page stays, values are kept, the page says which part was not stored.
- Actual: the sub-page stays, values are kept, a retry makes one host, but the page shows only `EPERM: operation not permitted, rename '<data folder>/.<hex>.tmp' -> '<data folder>/hosts.json'`.
- Evidence: `evidence/scenarios.log`, lines "HPR-06 add/edit: page shows".

### D-HPR-2 (S3): Run tab host cards: the status badge is offset from the mockup

- Spec: "Comparison": only the listed kinds of difference may remain.
- Steps: compare RunPaused (any state with a host result card) with its mockup.
- Expected: after "web-1:" the badge follows one space later, with no margin.
- Actual: the badge starts about 4 px further right. The app adds `margin: 0 4px` to `.h6 .hostcard .badge`; the mockup badge has no margin. Not listed in `review.md`.
- Evidence: `evidence/D-HPR-2-mockup.png`, `evidence/D-HPR-2-app.png` (same scale).

### Not a defect, needs a product decision

The spec does not say what happens when `secrets.json` cannot be written during a removal. Observed (HPR-26): the host has already left the list, the request answers INTERNAL with the raw EPERM message, and the leftover secret is removed at the next unlock. From the code only (not run in the UI): the removal dialog shows that error and the list is not reloaded.

### Not verified

- A real Electron run, packaging, smoke start and screenshot capture (developer's scope); real keychain; real hosts.
- The button bar staying in place while the sub-page scrolls (only the style rule was read).
- The comparison was by eye on reduced images; a difference of a few pixels can be missed. Only the Run tab host card was enlarged.
