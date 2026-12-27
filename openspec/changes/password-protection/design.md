# Design: password-protection

Basis: `architecture.md` section 8, `README.md` "Handling secrets", `proposal.md` of this change, `design.md` of `architecture-scaffold` (dispatcher guards, `SecretCipher`, JSON store helper) and of `basic-ui` (replaceable shell tree). Depends on both.

## 1. Key decision: the password must be cryptographically bound to the secrets

The proposal stores a password hash and enforces the lock in the main process. That alone does not meet the proposal's own goal ("an unauthorized person with access to the computer must not be able to operate the UI"):

- All app data is in `userData`, writable by anyone using the owner's OS session.
- Deleting the hash file puts the app back into first-run; replacing the hash with one computed from a known password unlocks it. In both cases the stored API keys and SSH passphrases are still decryptable by the app (they are protected only by `safeStorage`, which the app itself can always open), so the intruder can run tools against production hosts.

Decision: secrets are additionally encrypted with a key that can only be obtained from the password. Tampering with or deleting the password file then yields an app with no usable secrets.

Consequences that product must reflect in specs:

- A forgotten password cannot be recovered. The only way forward is a reset that erases all stored secrets (hosts and certificate metadata are kept; private keys of stored certificates become unreadable).
- "Only a salted slow hash is stored" becomes: only the KDF salt and parameters and a wrapped data key are stored. No password hash is stored separately; a wrong password is detected because unwrapping the data key fails its authentication tag.

Rejected alternative: gate only, as written in the proposal. Rejected for the bypass described above.

## 2. Cryptography

No new dependency; everything is Node's built-in `crypto`.

- KDF: `scrypt`, parameters `N = 2^17`, `r = 8`, `p = 1`, 32-byte random salt, 32-byte output (the key-encryption key, KEK). `argon2` is rejected because it needs a native module that must be rebuilt for Electron. `scrypt` at these parameters needs about 128 MiB, so the call must pass an explicit `maxmem` above that; the developer verifies the actual unlock time on the owner's machine and it must stay under about one second. The asynchronous `scrypt` is used so the main process is not blocked. The parameters are constructor arguments of the auth service with the values above as production defaults, so tests pass small values; unlock always uses the parameters stored in `auth.json`.
- Data key (DEK): 32 random bytes generated once at password setup. Stored only wrapped: AES-256-GCM with the KEK, random 12-byte nonce, tag stored alongside.
- Secret values: AES-256-GCM with the DEK, fresh random nonce per value, the secret's name as additional authenticated data (so ciphertexts cannot be swapped between names). The result is then passed to `safeStorage` as before. This is the `SecretCipher` implementation plugged into the scaffold's `secrets` service.
- File `userData/auth.json`: `{ version, kdf: { name, N, r, p, salt }, wrappedDek: { nonce, ciphertext, tag }, throttle: { failedCount, nextAllowedAt }, settings: { idleTimeoutMinutes } }`, written with the atomic JSON store helper. The idle timeout is kept in this file so that no second settings file is needed; it is not part of the credential, is validated to 1-60 on read, and returns to the default on reset. Parameters are stored so they can be raised later without a format change.
- The DEK is held in a `Buffer` in main-process memory only while unlocked and is zero-filled on lock. The password string itself is not kept after the KDF call returns.

## 3. Session state machine (main process)

| State | Meaning | Allowed IPC |
|---|---|---|
| `NO_PASSWORD` | `auth.json` absent | `core:auth:status`, `core:auth:setup`, `core:auth:reset` (same phrase; it erases what setup would erase anyway) |
| `LOCKED` | `auth.json` present, DEK not in memory | `core:auth:status`, `core:auth:unlock`, `core:auth:reset` |
| `UNLOCKED` | DEK in memory | Everything |

