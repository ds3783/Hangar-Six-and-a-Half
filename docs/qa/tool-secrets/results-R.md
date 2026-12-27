# QA results: tool-secrets, retest round 1 (group R)

Snapshot under test (identical at start and end of this run; all hashes recomputed): src `672b36a90b1a8c4f`, test `96fb1a201cc6b395`, scripts `13adda547641bebc`, merged `67e9bfe4c01c7423`, snap id `ba054f8b0f47`, README.md `2e34422ffb87d1ca`, architecture.md `066eaafc6ef105fe`. Round 1 snapshot was merged `3e0cb0635a246174`.
Expected results: `openspec/changes/tool-secrets/specs/tool-secrets/spec.md` (Rulings on delivery, Rulings on QA review of the delivery). Migration fixtures are hand-built (frozen old code path not available; accepted). Real keychain, real old installations, packaged app start: not run (manual).
Real repo written only under `docs/qa/tool-secrets/`. Tests in `tests/` (canonical), run in a fresh scratch copy under `test/qa/`. Evidence: `evidence/R/`.

## Totals

- All own suites on the new snapshot (15 files + one inventory test): 214 tests, 214 pass, 0 fail (`evidence/R/full-run-verbose.txt`, `full-run.json`).
- Round 1 comparison: S 69 test functions (round 1: 68 pass + 1 observation test, 58 case IDs) now 69 + 22 new = 91 pass; M 95 test functions -> 119 (+24: TS-M-004b +1, TS-M-036 one test replaced by 13 = +12, TS-M-210t and 210u +2, TS-M-114 +9); G-shape 3 -> 3; R-channels 1 new. Everything that was green is green. The only round 1 tests that changed outcome: TS-M-004, TS-M-036 (assertion rewritten to the new spec; the old assertions fail now, as they should: they asserted the old behaviour), TS-M-210s (rewritten), TS-S-019 (assertion on `last4.length` replaced by code point count).
- Defects: none new. D-TS-M2, D-TS-M1 (spec change), D-TS-S1 verified fixed. D-TS-G1 accepted (docs-check lists `docs/design-prompt.md` as the only stale text, expected). D-TS-G2 verified done.
- Mutations: 7 applied this round, 7 killed (1 survived first, killed after the test gap was closed with TS-M-114).

## Cases

