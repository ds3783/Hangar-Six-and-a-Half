## 1. Classification
- [x] 1.1 List every test file and case under `test/` with decision (keep, delete, merge), reason and source scenario for kept ones, in `classification.md`; include per-directory counts before and the expected count after
- [x] 1.2 Build the scenario-to-test table (scenarios of all changes in `openspec/` against kept tests) and flag scenarios without a test
## 2. Reduction (only after approval recorded in `review.md`)
- [ ] 2.1 Delete or merge the approved tests; add the requirement-level tests that replace sole coverage
- [ ] 2.2 Run lint, typecheck, vitest, build, smoke, package, scan; report the new test count and that no scenario lost coverage
## 3. Rare-test tier (owner decision on option (b))
- [ ] 3.1 After approval, mark rare tests (unlikely inputs, edge cases; two recorded passes each) so that the default run skips them; add the named command that runs them; keep guards, high-risk scenarios and defect regressions in the default tier
- [ ] 3.2 Report default and rare counts and run times; QA runs both tiers on the frozen snapshot
