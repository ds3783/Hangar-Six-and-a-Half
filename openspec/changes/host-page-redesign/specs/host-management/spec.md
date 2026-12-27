## ADDED Requirements

### Requirement: Host list shows each host and its deployment state
Layout, texts and states of the whole tab SHALL be those of `docs/design/deployment-targets/`; where a mockup words an existing message differently from the app (for example the label of a warning entry), the app's wording stays. The Deployment targets tab SHALL show only the host list and "Add host". Each row SHALL show name, address and port, user, authentication, host key state, one deployment state, and the actions "Edit", "Verify", "Remove". The deployment state SHALL be "Not deployed", "Needs correction" (deployed to and has a value to correct), "Needs confirmation" (with "Review commands") or "Commands confirmed" (with "View commands").

#### Scenario: Four states
- **WHEN** one host is not deployed to, one has a relative certificate path, one has unconfirmed commands and one has confirmed commands
- **THEN** the rows show "Not deployed", "Needs correction", "Needs confirmation" and "Commands confirmed" respectively

#### Scenario: Loading, empty and failure
- **WHEN** the list is loading, has no host, or cannot be read
- **THEN** the tab shows the corresponding mockup state

#### Scenario: Run tab when the host list cannot be read
- **WHEN** the host list is unreadable or missing
- **THEN** the Run tab does not filter deployment targets and shows host ids, as today

### Requirement: Add and edit on a sub-page with one Save
"Add host" and "Edit" SHALL replace the list with a sub-page holding the "Connection" and "Deployment" groups. "Save host" SHALL store both groups; "Cancel" SHALL store nothing and return to the list. Both buttons SHALL stay visible while the sub-page scrolls. Leaving the tab discards unsaved values of the sub-page.

#### Scenario: One save for both groups
- **WHEN** the owner changes the address and the certificate path and presses "Save host"
- **THEN** both are stored and are still there after the app is locked and unlocked

#### Scenario: Connection field is invalid
- **WHEN** "Save host" is pressed with an invalid connection field
- **THEN** nothing is stored, neither connection nor deployment values, and the field shows its error on the sub-page

#### Scenario: Deployment value needs correction
- **WHEN** the connection fields are valid and a deployment value is not
- **THEN** everything entered is stored, the sub-page stays open with the warning list and field warnings, and the host shows "Needs correction"

#### Scenario: A part cannot be stored
- **WHEN** storing fails for any part of the host
- **THEN** the sub-page stays open with the typed values and says which part was not stored, the app does not report success, and pressing "Save host" again can complete it without creating a second host
- **AND** for an existing host, a part that was already stored is kept and "Cancel" does not undo it

#### Scenario: Secret of a new host cannot be stored
- **WHEN** a new host is saved and its password or passphrase cannot be stored
- **THEN** the host is not created, nothing of it is stored, and the sub-page stays open with the typed values and says so
- **AND** if the host cannot be removed again, "A part cannot be stored" applies: no success is reported and saving again creates no second host

#### Scenario: Secret of an existing host cannot be stored
- **WHEN** an existing host is saved and its new password or passphrase cannot be stored
- **THEN** the page says that the connection settings were stored and that the secret and the deployment settings were not

#### Scenario: Save again after warnings
- **WHEN** a new host was saved with warnings and "Save host" is pressed again on the same sub-page
- **THEN** that host is updated and no second host is created

#### Scenario: Save without warnings
- **WHEN** "Save host" stores everything and there is no warning
- **THEN** the sub-page closes and the host list is shown

#### Scenario: Saving a host that is not deployed to
- **WHEN** no configuration was ever saved and a host without "Deploy to this host" is saved
- **THEN** the Configuration tab still shows no warnings

#### Scenario: First deployed host on a never-saved configuration
- **WHEN** no configuration was ever saved and a host is saved with "Deploy to this host" on
- **THEN** the Configuration tab shows warnings for its empty fields, as after "Save configuration" today
- **AND** the sub-page and the host row report only that host's own warnings

#### Scenario: Cancel
- **WHEN** the owner edits values and presses "Cancel"
- **THEN** the stored host and its deployment settings are unchanged

### Requirement: Host saves and configuration saves do not disturb each other
"Save host" SHALL NOT store or discard unsaved values on the Configuration tab, and "Save configuration" SHALL NOT change any host's deployment settings or confirmation.

#### Scenario: Unsaved configuration survives a host save
- **WHEN** the owner types a new zone id on the Configuration tab without saving, saves a host, and returns to Configuration
- **THEN** the typed zone id is still in the field and the stored zone id is unchanged

