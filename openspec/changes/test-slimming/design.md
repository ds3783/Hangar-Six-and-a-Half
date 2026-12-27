# Design: test-slimming

## 1. Context

Sources read: `proposal.md`, `specs/test-suite/spec.md` (including "Rulings on owner answer, architect and QA notes"), `tasks.md`, `questions.md` of this change; the list of the 49 test files under `test/` with their declared case counts; the case titles of `test/dispatcher.test.ts`, `context-bridge.test.ts`, `notify.test.ts`, `json-store.test.ts`, `tool-loader.test.ts`, `ssh.test.ts`, `redactor.test.ts`, `test/cert/ssh-file.test.ts`, `test/ui/password-field.test.tsx`, `shell.test.tsx`, `test/redesign/styles.test.ts`, `dock-icon.test.ts`; `src/main/context-bridge.ts` usage; `vitest.config.mts`.

No application code, no dependency, no stored data changes. This document is the basis on which the architect approves or rejects `classification.md`. It was written without comparing every case with every scenario; that comparison is the classification itself.

## 2. Facts that shape the design

- `vitest` runs `test/**` and `src/**` test files only. Files under `docs/qa/` are not run by it, but they import 13 helper files from `test/helpers/`.
- Declared cases (lines starting a case) under `test/` number 658; `vitest` reports 704. The difference is assumed to come from parameterised cases (unverified).
- The owner chose merging per scenario (Option A in `questions.md`).
- `src/main/context-bridge.ts` is not Electron's context isolation. It hands tools a session object and a cipher object before the real services exist and forwards to them once they are set. The window isolation rules are checked by `test/window-security.test.ts`.

## 3. Decisions

### 3.1 What decides the fate of a case

Each case gets exactly one decision, taken in this order:

1. It is in a guard group of section 3.2: keep, or merge inside the same group under the conditions of section 3.3.
2. It has no source (a requirement or scenario of a spec, a decision of a `design.md`, or an entry of a `design.md` Tests section): delete.
3. It has a source and every one of its assertions already exists in another kept case that would fail for the same reason: delete, or merge into that case when an assertion is missing there.
4. It has a source, checks a likely input, and another kept case checks a likely input of the same source: merge the two (owner decision on option (b): one scenario keeps the tests of its likely inputs, not one per variation of data).
5. It has a source and checks an unlikely input under the criteria of section 3.6: rare tier. It is not deleted.
6. Otherwise: keep in the default tier.

The subject of the decision is the behaviour a case asserts, never the folder or name of the file, and never the module under test. A case about a project core service (dispatcher, JSON store, redactor, SSH service, lock service, data cipher) is judged by rules 2 to 6 like any other.

Under rule 3 two cases are duplicates only when breaking the rule in the code would make both fail for the same reason. Under rule 4 two cases may be merged although they would fail for different data, as long as both are likely inputs of one source and every assertion is carried over. Different refusal reasons, different failure points and different states of one scenario stay separate cases; an unlikely one among them goes to the rare tier by rule 5.

Rejected: a target number of tests (the count would then decide instead of the rule); one test per scenario without exception (a scenario such as "migration survives an interruption" stands for fifteen distinct failure points).

### 3.2 Guard groups

A guard group protects a rule whose breach is a security defect, a loss of data or a break of the architecture. No file of a guard group is deleted as a whole, and the number of distinct rules checked in a group does not go down.

