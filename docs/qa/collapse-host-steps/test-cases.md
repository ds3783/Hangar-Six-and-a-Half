# collapse-host-steps test cases (run 2026-12-27, see test-report.md)

Expected results come from `openspec/changes/collapse-host-steps/specs/host-results/spec.md`. Temporary data folders, fake safeStorage, fake SSH. Script: `tests/CHS.test.tsx` (run from `<copy>/test/qa/`).

| Case | Scenario | Category |
|---|---|---|
| CHS-01 | Default: no step shown | normal |
| CHS-02 | Open and close, each host on its own | normal |
| CHS-03 | Progress arrives | boundary |
| CHS-04 | Host deployed again, from the dialog and by Force redeploy | regression |
| CHS-05 | Tab opened again (Configuration, Deployment targets, page unmounted) | normal |
| CHS-06 | Failed host, collapsed | error |
| CHS-07 | Button pressed, collapsed and open host | normal |
| CHS-08 | Not deployed | boundary |
| CHS-09 | Failed before the first step | error |
| CHS-10 | Keyboard and accessible name | boundary |
| CHS-11 | Stays open over a newer certificate | boundary |
| CHS-12 | Step lines "name: status (detail)", checked inside CHS-02 | regression |
