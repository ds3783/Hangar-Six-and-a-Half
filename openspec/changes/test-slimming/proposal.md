# Change: test-slimming

## Why
The owner (2026-12-21): "704个测试 太多了, 需要精简, 只保留针对 需求功能的测试, 针对 依赖库和公共组件的测试应该删掉".

State today (counted by this PM with a script over `test/`; `vitest` reports 704 because of parameterised cases): `test/cert` 10 files, `test/data` 6, `test/redesign` 4, `test/ui` 11, plus 18 files directly in `test/`. Some files test generic code rather than a requirement, for example `test/redesign/styles.test.ts`, `test/ui/password-field.test.tsx` and `test/ui/shell.test.tsx` (shared interface pieces), `test/redesign/dock-icon.test.ts`, `test/notify.test.ts`, `test/context-bridge.test.ts` and `test/dispatcher.test.ts` (plumbing). Whether each one really has no requirement behind it is for the review to decide, not for this PM to guess.

## What
- Define the rule for the project's own test suite (`test/`, run by `vitest`): a test stays only if it checks a behaviour required by a scenario or requirement in `openspec/` (`openspec/changes/*/specs` and `openspec/specs`). Tests that check a dependency library (ssh2, Electron, React, Node, scrypt and the like) or the internals of a shared interface component or helper stay out, unless they are the only way a requirement is checked.
- The developer classifies every test file and every test case (keep, delete, or merge into a requirement-level test), citing the requirement or scenario for each kept test, and writes the list to `classification.md` in this change. QA and the architect review the list before anything is deleted.
- After deletion, every scenario that had a test before still has at least one test; mutation checks stay available for the data-encryption rules.

## Out of scope
QA's own cases and evidence under `docs/qa/` (QA keeps and prunes them); application code; the gates other than the unit tests (lint, typecheck, build, smoke, package, capture, scan).

## Acceptance
`classification.md` exists and is approved by QA and the architect; the deleted tests are exactly those marked delete; no scenario loses its last test (QA checks with a scenario-to-test table); the full gate still passes; the owner is told the new test count.