- Start state is `NO_PASSWORD` or `LOCKED`, never `UNLOCKED`.
- `core:auth:status` returns the state, the idle timeout, the remaining throttle seconds, an error text when `auth.json` is unusable, and in `NO_PASSWORD` whether stored secrets exist (for the erase warning). It returns nothing derived from the password or the keys.
- The state changes only inside the serialized queue that also runs setup, unlock, reset and change-password. Re-reading `auth.json` for a status request goes through the same queue (or re-checks the state after the read), so a read that started before an unlock or a setup finished can never set the state back to `LOCKED` or `NO_PASSWORD` afterwards. Invariant: whenever the state is not `UNLOCKED`, the gate flag is closed, and the DEK is in memory only if a hold exists.
- `core:auth:setup` is rejected unless the state is `NO_PASSWORD`. Setup always erases every entry already in `secrets.json` before the new data key is used. There is no migration branch and no marker: entries found at setup are either undecryptable (the file was deleted) or were written by a development build without this change.
- `auth.json` present but not valid JSON, or with missing fields: the state is `LOCKED` with an error shown. Only `core:auth:status` and `core:auth:reset` are accepted; unlock fails with the error and setup is rejected. The file is not treated as absent and is not overwritten.
- These channels are registered by this change. The scaffold registers no `core:auth:*` channel.
- The scaffold's `ToolContext.session` and `ToolContext.cipher` are a no-op hold and a pass-through cipher until this change replaces them with the real session and the DEK cipher.
- The password is normalized to Unicode NFC before length checking and key derivation. Length is counted in code points and must be 10 to 128.

## 4. Enforcement

- One guard is added to the scaffold dispatcher's guard list. For a channel whose metadata is `access: 'requires-unlock'` (the default for every channel) it throws a typed `LOCKED` error unless the state is `UNLOCKED`. Exactly four channels are registered with `access: 'always'`: `core:auth:status`, `core:auth:setup`, `core:auth:unlock`, `core:auth:reset`. `core:auth:lock`, `core:auth:changePassword` and `core:auth:setIdleTimeout` are ordinary `requires-unlock` channels.
- A second, independent barrier: `secrets.get` and `secrets.set` throw when the DEK is absent. A handler that bypassed the guard by mistake still cannot read a secret.
- The `core:status` event and tool progress events are not sent while locked.
- Acceptance test: take the dispatcher's full channel list at runtime (not a hand-written list), and for every channel not in the `always` set assert that invoking it while `LOCKED` returns the `LOCKED` error and that its handler spy was not called. A newly added channel is covered automatically, and the test fails if someone registers a non-auth channel as `always` (the `always` set is asserted to equal exactly the four channels named above).

## 5. Locking

- Manual: `core:auth:lock`.
- Automatic: the main process polls the OS-wide idle time (`powerMonitor.getSystemIdleTime()`) every 15 seconds and locks when it exceeds the configured timeout (default 10 minutes, allowed 1 to 60). The app also locks on the OS `lock-screen` and `suspend` events. Idle detection does not depend on the renderer, so a hung or compromised renderer cannot keep the app unlocked. The developer confirms these `powerMonitor` APIs on the chosen Electron version in the first task.
- Long-running work: `ToolContext` gets `session.hold(reason)` which returns a release function. While at least one hold exists, a lock closes the IPC gate and switches the UI to the lock screen immediately, but zero-filling the DEK is deferred until the last hold is released. Reason: a certificate run interrupted between "reissue requested" and "deployed" must not fail halfway only because the owner stepped away. Holds are released in a `finally` path and have a hard maximum lifetime (2 hours) after which the DEK is wiped regardless; a step that needs a secret after that fails with the `LOCKED` error and can be retried after unlock. No new operation can start while locked.
- Who counts as the holder: `hold()` marks the calling asynchronous context with `AsyncLocalStorage.enterWith`; while locked, a secret can be read only from a context that carries the id of a hold that is still active. Everything started by the holding operation after the call inherits the mark; the code that awaits the operation is marked as well, which is harmless because the IPC gate is exact and no new operation can start while locked. Rule for tools: call `hold()` first, before opening connections or starting timers that will read secrets later; work started before the call is not covered and fails with `LOCKED` after a lock. A token passed to every `secrets.get` was rejected: it would change `ToolContext.secrets` and the `ssh` service for no gain in the stated threat model.
- A hold that reaches 2 hours is removed in every state, also while unlocked, so a hold that was never released cannot cause an immediate wipe at a much later lock.
- `onAppStart` of every tool runs at launch, before any unlock. It must not read secrets or use `ToolContext.cipher`; it may only use data stored in the clear (for the `cert` tool: certificate expiry dates for the reminder).
- On lock the renderer replaces the whole shell tree with the lock screen (rule from `basic-ui` design section 2), which discards all tool and settings state.

