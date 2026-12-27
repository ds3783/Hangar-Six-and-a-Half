# Change: ui-adjustments-4

## Why
The owner said (2026-12-19): "hosts 管理应该在 Deployment targets 页面中 而不是 在setting单独一个页面". Hosts exist today only to deploy certificates, so host management belongs on the Deployment targets tab of the Certificates tool. Depends on `ui-adjustments-3` (the tab) which is in QA review; implementation starts after it is accepted.

## What
- Host management (list, add, edit, remove, host key verification and confirmation) moves from Settings > Hosts to a "Hosts" section at the top of the Certificates > Deployment targets tab.
- Settings keeps the tabs Secrets and Security; its default tab becomes Secrets.

## Out of scope
The shell-to-tool page contract may gain one optional status callback. Host data, validation, channels (`core:hosts:*`), host key rules, jump hosts, tags; other tools' needs; changing the deployment settings themselves.

## Acceptance
Every host operation behaves exactly as before at its new place; the deployment settings list reflects host changes without losing unsaved edits; existing tests pass except those tied to the location.
