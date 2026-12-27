# Proposal

## Why

On the Run tab every host of the Stored certificate card always shows all its deployment steps, so the card becomes very tall. The owner asked for the details to be collapsed by default and opened or closed by a click (2026-12-27).

The design is in `docs/design/run/`: `RunDeployFailed*.html` (collapsed) and `RunHostExpanded*.html` (two hosts opened). Its rules are in `docs/design/README.md`, section "New design: host steps collapsed by default (Run tab)".

## What Changes

- The steps of each host are collapsed by default. A click on the host's summary line opens or closes them.
- "Retry host" / "Force redeploy" moves to the right end of the summary line and stays visible while collapsed.
- The error of a failed host gets its own line in the error color and stays visible while collapsed.

## Capabilities

### New Capabilities

- `host-results`: how the deployment result of each host is shown on the Run tab.

### Modified Capabilities

None: `openspec/specs/` holds no capability yet. Texts, actions and results defined by `local-cert-deploy` and `deploy-host-selection` are unchanged.

## Out of Scope

- "Expand all" / "Collapse all".
- Remembering which hosts were open after leaving the tab.
- The step list of a reissue run, the logs and the "Deploy certificate" dialog.

## Impact

- `src/tools/cert/ui/Page.tsx`: host entries of the Stored certificate card; `src/renderer/styles.css`.
- `scripts/capture/fixtures.cjs`: one new state. Page tests.
- `docs/design-prompt.md`: the "Hosts" item of the Stored certificate card.
- No change to requests, the main process or stored data.
