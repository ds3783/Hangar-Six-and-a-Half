## ADDED Requirements

### Requirement: Hosts section in Deployment targets
The Certificates > "Deployment targets" tab SHALL start with a section headed "Hosts" containing the whole host management UI that Settings > Hosts has today: the "Add host" button, the table (Name, Address, User, Authentication, Host key, actions), the add/edit form with its per-field errors, the remove confirmation dialog and the host key dialog in all its states, with the same texts, accessible names (such as "Edit web-1"), validation, copy buttons and keyboard behavior. Below it the per-host deployment settings and the command confirmation follow as in `ui-adjustments-3`. The text of the empty-state hint in the deployment section that says "Add hosts in the Hosts tab first." SHALL become "Add a host in the Hosts section above first." Settings SHALL have only the tabs "Secrets" and "Security", with "Secrets" selected by default, and SHALL no longer contain host management. The main-process host channels and all host rules are unchanged.

#### Scenario: Where hosts are managed
- **WHEN** the user opens Certificates > Deployment targets
- **THEN** the Hosts section with "Add host" is shown above the deployment settings, and Settings shows no Hosts tab

#### Scenario: Add a host
- **WHEN** the user adds a host in the Hosts section
- **THEN** the host appears in the table and a deployment settings card for it appears below, without discarding unsaved deployment edits already typed

#### Scenario: Remove a host
- **WHEN** the user removes a host that has deployment settings in the draft
- **THEN** its deployment settings card disappears and the draft no longer holds its settings for saving (the architect fixes the exact behavior in `design.md`)

#### Scenario: Host key flow unchanged
- **WHEN** a host is verified in its new place
- **THEN** the host key dialog behaves exactly as before (probe, confirm, changed warning, Escape cancels)

### Requirement: Rulings on developer review
- The host management component lives in `src/shared/ui/` (name fixed in `design.md` by the architect), used only by the Certificates tool page.
- The status-bar message after a host key is confirmed ("Host key of <name> confirmed") keeps working: the tool page receives an optional status callback from the page host, so the message still reaches the status bar.
- After a host is added, edited or removed, only the host list is refreshed; the deployment draft is never reset. A new host gets a deployment card without changing the draft; a rename only changes the displayed name; a removed host's entry is dropped from the draft. If the main process keeps deployment settings of a removed host in the stored configuration, the developer reports it to the PM as an existing behavior.
- Settings opens on "Secrets". When no tool is available there is no host management entry; this is accepted.

#### Scenario: Status message
- **WHEN** the user confirms a host key in the Hosts section
- **THEN** the status bar shows "Host key of <name> confirmed"

#### Scenario: No tools
- **WHEN** no tool is loaded
- **THEN** Settings opens on Secrets and no Hosts entry exists

### Requirement: Rulings on QA review
- Accepted: host management is available only through the Certificates tool; if that tool cannot start there is no host entry, and the no-tool fallback of Settings is "Secrets".
- Removing a host: its unsaved deployment edits in the draft are discarded and its draft entry is removed, so a "Save configuration" right after sends a request without that host's key; the stored configuration is not touched by the removal itself (existing behavior) and loses the entry at the next save; removal while a run involves the host behaves as today (unchanged).
- Editing a host (name, address, authentication) updates the card title and keeps the draft inputs of that host; editing a host does not change the command confirmation state, because the confirmation digest covers only the deployment paths and commands (the developer verifies this in code and reports otherwise).
- Host operations (add, edit, remove, host key confirmation) write immediately to the host store, independent of "Save configuration": no "Configuration saved" notice appears after them and the save control is unchanged.
- The status-bar message text and position are unchanged. Typed secrets of the host form never enter the configuration draft, the `setConfig` request or any log, and the host form has no show control.
- Accessible names on the tab are unique (host table actions, copy buttons, command cards, confirm buttons); the heading "Hosts" appears once, in the new tab, as the host management heading; Settings has no "Hosts" tab or heading.
- The hosts empty-state text and the enabled state of "Add host" with no hosts are unchanged.
- The import-boundary and electron-ban tests are not weakened.
- Settings tabs are exactly "Secrets" and "Security" in this order, "Secrets" default, from the sidebar button, the no-tool fallback and after a lock or reset. `README.md` and `architecture.md` statements about "Settings > Hosts" are updated (added to the tasks).

#### Scenario: Remove then save
- **WHEN** the user removes a host and presses "Save configuration"
- **THEN** the `setConfig` request contains no entry for that host and no "Configuration saved" notice was shown for the removal itself

### Requirement: Rulings on architect review
- After a host is removed, its deployment card disappears, its entry is removed from the draft while all other unsaved edits stay, and the command confirmation section no longer shows a card for it. Above the deployment cards a notice is shown: "A host was removed. Save the configuration to remove its deployment settings." Nothing is saved automatically and the main process does not clean the stored configuration (existing behavior). This refines the "Remove a host" scenario above.
- The page host passes an optional status callback to the tool page; the contract between the app shell and tool pages (the page component type in the renderer's tool table) may change for this. The status message after a host key confirmation is shown in the status bar as before.
- The host management component and the small helper it uses to call the main process move to `src/shared/ui/`; a new rule (lint and import-boundary test) forbids tool UI and `src/shared/ui` from importing `src/renderer`. Other renderer files change their imports mechanically.
- The host form exists only while the Deployment targets tab is shown; switching to another tab discards an uncommitted host form, including typed secrets. This is intended, not a defect.
- After the host list is read again, the configuration panel replaces only its host list and drops draft entries of hosts that no longer exist; the configuration is not reloaded, so unsaved edits on both configuration tabs stay.

#### Scenario: Removal notice
- **WHEN** a host that has deployment settings in the stored configuration is removed
- **THEN** the notice "A host was removed. Save the configuration to remove its deployment settings." is shown above the deployment cards and the removed host has no card; the notice disappears after saving; removing a host without stored deployment settings shows no notice, including a host that has deployment inputs only in the unsaved draft
