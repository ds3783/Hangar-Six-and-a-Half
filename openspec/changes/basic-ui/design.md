# Design: basic-ui

Basis: `architecture.md` (sections 3, 5, 6, 8), `README.md` "Handling secrets", `proposal.md` of this change, and `design.md` of `architecture-scaffold` (dispatcher, preload surface, core services). Depends on `architecture-scaffold`.

## 1. Scope of this design

Renderer shell (layout, navigation, settings, log viewer) and the `core:*` IPC handlers it needs. No authentication, no certificate logic.

## 2. Renderer structure

- React function components under `src/renderer/`. Plain CSS files per component. No component library and no CSS framework: the UI is a sidebar, three forms and one list.
- Navigation is a single piece of state in the shell component: `{ view: 'tool', toolId } | { view: 'settings', tab } | { view: 'logs' }`. No router library: there are no URLs to share and no browser history requirement.
- The whole shell tree sits under one top-level component that can be replaced as a unit. `password-protection` swaps it for the lock screen; nothing in this change may keep UI state outside that tree (no module-level caches of hosts, logs or tool data).

## 3. Tool pages

- `src/renderer/tools.ts` maps tool id to a lazily loaded page component exported from `src/tools/<id>/ui/`. Adding a tool adds one line here, mirroring the registry in the main process.
- The sidebar shows the result of `listTools()` (authoritative, from the main-process registry). A tool present in the registry but without a renderer entry shows a "no page" placeholder; a tool marked failed at startup shows its error state.
- This change ships a minimal `cert` tool module (id, title, no IPC handlers) added to the registry, and `src/tools/cert/ui/` with the placeholder text "Not implemented yet". `cert-auto-renew` replaces both.
- A tool page talks to the main process only through `invoke` / `on` with its own `tool:<id>:` channels.

## 4. IPC channels added

Registered by this change as thin handlers over the scaffold's services (the scaffold registers only `core:tools:list`). All are registered with `access: 'requires-unlock'` (the default).

| Channel | Payload | Result |
|---|---|---|
| `core:hosts:list` | - | Host records, each with `secretIsSet` (whether its passphrase or password is stored); no secret value |
| `core:hosts:create` / `core:hosts:update` | Host fields plus optional `secret` (the passphrase or password); `update` also carries `id` | Saved record, or validation errors per field. The secret's length is checked before the host is changed, so a rejected secret leaves the host as it was |
| `core:hosts:remove` | `id` | -, or a refusal message (host is another host's jump host, or a tool's removal guard refused) |
| `core:hosts:probeHostKey` | `id` | SHA-256 fingerprint presented by the server |
| `core:hosts:confirmHostKey` | `id`, `fingerprint` | Stores the fingerprint on the host, only if it equals the value the last probe of that host returned. The remembered probe result is discarded on every update of the host, so a value probed before an address, port or jump host change cannot be confirmed afterwards. A probe that was still running when the host was updated must not be remembered either: its result is dropped when it returns |
| `core:secrets:slots` | - | For every tool: its `secretSlots` with `{ isSet, last4? }` |
| `core:secrets:set` | `name`, `value` | - |
| `core:secrets:remove` | `name` | - |
| `core:logs:listMonths` | - | Months that have at least one operation |
| `core:logs:listOperations` | `month`, `cursor`, `limit` | Page of operation summaries, newest first |
| `core:logs:read` | `operationId`, `offset`, `limit` | Page of redacted log lines |
| `core:status` (event, main to renderer) | - | `{ level, text }` for the status area |

Rules:

- There is no channel that returns a secret value. `core:secrets:set` is write-only. The acceptance test enumerates the dispatcher's registered channels and asserts that none of their responses contains a value previously written through `core:secrets:set`.
- `core:secrets:set` accepts only names that belong to a declared slot (`<toolId>.<key>`) or to an existing host (`host.<id>.passphrase`, `host.<id>.password`). Arbitrary names are rejected, so the renderer cannot overwrite unrelated entries. Values shorter than 6 characters are rejected (rule of the `secrets` service).
- `last4` is returned only for slots of kind `apiKey` and only when the value is at least 12 characters long. Passphrases and passwords show "set" only. Reason: the last four characters of a short secret are a large fraction of it.
- All validation lives in the main-process handlers (`hosts` service rules from the scaffold design). Form validation in the renderer is a convenience and is not relied on.

## 5. Settings

- Hosts tab: table of hosts; add / edit form with name, address, port, user, auth type (`key` or `password`), key file path, optional jump host, tags; passphrase or password field that writes the per-host secret.
- Re-verifying a host that already has a confirmed fingerprint: when the newly presented fingerprint differs from the stored one, the dialog shows both values and a warning that the server's key has changed, and the confirm button is labelled as replacing the stored key. A silent replacement would defeat the purpose of the check.
- Host key step: after saving a host, the form calls `core:hosts:probeHostKey`, shows the fingerprint, and stores it only when the owner confirms. A host without a confirmed fingerprint is shown as "not verified" and cannot be used by the `ssh` service (enforced in the scaffold's `ssh` service, not here). When the address, the port or the jump host changes, the stored fingerprint is cleared (done by the `hosts` service).
- Secrets tab: one row per declared slot, grouped by tool, showing "not set", "set", or the last four characters; an input to set or replace; a remove button. The input is cleared from component state immediately after a successful save.
- Removing a host asks for confirmation and states that its stored secrets are removed too.

## 6. Log viewer

- Left: operations of the selected month, newest first, loaded page by page.
- The month selector lists only months returned by `core:logs:listMonths`.
- Right: lines of the selected operation in written order (oldest first), loaded page by page on scroll.
- Lines are already redacted at write time; the viewer does no redaction of its own and never requests raw files.

## 7. Status area

A fixed bar at the bottom shows the latest `core:status` event and tool-failed-at-startup notices. It holds the last message only.

## 8. Tests

`vitest` with `@testing-library/react` and `jsdom`; `window` bridge functions are replaced by fakes. These two test libraries are the only new dependencies of this change.

- Navigation: clicking a sidebar entry renders that tool's page; a tool without a renderer entry renders the placeholder.
- Hosts form: a server-side validation error for `port` is displayed next to the port field; the list refreshes after create, update and remove.
- Host key: the fingerprint is stored only after confirm; changing the address clears it.
- Secrets: after save, the input is empty and the row shows "set" or the last four characters; the component never renders the submitted value.
- Main-process handlers: arbitrary secret name rejected; `last4` absent for a passphrase slot and for an 11-character API key; a 5-character value rejected; removal of a host that is another host's jump host rejected; the channel enumeration test from section 4.
- Log viewer: requesting page two calls `core:logs:read` with the next offset and does not re-request page one.

## 9. Compatibility and rollback

Adds channels and renderer code only; no change to stored file formats. Rollback is reverting the commits.

## 10. Risks

| Risk | Handling |
|---|---|
| A secret typed into an input stays in React state or in a devtools snapshot | State cleared on save and on unmount; devtools are not opened in packaged builds |
| Renderer state survives a lock | Rule in section 2; verified by `password-protection` tests |