| Group | Files | Rule protected |
|---|---|---|
| Dependency direction | `test/import-boundary.test.ts`, `test/redesign/boundary.test.ts`, `test/tool-electron-ban.test.ts` | tools do not import Electron or the shell; shared UI does not import the renderer |
| Window security | `test/window-security.test.ts` | context isolation, sandbox, content security policy, accepted URLs and accepted channel names of the window |
| Repository hygiene | `test/repo-hygiene.test.ts` | no secret, real domain or real address in the repository |
| Host key verification | cases of `test/ssh.test.ts` about a missing stored fingerprint, a different fingerprint, the check through a jump host, the exact comparison, and the timeout | no command or upload reaches an unverified host; an operation cannot hang |
| Redaction | `test/redactor.test.ts`, and the dispatcher case about error messages passing through the redactor | no secret in logs or error messages |
| Lock and keys | `test/auth.test.ts`, `test/auth-channels.test.ts`, `test/secrets.test.ts`, the dispatcher cases about guards running before the handler and about unknown channels | locked data is not reachable; a wrong password opens nothing |
| Data at rest | every file under `test/data/` | sealed format, gate, migration failure points, tamper detection |
| No loss in the JSON store | cases of `test/json-store.test.ts` about an interrupted write, a damaged file that is not overwritten, concurrent modifications, a failing modification | stored data survives a crash and a damaged file is never replaced silently |
| No second order | cases of `test/cert/workflow.test.ts` about retry, resume and an unfinished run | a reissue is not sent twice |
| Deployment rollback | cases of `test/cert/ssh-file.test.ts` in which a step fails and the old files are restored, and the backup mode case | a failed deployment leaves the host serving the old certificate; a key backup is never readable by others |
| Regression of registered defects | `test/data/review-fixes.test.ts`, `test/data/qa-fixes.test.ts`, and any case whose title or comment names a registered finding | a defect that occurred does not return |

Inside a guard group only the strict duplicate rule applies (rule 3 of section 3.1); the relaxed merge of rule 4 is not used there. No case of a guard group goes to the rare tier, with one exception consented to by the architect: the case "the repository is clean" of `test/repo-hygiene.test.ts`, which scans the whole repository with the same scanner, rules and arguments as `npm run scan`. Conditions of the consent: `npm run scan` stays a step of every gate and of QA's final run; the pre-commit hook keeps scanning staged files; every other case of that file (scanner installed, scanner finds a planted token, address and host rules, ignore rules, commit hook) stays in the default tier. If `npm run scan` is ever removed from the gate or changed to scan less, the case returns to the default tier in the same change.

