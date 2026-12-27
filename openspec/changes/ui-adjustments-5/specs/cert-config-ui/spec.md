## ADDED Requirements

### Requirement: Provider sections on the Configuration tab
The Configuration tab SHALL group fields into a Certificate section (wildcard name, current Namecheap certificate id), a Namecheap section and a Cloudflare section. The Cloudflare section SHALL contain the zone name, the zone id and the Cloudflare API URL, and say whether the Cloudflare token is set (entered in the Secrets tab). The Namecheap section SHALL contain the fields of the next requirement and say whether the Namecheap API key is set (entered in the Secrets tab).

#### Scenario: Separate sections
- **WHEN** the owner opens the Configuration tab
- **THEN** three sections are shown, and no Cloudflare field appears in the Namecheap section nor the reverse

### Requirement: Namecheap fields
The Namecheap section SHALL show, in this order: "Namecheap username" (help: the account user name; it is also the API user), "Allowlisted public IPv4 of this computer" (help: the address listed under Profile > Tools > Namecheap API Access > Whitelisted IPs; only IPv4 is accepted by Namecheap), and "Namecheap API URL". A checkbox "Use a different user name for commands" SHALL reveal a second field "Command user name"; it is off unless the stored API user and user name differ. When it is off, the saved configuration SHALL store the same value for the API user and the user name, and requests to Namecheap SHALL carry exactly the parameters they carry today.

#### Scenario: One username
- **WHEN** the owner enters one Namecheap username and saves with the checkbox off
- **THEN** the stored API user and user name are equal and a request carries that value for both

#### Scenario: Stored different values
- **WHEN** a stored configuration has different API user and user name
- **THEN** the checkbox is on and both values are shown unchanged

#### Scenario: Invalid address
- **WHEN** the allowlisted address is not a valid IPv4 address
- **THEN** saving is refused with the existing message for that field

### Requirement: Rulings on QA review
- Field table (all fields of the Configuration tab; the Deployment targets and Run tabs are unchanged). Certificate section: "Wildcard name (for example *.example.com)", "Current Namecheap certificate id", and the note "While a run is not finished, the wildcard name and certificate id are kept as they are when you save." Namecheap section: "Namecheap username", "Command user name" (only when the checkbox is on), "Allowlisted public IPv4 of this computer", "Namecheap API URL", the API key status line. Cloudflare section: the note "While a run is not finished, the zone name and zone id are kept as they are when you save.", "Cloudflare zone name", "Cloudflare zone id", "Cloudflare API URL", the token status line. Section headings: "Certificate", "Namecheap", "Cloudflare". The old heading "Namecheap and Cloudflare" and the old labels "Namecheap API user" and "Namecheap user name" no longer appear.
- Mapping: the field "Namecheap username" is stored as `apiUser`; "Command user name" is stored as `userName`. With the checkbox off, both stored values equal the username field and the text typed in "Command user name" is not stored. The checkbox state is not stored: it is on exactly when the stored `apiUser` and `userName` differ at load. A value typed in "Command user name" stays in the page until the page is reloaded, so unchecking and checking again shows it again.
- Validation: with the checkbox off, only "Namecheap username" is required (message "Required", shown under that field). With it on, both fields are required (message "Required" under the empty one). Equal values with the checkbox on are accepted and stored as they are; after saving and reloading the checkbox is off. The IPv4 field keeps the message "Enter the allowlisted public IPv4 address" under that field.
- Old configurations: nothing is filled in automatically. If only one of the two stored values is empty, the values differ, so the checkbox is on, both fields are shown with their stored values and saving requires the empty one. If both are empty the checkbox is off.
- Status lines (plain text, not links; they point to the Secrets tab by name): "Namecheap API key: set (ends <last four>). Enter or change it in the Secrets tab." or "Namecheap API key: not set. Enter it in the Secrets tab."; the same with "Cloudflare token". They sit at the end of their own sections.
- Fixed help texts (asserted verbatim). Namecheap username: "Your Namecheap account user name. It is also sent as the API user." IPv4: "The IPv4 address listed under Profile > Tools > Namecheap API Access > Whitelisted IPs. Namecheap accepts IPv4 only." Checkbox label: "Use a different user name for commands". Command user name: "Only if the user name for commands differs from your account user name."
- Request baseline: for the same stored values, requests to Namecheap carry the same `ApiUser`, `UserName`, `ClientIp`, `ApiKey` and `Command` as before this change, with `ApiUser` taken from `apiUser` and `UserName` from `userName`.
- Evidence for tasks 1.3: the developer records document links with the fetched text, or a sandbox request and response, in `review.md`; no sent field is removed before that and this change does not remove any.