## 6. Throttling

- Counted in the main process and persisted in `auth.json`, so restarting the app does not reset it.
- With `n` the number of consecutive failed unlock or change-password attempts: `n` = 1, 2, 3 gives no delay; `n` >= 4 gives a delay of `min(2^(n-4), 300)` seconds (`n` = 4 is 1 second, `n` = 5 is 2 seconds, `n` >= 13 is 300 seconds). An attempt before `nextAllowedAt` is rejected without running the KDF, even with the correct password, and does not increase `n`. A successful unlock resets the counter. A remaining wait above 300 seconds can only come from a clock change or an edited file and is treated as 300 seconds.
- Stated limit: someone who can edit `auth.json` can reset the counter. Online throttling only slows guessing through the UI; resistance to offline guessing comes from the `scrypt` cost and the password's strength. Password length is 10 to 128 characters with no composition rules (product decision recorded in the spec).

## 7. Change password and reset

- Change: requires state `UNLOCKED` and the old password (verified by unwrapping the DEK again, subject to the same throttle). A new salt is generated, the same DEK is wrapped with the new KEK, and `auth.json` is replaced atomically. Secret entries are not rewritten.
- Reset (`core:auth:reset`, available while locked): erases all entries of `secrets.json` and deletes `auth.json`, leaving state `NO_PASSWORD`. Requires typing the confirmation phrase `RESET`; any other input erases nothing. Hosts and certificate metadata are kept; private keys of stored certificates become unreadable, which the `cert` tool handles as described in its design (section 6).

## 8. What never happens

- The password is not logged, not stored, and not included in any error message. `core:auth:*` payloads are excluded from any IPC tracing. The password is registered with the log redactor for the duration of the call and removed from it when the call ends (the redactor gets a removal operation for this; a value that is also a stored secret stays registered). Keeping it registered for the life of the process is rejected: it keeps the password, and every mistyped attempt, in memory while locked, and it lets anyone at the lock screen make later logs and error messages lose any text of 6 or more characters they type.
- The DEK, KEK and salt-derived material never cross IPC.

## 9. Tests

- Wrong password: unlock fails and `secrets.get` still throws.
- Corrupt file: with a truncated `auth.json`, unlock fails with an error, setup is rejected, reset works.
- Tamper: with a populated `secrets.json`, delete `auth.json`, run setup with a new password, and assert that no previously stored secret value is retrievable. Replace `wrappedDek` with one produced from another password and assert the same.
- Ciphertext swap: copying entry A's ciphertext under name B makes `get(B)` fail.
- Guard enumeration test from section 4.
- Throttle: the 4th and later failures are rejected before the KDF runs until the delay passes (fake clock); the counter survives a simulated restart.
- Auto-lock: fake idle time above the timeout locks; with an active hold the gate closes but a `secrets.get` inside the holder still works, and fails after release.
- Change password: old password no longer unlocks, new one does, existing secrets still readable.
- Redaction: after a failed and a successful unlock, no log file contains the password.

## 10. Data, compatibility, rollback

- New file `auth.json`. The entries of `secrets.json` change from "safeStorage only" to "DEK then safeStorage"; `version` is raised to 2.
- Rollback after a password was set is not possible without losing stored secrets, because the earlier code cannot read version 2 entries. The owner would re-enter secrets. Acceptable: there are a handful of them.

## 11. Risks

| Risk | Handling |
|---|---|
| Forgotten password loses all secrets | Stated in the setup screen; secrets are few and can be re-issued at Namecheap and Cloudflare |
| KDF too slow or exceeds memory on the owner's machine | Parameters stored in the file; measured in the first task |
| Hold never released keeps the DEK in memory | `finally` release plus hard maximum lifetime |
| Main-process memory can be read by a process running as the same OS user | Out of scope; the app does not defend against code execution in the owner's session |
