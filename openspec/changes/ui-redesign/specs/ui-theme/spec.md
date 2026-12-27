## ADDED Requirements

### Requirement: Design tokens and theme
The renderer SHALL define the design's CSS custom properties (the block in `docs/design/README.md`) in its global stylesheet, with light values by default and dark values under the system dark color scheme, and SHALL style all screens through these properties instead of hard-coded colors. The window SHALL follow the system theme and update when the system theme changes. Body text is 13 px, spacing uses the 8 px grid, controls use the medium radius, cards and dialogs the large radius, and the focus ring is 2 px in the focus color with a 2 px offset.

#### Scenario: Dark system theme
- **WHEN** the system color scheme is dark
- **THEN** the dark token values are used on every screen

#### Scenario: No hard-coded colors
- **WHEN** the stylesheets and component styles are searched for color literals
- **THEN** color literals appear only in the token definitions

### Requirement: Status is never color alone
Every status (step status, host key state, badges, banners, status-bar level) SHALL show a text label and an icon shape from the design (dashed circle pending, turning arc running, check circle ok, hourglass waiting, octagon cross failed, triangle warning, lock for stored secret). Icons are inline SVG drawn in the current text color and are hidden from assistive technology when a text label is next to them.

#### Scenario: Step statuses
- **WHEN** the Run tab shows steps in the five statuses
- **THEN** each shows its word and its own icon shape

### Requirement: App icon
`docs/app-icon.png` SHALL be the application icon of the window and the Dock, and of the packaged app. It SHALL be shown, unchanged, at about 120 px above the title on the set-password and lock screens and at about 32 px next to the name "Hangar6" in the sidebar header. The image used at runtime SHALL be a copy inside the shipped resources (not read from `docs/` at runtime), and the packaged-app build SHALL be configured to use it. The window title and the product name SHALL be "Hangar6".

#### Scenario: Icon shown
- **WHEN** the app starts
- **THEN** the window and Dock show the icon, and the set-password or lock screen shows it above the title

#### Scenario: Packaged app
- **WHEN** the app is packaged
- **THEN** the packaged application bundle uses the icon

### Requirement: Shell layout per design
The shell SHALL follow `docs/design/pages/`: 200 px sidebar with icon and name on top, tools in the middle, and "Settings", "Lock now", "Logs" at the bottom; active item with the selected background and bold text; a failed tool shows "(failed: <reason>)"; one-line status bar at the bottom with the three levels. Default window size 1100 x 720, minimum 900 x 600.

#### Scenario: Minimum size
- **WHEN** the window is resized below 900 x 600
- **THEN** the window options are minWidth 900, minHeight 600, width 1100 and height 720 (main-process unit test); real resize behavior is manual

### Requirement: Screens per design
Every implemented screen SHALL match its page in `docs/design/pages/` for layout, component styles and the listed states: set-password (validation errors, existing-secrets warning, busy); lock screen (wrong password, throttled with live countdown, reset panel, damaged store); Settings Hosts (table, badges, empty state, add/edit form with per-field errors, remove dialog, host-key dialog in its probing, first-time, changed, matches and failed states); Settings Secrets (write-only rows with lock icon, no reveal control); Settings Security; Logs (operations list with outcome badges, lines by level, empty and error states); Certificates Run (step list, info lines, hosts cards, action bar, abandon confirmation, finished/idle) and Configuration (sections, targets, services, command confirmation, chain check). All visible strings stay exactly as they are in the code today, except the decisions below.

#### Scenario: Strings preserved
- **WHEN** the existing UI tests run
- **THEN** they find the same visible texts, roles and accessible names as before (except the decided items)

#### Scenario: Secrets stay write-only
- **WHEN** the Secrets tab, host form, Security tab or lock screens are shown
- **THEN** no control reveals a stored or typed secret value

### Requirement: Decisions on the design's differences list
The following apply (numbering follows `docs/design/README.md`):
1. Host cards on the Run tab SHALL show the host's name (from the hosts list) instead of the id; when the id is no longer in the hosts list the id is shown as a fallback. The configuration command-confirmation headings already use the name.
2. "Erase secrets and reset" SHALL be disabled until the typed text is exactly `RESET` (and while busy). The main-process rule is unchanged: a wrong phrase is still rejected there.
3. Monospace blocks that show a fingerprint, a command text or a CNAME SHALL have a copy button that copies only the displayed text. The button's accessible name states what it copies. Copying never applies to secrets.
4. Host row actions SHALL keep their accessible names "Edit <name>", "Verify <name>", "Remove <name>" (visible text may be shorter, with `aria-label` carrying the full name).
5. The Configuration note keeps the code's wording.
6. The chain-check hint SHALL NOT show the internal note "(open item U11)".
7. The window title and product name are "Hangar6".

#### Scenario: Host name on run page
- **WHEN** a run has host results for host id X named "web-1"
- **THEN** the Hosts card shows "web-1"

#### Scenario: Reset button
- **WHEN** the typed text is "reset" or "RESET " or empty
- **THEN** the reset button is disabled; with exactly "RESET" it is enabled

