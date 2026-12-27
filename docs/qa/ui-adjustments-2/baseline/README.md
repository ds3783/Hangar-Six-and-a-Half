# ui-adjustments-2 baseline

Rendered-text snapshot of every screen and state taken on the source tree BEFORE the developer starts ui-adjustments-2 (2026-12-19).
Same runner and test as the ui-redesign baseline: `docs/qa/ui-redesign/tests/run-snapshot.sh . <out>`.
Source hash (first 12 hex, `docs/qa/final/snap-hash.sh`): 10a561b6ea84 (identical to the ui-redesign final snapshot, so no source change since).
Determinism: two runs into two directories, `diff -r` identical.
Files: `snapshots/` (94 dumps incl. `_manifest`), `snapshots.sha256`, `src-file-hashes.txt`, `test-inventory.txt` (all test files outside this change).
Compare after development: run again, `diff -r snapshots /tmp/after`. Every difference must map to a decided item of the spec.