| ID | Spec ref | Expectation | Result | Evidence |
|---|---|---|---|---|
| TS-M-036 [namecheap, cloudflare] | Rulings on QA review of the delivery: "old name is deleted only when the new name reads back equal ... a damaged new value never wins" | write layer stores a wrong value at the new name: item listed, old kept (correct); next unlock without the fault rewrites the new name from the old value, old removed, other credential untouched, cert channels work | PASS x2 | full-run-verbose.txt |
| TS-M-036b x2 | scenario "New name holds a wrong value" | wrong value at the new name found at the second unlock with the old key present: new rewritten from old, old removed | PASS x2 | same |
| TS-M-036c x2 | same + "no loss" | fault persists over 3 restarts (append mode and replace mode alternating): after every unlock old name retained with the correct value, never a damaged value alone, cert answers NOT_CONVERTED; then a good write converts | PASS x2 | same |
| TS-M-036d x2 | same | failed read-back, then a good write in the same process after lock/unlock: converted | PASS x2 | same |
| TS-M-036e x2 | same + stop position | crash right after the wrong value was written (new-written), restart without fault: old right value wins; a third unlock changes no byte of secrets.json | PASS x2 | same |
| TS-M-036f x2 | same | the fault is only on the read-back `get` (the write is fine): item failed, old kept, next unlock converts | PASS x2 | same |
| TS-M-036g | same | Namecheap new wrong + Cloudflare new equal to old: Namecheap rewritten, both old names removed | PASS | same |
| TS-M-004 (changed) / 004b | same | both names present, readable, different: old value is the source, new rewritten; equal: new kept, old deleted (round 1 asserted "new wins": superseded by the later ruling) | PASS | same |
| TS-M-210 | Rulings on delivery | inside the window every core channel, tool channel and direct service call answers MIGRATING with the existing text, auth status migrating true | PASS | same |
| TS-M-210s (rewritten) | Rulings on delivery + scenario "Tool channel during the window" | production wiring (lock guard): all 15 cert actions and `core:hosts:list` and 8 direct service calls answer MIGRATING with the existing text; after a successful window the tool answers normally | PASS | same |
| TS-M-210t | same, "after the window ... held, failed or its check failed" | failed item / thrown check (secrets read throws) / hold: all 15 cert actions answer NOT_CONVERTED with the exact sentence while `core:hosts:list` works (no longer MIGRATING) | PASS | same |
| TS-M-210u | same | one unlock: MIGRATING while the window runs, NOT_CONVERTED right after it ends with a failed item | PASS | same |
| TS-M-211..214, 021..038, 300..305, 310..316, 400..404, 600..602 | unchanged from round 1 | as in `results-M.md` | PASS | same |
| TS-M-100..113 | design 3.5 stop positions | see table below | PASS | evidence/R/notes.txt |
| TS-M-114 (new) x9 | design 3.5 meaning of each position | on-disk state AT the crash: new-written / verified / before-old-removed: both names present with the right value; after-old-removed: old absent, new present; configuration still v1 for key points, v1 before-write and v2 after-write | PASS x9 | same |
| TS-R-S01..S09 x2 providers | "Last four characters are taken by whole characters (code points), never starting in the middle of a surrogate pair"; scenario "Last four with emoji" | value ending in two emoji plus x (`i`+2 emoji+`x`), ending in one emoji, BMP only (Cyrillic, CJK), exactly 12 BMP characters, more than 12 ASCII, four emoji, emoji only at the start, emoji inside the last four, combining marks: `last4` equals the last four code points, no lone surrogate at either end, `getConfig` shows the same text, stored value untouched | PASS x18 | same |
| TS-R-S10..S12 | same | explicit value check; sweep of lengths 12..40 mixing BMP and emoji (29 values): last four never begin or end inside a pair; the status after `getConfig` equals the write answer | PASS x3 | same |
| TS-R-S13 | NOT ASSERTED | spec silent on whether the 12-character threshold counts UTF-16 units or code points. Observed: 10 code points / 11 units gives "set" without last four; 10 code points / 12 units gives last four `gh` + 2 emoji. Tests S01..S09 use values of 12 or more in both countings | OBSERVATION | full-run-verbose.txt (R-OBS line) |
| TS-S-019 (changed) | same | observation test now asserts four code points and no lone surrogate | PASS | same |
| TS-R-C01 | brief item 6 | channel inventory: 32 channels, 15 `tool:cert:*`, no `core:secrets:*`, no slots channel | PASS | evidence/R/channels.txt |

Ten stop positions (round 1 rows reproduced, all PASS, restart + unlock + second restart changes no byte): rows 1..10 are recorded in `evidence/R/notes.txt` (`STOPROW` lines): new-written nc/cf, verified nc/cf, before-old-removed nc/cf, after-old-removed nc/cf, config before-write, config after-write. QA-edge (v1 configuration plus injected read failure in the check): TS-M-300..302 PASS (NOT_CONVERTED, no "damaged/reset" text anywhere).

## Gates (copy without QA files, `evidence/R/gate-*.log`, `gate-exits.txt`)

| Gate | Result |
|---|---|
| npm test | 53 files, 766 tests pass (round 1: 763; +3 project tests added by the developer for the fixes) |
| lint, typecheck, build, smoke, package | all exit 0; smoke shows set-password screen, setup, wrong password, unlock, tool `cert` |
| capture | exit 0, 64 PNG, `CAPTURE.txt` 0 MISMATCH; compared with round 1 `evidence/G/screens-own` (fuzz 3%): 58 byte-identical, 6 differ by 0 to 19 pixels (`cert-run-running-light` 19 px, `logs-dark` 7 px, others 0 px at 3%): spinner animation and anti-aliasing, the same class as round 1 (round 1 differing set was not identical to this set, which is normal for animation). No difference in any Configuration or Settings image (those 4 are byte-identical). I did not re-crop the 2 images this time. |
| npm run scan | exit 0, no leaks (28.4 MB) |
| baseline text dumps | 98 dumps written, 79 pass / 4 skipped / 1 expected failure (`inventory ... settings-secrets` group no longer exists). Dumps are byte-identical to round 1 (`diff -r` empty); against `data-encryption/baseline`: 69 identical, 28 changed, 4 removed, 0 new, 0 undecided: same as round 1 |
| old QA regression, adapted copies (`run-adapted.sh`) | 1170 collected: 1138 pass, 28 fail, 4 skipped. The 28 failing test names equal round 1 exactly (`comm`: 0 new, 0 gone) = 23 known + 5 stale UA3. (A first run with 29 failures was my copy lacking `docs/qa/ui-redesign/baseline`: ENOENT in `B-main-process`; rerun with that folder: 28.) |
| `run-extra.sh adapted` (data-encryption suites + C-ui, R-request, U3-ui) | 377 pass, 1 skipped, 1 file failed to load: identical to round 1 |
| flake, 5 project test files x5 (`tool-secrets`, `tool-secrets-channels`, `tool-secrets-upgrade`, `cert-credentials`, `accounts`) | 74 tests, 5 of 5 runs pass (round 1: 71 tests) |
| `G-docs-check.sh` | 16 PASS; one FAIL: `docs/design-prompt.md` stale Secrets-tab text = D-TS-G1, accepted out of scope by PM. README and architecture.md unchanged hashes |
| gitleaks on `docs/qa/tool-secrets` | no leaks (`gitleaks-pre.log`; final run below) |
| D-TS-G2 | `docs/qa/ui-redesign/screens` holds no `secrets-light/dark.png` (only `set-password-existing-secrets-*`, a different scene) and has `status-upgrade-failed-light/dark.png`: done |

