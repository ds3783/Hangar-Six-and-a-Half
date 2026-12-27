# Deployment targets page: requirements for design

For: Claude Design. Scope: the **Deployment targets** tab of the Certificates tool in Hangar-Six-and-a-Half (desktop app). This document describes what to design. No code changes are made from it; an implementation change is written after the design is finished.

## What the owner asked for

1. The deployment settings of a host are managed inside that host. There is no separate "Deployment targets" block on the page.
2. Adding and editing a host happen in a separate sub-page or dialog, not inline on the current page.
3. Command confirmation is shown in a popup dialog.

## The page today

One scrolling page with four parts:

1. **Hosts**: an "Add host" button and a table (name, address:port, user, authentication, host key state, actions Edit / Verify / Remove). Add and Edit open a form below the table, on the same page. Remove and Verify already use dialogs.
2. **Deployment targets**: one block per host with a "Deploy to this host" checkbox and, when checked, its settings.
3. A "Save configuration" button for the deployment settings. Hosts have their own "Save host" button.
4. **Confirm commands**: one card per host with the exact command text and a "Confirm these commands" button.

## What to design

### A. Host list (the page itself)

- "Add host" and one row per host with today's information and the actions Edit, Verify, Remove.
- Because the separate blocks go away, each row also has to show whether the host is deployed to, and whether its commands are confirmed or still need confirmation, with a way to open the confirmation.
- Empty state: no hosts yet.

### B. Add / edit a host (sub-page or dialog)

One place that holds both groups of settings. The designer chooses sub-page or dialog; the content is long (several services, each with three commands), so it has to scroll well.

Connection:

| Field | Notes |
|---|---|
| Name, Address, Port, User | Port defaults to 22 |
| Authentication | "Key file" or "Password" |
| Key file path | Only for "Key file" |
| Key passphrase / Password | Optional secret |
| Jump host | "None" or another host |
| Tags | Comma separated |
| Use sudo | Checkbox; deployment runs as root |

Deployment:

| Field | Notes |
|---|---|
| Deploy to this host | When off, the fields below are not shown |
| Certificate path | Receives the full certificate chain |
| Owner, Group | Optional |
| Services | Zero or more of nginx, shadowsocks, trojan, v2ray; each can be added and removed |
| Per service: Pre-check command (optional), Reload or restart command, Status command | Filled with defaults when the service is added; editable |

One Save and one Cancel for the whole sub-page or dialog.

### C. Command confirmation popup

- Shows the host name and the exact command text that will run, in a monospace block that may be long, with a way to copy it.
- The text states when the commands run as root.
- Actions: confirm these commands, or close without confirming.
- A host must be confirmed before its first deployment, and again after a change to what will run.
- The designer proposes when the popup appears (for example after saving a change, and from the host list).

## States to cover

- Field error (input cannot be saved) and field warning (saved, but has to be corrected before deploying). Incomplete deployment settings can be saved; they are reported as warnings.
- A secret is already stored.
- Host key not verified, verified, and changed (existing dialog).
- Commands confirmed / not confirmed.
- Removing a host (existing dialog), including a refusal message when removal is not allowed.
- Loading, and failure to read the hosts.

## Constraints

- Keep the app's existing visual style (`docs/design-prompt.md`), light and dark themes.
- Keep the other tabs of the Certificates tool (Run, Configuration) unchanged.
- UI text is English.
- No new features beyond the three points above.

## To be settled when the implementation change is written

- Removing a host also removes its deployment settings (today they stay until the configuration is saved).
