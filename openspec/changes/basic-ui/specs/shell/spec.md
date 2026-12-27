## ADDED Requirements

### Requirement: Shell layout
The app SHALL show a sidebar of registered tools (from the main-process registry), a main area showing the selected tool's page, settings and logs views, and a bottom status bar showing the latest status message. With no tools the sidebar shows "No tools". A registered tool without a renderer page shows a "no page" placeholder; a tool that failed at startup shows its error.

#### Scenario: Navigate
- **WHEN** the user clicks a tool in the sidebar
- **THEN** the main area shows that tool's page

#### Scenario: No tools
- **WHEN** the registry is empty
- **THEN** the sidebar shows "No tools"

#### Scenario: Tool without page
- **WHEN** a registered tool has no renderer entry
- **THEN** a "no page" placeholder is shown

### Requirement: Cert placeholder
This change SHALL also register the `core:hosts:*`, `core:secrets:*` and `core:logs:*` channels over the scaffold services, and the `cert` tool with a placeholder page showing "Not implemented yet"; `cert-auto-renew` replaces it.

#### Scenario: Placeholder
- **WHEN** the user opens `cert`
- **THEN** "Not implemented yet" is shown

### Requirement: Hosts management
A host has: `name` (unique, 1-64 chars), `address` (hostname or IP), `port` (1-65535, default 22), `user`, `auth.type` (`key` or `password`), `keyPath` (required when auth.type is key; absolute path), optional `jumpHostId`, optional `tags`; records have a generated `id`. A passphrase or password is stored as a per-host secret, never in the host record. Validation runs in the main process; errors are returned per field and displayed next to the field. Any IP is allowed; an address like `a b` is rejected. A missing hosts file is treated as empty; a corrupt one shows an error and is not overwritten. Deployment settings of the cert tool (certificate path, key path, services to reload and their unit names) belong to the cert tool's own per-host configuration, not to the host record.

#### Scenario: Add host
- **WHEN** the user submits a valid host
- **THEN** it appears in the list and persists after restart

#### Scenario: Invalid host
- **WHEN** the name is duplicate, port is 0 or 65536, address is `a b`, user is empty, or auth.type is key without a key path
- **THEN** it is rejected with a message on that field

#### Scenario: Edit and delete
- **WHEN** the user edits then deletes a host (after confirming that its secrets are also removed)
- **THEN** the list reflects each change, persists, and the host's secrets are removed

#### Scenario: Corrupt hosts file
- **WHEN** the hosts file is not valid JSON
- **THEN** an error is shown and the file is left untouched

### Requirement: Host key confirmation
After saving a host the UI SHALL show the SHA-256 fingerprint presented by the server and store it only after the user confirms. A host without a confirmed fingerprint is shown as "not verified" and SHALL NOT be usable by the ssh service. Changing address, port or jump host clears the stored fingerprint.

#### Scenario: Confirm
- **WHEN** the user confirms the shown fingerprint
- **THEN** it is stored and the host shows verified

#### Scenario: Address change
- **WHEN** address, port or jump host is edited
- **THEN** the fingerprint is cleared and the host shows "not verified"

### Requirement: Secret entry
Secrets SHALL be entered per declared slot (`<toolId>.<key>`) or per host (`host.<id>.passphrase|password`); arbitrary names are rejected. The UI shows "not set", "set", or for API-key slots whose value is at least 12 characters the last four characters; passphrases and passwords show only "set". The user can overwrite and clear a secret; empty input or input shorter than 6 characters is rejected. The input is cleared after a successful save. No channel returns a secret value.

#### Scenario: After saving
- **WHEN** a secret is saved
- **THEN** the input is empty and the row shows its state, never the full value

#### Scenario: Short API key
- **WHEN** an API key of 8 to 11 characters is saved
- **THEN** the row shows only "set"

#### Scenario: Unknown name
- **WHEN** the renderer sets a secret with a name outside any slot or host
- **THEN** it is rejected

#### Scenario: Overwrite and clear
- **WHEN** the user overwrites then clears a secret
- **THEN** the status shows the new state each time

