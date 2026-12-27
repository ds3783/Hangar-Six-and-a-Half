# Design

## Context

- `tool:cert:deploy { version }` clears all results of the version and processes every configured target. `tool:cert:retryHost` clears and processes one. Both go through `enterDeploy` in `workflow.ts`, which checks **all** targets first (`checkDeploy`).
- The Run tab gets target ids and results with the certificate, and host names from `core:hosts:list`. It does not know addresses, warnings or confirmations per host.
- `getConfig` already answers the warnings (`targets.<id>.<field>`) and, per target, whether its commands are confirmed. The Deployment targets tab derives its row state from them.

## Goals / Non-Goals

**Goals:** the main process enforces the selection; the page only offers it. One rule for "ready" in both tabs.

**Non-Goals:** no change to the steps on a host, to stored formats, to the removal guard, or to when a version becomes current.

## Decisions

### 1. The request names its hosts

`tool:cert:deploy { version, hostIds }`. `hostIds` is required and must be an array of non-empty strings, otherwise `BAD_REQUEST`.

- There is no "all" default. A caller that forgets the list must fail, not deploy everywhere.
- Checks in the workflow, in this order: no target configured → `NO_TARGET` (as today); empty list → refused with "Select at least one host."; an id that is not a configured target → refused with the existing "This host is not a deployment target"; then the checks of decision 2. Duplicates count once.
- Hosts are processed in the order of the configured targets, not in the order of the request.
- `retryHost` stays a separate request: it has the extra rule about hosts that are already verified.

### 2. Check only what is processed

`checkDeploy` receives the ids to process. The wildcard name is always checked; `targets.<id>.*` and the presence in the host list only for those ids. This applies to `retryHost` too, because both share the entry.

- The ids are known before the checks: the request's `hostIds`, or `[hostId]` for `retryHost`. Today the entry learns them from `choose`, which runs after the checks and also clears results, so the two steps must be separated.
- Order for `retryHost` stays: target membership (decision 1) before the settings and host-list checks, "already verified" after the newer-certificate and app-key checks and before clearing.
- All checks run before any stored result is cleared. The refusals for a newer certificate and for an app-generated key keep that property.
- The filter that ignores leftover targets of removed hosts stays in front.
- Unconfirmed commands are not a refusal of the request. The main process keeps today's behaviour: that host gets the result "failed" with the existing message and no connection is made. The page prevents the case; this remains the guard behind it.

### 3. Clear only the selected results

A deployment from the dialog removes, in **one** state write, the results of the selected hosts and of every host that is not a configured target; only the results of unselected targets stay. The targets are those of the same configuration snapshot the checks ran on (after the filter for removed hosts). `retryHost` removes only the result of its host. A loop of single writes could stop halfway and leave some results cleared for a deployment that never started. The store's `clearHosts` therefore covers both forms in a single write.

`settle` is unchanged: it looks at all configured targets, so results collected over several deployments complete the version.

### 4. The dialog

- Pressing "Deploy" on the card reads `core:hosts:list` and `getConfig` fresh, then opens the dialog. A second press while reading is ignored; the button is marked busy (`aria-busy`) but not disabled, because disabling the focused button drops the focus and the shared `Dialog` could not return it on close. If either read fails, the page shows the error as it shows other errors of this tab, and no dialog opens.
- Rows are the configured targets that exist in the host list. With no row, the page sends the request with an empty list, so the message for "no target" keeps one source (`NO_TARGET`).
- The dialog keeps what it read, and the version it was opened for, until it closes. It is modal, so settings cannot be edited meanwhile; the main process checks again anyway.
- "Ready" = no warning with prefix `targets.<id>.` and commands confirmed. Move the derivation used by the Deployment targets tab into one function that both use; warnings win over missing confirmation, as there.
- Use the shared `Dialog`. While the request is being answered, every control is disabled and Escape does nothing: closing then would suggest that nothing runs.
- Accepted → close; apply the answered certificate view as today (unless a newer `deployProgress` event arrived meanwhile), then the events update the card. The answer is needed: the first event is sent only after the first host has finished. Refused → show the error inside the dialog, not also in the page's error banner, and read the certificate again as today so that the card behind is up to date. A damaged-store error still reaches the status bar as today.
- The checkbox label is the host name. Connect the warning text to its checkbox for screen readers (`aria-describedby`).
- The list scrolls inside the dialog when there are many hosts; the buttons stay visible in the minimum window of 900 x 600.

Rejected: sending readiness with the certificate view. It would mix configuration state into every progress event, and `getConfig` already has it.

## Risks / Trade-offs

- [A "verified" result can be older than a change of the host's settings, and still counts towards "deployed"] → Existing behaviour: retrying one host already keeps the others' results. It becomes more common with a selection. Not changed here.
- [A target that is never selected keeps the certificate from counting as deployed, so the reminder keeps following the earlier certificate] → Correct as long as the host is a target. Turning off "Deploy to this host" releases it, as today.
- [A failed host that is not selected again keeps the removal guard active] → As today.

## Migration Plan

No data change. Going back to the previous version needs no step.

## Tests

- Workflow: subset connects only to its hosts; other results stay during and after; two deployments complete the version; a target left out does not; an incomplete unselected host does not refuse deploy, retry or forced redeploy; an incomplete selected host refuses before anything is cleared; empty, unknown and duplicate ids; no target.
- Channel: missing or malformed `hostIds` is `BAD_REQUEST`.
- Store: a deployment's clearing is one write, keeps unselected targets and removes non-targets; `retryHost` leaves every other result, including a non-target's.
- Page: every scenario of the first four requirements of the spec, the pressed-twice case, refusal inside the dialog, Escape while waiting, no dialog for "Retry host" and "Force redeploy".
- Existing tests that call Deploy pass the ids explicitly; the assertions about other behaviour stay.
