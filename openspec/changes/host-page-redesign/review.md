# Review

| # | Who | Comment | Status |
|---|---|---|---|
| 1 | Architect | Cleaning leftovers only by data version would miss later interrupted removals | Closed (architect re-checked) |
| 2 | Architect | Result of a failed second write was not stated | Closed (architect re-checked) |
| 3 | Architect | "Host key" dialog after a save with warnings was not stated | Closed (architect re-checked) |
| 4 | Architect | Deploy results of removed hosts stay in the state file, not shown | Accepted as designed: not requested to delete them |
| 5 | Architect | Tasks missing in group 1; group 1 before group 2 | Closed (architect re-checked) |
| 6 | QA (S2) | Secret write failure: spec and design disagreed for a new host | Revised: new host not created; existing host keeps the connection, page says what was not stored. Closed (QA) |
| 7 | QA (S2) | "Save host" again after warnings not stated | Revised: updates the same host. Closed (QA) |
| 8 | QA (S2) | No scenario for unreadable host list; missing file not defined | Revised: missing counts as unreadable, nothing removed. Closed (QA) |
| 9 | QA (S3) | "Interrupted conversion" cannot be run | Revised: replaced by interrupted removal; task 1.1 reworded. Closed (QA) |
| 10 | QA (S3) | Abnormal removal results not stated | Revised: removal succeeds when cleanup fails; leftover secrets are removed at unlock (`design.md` 2, spec, task 1.7). Closed (QA) |
| 11 | QA (S3) | Authentication type change not stated | Revised: two scenarios. Closed (QA) |
| 12 | QA (S3) | Confirmation failure not stated | Revised: error in popup. Closed (QA) |
| 13 | QA (S3) | Return to list and configuration-save warnings not unique; allowed visual differences not stated | Revised: scenarios added; only the README differences and system controls may remain. Closed (QA) |
| 14 | Developer (blocking) | A failed rollback can return the id of a host that is already removed; later saves never succeed | Revised in `design.md` 2.  (confirmed by developer: closed) |
| 15 | Developer (blocking) | On update, the page cannot tell whether the connection was stored when the secret failed | Revised in `design.md` 2.  (confirmed by developer: closed) |
| 16 | Developer | Task 1.1 contradicted the design | Revised.  (confirmed by developer: closed) |
| 17 | Developer | A missing hosts.json reads as an empty list and would delete all deployment settings | Spec and `design.md` state missing is unreadable.  (confirmed by developer: closed) |
| 18 | Developer | First host save creates the configuration file and shows warnings for a never-saved configuration | Both cases now in spec and design.  (confirmed by developer: closed) |
| 19 | Developer | Run tab with an unreadable host list | Spec scenario and design: no filtering, ids shown.  (confirmed by developer: closed) |
| 20 | Developer | A leftover target of a removed host would still make Deploy refuse | Spec and design: only existing hosts count.  (confirmed by developer: closed) |
| 21 | Developer | Some screen states cannot be captured | Revised task 3.1: listed as not compared.  (confirmed by developer: closed) |
| 22 | Owner | "Check all of them; merge any difference into this change and report after everything is fixed": full comparison of every screen state, light and dark, instead of listing uncaptured states as not compared (replaces the resolution of 21) | Added to spec and task 3.1; sent to developer and QA |
| 23 | Architect (code review) | Failed secret save: `fields.secret` returns the raw storage error text, which skips the redaction applied to the message | Closed (architect re-checked); code review passed |
| 24 | QA (D-HPR-1, S3) | A failed connection save shows only the raw system error, not which part was not stored | Sent to developer: the page says nothing of the host was stored, followed by the reason; fixed. Closed (QA re-checked) |
| 25 | QA (D-HPR-2, S3) | Run tab host card: status badge 4 px off the mockup | Sent to developer; fixed. Closed (QA re-checked) |
| 26 | QA (decision) | Behaviour when secrets.json cannot be written during removal was not stated | PM: removal succeeds, leftover removed at next unlock (spec scenario added); sent to developer; fixed. Closed (QA re-checked) |

## Admission

- Architect: agrees to start development (2026-12-27)
- QA: agrees to start development (2026-12-27, on the wording fix in specs/data-storage); to be shown any behaviour change from 14 and 15
- Developer: agrees to start development (2026-12-27)

