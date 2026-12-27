## ADDED Requirements

### Requirement: Password bound to secrets
Stored secrets SHALL be additionally encrypted with a data key that is obtainable only with the password: the password is stretched with scrypt (per design.md) into a key that wraps the data key. No password hash is stored; a wrong password is detected because unwrapping fails authentication. The data key exists in main-process memory only while unlocked and is zeroed on lock.

#### Scenario: No plaintext
- **WHEN** a password and secrets are set
- **THEN** neither the password, the data key nor any secret appears in plaintext on disk

#### Scenario: Wrong password
- **WHEN** a wrong password is submitted
- **THEN** unlock fails and secrets remain unreadable

### Requirement: First-run password setup
State "no password" means `auth.json` does not exist. In it the user SHALL set a password of 10 to 128 Unicode characters; other lengths are rejected. Any secrets already stored when a password is set (including after `auth.json` was deleted) SHALL be erased first; hosts and certificate metadata are kept; there is no migration (the app is unreleased). After a password exists the setup channel SHALL be rejected.

#### Scenario: First run
- **WHEN** no credential file exists
- **THEN** the app requires setting a password before showing any tool

#### Scenario: Credential file deleted
- **WHEN** `auth.json` is deleted while secrets exist and a new password is set
- **THEN** no previously stored secret is retrievable

#### Scenario: Wrong lengths
- **WHEN** a 9-character or 129-character password is submitted
- **THEN** it is rejected

#### Scenario: Setup after set
- **WHEN** the renderer calls setup after a password exists
- **THEN** it is rejected and nothing changes

#### Scenario: Forged credential file
- **WHEN** the wrapped key in `auth.json` is replaced by one made from another password
- **THEN** no previously stored secret is retrievable

### Requirement: Channels allowed while locked
While locked the main process SHALL accept only these four channels: `core:auth:status`, `core:auth:setup` (only in the no-password state), `core:auth:unlock` and `core:auth:reset`; every other registered channel, including `core:auth:lock` and `core:auth:changePassword` (both requires-unlock), SHALL be rejected with a "locked" error and its handler SHALL NOT run. The allowed set SHALL equal exactly these four.

#### Scenario: Enumerate
- **WHEN** locked and every channel from the dispatcher's runtime list is called
- **THEN** each channel outside the four returns "locked" and its handler spy is not called

### Requirement: Unlock throttling
After the nth consecutive failed unlock or change-password attempt the lockout is: n=1,2,3 -> 0 s; n>=4 -> min(2^(n-4), 300) s (n=4 -> 1 s, n=5 -> 2 s, n=12 -> 256 s, n>=13 -> 300 s). Attempts during a lockout are rejected without running the key derivation, even with the correct password, and do not increase n. The counter persists across restarts and resets on success.

#### Scenario: Delay table
- **WHEN** failures reach n=3, 4, 5, 13
- **THEN** the next attempt waits 0, 1, 2 and 300 seconds respectively

#### Scenario: Correct password during lockout
- **WHEN** the correct password is submitted during a lockout
- **THEN** it is rejected with the remaining delay

#### Scenario: Restart
- **WHEN** the app restarts during a lockout
- **THEN** the lockout still applies

### Requirement: Locking
The app SHALL lock on a manual lock request, on the OS lock-screen and suspend events, and when the system-wide idle time (main process) exceeds the configured timeout (default 10 minutes, 1-60). A timeout outside 1-60 is rejected. On lock the whole shell UI is replaced by the lock screen.

#### Scenario: Idle
- **WHEN** fake idle time exceeds the timeout
- **THEN** the app locks

#### Scenario: Lock-screen and suspend
- **WHEN** the OS lock-screen or suspend event fires
- **THEN** the app locks

#### Scenario: Timeout out of range
- **WHEN** 0 or 61 is submitted
- **THEN** it is rejected and the old value kept

### Requirement: Running operations while locked
A running operation SHALL be able to hold the session open. On lock the IPC gate closes and the lock screen shows immediately, but the data key is zeroed only after all holds are released or after 2 hours, whichever is first. No new operation can start while locked. Steps that need secrets after the forced wipe fail with a "locked" error and are retryable after unlock.

#### Scenario: Hold
- **WHEN** the app locks during a held operation
- **THEN** the operation keeps reading its secrets and the UI is locked

#### Scenario: After release
- **WHEN** the last hold is released while locked
- **THEN** the data key is wiped and secret reads fail

#### Scenario: Hold timeout
- **WHEN** a hold lasts 2 hours or more
- **THEN** the key is wiped and later secret reads fail with "locked"

### Requirement: Change password
Changing SHALL require the unlocked state, the old password and a new password meeting the length rule; the same data key is re-wrapped, secrets are not rewritten. A wrong old password counts as a failed attempt.

#### Scenario: Success
- **WHEN** old is correct and new is valid
- **THEN** the new password unlocks, the old one does not, and secrets remain readable