#### Scenario: Checkbox off
- **WHEN** the owner types "alice" in "Namecheap username", leaves the checkbox off and saves
- **THEN** stored `apiUser` and `userName` are both "alice" and a request carries "alice" for both

#### Scenario: Checkbox on and empty second field
- **WHEN** the checkbox is on, "Command user name" is empty and the owner saves
- **THEN** saving is refused with "Required" under "Command user name"

#### Scenario: Old configuration with one empty value
- **WHEN** a stored configuration has `apiUser` "alice" and `userName` empty
- **THEN** the checkbox is on, both fields are shown and saving requires "Command user name"

### Requirement: Rulings on developer review
- "Namecheap API URL" is an ordinary field at the end of the Namecheap section (no collapsing); likewise "Cloudflare API URL" at the end of the Cloudflare section.
- Unchecking the checkbox does not clear "Command user name" on the page; only at save time, with the checkbox off, `userName` is set to the value of "Namecheap username" before validation (so no "Required" error appears for the hidden field).
- The checkbox state is recomputed from the stored values at the first load and after "Reload configuration".

#### Scenario: Empty username with the checkbox off
- **WHEN** "Namecheap username" is empty, the checkbox is off and the owner saves
- **THEN** "Required" is shown under "Namecheap username" and nothing is shown for the hidden field

#### Scenario: Reload recomputes the checkbox
- **WHEN** the owner turns the checkbox on, then clicks "Reload configuration" and the stored values are equal
- **THEN** the checkbox is off

### Requirement: Rulings on architect review
- The checkbox state is computed only when the configuration is read from storage (first load and "Reload configuration"); it is not recomputed after a successful save in the same visit.
- Unchecking the checkbox keeps the typed value of "Command user name" on the page (a misclick loses nothing). It is the saved result that is fixed: with the checkbox off, `userName` is set to the value of "Namecheap username" at save time. This replaces the idea of copying the value at the moment of unchecking.
- The note about values kept while a run is not finished is split in two, one per section, as written in "Rulings on QA review" (wildcard name and certificate id under Certificate; zone name and zone id under Cloudflare). It is not moved above the headings.
- Both API URL fields are ordinary always-visible fields.
- Any example address in a help text uses only the 192.0.2.0/24 range. Each help text is linked to its input with `aria-describedby`.

#### Scenario: Uncheck keeps the value
- **WHEN** the checkbox is on with "Command user name" "bob", the owner unchecks it and checks it again
- **THEN** "Command user name" shows "bob" again, and a save made while it was off stored `userName` equal to "Namecheap username"

### Requirement: Placement of the command user name option
In the Namecheap section the checkbox "Use a different user name for commands" and, when it is on, the field "Command user name" appear directly after "Namecheap username" and before "Allowlisted public IPv4 of this computer" (this replaces the earlier placement after the API URL and matches the field table of "Rulings on QA review", so related fields stay together).

#### Scenario: Placement
- **WHEN** the owner opens the Configuration tab with the checkbox on
- **THEN** in the Namecheap section the order is username, the checkbox, "Command user name", allowlisted IPv4, API URL, the API key status line
