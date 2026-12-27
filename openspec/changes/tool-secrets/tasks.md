## 1. Design (done)
- [x] 1.1 Names rule, write channel, migration, ten stop positions: `design.md` (architect)
## 2. A. Core
- [x] 2.1 `SecretsService` write and clear with the length rule (6 to 4096) and status-only results; per-tool secrets object scoped to the name family; `Registry` reserves tool ids `host` and `core` and drops `secretSlots`; `core-channels` accepts host names only; tool type changes
## 3. B. Configuration v2 and accounts
- [x] 3.1 Config version 2 with account lists and references; read functions; `Run.accounts` (old runs read as `main`; missing account stops the run with the spec message); `ConfigStore.save` keeps references and entries of an unfinished run; Namecheap and Cloudflare clients take the account's values
## 4. C. Migration
- [x] 4.1 Conversion module and its call in the unlock window (object and no-work behaviour as in `design.md`); second failure list; new stop positions; NOT_CONVERTED answer, page text and status bar text. Acceptance: old names in migration tests come from the frozen snapshot's old code path, never hand-written; if they differ from the design assumption, conversion follows the real names
## 5. D. Page
- [x] 5.1 Secret inputs, status lines, Save and Clear in the Namecheap and Cloudflare sections; independent from "Save configuration"
## 6. E. Removal
- [x] 6.1 Remove the Settings Secrets page and tab, `SecretsTab.tsx`, its test, capture scenario `secrets`, the three core secret channels, and the tests and fake replies that use them (see Removal scope in the spec)
## 7. F. Tests and documents
- [x] 7.1 Tests for every scenario and rule of the spec (canary value scan, two-account isolation at service level, run account rules, migration states and stop positions in `test/data`, page behaviour, integration test with the real certificate tool); list every existing test and screenshot that changed. Keep exports of QA helpers (cert-harness, cert-kit, data-app) and keep or add functions that build the old config shape; helper changes are aligned with QA first
- [x] 7.2 README and `architecture.md`: where credentials are entered, accounts, no downgrade after migration (do not reset), certificate tool unusable while the encryption migration is failed (data format 1); refresh screenshots
- [x] 7.3 Run lint, typecheck, tests, build, smoke, package, scan
Dependencies: A before B before C before D before E.
Rules for all steps: tests are written together with each step, not left to F (for C: the ten stop positions, "no work keeps the state sequence unchanged", and the gate inside and outside the window must be done with C, or C cannot be accepted); F only checks all scenarios, the list and the documents. Between B and C the new code cannot read version 1 configuration, so that state is never used on a real data folder and no package is delivered.