#### Scenario: Copy
- **WHEN** the user presses the copy button of a fingerprint block
- **THEN** exactly the fingerprint text is on the clipboard

### Requirement: Accessibility
Text contrast SHALL be at least 4.5:1 in both themes (the design's tokens satisfy this; use them as given), the focus ring SHALL be visible on every interactive element, interactive targets SHALL be at least 28 px, and dialogs SHALL keep their roles and labels and return focus to the control that opened them.

#### Scenario: Keyboard
- **WHEN** the user tabs through a screen
- **THEN** every control shows the focus ring and dialogs trap and restore focus

### Requirement: Existing tests are guarded
Only these existing test cases MAY change, each with a one-line note in the commit-ready summary: the lock-screen reset button case (disabled until exact `RESET`), the Run-tab host card case (name instead of id; the hosts-list stub added once to the shared setup of the cert UI tests is part of this exception), any case asserting the window title or tray tooltip, and any case asserting the chain-check hint text. Every other assertion SHALL stay byte-identical. No existing test is deleted, skipped, or has its query loosened. If the redesigned markup breaks a test (including `docs/qa/*` suites) for another reason, that is a defect in the redesign, not a reason to edit the test.

#### Scenario: Test tree diff
- **WHEN** the test tree is compared with its state before this change
- **THEN** the only differences are in the cases listed above plus new tests

### Requirement: Naming list
"Hangar6" replaces "Hangar 6½" in exactly: the window title in `src/renderer/index.html` and the tray tooltip in `src/main/index.ts`. The comment text on Cloudflare validation records created by the cert tool is data and SHALL NOT change. No other string changes.

#### Scenario: Names
- **WHEN** the app runs
- **THEN** the window title and the tray tooltip read "Hangar6"

### Requirement: Verification method
Verification SHALL use: (a) computed-style checks per component against the token values (13 px body text, 8 px spacing grid, radii, focus ring 2 px with 2 px offset, targets at least 28 px) where the unit-test environment can compute them; otherwise by reading the stylesheet rules or, in the screenshot run, by computed style in the real window; a check that passes because the style is absent is not allowed; (b) a rendered-text snapshot per screen taken before and after, whose only differences are the decided items; (c) screenshots of the real running Electron app of each page in `docs/design/pages/` that corresponds to an implemented screen or state, in light and dark, with the theme forced through the Electron theme source; the developer owns the capture script and any fixture data it needs, which must not ship in the production build; (d) side-by-side comparison with the design pages by QA for structure, with visual taste judged by the owner only and listed as manual. A state that cannot be reached without real services or real time (for example a live throttle countdown) is listed as "not captured" with the reason, never as passed.

#### Scenario: Theme switch
- **WHEN** the theme source is switched between light and dark
- **THEN** the dark token block defines every token of the light block (checked by reading the stylesheet), and the real app shows the matching values, forced through the Electron theme source in the screenshot run; the theme is implemented in CSS only, with no JavaScript theme code

### Requirement: Icon delivery details
The icon file in shipped resources SHALL be byte-identical to `docs/app-icon.png`. The packaging configuration SHALL point to that file (electron-builder converts it to the macOS icon format; the developer names the config key and path in `design.md`). The main process SHALL pass the icon path, resolved from the shipped resources and not from `docs/`, to the window and set the Dock icon on macOS. The packaged output SHALL contain the icon file. Real Dock and window appearance on macOS is verified manually.

#### Scenario: Icon file
- **WHEN** the shipped resource file and `docs/app-icon.png` are hashed
- **THEN** the hashes are equal, and the path used by the main process does not contain `docs/`

### Requirement: Color literal rule
A color literal is a hex value, `rgb()`, `rgba()`, `hsl()`, `hsla()`, `color-mix()` or a named color. They SHALL appear only in the token definitions. `transparent`, `currentColor` and `inherit` are allowed. The scan covers all renderer CSS, inline `style` attributes in TSX and SVG `fill` and `stroke` attributes, and is implemented as a test.

#### Scenario: Scan
- **WHEN** the scan runs over the renderer sources
- **THEN** it finds literals only in the token definitions

### Requirement: Reset, copy, host name and dialog details
- The reset button is enabled only when the typed text equals `RESET` exactly (no trimming) and the form is not busy; pressing Enter while disabled does not submit. This is the only reset UI.
- Copy buttons use the browser clipboard write call and show a short "Copied" label on success; their accessible names state what they copy ("Copy fingerprint", "Copy commands for <host name>", "Copy CNAME name", "Copy CNAME target"); they copy the displayed text exactly, including line breaks; no block that could contain a secret, and no password or secret field, ever has one.
- A host card shows the current name from the hosts list; if two hosts share a name, both show it; the id is the fallback only when no host has that id.
- Escape in the host-key dialog, the remove-host dialog and the abandon confirmation cancels and never confirms; focus returns to the control that opened the dialog.
- Text contrast of at least 4.5:1 applies to every text and background token pair used by components; disabled and placeholder text are exempt.
- When text in `docs/design/` differs from the code's text, the code's text wins and the difference is not a defect.

#### Scenario: Escape
- **WHEN** the user presses Escape in the host-key dialog
- **THEN** the dialog closes and the fingerprint is not confirmed

### Requirement: Regression guard
After the redesign, the lock, unlock and reset flow, the throttle countdown (still ticks, re-enables the button), the exact-fingerprint host-key confirmation, write-only secrets, and all certificate run controls SHALL behave as before; the full existing test suites, including `docs/qa/*`, are re-run against the redesigned build.

#### Scenario: Existing QA suites
- **WHEN** `docs/qa/*` suites run against the redesigned build
- **THEN** they pass without edits, except cases that depend on the decided items (wrong phrase clicked on the now-disabled reset button, host id read on a Run-tab card, the old window title, tray tooltip or the U11 hint); QA, not the developer, adjusts those cases, each with a note, and the main-process wrong-phrase rejection stays covered by channel-level cases

### Requirement: Baseline snapshot
QA SHALL capture the rendered-text baseline of every screen before any change to `src/renderer` or `src/main` is made for this change (stored under `docs/qa/ui-redesign/baseline/` with the git HEAD and source hash). The developer starts implementation only after QA confirms the baseline. The after-snapshot is diffed against it.

#### Scenario: Baseline first
- **WHEN** implementation starts
- **THEN** QA has confirmed the baseline was captured from the unchanged sources

### Requirement: Rulings on architect review
- Text, roles and accessible names follow the code; where `docs/design/` differs, the design is not adopted, except these additions: visible titles "Host key" and "Confirm removal" on the two dialogs, the table header "actions" on the last Hosts column, and the copy-button texts "Copy", "Copied" and "Copy failed". Run-tab host buttons keep their current accessible names; the lock-screen reset panel stays a form named "Reset".
- Copy buttons sit outside the text element they copy, so the text content of fingerprint and command blocks is unchanged. A CNAME shows two copy buttons (record name and target). Copying uses the renderer's clipboard call and no new channel; if it fails in the real window, that is reported to the PM, because the only alternative (a main-process channel) needs a spec change.
- The two modal dialogs are the host-key dialog and the remove-host dialog; focus trapping applies to them only. The reset panel and the abandon confirmation are in-page panels without a trap. Escape in a modal equals Cancel, Reject or Close. When the opening control no longer exists, focus moves to the main content area.
- The developer's pass criterion is the full `npm test`. The `docs/qa` suites are re-run and updated by QA.
- The color-literal scan covers `src/renderer/**`, `src/shared/ui/**` and `src/tools/*/ui/**`, token definitions excepted; the window background color in the main process and the tray colors are outside it.
- The tray tooltip reads "Hangar6".
- Example data copied from the design into code or tests uses `example.com` and `192.0.2.x`.
- The repository secret scan SHALL treat `docs/design/` like the other documentation folders for the documentation-address rule (the design pages contain reserved documentation and private-range addresses). This is a scan-configuration change and is limited to that rule and that folder.

#### Scenario: Repository scan
- **WHEN** the secret scan and the repository hygiene test run after `docs/design/` is added
- **THEN** both pass without any other exemption

### Requirement: Rulings on implementation questions
- The repository hygiene test's documentation-address text scan skips binary `*.png` files (the icon lives under `src/`; its bytes cause false text matches). The secret scanner itself still runs over them. This is the one additional allowed change to an existing test.
- Escape, Reject or Close during a running host-key probe ignores the late probe answer, so a dismissed dialog never reopens.
- The step list shows the step number (1 to 7) before each step label, as in the design; the label and its colon are unchanged.
- In the host-key dialog, the remove dialog and the abandon box the dismiss control comes before the confirm control; the default focus never lands on a destructive confirm. Accessible names are unchanged.
- The Configuration tab is compared with its design page by QA; deviations found are fixed or reported as listed.

#### Scenario: Late probe answer
- **WHEN** the user dismisses the host-key dialog while the probe is running and the probe then returns
- **THEN** no dialog is shown

### Requirement: Rulings on QA review
- `test/helpers/import-boundary.ts` is added to the allowed existing-test changes, limited to treating `src/shared/ui` as renderer code and flagging imports of it from the main process and the preload script (tightening only).
- The copy-button name "Copy stored fingerprint" (key-change dialog) is added to the list of copy names.
- QA's edits to fakes and lookups in QA wiring tests (fake electron image and theme calls; host names instead of ids in CR-TC-092), each marked, are accepted.
- The Configuration page follows `docs/design/pages/CertConfig.html` for two-column field layout, monospace values, the emphasized unconfirmed-host command card with the confirm button in the card header, and spacing between the add-service buttons. The lock screen's "Forgot the password?" is centered as in the design.

#### Scenario: Configuration layout
- **WHEN** the Configuration tab is compared with its design page
- **THEN** columns, value font, command card emphasis and button spacing match

### Requirement: Rulings on QA review, round 2
- In a command card, the header (host name and the confirm control) comes before the command block, as in the design; the resulting DOM and tab order are accepted.
- In a service card the three command fields (pre-check, reload, status) are stacked in one column, as in the design.

#### Scenario: Stacked fields
- **WHEN** a service card is shown
- **THEN** its three command fields are in one column
