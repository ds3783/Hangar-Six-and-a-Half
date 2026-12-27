## 1. Main process (before the page)
- [x] 1.1 Save stores any values and returns warnings; structural errors and a stale configuration are the only refusals; readers (page view, credential status, reminders, migration check) tolerate incomplete values (`design.md` 3.1 and 3.2)
- [x] 1.2 Credentials travel with the save in three states (absent, set, remove); remove the two credential-only channels; order: configuration first, then credentials; per-credential result; removal refused while a run is not finished
- [x] 1.3 Re-validation: the six entries of an unfinished run (resume, retry step, retry host, resend, keep waiting, re-trigger verification) and the two client-creating functions (https rule, required values) and the host deploy function; a target with warnings is never confirmed and cannot be confirmed; cleanup and abandon are not blocked
- [x] 1.4 A source-scanning test that clients are created only in the two functions
## 2. Page
- [x] 2.1 Remove the credential Save and Clear buttons and status lines; mask, touched flag (edit only), focus-only rule, field description; one "Save configuration" for both tabs; warnings beside fields, shown after a save and on load of a saved configuration
## 3. Verification
- [x] 3.1 Tests for every scenario and every ruling; a matrix "saved with invalid value, run entry refused" for each existing validation rule and each run entry; canary scan of the mask; list the replaced assertions of `tool-secrets` and `ui-adjustments-5` tests and the changed screenshots (new `cert-config-warnings`)
- [x] 3.2 README (a run can stop after an invalid edit and continue after correction) and screenshots
- [x] 3.3 Run lint, typecheck, tests, build, smoke, package, scan
Tests are written with each step. Dependencies: 1 before 2.
