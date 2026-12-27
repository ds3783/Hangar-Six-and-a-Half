## ADDED Requirements

### Requirement: Tests trace to requirements
Every test in the project's own suite (`test/`) SHALL check a behaviour that a requirement or scenario in `openspec/` states. Tests whose subject is a third-party library, the runtime, or the internals of a shared interface component or helper SHALL NOT be kept, unless a scenario can only be checked that way, in which case the test names that scenario.

#### Scenario: Kept test names its source
- **WHEN** a test is kept in the classification
- **THEN** the classification lists the requirement or scenario it checks

#### Scenario: Library or component test removed
- **WHEN** a test only checks how a library or a shared component behaves on its own and no scenario needs it
- **THEN** it is marked delete and removed after review

### Requirement: No scenario loses coverage
Removing tests SHALL NOT leave a scenario that had automated coverage without any test; where a deleted test was the only one for a scenario, a requirement-level test replaces it before the deletion.

#### Scenario: Coverage table
- **WHEN** QA compares the scenario-to-test table before and after
- **THEN** no scenario that had a test has none afterwards

### Requirement: Review before deletion
The developer SHALL write `classification.md` (file, test case, decision keep, delete or merge, reason, source scenario for kept tests) and nothing SHALL be deleted before QA and the architect have approved the list and it is recorded in `review.md`.

#### Scenario: Approval gate
- **WHEN** the classification is not yet approved
- **THEN** no test file is deleted or edited

### Requirement: Duplicate coverage may be merged
When the owner chooses Option A of question 1, several tests that check the same scenario MAY be merged so that the scenario keeps at least one test; risky scenarios keep more than one if the classification says why. The classification is written per file, with every case listed only where it is deleted or merged.

#### Scenario: Merge keeps coverage
- **WHEN** two tests in different files check the same scenario and one is removed
- **THEN** the scenario still has a test and the classification names both

