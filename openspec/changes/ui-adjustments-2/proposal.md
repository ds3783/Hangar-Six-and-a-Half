# Change: ui-adjustments-2

## Why
After trying the redesigned app, the owner asked for six adjustments (chat message of 2026-12-19, quoted in the spec). Depends on `ui-redesign`, `password-protection` and `cert-auto-renew` (all implemented).

## What
1. The Dock icon (the owner says "taskbar") gets rounded corners.
2. Password inputs get a show/hide control and standard field semantics so that password managers such as 1Password can fill and save them.
3. Password length limit becomes 6 to 20 characters.
4. The "Check a certificate chain" feature is removed.
5. Deployment targets are configured in the Certificates tool's Configuration tab, not in Settings. Current code already does this (checked: the section exists only in the cert tool's configuration page); the change records it as a requirement with a test and changes nothing else unless the owner meant something different (see `questions.md`).
6. The product name is "Hangar 6½" everywhere a name is shown (the previous change wrongly shortened it to "Hangar6").

## Out of scope
- New features, new screens, any other text.
- The mascot image shown inside the app windows (only the Dock and packaged-app icon get rounded corners).
- Changing how the password is derived or stored.

## Acceptance
- Each item behaves as in the spec; tests for the changed rules are updated and new tests added; all existing tests not tied to these items pass unchanged.
- No secret value is ever revealed except text typed by the user into an application password field while the user asked to show it.