#### Scenario: Configuration save keeps deployment settings
- **WHEN** the owner saves the configuration after saving a host
- **THEN** that host's deployment settings and confirmation are unchanged

#### Scenario: Host warnings after a configuration save
- **WHEN** a host has a value to correct and the owner saves the configuration
- **THEN** the Configuration tab reports the host warnings as it does today

### Requirement: Stored host secret is masked
A stored host password or key passphrase SHALL be shown masked with "Stored. Type to replace.". The page SHALL NOT receive the stored value. Saving without editing the field keeps the stored secret.

#### Scenario: Save without touching the secret
- **WHEN** the owner edits another field and saves
- **THEN** the stored secret is unchanged

#### Scenario: Replace
- **WHEN** the owner types a new value and saves
- **THEN** the new value is stored and the old one is gone

#### Scenario: Field emptied
- **WHEN** the owner clears a stored secret field and saves
- **THEN** the stored secret is removed, as for a stored credential on the Configuration tab

#### Scenario: Authentication type changed
- **WHEN** the owner switches between "Key file" and "Password" and saves
- **THEN** the stored secret of the other type is removed

#### Scenario: Switched back before saving
- **WHEN** the owner switches the authentication type and switches back without saving
- **THEN** the stored mask is shown again and the stored secret is unchanged

### Requirement: Command confirmation popup
The popup SHALL show the host name, the exact command text in a monospace block with "Copy", and "These commands run as root (sudo)." for a host with "Use sudo". It SHALL open after "Save host" when the host is deployed to, has no warning and its command text is not confirmed, and from "Review commands" and "View commands". If the host key is not verified, the "Host key" dialog comes first (after any successful save, also one with warnings) and the popup, when due, follows when it closes. "Close" confirms nothing.

#### Scenario: Confirm
- **WHEN** the owner presses "Confirm these commands"
- **THEN** the popup closes and the row shows "Commands confirmed"

#### Scenario: Confirmation fails
- **WHEN** "Confirm these commands" fails because the commands changed or the confirmation cannot be stored
- **THEN** the popup shows the error and the row stays "Needs confirmation"

#### Scenario: Close
- **WHEN** the owner presses "Close" or Escape
- **THEN** the row stays "Needs confirmation" and deployment to this host stays refused

#### Scenario: Save that changes nothing that runs
- **WHEN** a confirmed host is saved with only its tags changed
- **THEN** no popup opens and the host stays "Commands confirmed"

#### Scenario: Unverified host key
- **WHEN** a new deployable host is saved
- **THEN** the "Host key" dialog opens, and after it is closed the confirmation popup opens

#### Scenario: Already confirmed
- **WHEN** the owner presses "View commands"
- **THEN** the popup shows the text as confirmed, with no confirm button

### Requirement: Removing a host removes its deployment settings
Removing a host SHALL remove its connection settings, secrets, deployment settings and confirmation. A refused removal changes nothing.

#### Scenario: Remove
- **WHEN** the owner confirms removal of a deployed host
- **THEN** the host is gone from the list and from the Run tab's deployment targets, and no "Save configuration" is needed

#### Scenario: Cleanup of deployment settings fails
- **WHEN** the host is removed but removing its deployment settings cannot be stored
- **THEN** the removal still succeeds, the Run tab no longer lists the host, deployment is not refused because of it, and the leftover is removed at the next unlock

#### Scenario: Removal of the stored secret fails
- **WHEN** the host has left the host list but its password or passphrase cannot be removed
- **THEN** the removal still succeeds: the dialog closes, the list is read again, its deployment settings are removed, and the leftover secret is removed at the next unlock

#### Scenario: Refused
- **WHEN** the host is the jump host of another
- **THEN** the dialog shows the refusal and the host and its deployment settings remain

### Requirement: Other screens match their mockups
Set password, Locked, Settings, Logs, the Run tab and the Configuration tab SHALL match their mockups in `docs/design/` in light and dark themes. No text, behaviour or state changes on these screens.

#### Scenario: Comparison
- **WHEN** every mockup state in `docs/design/` (except `pages/`, `deployment-targets-today/` and the component sheets in `components/`), light and dark, is compared with a screenshot of the same state of the app, each screen at its full scroll length
- **THEN** differences are corrected, and the only ones left are those `docs/design/README.md` lists under "Where the brief and the app differ" and controls drawn by the system, existing messages worded as the app words them, and sample data content (host names, dates and the like), and two existing behaviours the mockups do not show (the operation list stays empty, not "No logs", when the logs cannot be read; the status bar shows the damaged-data message); each is listed in `review.md` with its reason
