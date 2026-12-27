# Design brief for Claude Design: Hangar-Six-and-a-Half (6½)

Written from the interface implemented on 2026-12-27. It replaces the earlier brief. The mockups in `docs/design/pages/` were drawn from that earlier brief and no longer match the app.

## 0. What to do

1. Redraw every screen in section 4 so that the mockups match the app as it is today. These screens are not being redesigned.
2. Design the three changes to the Deployment targets tab in section 5. These are not implemented yet. Field details are in `docs/deployment-targets-requirements.md`.
3. Light and dark theme for every screen and state.
4. Do not add screens, fields or features.

Current screenshots of the app (light and dark) can be supplied with this brief. Where a screenshot and this text differ, say so instead of choosing silently.

### What changed since the old mockups

| Old mockups | The app today |
|---|---|
| Name "Hangar6" | "Hangar-Six-and-a-Half", shown in the window as "Hangar 6½" |
| Settings tabs Hosts, Secrets, Security | Settings has only Security |
| Hosts live in Settings | Hosts live in Certificates, tab "Deployment targets" |
| API key and token entered in Settings, Secrets | Entered on the Configuration tab, saved with "Save configuration" |
| Certificates tabs Run, Configuration | Run, Configuration, Deployment targets |
| The app creates the key and CSR | The owner pastes or loads a CSR and keeps the private key |
| Deploy is the last step of a run | Six reissue steps; Deploy is a separate action on the stored certificate |
| Private key path and key file mode per host | Removed |
| Services nginx, shadowsocks, trojan | Also v2ray; each host has "Use sudo" |
| "Check a certificate chain" section | Removed |
| Password 10 to 128 characters | 6 to 20 characters |

The mockups in `docs/design/deployment-targets/` already cover the three changes of section 5. Use them as the starting point, correct the app name to "Hangar 6½", and keep the other screens consistent with this brief.

## 1. Product

A single-user desktop app (Electron, macOS first) for an operator who runs a few personal servers. Its one tool, "Certificates", asks Namecheap to reissue a wildcard TLS certificate from the owner's CSR, proves domain control through a CNAME record in Cloudflare, stores the certificate, and deploys it to hosts over SSH when the owner says so. The sidebar lists tools so that more can be added later.

The app holds API credentials, so it should look careful and trustworthy. The mascot icon is the only playful element.

## 2. Visual style

Unchanged from the existing design: `docs/design/tokens.css`, `components.css`, `README.md`. App icon: `docs/app-icon.png`, used as supplied. UI text is English and is written exactly as below (tests and accessibility labels depend on it). Window 1100 x 720, minimum 900 x 600. Desktop only.

## 3. Shell

- Sidebar (200 px): icon and "Hangar 6½"; "Certificates"; at the bottom "Settings", "Lock now", "Logs".
- Status bar, one line, latest message only, default "Ready"; levels info, warning, error.
- Status bar messages worth drawing:
  - "Some existing data could not be encrypted. It will be retried at the next unlock." (warning, may end with "Affected: <files>.")
  - "Some data could not be converted. It will be retried at the next unlock." (warning, same ending)
  - "Auto-lock timeout saved", "Password changed", "Host key of \"web-1\" confirmed" (info)

## 4. Screens as implemented

### 4.1 Set a password
Mascot, "Set a password", "The password protects the app and all data stored by it. Choose 6 to 20 characters.", note "A forgotten password cannot be recovered. The only way back in is a reset, which erases all stored data.", fields "Password" and "Repeat password" (each with a show/hide button), "Set password".
States: "The password must have 6 to 20 characters"; "The two passwords are not the same"; warning "Warning: secrets are already stored. Setting a password erases all existing stored secrets. Hosts and other data are kept and encrypted with the new password."; "Encrypting existing data. Keep the app open." with inputs and button disabled.

### 4.2 Locked
Mascot, "Locked", "Password" (show/hide), "Unlock", text button "Forgot the password?".
States: wrong password (field cleared); "Too many failed attempts. Try again in 42 s." with Unlock disabled; "Encrypting existing data. Keep the app open."; damaged store (error message instead of the form); reset panel: "Reset erases ALL data stored by this app: hosts, certificate configuration, certificates and their private keys, run records, logs, API keys, passphrases and passwords. It also removes the password. This cannot be undone.", field "Type RESET to confirm", danger button "Erase all data and reset" (disabled until the text is exactly RESET).

### 4.3 Settings
One tab, "Security". Card "Auto-lock": "Lock after this many idle minutes (1-60)", "Save timeout". Card "Change password": "Current password", "New password", "Repeat new password", "Change password". Errors appear inside the card.

### 4.4 Logs
"Logs", "Month" selector, two panes. Left: operations, "start time · tool ·" plus an outcome badge ("running" while unfinished), "More operations". Right: log lines in monospace, "timestamp [step] message", errors and warnings with an icon, "More lines".
States: "No logs", "No lines.", "Cannot read the logs: <message>".

### 4.5 Certificates, tab Run
From top to bottom:

**Reissue card** (only when no run is unfinished)
- "Last run: finished, certificate stored." or "Last run: abandoned."
- "The reissue will be sent for certificate id **<id>**." with "(the pending id of an earlier run: Namecheap has already replaced the current one)" when it applies.
- Large monospace text area "Certificate signing request (CSR), PEM. You keep the private key; never paste it here."
- File input "Load CSR from a file"; primary button "Start reissue".
- Errors, for example "The file is too large for a certificate signing request (at most 64 KB)".

