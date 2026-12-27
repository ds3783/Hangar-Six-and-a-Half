## ADDED Requirements

### Requirement: Deployment targets tab
The Certificates tool page SHALL have three tabs in this order: "Run", "Configuration" and "Deployment targets". The "Deployment targets" tab SHALL contain the deployment settings of every host (enable switch, certificate path, key path, owner, group, mode, services with their pre-check, reload and status commands, add and remove service) and the command confirmation section with its texts and buttons, with the same field labels, validation messages and confirmation rules as before. The "Configuration" tab SHALL contain only the certificate section and the Namecheap and Cloudflare section (including the line about secrets entered in the Secrets tab). The words "Deployment targets" appear as the tab name and the heading of the new tab, and nowhere in Settings or in the Configuration tab. This supersedes the location rule of `ui-adjustments-2` ("in the Certificates Configuration tab") and the deployment sections of the Configuration page described in `ui-redesign`; the design page `CertConfig.html` still applies to the styling of each section.

#### Scenario: Tabs
- **WHEN** the Certificates page is opened
- **THEN** the tabs Run, Configuration and Deployment targets are shown in that order and the deployment fields appear only under the third tab

#### Scenario: Save from either tab
- **WHEN** the user edits a field in one tab and saves
- **THEN** the whole draft is saved, including unsaved edits on the other configuration tab; the stale-configuration protection is unchanged

#### Scenario: Switching tabs
- **WHEN** the user switches between the two configuration tabs with unsaved edits
- **THEN** the edits are not silently lost (the architect fixes the mechanism in `design.md`: shared draft or save prompt)

#### Scenario: Confirmation unchanged
- **WHEN** a host's paths or commands change after confirmation
- **THEN** the host needs a new confirmation on the new tab exactly as before

#### Scenario: Not in Settings
- **WHEN** Settings (Hosts, Secrets, Security) and the Configuration tab are rendered
- **THEN** the text "Deployment targets" does not appear in them

### Requirement: Rulings on developer review
- The tab names and their accessible names are exactly "Run", "Configuration" and "Deployment targets", in that order.
- The save and reload controls, the stale-configuration prompt, the saved notice and the load-failure message appear in both configuration tabs and work on the same shared draft; the shared draft keeps unsaved edits when switching between the two tabs. The architect confirms the mechanism in `design.md`.
- The capture script gains a scenario for the new tab (light and dark); the screenshot count grows accordingly.

#### Scenario: Shared draft
- **WHEN** the user edits a certificate field, switches to Deployment targets and back
- **THEN** the edit is still there and unsaved

### Requirement: Rulings on architect review
- Saving from either configuration tab saves the whole draft (the save interface takes the whole configuration); per-tab partial saves are rejected.
- When a save fails and the invalid field is on the tab that is not shown, the error banner adds one sentence naming that tab: "Some fields on the <tab name> tab are not valid." Fields whose path starts with `targets.` belong to "Deployment targets", all others to "Configuration".
- Leaving the two configuration tabs for "Run" discards unsaved edits and the configuration is reloaded when the user returns (existing behavior, kept because a run can change the certificate id and confirmation state); this is not a defect.

#### Scenario: Error on the other tab
- **WHEN** the user saves from Configuration while a deployment field is invalid
- **THEN** the banner shows "Some fields on the Deployment targets tab are not valid." and the field is marked on that tab

#### Scenario: Leaving to Run
- **WHEN** the user switches to Run with unsaved edits and comes back
- **THEN** the form shows the stored configuration

### Requirement: Rulings on QA review
- Both configuration tabs have their own "Save configuration" button, saved notice, "Reload configuration" prompt for a stale configuration and error banner, all behaving identically on the shared draft.
- The default tab stays "Run". All three are `role="tab"` with `aria-selected` in the same tab list ("Certificate views") and behave and are styled like the first two (keyboard, focus ring, target size of at least 28 px; at 900 x 600 the three tabs neither wrap nor are cut off).
- "Add hosts in the Hosts tab first." moves with the deployment section to the new tab and no longer appears in Configuration.
- The command confirmation section, its cards, "Confirm these commands", "Confirmed." and "Copy commands for <host name>" move to the new tab; the command text shown stays the saved version (unsaved edits never enter it), as today.
- The line about the Namecheap API key and Cloudflare token (entered in the Secrets tab) stays in Configuration only.
- The data side is unchanged: the saved content (including `targets`, digests and confirmed states), the channels (`getConfig`, `setConfig`, `confirmHostCommands`) and the error codes are identical; the same draft saved from either tab sends the same request.

#### Scenario: Same request
- **WHEN** the same draft is saved from the Configuration tab and from the Deployment targets tab
- **THEN** the two `setConfig` requests are identical