## Source change sanity (item 6)

Files newer than the round 1 report: `src/tools/cert/upgrade.ts`, `src/main/core/secrets.ts`; tests `test/tool-secrets.test.ts`, `test/data/tool-secrets-upgrade.test.ts`, `test/helpers/tool-wire.ts`; spec/design/tasks/review. No other file under src, test, scripts changed (find with `-newer`). Behaviour by running: only the key move (old value is the source) and the last-four computation differ; channel inventory 32 / no new channel; texts unchanged in all asserted exact-text cases (NOT_CONVERTED, MIGRATING, status bar conversion sentence, status lines); dumps and screenshots unchanged. M1 needed no source change (the lock guard already answers MIGRATING; the spec was changed). Nothing unexpected.
Observation, not a defect: if a key move fails at "old name not deletable" and the new name already holds the correct value, nothing can overwrite the new name with a stale value, because cert channels (including setCredential) answer NOT_CONVERTED until the conversion succeeds. So the new rule (old value wins) cannot overwrite a value the user saved after the move.

## Mutations (scratch copy of the source, tests as in `tests/`; outputs `evidence/R/mut-*.txt`)

| Mutation | Result |
|---|---|
| M2 old behaviour (`same = true` when the new name merely reads, delete old) | KILLED: 12 failed (TS-M-004, 036 x2, 036b x2, 036c x2, 036d x2, 036e x2, 036g) (`mut-M2-old-behaviour.txt`) |
| M2 read-back comparison removed | KILLED (9) |
| M2 old deleted whenever the new name exists (no comparison, no rewrite) | KILLED (13) |
| M2 "before-old-removed" point moved after the delete | SURVIVED first (restart-only assertions); test gap closed with TS-M-114 (state at each position): KILLED (2) |
| M1 lock guard answers LOCKED instead of MIGRATING | KILLED (3) |
| M1 cert handler answers MIGRATING instead of NOT_CONVERTED | KILLED (20) |
| S1 revert to `value.slice(-4)` | KILLED: 12 failed in S-lastfour and TS-S-019 (`mut-S1-slice-minus4.txt`) |

7 applied, 7 killed (the hook-move one after the added test). The round 1 mutation sets (S 31, M 32, G) were not re-run: the source differs only in the two files named above.

## NOT ASSERTED (TBD)

- 12-character threshold counted in UTF-16 units or code points (TS-R-S13).
- Lock screen note text during the conversion window (round 1 TBD, unchanged).
- Real keychain, real old installation, packaged app start: manual.

## Commands

- Scratch: `D=$(mktemp -d /tmp/qa-hangar-ts-R-XXXX); rsync -a --exclude /out --exclude /.vitest --exclude /dist <repo>/ $D/`; tests copied to `$D/test/qa/`; `cd $D && TZ=UTC npx vitest run test/qa --reporter=verbose --disableConsoleIntercept`.
- Mutation copy: second scratch, `node-modules` symlinked; one source edit per run (`/tmp` helper script, not kept), run `M-gate M-convert2 M-check M-convert M-stops` or `S-lastfour S-rules`.
- Gates: `npm test`, `npm run lint|typecheck|build|smoke|package|capture` in a copy without `docs/qa`; regression: `bash tests/adapted/run-adapted.sh <copy> <prefix>`, `run-extra.sh <copy> <prefix> adapted`, `run-snapshot.sh <repo> <out>`; docs: `bash tests/G-docs-check.sh <repo>`; `gitleaks detect --source docs/qa/tool-secrets --no-git --redact`.
