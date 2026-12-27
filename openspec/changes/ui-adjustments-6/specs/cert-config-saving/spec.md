## ADDED Requirements

### Requirement: One save for the whole page
The Configuration page SHALL have one save action, "Save configuration", that stores the configuration fields and the credential inputs together. The credential inputs SHALL NOT have their own Save or Clear buttons or status lines.

#### Scenario: Credential saved with the page
- **WHEN** the owner types a Namecheap API key and presses "Save configuration"
- **THEN** the key is stored under the current account and the page shows the mask in that field

#### Scenario: No separate credential buttons
- **WHEN** the owner opens the Namecheap and Cloudflare sections
- **THEN** there is no Save, Clear or status line for the credentials

### Requirement: Stored credentials show a mask
When a credential is stored, its field SHALL show the mask `******` (a fixed text, not derived from the value) and the page SHALL NOT learn the value. When the field is focused or edited, the mask SHALL be removed so the typed text starts empty. An untouched field SHALL leave the stored credential unchanged on save. A field that was touched and left empty SHALL remove the stored credential on save. A credential that is not stored shows an empty field.

#### Scenario: Stored credential
- **WHEN** a credential is stored and the owner opens the page
- **THEN** its field shows the mask

#### Scenario: Replace
- **WHEN** the owner focuses the field and types a new value, then saves
- **THEN** the old value is replaced and the field shows the mask again

#### Scenario: Untouched
- **WHEN** the owner saves the page without touching the field
- **THEN** the stored credential is unchanged

#### Scenario: Remove
- **WHEN** the owner focuses the field, leaves it empty, and saves
- **THEN** the stored credential is removed and the field is empty

### Requirement: Saving is not blocked by validation
"Save configuration" SHALL store every value the owner entered, including empty or invalid ones, and SHALL NOT be refused because a field fails validation. Fields that fail validation SHALL show their message next to the field as a warning after saving. A credential value that cannot be stored (shorter than 6 or longer than 4096 characters) SHALL show its message next to its field and SHALL NOT stop the other fields from being saved. Starting a run SHALL still be refused with the existing messages while the configuration is invalid or a credential is missing.

#### Scenario: Partial configuration
- **WHEN** the owner fills only the zone name and presses "Save configuration"
- **THEN** the zone name is stored, the other fields show warnings, and nothing is refused

#### Scenario: Reload after partial save
- **WHEN** the owner reopens the page after a partial save
- **THEN** the stored values are shown and the warnings are shown again

#### Scenario: Run needs a valid configuration
- **WHEN** the configuration is incomplete and the owner starts a run
- **THEN** the run is refused with the existing validation messages

#### Scenario: Credential too short
- **WHEN** the owner types 3 characters in a credential field and saves
- **THEN** the other fields are saved and the field shows the length message and is not stored

### Requirement: Rulings on developer review
- What is stored: every field value is stored as entered, including an invalid wildcard name and a host target with missing fields. A request that is not structurally a configuration (not an object, a list that is not a list, an empty account list, an account id of wrong format or duplicated, a reference to an account that does not exist) is refused, because the page has no control that can produce such a state. Everything that reads the configuration (page view, credential status, reminders, run start) tolerates such a configuration without crashing; the architect states how in `design.md`.
- Credentials travel with the configuration save: the two credential-only channels (set, clear) are removed. Each credential in the save request has one of three states: untouched, new value, remove. The untouched state is a flag, never derived by comparing text with the mask, so a real value of `******` typed by the owner is stored as a value.
- Order and result: the configuration fields are stored first, then the credentials; a credential that cannot be stored does not undo the fields. The answer to the save names, per field and per credential, whether it was stored and carries the message of each failure.
- Warnings come from the tool side with the same rules as the run start, in the answer to loading the page and in the answer to saving.
- Run in progress: while a run is not finished, replacing a credential is allowed (the run reads the stored value when it uses it) and removing a credential is refused with a message (the architect states the exact text); other fields follow the existing rule for fields of a run in progress.
- The last-four logic of the credential status may stay in the service but the page does not show it.
- Run start keeps refusing with its existing messages; tests assert that those messages are unchanged for an incomplete configuration.

#### Scenario: Value equal to the mask
- **WHEN** the owner types the six characters `******` into a credential field and saves
- **THEN** the value is stored as a real credential

#### Scenario: Credential removal during a run
- **WHEN** a run is not finished and the owner removes a credential and saves
- **THEN** that credential change is refused with a message and the credential is unchanged

