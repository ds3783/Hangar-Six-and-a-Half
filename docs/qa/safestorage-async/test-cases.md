# safestorage-async test cases

Source of expected results: `openspec/changes/safestorage-async/specs/safestorage-async/spec.md`; for "same as today", the code before the change. Not executed yet. Fake key store with calls that can be held open; temporary data folders.

| ID | Kind | Requirement / scenario | Steps | Expected |
|---|---|---|---|---|
| N1 | normal | No deprecated calls | Scan source and built output; run with a key store object that has no synchronous methods | No deprecated name used |
| N2 | normal | Save and read | Save a credential and read it back | Same value |
| N3 | normal | Data from the previous version | Real keychain, only if no prompt is needed; otherwise not executed | Credentials usable without re-entry |
| N4 | normal | No deprecation warnings | Start, unlock, save in real Electron, only if no prompt is needed; otherwise not executed | No `safeStorage` deprecation warning in the log |
| E1 | error | Key store unavailable | Unavailable, `basic_text`, call rejected: compare with the old code | Same error from save and read, nothing written |
| E2 | error | Delete during a pending save | Hold the save, delete, release | Deleted |
| E3 | error | Password reset during a pending save | Hold the save, reset, release | Value not present |
| E4 | error | Two saves | Hold the first, save again, release | Second value stored |
| B1 | boundary | Lock during a save | Hold each key store call of a save, lock with no hold | Locked error, stored bytes unchanged |
| B2 | boundary | Lock during a read | Same for a read | Locked error, nothing written |
| B3 | boundary | Lock while a session holds | Same with a hold | Save and read succeed |
| R1 | regression | Full suite and earlier QA suites | `npm test`, adapted earlier suites | Pass, apart from listed expected changes |
| E5 | error | Unavailable and secrets file unreadable | Key store unavailable, app locked or file damaged, save a value of valid length | Key store error or file error, either is accepted; nothing written |
