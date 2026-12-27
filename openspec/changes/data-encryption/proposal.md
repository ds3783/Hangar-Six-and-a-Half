# Change: data-encryption

## Why
The owner said (2026-12-19): "密码应该保护整个数据库,否则要密码只是一个摆设". Today the password only protects `secrets.json`; hosts, certificate configuration, run state, certificate metadata and logs are plain files that show which servers and domains the owner has. Depends on `password-protection` and `cert-auto-renew`.

## What
- With a password set, every data file the app writes (except the one file needed to check the password) is encrypted with the password-bound data key: host list, secrets, certificate configuration, run state and keys, certificate versions and their metadata, reminder state and logs.
- File and folder names no longer reveal host or domain names.
- Existing plain files are encrypted once, in place.
- The tool contract gains an after-unlock hook; the certificate tool checks expiry there instead of at application start (changes `architecture-scaffold` tool contract and `cert-auto-renew` reminder behaviour). `auth.json` gains a data format number bound into the key wrapping (changes `password-protection`).
- The app takes the single-instance lock at start (a second instance exits) so two processes never migrate or append to the same files.
- "Reset" now erases all encrypted data, not only secrets, because the old data key is gone.

## Out of scope
Electron's own browser files (cache, cookies); the password rules; the key derivation parameters; remote servers; network traffic.

## Acceptance
With a password set and the app locked or closed, no file of the app's data folder contains a host name, address, domain name, certificate path, log text or any other app data in readable form; after unlock everything works as before; an existing installation is migrated without losing data.