**Stored certificate card** (when a certificate is stored; only the newest one exists)
- Heading "Stored certificate"; rows "Domain names", "Issued", "Expires", "Stored", "Certificate id" (dates as YYYY-MM-DD).
- Primary button "Deploy"; "Deploying…" while running.
- "Hosts": one entry per deployment target. A summary line: host name, a badge "not deployed", "verified" or "failed", optional "(TLS not checked)", and at its right end the button "Force redeploy" (verified) or "Retry host" (failed). The error text of a failed host is on its own line below. Sub-steps "name: status (detail)" are collapsed by default; a click on the summary line (arrow, name, badge) opens or closes them for that host. A host without a result or without steps has no arrow.

**Run** (when a run exists)
- "Reissue for certificate id **<id>**" (optionally "(pending id of an earlier run)").
- Two columns. Left, "Steps": 1 Take your CSR, 2 Request reissue at Namecheap, 3 Write validation CNAME, 4 Wait for issuance, 5 Download and verify certificate, 6 Remove validation CNAME. Statuses pending, running, ok, waiting, failed.
- Right: failure message; "Validation CNAME: <name> → <target>" with a copy button on each, optionally "(existing record, reused)"; "Namecheap status: <status> (<description>)"; notices; "Warning: …"; cleanup error with "Retry cleanup".
- Action bar while unfinished: "Running…"; or "Check again" and "Send reissue"; or "Keep waiting" and "Re-trigger validation"; or "Retry step"; or "Resume". Always "Abandon run", which asks inline "Abandon this run? The validation record this run created is deleted." with "Keep run" and "Yes, abandon".

Frames: first use (no certificate), finished with certificate, running and waiting for issuance, timeout, deploying, deploy failed on one host, abandon confirmation.

### 4.6 Certificates, tab Configuration
- "Certificate". Note "While a run is not finished, the wildcard name and certificate id are kept as they are when you save." Fields "Wildcard name (for example *.example.com)", "Current Namecheap certificate id".
- "Namecheap". "Namecheap username" (help "Your Namecheap account user name. It is also sent as the API user."); checkbox "Use a different user name for commands", which shows "Command user name" (help "Only if the user name for commands differs from your account user name."); "Allowlisted public IPv4 of this computer" (help "The IPv4 address listed under Profile > Tools > Namecheap API Access > Whitelisted IPs. Namecheap accepts IPv4 only."); "Namecheap API URL"; "Namecheap API key".
- "Cloudflare". Note "While a run is not finished, the zone name is kept as it is when you save." Fields "Cloudflare zone name", "Cloudflare zone id", "Cloudflare API URL", "Cloudflare token".
- One primary button "Save configuration".

Credential fields ("Namecheap API key", "Cloudflare token"): a stored value is shown as the fixed text ****** with the help "Stored. Type to replace."; it empties on focus; a show/hide button reveals only what has been typed.

States: field error (blocks nothing else on the page); field warning (the value was saved but must be corrected before a run); after saving "Configuration saved. Hosts whose paths or commands changed need a new confirmation."; "Saved with values that need correction before a run:" followed by a list; stale configuration with "Reload configuration".

### 4.7 Certificates, tab Deployment targets (today)
This is what section 5 changes.
- "Hosts": "Add host"; table Name, Address, User, Authentication ("key file", "key file + passphrase", "password (set)", "password (not set)"), Host key ("verified" / "not verified"), actions "Edit", "Verify", "Remove". Empty: "No hosts yet."
- Add/edit form below the table: "Name", "Address", "Port", "User", "Authentication" ("Key file", "Password"), "Key file path", "Key passphrase (optional)" or "Password (optional)", "Jump host" ("None"), "Tags (comma separated)", "Use sudo", "Save host", "Cancel".
- "Deployment targets": one block per host: "Deploy to this host", "Certificate path (receives the full chain)", "Owner (optional)", "Group (optional)", services with "Pre-check command (optional)", "Reload or restart command", "Status command", "Remove service"; "Add nginx", "Add shadowsocks", "Add trojan", "Add v2ray"; "Save configuration".
- "Confirm commands": "The tool runs exactly the text shown here on the host. Confirm each host before its first deployment; any later change needs a new confirmation." Per host: monospace text with copy, then "Confirmed." or "Confirm these commands".
- Dialog "Confirm removal": "Remove host \"web-1\"? Its stored secrets are removed too." "Cancel", "Confirm remove".
- Dialog "Host key": "Contacting the host…"; first time "The server presented this SHA-256 host key fingerprint:" with "Reject" / "Confirm fingerprint"; changed: "Warning: the server key has changed since the stored fingerprint was confirmed.", both fingerprints, "Replace stored fingerprint"; "Could not read the host key: <message>", "The host stays \"not verified\".", "Close".

## 5. Changes to design (not implemented yet)

1. A host's deployment settings are managed inside that host; no separate "Deployment targets" block remains.
2. Add and edit open a separate sub-page or dialog, not a form on the list page.
3. Command confirmation is a popup dialog.

## 6. Deliverables

Light and dark mockups for every screen and state above, grouped by screen; an updated component sheet if a component changed (password field with show/hide, stored-certificate card, credential field are new since the old sheet).
