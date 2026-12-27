# Change: ui-redesign

## Why
The first version works but looks unstyled. The owner produced a full visual design (light and dark) with Claude Design, stored in `docs/design/`, and wants it applied. The owner also wants the app icon replaced with `docs/app-icon.png`. Depends on `basic-ui`, `password-protection` and `cert-auto-renew` (all implemented).

## What
- Apply the design in `docs/design/` (open `index.html`; tokens in `tokens.css` and `tokens.json`; components in `components.css`; page mockups in `pages/`) to every implemented screen: set-password, lock screen, shell (sidebar, status bar), Settings (Hosts, Secrets, Security), Logs, Certificates (Run, Configuration), host-key dialog, remove-host dialog.
- Theme follows the system light/dark setting using the CSS custom properties block in `docs/design/README.md`.
- Use `docs/app-icon.png` as the application icon: window and Dock icon, packaged-app icon, and the mascot image on the set-password and lock screens and in the sidebar header.
- Resolve the "Differences from the current code" list in `docs/design/README.md` as decided in the spec (items 1 to 7).

## Out of scope
- Any change of behavior, IPC channels, data, workflow logic or security rules, except the decisions in the spec.
- New screens or features not in `docs/design/pages/`.
- The tray icon (it only encodes lock/expiry state by color).
- Renaming any UI string that existing tests or accessible names rely on.

## Acceptance
- Every screen listed above matches its page in `docs/design/pages/` in structure, tokens and states, in light and dark.
- All existing tests still pass without weakening assertions, except tests that must change for the decisions in the spec.
- `docs/app-icon.png` is the icon of the running and the packaged app.
- No behavior regressions in lock, unlock, reset, host-key confirmation, secret write-only handling, or the certificate run controls.
