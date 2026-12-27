# Change: basic-ui

## Why
Users need a basic shell interface to reach tools. Depends on `architecture-scaffold`.

## What
- Shell layout: sidebar listing registered tools, main area for the active tool page, status/notification area.
- Settings area: hosts list (add/edit/remove), secret entry (shows only "set" or last 4 chars, never the value).
- Tool page host for `cert` (placeholder content until `cert-auto-renew`).
- Basic log viewer (redacted logs).

## Out of scope
Authentication (see `password-protection`), cert flow logic.

## Acceptance
- Launching the app shows the sidebar with the registered tools and navigates between pages.
- Secret values are never sent to the renderer.
- Component/UI tests for navigation and settings forms.