### Requirement: Rulings on QA review
- Touch rule: a credential is touched only by an edit of its text (typing, deleting, pasting). Focusing or tabbing through a field is not a touch: on leaving a field without an edit the mask returns and the stored credential stays. A touched field with empty text removes the credential; a touched field with text stores it. Removal is decided by "text is empty after an edit", never by trimming: six spaces are a valid value and are stored as typed.
- Request and storage acceptance: (a) the save request holds no value field for an untouched credential; (b) typing `******` is stored as a value; (c) the mask text is never written to storage, logs or channels (canary scan).
- Order and failure: the configuration is stored first; if that fails (stale version, write error, locked, migrating) no credential is written and the page shows the failure with the typed credential inputs kept. A credential that cannot be stored keeps its old stored value, its field keeps the typed text and shows the length message; credentials are independent of each other, and the credentials that succeeded show the mask. The success text stays "Configuration saved. ..." and the warnings are listed after it. "Reload configuration" and the stale-configuration notice discard touched credential inputs and show the masks again.
- Validation split: saving stores everything and refuses nothing for validation. Every entry that uses the configuration (start, retry, resume, keep waiting, re-trigger verification, deploy) re-validates and refuses with its existing messages; the architect lists the entries in `design.md`. A credential is never sent to an address that fails the HTTPS rule (checked at use, not at save). A target saved with invalid values is never treated as confirmed.
- Tabs: the one "Save configuration" saves both tabs; invalid Deployment targets values are saved and shown as warnings beside their fields; the existing hint about fields on another tab that are not valid stays (as a warning wording, text decided by the developer with QA).
- Warnings are shown after a save and when a saved configuration is loaded; a configuration that was never saved shows none. They look different from errors and use the existing message texts.
- Accessibility: a stored credential's field has the description "Stored. Type to replace."; the show/hide control shows the same mask text, never anything else.
- Replaced assertions (expected changes, listed by QA): the Save/Clear buttons, status lines and the independence rule of `tool-secrets`; the "saving is refused" statements of `ui-adjustments-5` for invalid address, empty command user name, old configuration with one empty value and empty username with the checkbox off.

#### Scenario: Focus only
- **WHEN** the owner tabs into and out of a stored credential field without typing, then saves
- **THEN** the credential is unchanged and the mask is shown

#### Scenario: Configuration save fails
- **WHEN** the configuration save fails and a credential was typed
- **THEN** no credential is written and the typed text stays in its field

#### Scenario: Too short credential keeps the old value
- **WHEN** the owner replaces a stored credential with a 3-character text and saves
- **THEN** the old credential stays stored and the field shows the length message

### Requirement: Rulings on architect design
- Account structure rules (non-empty list, id format, uniqueness, existing reference) are refused at save as structural errors, replacing the earlier "store and degrade on read" ruling; the architect removes the degrading parts from `design.md` 3.1 and 3.2.
- The answer to a save names which credentials were stored, removed or failed (with the reason), and which fields were kept because a run is not finished; configuration fields are written in one step, so there is no per-field failure.
- Texts: removing a credential while a run is not finished: "A run is not finished. This credential can be removed after the run is finished or abandoned."; confirming a target that has warnings: "Correct the values of this host before confirming."
- A run can stop at a step because an edit made an account or a target invalid in the meantime; after the values are corrected the run can be continued. The README says so.
- The only places that create the Namecheap and Cloudflare clients are the two functions named in `design.md`; a source-scanning test keeps it that way.

#### Scenario: Invalid account structure
- **WHEN** a save request has an empty account list
- **THEN** the save is refused as structurally invalid and nothing is stored

### Requirement: Rulings on QA second review
- A save refused as structurally invalid answers with the code VALIDATION and a message that starts with "The configuration is not valid: " followed by the name of the offending part; nothing is stored.
- Removing a credential that is not stored is not an error: the result is "removed" and nothing changes.
- The hint about fields on another tab that are not valid keeps its existing wording; the developer proposes the exact text of the warning version and QA confirms it before it is asserted.
- A continue entry validates the whole configuration, including hosts unrelated to the run (same as starting a run); this is accepted behaviour.

#### Scenario: Remove an unset credential
- **WHEN** the owner empties the field of a credential that is not stored and saves
- **THEN** no error is shown and nothing changes

### Requirement: Rulings on QA review of the delivery
- Layout: the show and hide control of a credential stays inside the input box when the credential is stored; the description line is outside the box.
- Warning entries show the label of the field the owner sees (and the host name for a deployment target value) followed by the original message, not the internal key.
- A poll that is already running when an address is changed to a non-https value keeps polling with the client it already holds until the current polling window ends, which carries only the credential for the address it was created with; the next step re-validates. This is accepted behaviour.
- `architecture.md` no longer says that the certificate channels answer the last four characters.

#### Scenario: Warning entry shows field label and host
- **WHEN** a deployment target of host "web-1" has an invalid certificate path and the page shows its warning
- **THEN** the entry names the field label and the host name, not `targets.<id>.certPath`