### Requirement: Rulings on QA review
- Counting: "number of tests" is the number of cases `vitest` reports (with `it.each` expanded); classification is per case; before and after, files and cases are reported.
- Scenario scope: all "#### Scenario" entries of the active changes under `openspec/changes/` (not `archive`) plus the assertable bullet items of their "Rulings" sections count as requirements.
- Coverage proof: the "before" column of the scenario-to-test table is generated from the full `vitest` case list of the current `test/` before any deletion, and frozen (the case list and its hash are recorded); the "after" column is generated the same way. For scenarios whose only test is deleted or merged, QA spot-checks by small source mutations (using QA's existing mutation scripts) that the reduced suite still fails. Acceptance needs QA's mutation check to pass.
- Out of deletion scope: `test/helpers` and `test/fixtures` (QA's cases under `docs/qa/` import from them) unless QA confirms in writing. After the reduction QA runs the full QA regression; the result must equal the result before (the 23 known old failures unchanged, no new failure).
- Guards of architecture and safety rules (import boundary, no Electron in tools, window security, repo hygiene scan, production wiring check, sealed file format and tamper checks) are kept by default; deleting one needs the architect's written consent per test with the replacement guard named. Alternatively the PM adds the rule as a scenario first and the normal traceability rule applies.
- A merged test keeps every distinct assertion of the merged tests; the classification lists the kept assertions for each merge row.
- Approval records the hash of `classification.md`; the file is not changed after approval (a change needs a new approval). After the reduction, QA checks that the set of removed cases equals the set marked delete, by differing the `vitest` case lists before and after.
- Evidence of lint, typecheck, `npm test`, build, smoke, package and scan after the reduction is attached to `review.md`.

#### Scenario: Removed set equals marked set
- **WHEN** QA differs the case lists before and after the reduction
- **THEN** the removed cases are exactly those marked delete or merge in the approved classification

#### Scenario: Guard test deletion
- **WHEN** a guard test would be deleted without the architect's written consent
- **THEN** the deletion is refused and the test stays

### Requirement: Rulings on owner answer, architect and QA notes
- Owner decision (2026-12-21): "精简测试 需要按场景合并" — Option A. Requirement functions are counted per scenario; duplicates are merged; library and shared-component tests with no source are deleted.
- "Shared component" or "library" internals means code whose behaviour no spec and no `design.md` states. The project's own core services (dispatcher, JSON store, redactor, SSH service, lock service, data encryption entry) are not such components; judging by directory or file name is not allowed.
- Sources that justify a test: a requirement or scenario of a spec, or a decision recorded in a `design.md`, including its Tests section (for example the migration failure injection points of `data-encryption`). The coverage table counts these too.
- Guards that stay (no whole file deleted; duplicates inside may be merged): import boundary, `redesign/boundary`, no Electron in tools, window security, repo hygiene scan, SSH host fingerprint checks, redaction, lock and secrets, all of `test/data`, JSON store no-loss cases, certificate workflow cases for retry/recovery/unfinished runs, deployment rollback, and regression tests added for registered defects. A merge inside a guard needs a reverse check: the protected rule is broken temporarily and the merged test must fail; the result is recorded in `review.md`.
- Merge rows in `classification.md` name the case merged into and confirm that every assertion was carried over.
- Helpers: a file under `test/helpers` or `test/fixtures` is deleted only when neither `test/` nor `docs/qa` imports it.
- "Mutation checks stay available" means QA's existing mutation checks (the data-encryption groups and the UI groups) are rerun by QA after the reduction and still fail as before.
- Every "Rulings" item counted as a requirement is listed on its own row in the coverage table with the reason it is assertable; QA reviews each row.
- The frozen "before" list records the hashes of `src` and `test`; if another change edits `test/` during the reduction, the list is frozen again before approval.
- The classification names the high-risk scenarios that keep more than one test, at least: sealing and tamper detection, migration failure points, unlock and password, certificate deployment and rollback, and host key verification.

#### Scenario: Merge note
- **WHEN** a case is merged into another
- **THEN** the classification row names the target case and lists the assertions carried over

#### Scenario: High-risk scenarios keep several tests
- **WHEN** QA checks the classification
- **THEN** the named high-risk scenarios each keep more than one test, or the classification says why one is enough

### Requirement: Rulings on architect design
- The context bridge is not a guard: `test/context-bridge.test.ts` is judged by `design.md` 3.2 (its second case, forwarding to the real service set later, stays unless another kept case fails when forwarding breaks; its first case has no source and is deleted).
- Decisions follow the fixed order of `design.md` 3.1; "duplicate" means two cases that fail for the same reason when the same rule in the code is broken (different rejection reasons, failure points or states are not duplicates).

#### Scenario: Context bridge cases
- **WHEN** the classification covers `test/context-bridge.test.ts`
- **THEN** the forwarding case is kept (or replaced by a named case that fails when forwarding breaks) and the pass-through case is deleted

### Requirement: Owner decision on option (b) and a rare-test tier
Owner decision (2026-12-21): "b 放宽重复的认定 每个场景 只 测试 大概率可能出现的输入, 小概率的场景 完成1-2次测试后, 可以标记为 默认跳过, 只在必须的时候才拿出来测试。否则现在每次回归测试跑那么多, 浪费时间和算力。"
- Default tier: for each scenario the default run (`npm test`) keeps the tests of the inputs that are likely to occur. Duplicates of the same likely input are merged as in option (b) of `questions.md`.
- Rare tier: tests of unlikely inputs and edge cases are marked as rare and are skipped by the default run. A test may be marked rare only after it has passed at least twice (once when written or kept, once in a later full run); the classification records this for each marked test. Rare tests are not deleted.
- Rare tests run through one named command (for example `npm run test:rare`; the exact mechanism is fixed in `design.md`), when the code of their area changes, in QA's final run of a change on its frozen snapshot, and on request. The developer's ordinary iterations run only the default tier.
- Guards of architecture and safety rules, high-risk scenarios (sealing and tamper detection, migration failure points, unlock and password, certificate deployment and rollback, host key verification) and regression tests of registered defects stay in the default tier.
- The report to the owner gives both counts: default tier and rare tier, with the time of each run.

#### Scenario: Default run skips rare tests
- **WHEN** `npm test` runs
- **THEN** the tests marked rare are skipped and reported as skipped, and every scenario still has at least one test in the default run

#### Scenario: Rare tier on demand
- **WHEN** the rare command runs
- **THEN** all rare tests run and pass on the current code

#### Scenario: Marking needs two passes
- **WHEN** a test is proposed as rare
- **THEN** the classification shows two recorded passes, or the test stays in the default tier

### Requirement: Slow guard case and measured time
The goal of the rare tier is a shorter default run. The classification reports the measured wall time and summed time of the default run before and after. The gitleaks case of `test/repo-hygiene.test.ts` MAY move to the rare tier because `npm run scan` runs the same scan in the gate, but only with the architect's written consent recorded in `review.md`; the other slow cases (certificate workflow, data migration failure points) stay in the default tier as high-risk.

#### Scenario: Measured time reported
- **WHEN** the reduction is finished
- **THEN** the report shows wall time and summed time of the default run before and after, measured on the same machine

### Requirement: Rulings on QA review of the rare tier
- Acceptance of a change needs both runs on its frozen snapshot: the default run with 0 failures, and the rare run with 0 failures and 0 skipped. Both counts, skips and times go into the test report. A result from the default run alone is not "pass".
- Marking is machine-readable and fixed in `design.md` (one wrapper function with an environment switch or a title prefix; no bare skip). In the JSON report of the default run a rare test shows as skipped, never as missing, and does not count as coverage in the "after" column of the coverage table. The rare command does not depend on local state and runs on the frozen snapshot.
- Two recorded passes per rare test: the classification gives snapshot hash, command, result and date for each; the first may be the frozen before-list, the second is a full run after marking. QA also runs the rare tier once himself. A test without both records stays in the default tier.
- Mutation checks run on both tiers: in the default tier every sole default test of a scenario, all guards and the high-risk groups must still turn red under QA's existing mutations (the rare tier does not cover for them); for demoted edge cases a sample of mutations must turn the rare run red. Each tier reports killed and survived.
- Every case marked rare has a one-line reason (why the input is unlikely, how small the impact is), approved with the classification by QA and the architect. The classification names, for each demoted case, the default-tier case that covers the likely input of the same scenario. Guards and high-risk scenarios are never marked rare, shown per row.
- The rare tier is forced only in QA's final run of a change and on demand; the earlier idea of running it whenever the code of its area changes is advisory only (no mapping is maintained).
- The report gives the time of the default run before and after and of the rare run, same machine and command, with the timing line of the `vitest` output.
- The mechanism must not change `include` or `exclude` patterns, add global setup that affects `test/qa`, or touch `test/helpers` and `test/fixtures`; QA's cases run unchanged with their explicit paths and are not tiered.

#### Scenario: Skipped, not missing
- **WHEN** the default run's JSON report is read
- **THEN** every rare test appears with status skipped

#### Scenario: Both runs needed for pass
- **WHEN** QA finishes the final run
- **THEN** the report holds the default run with 0 failures and the rare run with 0 failures and 0 skipped