`test/context-bridge.test.ts` is not a guard group (correction of the architect's first review note). Its second case checks that a hold or cipher object a tool captured at registration reaches the real service set later. It is kept unless the classification names another kept case that takes a hold from a tool through the real wiring and would fail if that forwarding broke; its first case (pass-through before a service is set) has no source and is deleted.

### 3.3 Merging

- A merge row names the target case and lists the assertions carried over. An assertion that is dropped is listed with the reason.
- Parameterised tables are the preferred form of a merge when the cases differ only by input: each row of the table still fails on its own.
- A merge inside a guard group needs a reverse check: the protected rule is broken in a scratch copy of the code, the merged case must fail, and the result is recorded in `review.md`. The scratch change is never left in the working tree.
- A merge never joins cases of two guard groups, and never moves a guard case into a file outside its group.

### 3.4 Helpers and fixtures

A file under `test/helpers` or `test/fixtures` is deleted only when no file under `test/` and no file under `docs/qa/` imports it. Helpers are not edited to drop exports that QA files still use.

### 3.5 Counting

All counts in `classification.md` and in the report to the owner are the numbers `vitest` reports (a parameterised row counts as one). The frozen "before" list is taken from a `vitest` run of the frozen tree.

Counts are given per tier: default tier, rare tier, and their sum. A rare case does not count as coverage of a source row in the default tier.

### 3.6 Rare tier

**Marking.** One wrapper in a new file `test/rare.ts` (not under `test/helpers`, and not matched by the test file patterns, so it is not collected as a test file). It exports a case form and a group form, both built on the runner's conditional skip: the case or group is skipped unless the environment variable `H6_TEST_RARE` is `1`. A rare case is written with the wrapper in place of the plain case function; its title is unchanged, so it compares with the frozen list by name. A parameterised table is demoted as a whole through the group form. A bare skip, a skip by title pattern and a focused case are not used anywhere under `test/`.

The installed runner (`vitest` 5.1.2) declares the conditional skip in its type declarations (checked by search in `node_modules/vitest/dist`); that a conditionally skipped case appears with status skipped in the JSON report is to be confirmed by the developer in the first marked run and recorded in `review.md`.

**Commands.** `npm test` is unchanged (`vitest run`): rare cases are reported as skipped. A new script `test:rare` sets `H6_TEST_RARE=1` and runs `vitest run`: it runs both tiers, so nothing is skipped and its result is the complete result. No other script changes; `vitest.config.mts` (patterns, setup) is not edited; nothing under `test/helpers`, `test/fixtures` or `docs/qa` is edited.

Rejected: a separate folder or runner project for rare cases (moves cases out of their files, changes the names in the frozen list and the patterns QA relies on); selecting by title pattern or tag (a renamed case leaves its tier silently, and the selection lives outside the case); a command that runs only the rare cases (needs a second selection mechanism; the full run costs about as much as the default run did before this change and gives the result QA needs, 0 failed and 0 skipped).

**When the full run is required.** QA's final run of every change on its frozen snapshot, and on request. A failing rare case blocks acceptance like any other. Advisory, not enforced: the developer runs it before handing over a change that edits a file with rare cases, the code they exercise, or `package-lock.json`.

**Which cases may be rare.** All of the following hold:

1. The case is not in a guard group (section 3.2, with its one exception), not a regression test of a registered defect, and not in a high-risk theme named by the spec (sealing and tamper detection, migration failure points, unlock and password, certificate deployment and rollback, host key verification).
2. Its source row keeps at least one default-tier case that checks a likely input; the classification names that case.
3. The input or state is unlikely in the owner's use of the app, for one of these reasons, written in the row: a boundary value of an accepted range; a malformed or undocumented answer of an external service, while a documented failure of the same kind stays in the default tier; a combination of options the owner's configuration does not use; a further row of a table whose representative row stays in the default tier.
4. If the behaviour broke and stayed unnoticed until the next full run, the result would not be lost or exposed data, a second certificate order, or a host left with a broken deployment.
5. Two recorded passes exist as the spec requires.

A refusal the owner meets in ordinary use (a wrong password, an invalid address in a form, a missing required field) is a likely input and stays in the default tier.

**Keeping the tiers honest.** A new small test file `test/rare-tier.test.ts` (default tier) reads the test sources and fails when a file of a whole-file guard group imports `test/rare.ts` (except the one consented case), when a bare skip or a focused case exists under `test/`, or when the number of rare-marked cases differs from the number recorded in a constant in that file. The last check makes every later demotion a visible edit that a reviewer sees.

## 4. How the architect reviews `classification.md`

- Every delete row in a guard group file is read; such a row is accepted only under rule 3 of section 3.1 with the surviving case named.
- Every guard merge has its reverse check result.
- Delete rows by rule 2 (no source) are sampled per file, and read in full for `test/dispatcher.test.ts`, `test/json-store.test.ts`, `test/ssh.test.ts`, `test/cert/workflow.test.ts` and `test/cert/ssh-file.test.ts`.
- The entries of the Tests sections of the `design.md` files each appear in the coverage table.

- Every rare row is read: reason, the default-tier case named for the likely input, and criterion 4 of section 3.6.

## 5. Impact, compatibility and rollback

Files under `test/` change, and `package.json` gains the script `test:rare`; both only after approval. Rollback is restoring the deleted files; application code and stored data are not involved.

## 6. Risks

- A merged case passes while an assertion was lost. Countered by the assertion list and the reverse check (section 3.3).
- A rule stated only in a `design.md` loses its test because the coverage table was built from scenarios only. Countered by counting design decisions and Tests sections as sources.
- A rare case breaks and nobody notices until QA's final run. Accepted by the owner's decision; bounded by criterion 4 of section 3.6 and by the full run being required for acceptance.
- Cases drift into the rare tier over time. Countered by the count check in `test/rare-tier.test.ts`.
- The time saved is small: by the developer's measurement the candidate rare cases save under one second of the 13 to 16 seconds of a default run; most of the saving comes from the one consented repository scan case (about 10 seconds, not measured after the change).
- A later change edits `test/` during the reduction. Countered by freezing the list again before approval (spec ruling).
