## Why

Owner: the log shows warnings that `safeStorage.isEncryptionAvailable` and `safeStorage.decryptString` are deprecated and will be removed (Electron 45.8.2).

## What Changes

- The app uses Electron's asynchronous `safeStorage` calls instead of the deprecated ones (availability check, decrypt, and the matching encrypt).

## Out of scope

No change to what is encrypted, to the password, or to the stored file formats; no Electron version change.
