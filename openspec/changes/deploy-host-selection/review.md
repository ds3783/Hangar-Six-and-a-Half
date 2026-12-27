# Review

| # | Who | Comment | Status |
|---|---|---|---|
| 1 | QA (S3) | Controls and Escape while waiting were only in the design | Scenario added. Closed (QA) |
| 2 | QA (S2) | Result of a request naming an unconfirmed host not stated | Scenario added. Closed (QA) |
| 3 | QA (S3) | App ending during a deployment not stated | Scenario added. Closed (QA) |
| 4 | QA (S3) | Buttons staying visible with many hosts had no check | Scenario and capture in task 2.4. Closed (QA) |
| 5 | QA (S2) | An old "verified" result still counts towards deployed | PM: accepted as the proposal and design state it (other hosts keep their results; existing behaviour of "Retry host"); scenario added; reported to the owner. Closed (QA) |
| 6 | Architect (blocking) | Results of hosts that are no longer targets could never be cleared | Adopted the suggestion: removed by Deploy from the dialog (spec, task 1.1). Closed (architect) |
| 7 | Architect | Task 1.4 cannot pass before group 2 | Tasks reordered. Closed (architect) |
| 8 | Developer (blocking) | Which results are cleared differed between spec, design and tasks | Spec, design 3 and tasks 1.1, 1.3 now agree. Closed (developer condition met) |
| 9 | Developer | Capture driver needs new actions; list height in 900 x 600; focus after the dialog closes | Task 2.4 and Impact updated; the other two are implementation notes the developer will handle |
| 10 | Developer | At archive time the `local-cert-deploy` sentence "Deploy sends to every configured target" must be replaced | Noted for archive (proposal already lists it) |

## Admission

- PM: proposal, design, spec and tasks read; consistent with `docs/design/README.md` "choose hosts after Deploy"; `opsx validate` passes
- Architect: agrees to start development (2026-12-27)
- QA: agrees to start development (2026-12-27, including item 6)
- Developer: agrees once item 8 is fixed (2026-12-27); fixed

## Screen comparison (task 2.4)

Captured in light and dark and compared with `docs/design/run/RunDeploySelect*.html`.

| State | Result |
|---|---|
| RunDeploySelect, Some, None, Warnings, NotReady, Refused | Dialog matches after two corrections: the grey fill of a disabled checkbox, and the red text with error icon for "Select at least one host." and "No host is ready to deploy to." |
| 20 hosts, 900 x 600 (with and without the refusal) | The list scrolls inside the dialog; "Cancel" and "Deploy" stay visible |

Remaining differences:
- Host addresses differ (the fixtures use 192.0.2.x).
- The page behind the dialog is not scrolled to the Stored certificate card as in the mockups.

## Implementation review

- Architect: passed (2026-12-27).
- QA: passed, no defects (2026-12-27); report `docs/qa/deploy-host-selection/test-report.md`.
