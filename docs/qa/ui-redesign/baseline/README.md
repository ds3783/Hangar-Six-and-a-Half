# ui-redesign baseline

Rendered-text snapshot of every implemented screen and state, taken before the redesign (spec `ui-theme`, requirement "Verification method" (b)).
Details of what was captured, provenance hashes and the not-captured list are in `BASELINE.txt`.

## Files

- `snapshots/<screen>__<state>.txt` and `snapshots/_manifest`: the baseline dumps (94 files).
- `snapshots.sha256`: sha256 of every dump. `src-file-hashes.txt`: sha256 of every file under `src/` plus `package.json` at baseline.
- `test-inventory.txt`: path and sha256 of every test file under `test/` and `docs/qa/*/tests/` at baseline.
- `../tests/baseline-text.test.tsx`: the snapshot test. `../tests/run-snapshot.sh`: runner.

## Re-run after the redesign and diff

From the repository root (the repo is only read, never written; the runner works in a scratch copy):

    docs/qa/ui-redesign/tests/run-snapshot.sh . /tmp/ui-after
    diff -r docs/qa/ui-redesign/baseline/snapshots /tmp/ui-after

The runner copies the workspace (without `out`, `.vitest`, `dist`) to `/tmp/qa-hangar-snap.*`, puts `ui1-harness.ts`, `ui3-harness.ts`, `partA-harness.ts` and the test under `test/qa/`
there, and runs `TZ=UTC BASELINE_OUT=<out> npx vitest run test/qa/baseline-text.test.tsx`. `TZ=UTC` is required. The test needs `BASELINE_OUT` and fails without it.
Do not run the output into `baseline/snapshots` itself; keep the baseline untouched.

Reading the diff: every differing line must map to a decided item of the spec. Expected categories: new copy buttons (extra `button | "Copy ..."` lines),
the RESET button disabled state, new dialog behavior, renamed class in the `# meta: statusbar class` lines, text of the product name. A state that disappears
(file missing in the new run) or a changed `# state` list means the test and the UI no longer line up and needs a look. If the redesign changes a selector the test relies on
(for example a button name), the test fails instead of silently skipping: adjust the selector, then explain the change in the diff review.

Determinism check: run the command twice into two directories and `diff -r` them (done at baseline: identical).

## Other checks that use this baseline

- Source unchanged since baseline (before the redesign starts): recompute the hash given in `BASELINE.txt`.
- Test tree diff: regenerate with
  `( find test docs/qa -type f \( -path 'test/*' -o -path 'docs/qa/*/tests/*' \) ! -path 'docs/qa/ui-redesign/*' | LC_ALL=C sort | while read f; do shasum -a 256 "$f"; done ) > /tmp/inv-after.txt`
  and `diff docs/qa/ui-redesign/baseline/test-inventory.txt /tmp/inv-after.txt`.