### Requirement: Log viewer
The viewer SHALL list operations of the selected month, newest first, loaded page by page; selecting an operation shows its redacted lines, loaded page by page on scroll. The viewer never requests raw files. No operations shows "No logs"; an unreadable log shows an error message.

#### Scenario: Paging
- **WHEN** the user scrolls to the next page of lines
- **THEN** only that page is requested

#### Scenario: Empty or unreadable
- **WHEN** there are no operations or the log is unreadable
- **THEN** "No logs" or an error message is shown respectively

### Requirement: Jump host and tags validation
`jumpHostId` SHALL name another existing host (not itself, and not forming a cycle). `tags` SHALL be at most 10 entries, each 1-32 characters of `a-z`, `0-9`, `-`, `_`. Removing a host that is the jump host of another host, or that has an active cert run, SHALL be rejected with a message.

#### Scenario: Self or missing jump host
- **WHEN** jumpHostId is the host itself or names no host
- **THEN** it is rejected

#### Scenario: Cycle
- **WHEN** A has jumpHostId B and B is set to jumpHostId A
- **THEN** the second save is rejected

#### Scenario: Bad tags
- **WHEN** 11 tags or a tag with a space is submitted
- **THEN** it is rejected

#### Scenario: Remove in use
- **WHEN** the host is another host's jump host
- **THEN** removal is rejected

### Requirement: Log viewing order
The month selector SHALL list months that have operations; lines of an operation are shown in written order (oldest first).

#### Scenario: Select month
- **WHEN** the user selects a month
- **THEN** only that month's operations are listed, newest first

### Requirement: Clarifications
Editing a host may keep its own name. The confirmed fingerprint is kept unless address, port or jump host changes. A passphrase or password is optional when saving a host. A failed fingerprint probe shows an error and the host stays "not verified"; rejecting the fingerprint leaves it unverified. Port must be an integer; IPv6 addresses are accepted; duplicate tags are rejected; jump-host cycles of any length are rejected. Log pages hold 100 items and the last page is the one with fewer. A startup failure of a tool is shown in the status bar.

#### Scenario: Keep own name
- **WHEN** a host is edited without changing its name
- **THEN** it is not reported as a duplicate

#### Scenario: Probe fails
- **WHEN** the probe cannot connect
- **THEN** an error is shown and the host stays not verified

### Requirement: Clarifications 2
After a failed secret save the input is kept and an error message is shown. With no months the month selector is hidden and "No logs" is shown. The viewer stops requesting when a page returns fewer than 100 items or the server marks the last page. Clearing an unset secret is a no-op success. Secret values are limited to 4096 characters. An empty port is rejected. A tool failure message in the status bar is replaced by later messages but stays visible in the sidebar entry. Documentation-range IPv6 addresses (2001:db8::/32) are allowed in fixtures like 192.0.2.0/24.

#### Scenario: Last page
- **WHEN** a page returns 40 items
- **THEN** no further page is requested

#### Scenario: Relative key path
- **WHEN** keyPath is `~/id_ed25519` or a relative path
- **THEN** it is rejected

### Requirement: Fingerprint re-verification warning
Every host update SHALL discard the main process's memory of the last probed fingerprint for that host. When re-probing a host that already has a confirmed fingerprint and the new fingerprint differs, the dialog SHALL show both fingerprints with a warning that the server key changed and a confirm button labelled "Replace stored fingerprint"; when identical it shows "matches stored fingerprint".

#### Scenario: Probe, change address, confirm
- **WHEN** an unconfirmed host is probed, its address is then changed, and the old fingerprint is confirmed
- **THEN** the confirmation is rejected

#### Scenario: Changed server key
- **WHEN** a re-probe returns a different fingerprint than the stored one
- **THEN** both values and a changed-key warning are shown

### Requirement: Host update atomicity
Host updates SHALL validate any new secret (length) before changing the host record or deleting the other authentication method's secret; on validation failure nothing changes. A secret may only be set for the name matching the host's current authentication type.

#### Scenario: Short new secret on update
- **WHEN** an update carries a 5-character password
- **THEN** it is rejected and the host record and old secrets are unchanged

#### Scenario: Wrong auth type secret
- **WHEN** a password secret is set for a key-authenticated host
- **THEN** it is rejected