#### Scenario: Wrong old password
- **WHEN** old is wrong
- **THEN** it is rejected and counts as failure

### Requirement: Reset
Reset (available while locked) SHALL require typing the confirmation phrase `RESET`, erase all secrets and delete `auth.json`, keeping hosts and certificate metadata, and leave the no-password state. Private keys of stored certificates become unreadable.

#### Scenario: Reset
- **WHEN** the user confirms with `RESET`
- **THEN** secrets are erased, `auth.json` is gone and setup is offered

#### Scenario: Wrong phrase
- **WHEN** the phrase is not `RESET`
- **THEN** nothing is erased

### Requirement: Password never leaked
The password SHALL NOT appear in logs or on disk.

#### Scenario: Log scan
- **WHEN** setup, failed and successful unlock, and change run with a known test password
- **THEN** that string appears in no log line or file

### Requirement: Corrupt credential file
If `auth.json` exists but cannot be parsed or lacks required fields, the app SHALL show an error and treat the state as locked, accepting status and reset; unlock and setup remain reachable but unlock always fails and setup is rejected.

#### Scenario: Corrupt file
- **WHEN** `auth.json` is truncated
- **THEN** unlock fails with an error and setup is rejected; reset remains available

### Requirement: Cert private keys after reset
After a reset the stored certificate private keys are unreadable; the cert tool SHALL generate a new key on its next run and show a message.

#### Scenario: Run after reset
- **WHEN** a cert run starts after a reset
- **THEN** a new key is generated and a notice says old keys are unreadable

### Requirement: Test-tunable scrypt parameters
The scrypt parameters are stored in `auth.json`; tests MAY override them with low-cost values; production defaults per design.md.

#### Scenario: Low-cost test parameters
- **WHEN** tests set N to a small value
- **THEN** unlock still verifies the password correctly

### Requirement: Erase warning
The set-password screen SHALL state that existing stored secrets will be erased when any exist.

#### Scenario: Warning shown
- **WHEN** secrets exist and the set-password screen is shown
- **THEN** it displays the erase warning

### Requirement: Runs in progress at reset
A cert run in progress at reset whose key was already generated cannot complete; on resume only "abandon" is offered. After a reset the current certificate version cannot be pushed to a failed or newly added host until the next reissue.

#### Scenario: Resume after reset
- **WHEN** a run is resumed after a reset
- **THEN** only abandon is offered

#### Scenario: Push after reset
- **WHEN** the user tries to deploy the current version to a new host after a reset
- **THEN** it is refused until the next reissue

### Requirement: Clarifications
Password length counts Unicode code points after NFC normalization. The 2-hour hold limit is measured from the hold's start, and wiping happens when elapsed time is 2 hours or more. Unlock and change-password share one failure counter. The reset phrase is case-sensitive and not trimmed, and reset is allowed during a lockout (it does not check the password). With a corrupt `auth.json`, unlock and setup remain reachable but unlock always fails and setup is rejected.

#### Scenario: Reset during lockout
- **WHEN** a lockout is active and the user types `RESET`
- **THEN** reset proceeds

#### Scenario: Lowercase phrase
- **WHEN** the user types `reset`
- **THEN** nothing is erased

### Requirement: Clarifications 2
During a hold only the holding operation's own calls may read secrets (others receive "locked"). With several holds, the 2-hour limit counts from the earliest hold's start. A reset during a lockout sets the failure count to zero. Passwords are compared after NFC normalization, so composed and decomposed forms are equivalent.

#### Scenario: Normalization
- **WHEN** a password is set in decomposed form and unlocked in composed form
- **THEN** unlock succeeds

### Requirement: Password only briefly registered with the redactor
The password and every unlock attempt SHALL be registered with the redactor only for the duration of the call and removed afterwards (success or failure), unless the same value is also a stored secret.

#### Scenario: Failed attempt not redacted later
- **WHEN** an unlock attempt with the text "build-step" fails
- **THEN** later log text containing "build-step" is not altered

#### Scenario: Error during the call
- **WHEN** an error message produced during the call contains the password
- **THEN** it is redacted

### Requirement: Status does not undo an unlock
A status query SHALL NOT change the state from UNLOCKED to LOCKED or from a completed setup back to no-password.

#### Scenario: Unlock during status read
- **WHEN** an unlock completes while a status read is pending
- **THEN** the state stays UNLOCKED

### Requirement: Hold expiry in any state
A hold lasting 2 hours or more SHALL be removed by the periodic check in any state; and a throttle wait longer than 300 seconds SHALL be treated as 300 seconds.

#### Scenario: Forgotten hold
- **WHEN** a hold is never released while the app is unlocked
- **THEN** it is removed after 2 hours

#### Scenario: Clock moved back
- **WHEN** the stored next-allowed time is a day ahead
- **THEN** the remaining wait is at most 300 seconds
