# Design: ui-adjustments-4

## 1. Context

Sources read: `proposal.md`, `specs/hosts-move/spec.md`, `tasks.md` of this change; `src/renderer/HostsTab.tsx`, `SettingsView.tsx`, `App.tsx`, `ToolPage.tsx`, `tools.ts`, `api.ts`; `ConfigPanel` in `src/tools/cert/ui/Page.tsx`; the `core:hosts:remove` handler in `src/main/core-channels.ts`; target validation in `src/tools/cert/config.ts`; `test/helpers/import-boundary.ts`.

Renderer only. No channel, payload, stored data or host rule changes. No new dependency.

## 2. Facts that shape the design

- `HostsTab` imports the shared pieces from `src/shared/ui/` and the call helper (`call`, `ApiError`) from `src/renderer/api.ts`. It receives one prop, `onStatus`, and uses it once: after a host key is confirmed it writes "Host key of "<name>" confirmed" to the shell status bar.
- A tool page is rendered by `ToolPage` without props, so a tool page cannot write to the status bar today.
- The cert page already imports `src/renderer/api.ts`, and the boundary check allows tool UI code to import renderer code. "Tool UI must not import from the renderer folder" is therefore not a rule that exists today; this design makes it one (section 3.1).
- Removing a host in the main process removes the host and its secrets. It does not touch the stored certificate configuration: a deployment target for that host id stays stored until the configuration is saved without it. This is the behavior today as well.
- `ConfigPanel` loads the hosts list itself, renders one deployment card per existing host from the draft, and renders the "Confirm commands" cards from the stored configuration.

## 3. Decisions

### 3.1 Where the shared code lives

- `src/renderer/HostsTab.tsx` moves to `src/shared/ui/HostsPanel.tsx` (component `HostsPanel`), with its markup, texts, accessible names, dialogs and behavior unchanged.
- `src/renderer/api.ts` moves to `src/shared/ui/api.ts`, and every import is updated. After this, nothing under `src/tools/*/ui/` or `src/shared/ui/` imports from `src/renderer/`.
- The boundary check in `test/helpers/import-boundary.ts` and the lint rule for these folders gain the rule "tool UI code and `src/shared/ui` must not import from `src/renderer`", so the direction stays one-way: renderer and tool UI depend on shared UI, never the reverse.

Rejected: importing `HostsTab` from the renderer folder into the cert page (allowed by today's check, but it makes a tool depend on the shell's screens); copying the host UI into the cert tool (two copies of the host key dialog, the most security-relevant screen); giving the cert tool its own host channels (hosts are a core service used by any tool).

### 3.2 Status bar message

The message after a confirmed host key must keep appearing in the status bar. Tool pages get one optional prop, `onStatus`, with the same type the Settings tabs use. `App` passes its status setter to `ToolPage`, `ToolPage` passes it to the page component, and the type of the entries in `src/renderer/tools.ts` changes from a component without props to a component with this optional prop. The prop type is declared in `src/shared/ui/` so a tool page can name it without importing the renderer. A tool page that ignores the prop keeps working.

Rejected: a banner inside the Hosts section instead of the status bar (a different place and a new element for an existing message); a global event (a second path into the status bar next to the `core:status` event from the main process).

### 3.3 Placement and Settings

- The Deployment targets tab renders, in this order: the shared banners of `ConfigPanel`, the heading "Hosts" with `HostsPanel`, the heading "Deployment targets" with the host cards and the save button, then "Confirm commands".
- `HostsPanel` is mounted only while the Deployment targets tab is shown. An open host form, including a typed password or passphrase, is discarded when the user switches to another tab. This is intended (a typed secret is not kept in memory behind a hidden tab) and matches what happens today when leaving Settings > Hosts.
- Settings has the tabs "Secrets" and "Security". The tab type loses the `hosts` value; both places in `App.tsx` that open Settings on the Hosts tab (the sidebar button and the fallback when no tool exists) open "Secrets".
- The hint text changes as the spec says. The sentence "Both are entered in the Secrets tab." stays correct.

### 3.4 Keeping the deployment list in sync

`HostsPanel` gets an optional callback that it calls with the current hosts list every time it has loaded the list (first load and after every add, edit, remove and host key confirmation). `ConfigPanel` passes a handler that:

1. replaces its own `hosts` state with the new list (card titles follow a rename; a new host gets a card with deployment switched off);
2. removes from the draft every target whose host id is not in the new list, and changes nothing else in the draft.

No reload of the configuration happens, so unsaved deployment edits and unsaved Configuration-tab edits stay. `ConfigPanel` keeps its own first load of the hosts list, because the Configuration tab can be opened first and the cards must not depend on `HostsPanel` having been mounted.

### 3.5 A removed host

After the removal succeeds:

- its deployment card disappears (it is rendered from the hosts list);
- its target is removed from the draft (step 2 above), so the next save stores the configuration without it;
- the stored configuration still contains the target until that save. The "Confirm commands" section, which shows the stored configuration, does not show a card for a host id that is no longer in the hosts list;
- because something is now pending that the user did not type, a notice is shown above the deployment cards while the stored configuration has a target for a host that no longer exists: it says that the host was removed and that saving the configuration removes its deployment settings. The wording is a new visible string and is set in the spec.

The configuration is not saved automatically: a save can reset command confirmations and is rejected while the form is stale, and neither should be triggered by a remove click. The main process is not changed to clean the certificate configuration when a host is removed; that would be a new coupling from the hosts service to a tool and is outside this change. A run started while a stored target points at a removed host fails for that host as it does today.

## 4. Impact and tests

| Area | Files |
|---|---|
| Shared UI | `src/shared/ui/HostsPanel.tsx` (moved), `src/shared/ui/api.ts` (moved), a small type for the tool page prop |
| Shell | `src/renderer/SettingsView.tsx`, `App.tsx`, `ToolPage.tsx`, `tools.ts`, imports of the call helper in the other renderer files |
| Cert page | `src/tools/cert/ui/Page.tsx` |
| Boundary | `test/helpers/import-boundary.ts`, `eslint.config.mjs` |

- Existing host UI tests keep their assertions and change only the import path and, where they go through Settings, the way they reach the hosts UI.
- New tests: Settings shows two tabs with Secrets selected, also when no tool exists; the Hosts section is above the deployment cards; adding a host adds a card and keeps a typed deployment edit and a typed Configuration-tab edit; renaming a host changes the card title and keeps edits; removing a host with a target in the draft removes the card, the next save request has no target for it, the notice of section 3.5 is shown until that save, and no "Confirm commands" card is shown for it; the status bar shows the confirmation message when a host key is confirmed from the cert page; an open host form is gone after switching tabs and back; the boundary check reports an import from `src/renderer` in tool UI or shared UI code.
- Compatibility and rollback: no stored data changes; rollback is reverting the files.
- Security: the host key dialog, its focus handling and the copy buttons are the same component as before. No secret gains a new path: the host form's secret input stays write-only and is dropped on tab switch.
