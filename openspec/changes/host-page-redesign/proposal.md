## Why

The owner had the interface redesigned and asked: "please update the system to the latest UI, and also review the backend data storage structure; adjust it where needed" (2026-12-27).

The new design is in `docs/design/`. It changes the Deployment targets tab; the other screens in it were drawn from the implemented app.

## What Changes

- Deployment targets tab follows `docs/design/deployment-targets/`:
  - one host list that also shows the deployment state of each host; the separate "Deployment targets" and "Confirm commands" blocks are removed;
  - add and edit happen on a sub-page that holds connection and deployment settings, with one "Save host" and one "Cancel";
  - command confirmation is a popup.
- A stored host password or key passphrase is shown masked with "Stored. Type to replace."
- Removing a host also removes its deployment settings and confirmation.
- Every other screen is compared with its mockup; visual differences are corrected, behaviour is unchanged.
- The stored data structure is reviewed and adjusted where the review finds a need. Existing data is upgraded at app start.

## Capabilities

- `host-management`: the Deployment targets tab.
- `data-storage`: what is stored and how existing data is carried over.

## Out of Scope

- Any feature not shown in the design and not named above (no unsaved-changes prompt, no history, no retention rules).
- The mockups in `docs/design/pages/` (outdated, as `docs/design/README.md` says).

## Impact

`src/shared/ui/HostsPanel.tsx`, `src/tools/cert/ui/Page.tsx`, the certificate tool's handlers and stores, `src/main/core` host and secret stores, styles. Existing data in the `hangar6` and `hangar6-dev` data folders.
