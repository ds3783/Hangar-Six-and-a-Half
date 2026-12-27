# Proposal

## Why

"Deploy" on the Stored certificate card starts at once on every deployment target. The owner wants to choose the hosts first, and nothing may run before the choice is confirmed (request of 2026-12-27).

The design is in `docs/design/run/`, files `RunDeploySelect*.html` (light and dark); its rules are in `docs/design/README.md`, section "New design: choose hosts after "Deploy" (Run tab)".

## What Changes

- "Deploy" on the card opens the dialog "Deploy certificate" instead of deploying.
- The dialog lists every deployment target with a checkbox. Hosts that are ready are selected when it opens. A host with "Needs correction" or "Needs confirmation" is not selected and its checkbox is disabled.
- "Select all" / "Deselect all" below the list.
- "Deploy" in the dialog deploys to the selected hosts only. "Cancel" or Escape runs nothing.
- Only the results of the selected hosts are replaced; the other hosts keep theirs.
- Only the hosts to be processed are checked for incomplete settings. Today one incomplete target refuses every deployment, including "Retry host" and "Force redeploy" of another host.
- **BREAKING** (internal interface only): the deploy request must name its hosts.

## Capabilities

### New Capabilities

- `certificate-deployment`: which hosts a deployment of the stored certificate runs on, how the owner chooses them, and what happens to the results.

### Modified Capabilities

None: `openspec/specs/` holds no capability yet. This change replaces these statements of the earlier change `local-cert-deploy`:

- "Deploy from local": Deploy sends to every configured target. Now: to the selected ones.
- "One deployment uses one certificate": Deploy starts again for all targets and replaces the previous results. Now: for the selected hosts, and only their results.
- "Existing rules applied to the split": Deploy validates the deployment targets. Now: only those it processes.

Everything else in `local-cert-deploy` stays, including when a certificate becomes the current one (every configured target is verified) and which hosts cannot be removed.

## Out of Scope

- Remembering the last selection.
- Confirming commands or correcting settings inside the dialog.
- A dialog for "Retry host" and "Force redeploy".
- Stopping a running deployment.

## Impact

- `src/tools/cert/ui/Page.tsx`: Run tab, Stored certificate card, new dialog.
- `src/tools/cert/index.ts`, `workflow.ts`, `store.ts`: deploy request, checks, clearing of results.
- `scripts/capture/fixtures.cjs` and `main.cjs`: the new mockup states.
- Project tests that call Deploy; `README.md`.
- Stored data: format unchanged, no conversion.