## Screen comparison (task 3.1, developer, 2026-12-27)

Method: `scripts/capture/main.cjs` with fake data, window 1100 px wide, grown to the full content height, light and dark; 118 images, no capture failure. Each image was viewed next to its mockup. Images: `/tmp/ucsr-work/screens`, side by side pairs: `/tmp/ucsr-work/grid` (temporary folder).

Compared states (59, each light and dark):

- set-password (6): SetPassword, SetPasswordEncrypting, SetPasswordLength, SetPasswordMismatch, SetPasswordSecrets, SetPasswordShown
- locked (7): Locked, LockedDamaged, LockedEncrypting, LockedReset, LockedResetReady, LockedThrottled, LockedWrong
- settings (4): Security, SecurityChanged, SecurityErrors, SecurityTimeoutSaved
- logs (6): Logs, LogsEmptyMonth, LogsError, LogsNoLines, LogsNoSelection, LogsNone
- run (13): RunAbandonAsk, RunAbandoned, RunAmbiguous, RunCleanupFailed, RunCsrError, RunDeployFailed, RunDeploying, RunFailedStep, RunFinished, RunFirstUse, RunPaused, RunTimeout, RunWaiting
- configuration (6): Config, ConfigEmptyCredentials, ConfigError, ConfigSaved, ConfigStale, ConfigWarnings
- deployment-targets (17): AddHost, Confirm, Confirmed, EditHost, EditHostFull, Empty, HostKeyChanged, HostKeyConfirmed, HostKeyFailed, HostKeyFirst, HostKeyProbing, Loading, Main, ReadFailure, Remove, RemoveRefused, Warnings

Corrected (styles only, no text or behaviour change): dropdown arrow; card heading spacing on Settings; month selector, error banner and pane height on Logs; host result cards, "Validation CNAME" line spacing and its copy buttons on Run; section spacing, warning and error field borders, warning list indent on Configuration; table spacing and column widths, empty state card, service card background, monospace address and key path, host key dialog width on Deployment targets.

Remaining differences:

| # | State | Difference | Reason |
|---|---|---|---|
| R1 | LogsError | Mockup shows "No logs" in the operation list; the app leaves the list empty | Existing behaviour with a project test (UI-TC-080b): a failed read is not reported as "no logs". PM decision: keep the app behaviour (added to the spec) |
| R2 | LogsError, ReadFailure | Mockup status bar says "Ready"; the app shows the damaged-data message there | Existing behaviour. PM decision: keep the app behaviour (added to the spec) |
| R3 | Deployment targets host form | The stored or empty password / passphrase field has a show button; the mockup has none | PM decision: follow the mockup. Fixed: the button is removed from the host password / passphrase field only; the Configuration tab and the other password fields keep it. AddHost, EditHost, EditHostFull and Warnings recaptured and compared again (light and dark): no difference left on this field |
| R4 | Run (CSR card) | File input button and text are in the system language | System control (README difference 4) |
| R5 | Warnings (targets), ConfigWarnings | Warning list wording, e.g. "Certificate path (host db-1)" | Existing messages worded as the app words them |
| R6 | RunAbandonAsk | No focus ring on "Keep run" in the image | The app focuses the button; a click made by the script does not draw the ring |
| R7 | Logs, LogsNoSelection, LogsNoLines | Lists and lines are longer and "More operations" / "More lines" are below the visible area | Sample data: the app shows these buttons only after a full page of 100 rows |
| R8 | several | Host addresses (192.0.2.x), key file path, typed sample values, CSR text | Sample data |
| R9 | spinners | Arc at another angle | Animation frame |
| R10 | EditHost | Mockup is one window high, the app image is the whole page | Full length is compared in EditHostFull |
| R11 | all light images | Background shade differs very slightly | Image colour encoding; the computed background equals the token (`CAPTURE.txt`) |

Update after QA (items 24 to 26): D-HPR-2 corrected (the status badge on the Run tab host cards has no margin of its own, as in the mockup). All images captured again; RunPaused and RunDeployFailed compared again in light and dark, the badge position checked on an enlarged crop: no difference left on the badge. Items 24 and 26 change no mockup state.

## Implementation review result (2026-12-27)

- Architect: passed (including the removal change).
- QA: passed; items 23 to 26 closed. Snapshot src 0300efecd25e7d88, test fa3b7aabb40aa009.
