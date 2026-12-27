# Change: password-protection

## Why
The app can trigger operations on production hosts and holds credentials. An unauthorized person with access to the computer must not be able to operate the UI. Depends on `architecture-scaffold` and `basic-ui`.

## What
- First-run: user sets an app password. Only a salted slow hash (scrypt or argon2, per design) is stored, in `userData`.
- Lock screen on startup: no tool page, IPC handler for sensitive operations, or secret access works until unlocked. Enforcement happens in the main process, not just by hiding UI.
- Auto-lock after idle timeout and manual "lock now".
- Failed-attempt throttling (increasing delay).
- Change-password flow requiring the old password.

## Out of scope
Password recovery (see questions.md), multi-user, biometrics.

## Acceptance
- While locked, every IPC channel except unlock/status returns an error (test covers each registered channel).
- Wrong password never unlocks; throttling observed in tests.
- Password never logged or stored in plain text.
