# Review

| # | Who | Comment | Status |
|---|---|---|---|
| 1 | Developer | No design.md yet: in `npm run dev` the Electron bundle icon shows before the app code can replace it; design must say whether files in node_modules may be changed, where the script lives and which files task 1.1 touches | design.md decision 1; task 1.1 updated. Closed by developer |
| 2 | Developer | Icon flash has no automated check; say who confirms | Added task 2.3. Closed by developer |
| 3 | Developer | Capture scripts output no sizes; adding a scene and a size readout must be in scope | Added to task 2.1. Closed by developer |
| 4 | QA | No design.md; how the development run shows only the app icon | design.md decision 1. Closed by QA |
| 5 | QA | Pages without a sidebar now scroll as a whole window; they must stay reachable | Spec: added requirement. Closed by QA |
| 6 | QA | Who verifies the icon and the trackpad bounce; does "no blank area" include the bounce | Spec: includes the bounce; task 2.3: owner confirms by eye. Closed by QA |
| 7 | QA | CNAME scenario covered only a long target | Spec: long name, lengths, suffix added. Closed by QA |
| 8 | QA | "title area" unclear; list the pages | Spec: app name in sidebar; pages listed. Closed by QA |
| 9 | Architect | Task 2.1 also requires the other four sidebar pages, focus below the visible area and the pages without a sidebar; only the Run page is recorded | Measured and recorded. Closed by QA, who raised the same gap |
| 10 | Developer | design.md said the existing signature stays valid; `codesign -v` fails on the changed and on the unmodified bundle | design.md corrected by architect. Closed. Keychain prompt in the development run not verified |

## Admission

- PM: proposal, spec, design and tasks consistent; `opsx validate` passes
- Architect: agrees to start development (2026-12-27)
- Developer: agrees to start development (2026-12-27)
- QA: agrees to start development (2026-12-27)

## Implementation review

- Architect: code matches design.md (2026-12-27); measurements for task 2.1 incomplete (row 9)
- QA: passed with remaining items (2026-12-27): owner check of task 2.3 and the keychain prompt; focus was moved with `focus()`, not the Tab key; Settings measured on the Security tab only


## Cause and measurements (tasks 1.3 and 2.1)

Rendered window of 900 x 600 with fake data, Run tab, CNAME name of about 250 characters and a long target, document and content scrolled to their end. Scenes `run/RunLongCname` and `run/RunLongCnameReused`, light and dark (all four gave the same numbers).

| Measurement | Before | After |
|---|---|---|
| Document height / window height | 1198 / 600 | 600 / 600 |
| Distance the window scrolled | 598 px | 0 px |
| Bottom edge of the status bar | 2 px | 600 px |
| Content width / visible width | 2168 / 700 | 700 / 700 |
| Copy buttons inside the content area | 2 / 2 | 2 / 2 |

Cause of the blank area: confirmed as design.md describes. With `.content` positioned, the document no longer scrolls.

## Start-up icon (task 2.3, developer part)

- The icon of the local Electron bundle (after `npm run predev`) and of the packaged bundle both show the app icon at 1024 px. A second run of the script writes nothing.
- `codesign -v` reports "code has no resources but signature indicates they must be present" for the changed bundle, and the same for an unmodified bundle from the download cache, so replacing the icon did not change this. The startup check launches with the changed bundle.
- Waiting for the owner: watch the Dock during one `npm run dev` start, and try the trackpad past the end of a long page.

## Other pages, keyboard focus and pages without a sidebar (task 2.1, review item 9)

Rendered windows with fake data after the fix; light and dark gave the same numbers. Scenes `probe/*` in `scripts/capture/fixtures.cjs`. "Document" and "content" are scroll height / visible height. Every scene was scrolled to its end.

| Page (900 x 600) | Document | Window scrolled | Content | Status bar bottom | Sidebar top | Controls that can be brought into view |
|---|---|---|---|---|---|---|
| Configuration | 600/600 | 0 | 985/572 | 600 | 0 | 21/21 |
| Deployment targets, 20 hosts | 600/600 | 0 | 1671/572 | 600 | 0 | 68/68 |
| Settings | 600/600 | 0 | 605/572 | 600 | 0 | 15/15 |
| Logs, one operation open | 600/600 | 0 | 572/572 (the lists scroll inside) | 600 | 0 | 107/107 |

Keyboard focus moved to the last control of the content (`focus()`, not a simulated Tab key): the window did not move in any case.

| Page | Bottom of the control before → after | Window height |
|---|---|---|
| Configuration | 965 → 552 | 600 |
| Deployment targets | 1628 → 529 | 600 |
| Logs | 4529 → 501 | 600 |
| Settings (at 900 x 300; at 600 the last control is already visible) | 556 → 223 | 300 |

Pages without a sidebar scroll as a window, and every control can be brought into view:

| Page | 900 x 600: document, controls | 900 x 300: document, controls |
|---|---|---|
| Set password, with the erase warning | 632/600, 6/6 | 632/300, 6/6 |
| Unlock | 600/600, 5/5 | 354/300, 5/5 |
| Unlock with reset confirmation | 608/600, 7/7 | 608/300, 7/7 |
| Loading | 600/600, no controls | 300/300, no controls |
| Error | 600/600, no controls | 300/300, no controls |

## Owner local test (2026-12-27)

Passed: the owner reports the bugs are fixed. Task 2.3 closed. The owner did not mention the keychain prompt.
