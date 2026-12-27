# Design: ui-adjustments-3

## 1. Context

Sources read: `proposal.md`, `specs/cert-tabs/spec.md`, `tasks.md` of this change; `CertPage` and `ConfigPanel` in `src/tools/cert/ui/Page.tsx`; the `setConfig` handler in `src/tools/cert/index.ts` and `ConfigStore.save` in `src/tools/cert/config.ts`.

The change is in the renderer only, in one file. No channel, payload, stored data, validation rule or confirmation rule changes. No new dependency.

## 2. Today

`CertPage` holds the selected tab (`run` or `config`) and renders either `RunPanel` or `ConfigPanel`. `ConfigPanel` holds everything about the configuration in its own state: the loaded view (stored configuration, per-host command text with digest and confirmed flag, secret status), the hosts list, the draft being edited, field errors, the general error, the "saved" flag and the "stale" flag. It loads on mount. Saving sends the whole draft plus the certificate id the view was loaded with; the main process rejects the save with `STALE_CONFIG` when the stored certificate id differs. Leaving for the Run tab unmounts `ConfigPanel`, so unsaved edits are dropped and the configuration is loaded again on return.

## 3. Decisions

### 3.1 Three tabs, one configuration state

The tab state gets a third value. The tab list shows "Run", "Configuration", "Deployment targets" in that order, with the same markup as today (`role="tab"`, `aria-selected`).

`ConfigPanel` stays one component and keeps all of its state. It receives which of the two configuration tabs is selected and renders only that tab's sections:

- Configuration: the Certificate section with its note, the Namecheap and Cloudflare section, the line about the two secrets, and a save button.
- Deployment targets: the heading "Deployment targets", the host sections, a save button, and the "Confirm commands" section.
- On both: the general error banner, the "Reload configuration" button shown after a stale save, and the "saved" banner. They render above the sections, as today.

`CertPage` renders the same `ConfigPanel` element for both configuration tabs, so switching between them does not unmount it. This is the mechanism that keeps unsaved edits: one shared draft, nothing to prompt.

Rejected: two components with separate drafts and a save prompt on switching (two copies of the load, save, stale and error logic, and a new dialog); storing the draft outside React, for example in a module variable (the shell design keeps renderer state in React state only so that locking discards it); saving automatically on switching (a tab click would write configuration and could reset command confirmations without the user asking).

### 3.2 Save

There is one save action and it is the existing one: it sends the whole draft with the loaded certificate id. Each configuration tab shows the same "Save configuration" button. A save from either tab therefore writes every unsaved edit of both tabs. A per-tab save (sending the stored values for the other tab's fields) is rejected: after it, the page would show "Configuration saved" while edits on the other tab are still unsaved, and the stale check and the confirmation reset would apply to half a form.

The stale protection is unchanged: same payload field, same error, same "Reload configuration" button, which reloads the view and replaces the whole draft on both tabs.

### 3.3 Validation errors on the other tab

Field errors are keyed by field path; keys that start with `targets.` belong to the Deployment targets tab, all others to the Configuration tab. Each tab shows the field errors of its own fields. When a save fails and at least one field error belongs to the tab that is not shown, the error banner adds one sentence that names the other tab, so the user is not left with a general error and no marked field. The sentence is a new visible string and its wording is set in the spec.

### 3.4 Confirmation

The "Confirm commands" section moves with the host sections. Its data comes from the loaded view (stored configuration), not from the draft, exactly as today, so it shows the commands as last saved; the existing "saved" banner already tells the user that changed hosts need a new confirmation. The confirm call and its digest are unchanged.

### 3.5 Leaving for the Run tab

Unchanged from today: switching to Run unmounts `ConfigPanel`, unsaved edits are dropped, and the configuration is loaded fresh on return. Keeping the draft across a visit to Run is not part of this change: a run can change the stored certificate id and the confirmation state in the meantime, and a fresh load on return is what keeps the form current.

## 4. Impact and tests

- File: `src/tools/cert/ui/Page.tsx` only. Styles: none required.
- Existing tests that open the Configuration tab and then use deployment fields, the save result banner for hosts, or the command confirmation must select the new tab first; the location test of `ui-adjustments-2` changes to the new rule.
- New tests: tab order; each tab shows only its sections; an edit on one tab is still in the field after switching to the other tab and back; saving from either tab sends the whole draft including the other tab's edit and the loaded certificate id; a stale rejection shows the reload button on both tabs and reloading replaces both tabs' fields; a field error on the hidden tab adds the sentence of section 3.3 and the field shows its error after switching; confirmation after a saved change works from the new tab.
- Compatibility and rollback: no stored data changes; rollback is reverting the file.
- Security and performance: no new data path; the same components render in two groups.
