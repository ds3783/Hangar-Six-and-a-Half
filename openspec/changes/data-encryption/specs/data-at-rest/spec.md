## ADDED Requirements

### Requirement: All app data encrypted with the data key
When a password exists, every file the app writes under its data folder, except the password check file (`auth.json`), SHALL contain only data encrypted and authenticated with the password-bound data key (AES-256-GCM, a fresh random nonce per write, the file's role bound as associated data so a file cannot be swapped for another). This covers the host list, the secrets, the certificate tool's configuration, run state, encrypted keys, certificate versions with their metadata and the current and previous markers, the reminder state and all logs. Plain app data SHALL never be written to disk, not even temporarily; temporary files used for atomic replacement are encrypted too.

#### Scenario: No readable app data
- **WHEN** a password is set, hosts and a certificate configuration are saved, a run is made and logs are written, and the data folder is then searched for the host names, addresses, domain names, paths and log messages
- **THEN** none of them appears in any file of the folder except in encrypted form that does not contain them as text

### Requirement: Opaque names
File and folder names SHALL NOT contain host names, addresses or domain names; per-domain certificate folders use an identifier derived from the domain with a keyed hash (the key derived from the data key), and the mapping from identifier to domain is stored inside an encrypted index.

#### Scenario: Names
- **WHEN** a certificate for a domain is stored
- **THEN** no file or folder name in the data folder contains the domain text

### Requirement: Locked means unreadable
While the app is locked, services that read or write this data SHALL refuse with the existing locked error, the data key and decrypted data SHALL be discarded from memory on lock as already required, and nothing SHALL be decrypted by any background job while locked except as ruled in `design.md` for the daily expiry reminder.

#### Scenario: Locked
- **WHEN** the app is locked and a data channel is called
- **THEN** it is rejected as locked and no data file is decrypted

### Requirement: Logs
Each log line SHALL be encrypted individually so that files remain append-only; the operation index SHALL be encrypted the same way; paging and reading behave as before after unlock; redaction of secret values before encryption is unchanged.

#### Scenario: Log paging
- **WHEN** the user opens the Logs view after unlocking
- **THEN** operations and lines are listed and paged as before

### Requirement: Migration of existing plain files
When an existing installation has a password but plain data files, the first unlock SHALL encrypt every plain data file and rename plain-named folders to opaque names, each step atomic and verified by decrypting before the plain version is removed. A failure leaves the plain file in place, is reported in the status bar, and is retried at the next unlock. At password setup, any plain data files already present SHALL be encrypted in the same way after the secrets rule of `password-protection` has run. No data is lost by migration.

#### Scenario: Migration
- **WHEN** an installation with a password and plain `hosts.json` and plain certificate folders is unlocked after this change
- **THEN** the files are encrypted, the folders renamed, and the hosts and certificates are still available

### Requirement: Reset erases all data
Reset SHALL erase the data key's secrets and also every encrypted data file and folder (hosts, certificate configuration, runs, certificate versions, reminder state, logs), because without the old data key they cannot be read; after reset the app starts empty at "no password". The reset dialog text, the set-password warning text and the documentation SHALL state this plainly; "Hosts and certificate records are kept" no longer holds. Changing the password keeps all data and only re-wraps the data key.

#### Scenario: Reset
- **WHEN** the user resets with the exact phrase
- **THEN** the data folder holds no app data except what Electron itself writes, and hosts and certificates are gone

### Requirement: Fail closed
A file that cannot be decrypted or authenticated (wrong key, corruption, swapped file) SHALL put its store into the existing error state, shown to the user, never be overwritten and never be treated as empty; the other stores keep working.

#### Scenario: Tampered file
- **WHEN** a data file is altered on disk
- **THEN** its store reports an error, is not overwritten, and other data stays available

### Requirement: Rulings on developer review
- Reminder and tray: the expiry check runs right after every successful unlock and then daily only while unlocked; while locked nothing is read, and the tray shows its default state. No plain date is kept.
- Runs in progress: while an authorised hold is active (existing rule, at most 2 hours), run state and logs may be read and written; when it ends they are unreadable at once.
- Reset deletes a fixed list of the app's own paths (hosts, secrets, the whole certificate tool folder, logs, reminder state, temporary files) and never Electron's own files; `auth.json` is deleted last so that an interrupted reset can be repeated.
- Migration: plain files left from failed attempts are a known, temporary exception to the "no readable data" acceptance; they are retried at every unlock and reported in the status bar; stale temporary files of older versions are removed during migration. At password setup the order is fixed: the secrets rule of `password-protection` first, then encryption of the other files; an interrupted setup is finished by the migration at the next unlock.
- The shared store has a plain mode used only for `auth.json`, which must stay readable to check the password. Encrypted files carry a magic header and format version so that plain old JSON and ciphertext are told apart without guessing.
- `secrets.json` keeps its existing outer protection by the system keychain in addition to the data key layer.
- Logs: a corrupt or swapped log line makes only that operation's log unreadable (an error), not other operations; whether the line number is part of the authenticated data is decided in `design.md`; listing operations decrypts the month index as a whole (accepted limit).
- Certificate version folders are named by time stamp, which is accepted as not revealing domains; the domain-to-identifier index is an encrypted file written through the serialized store, and `design.md` fixes the write order so a crash leaves a recoverable state.
- Changing the password only re-wraps the data key without reading any data file, and a test proves old files stay readable afterwards.
- This is delivered as one change (acceptance needs all parts); tests that read data files directly are updated to the new behavior, and QA updates its own cases.

#### Scenario: Locked tray
- **WHEN** the app is locked
- **THEN** the tray shows its default state and no data file is read

### Requirement: Rulings on QA review
- Format: `design.md` fixes the exact byte layout (magic header, format version, 12-byte random nonce, 16-byte tag, authenticated data built from the file role, key separation with distinct derivation labels for the encryption key and the folder-name hash key). Only the header, version and nonce may be plain. Tests decrypt files independently of the app and search all file contents and all names for canary strings in UTF-8, UTF-16LE, base64, JSON-escaped, URL-escaped and hex forms, plus an entropy check.
- Downgrade protection: the migration-complete marker lives inside the authenticated data. After it exists, a plain file at a data location is treated as tampering (error state, never read, never migrated). Plain files are accepted as a migration source only on the first unlock of an installation with a password that was never migrated. Before any password exists, plain files are expected.
- Locked and hold: during an authorised hold services use the held key; afterwards reads and writes are refused as locked. Events that occur while locked without a hold (failed unlock, lock events) are not logged (dropped), so no plain data is written. The reminder state is encrypted, is not read while locked and, after unlock, the reminder is checked once on the first check of the day.
- Migration invariants: per file the order is write encrypted file (temporary files encrypted), verify by decrypting, then delete the plain one; when both exist, a verified ciphertext wins and the plain file is deleted, otherwise the plain file stays and migration is retried; migration is idempotent; a failed file is reported in the status bar and the others continue; data channels answer "migration in progress" until it is done; the certificate folder renames and the index write follow an order fixed in `design.md` that leaves no orphan and no lost mapping after a crash; the store offers failure injection hooks at each step for tests.
- Reset order: delete the data files and folders first and `auth.json` last; the reset must not recreate any file (no log of itself after clearing); if any file cannot be deleted the reset fails as a whole, the app stays in the "has password" state and the reset can be repeated. The existing rule "Runs in progress at reset" of `password-protection` applies (the reset ends any hold and stops running work first). The allow-list of files that Electron itself writes is fixed in `design.md`; in unit tests the data folder is a temporary folder and must be empty afterwards.
- Logs: the authenticated data of each line contains the file identity and the line number (so reordering, duplicating or removing a middle line is detected; cutting lines off the end is not detected and is a known limit); a line that fails makes only that operation's log unreadable; the month index follows the same rule; reading a page decrypts only the lines it needs, and the first page of a 10,000-line log is shown within the time bound set in `design.md`.
- Texts. Reset dialog: "Reset erases ALL data stored by this app: hosts, certificate configuration, certificates and their private keys, run records, logs, API keys, passphrases and passwords. It also removes the password. This cannot be undone." Reset button: "Erase all data and reset" (the confirmation phrase RESET is unchanged). Set-password note: "A forgotten password cannot be recovered. The only way back in is a reset, which erases all stored data." Set-password warning when secrets exist: "Warning: secrets are already stored. Setting a password erases all existing stored secrets. Hosts and other data are kept and encrypted with the new password." The old wording ("Hosts and certificate records are kept", "Erase secrets and reset") is removed from the source, README, architecture and the docs of the app.
- Names: domains are normalized (lower case, trailing dot removed, internationalized names converted to ASCII, a wildcard kept as written) before hashing, so one domain has exactly one folder; the hash key is derived from the data key, so changing the password keeps all names; a damaged index puts the store in the error state and is not rebuilt; fixed file names inside a certificate folder may stay.
- Accepted residual exposure (anything else visible is a defect): the fixed role file names, file counts and sizes, modification times, month folders and operation ids of logs, the time-stamp names of certificate versions, and the contents of `auth.json` (derivation parameters, salt, wrapped key, throttle state).
- Known limits, stated in the README: no protection against replacing a file with an older valid copy, nor against deleting a file (which reads as empty); deleting is not secure erasure and old plain data may remain in free disk blocks after migration; Electron's own files, process memory, swap, the clipboard and screenshots are out of scope.
- All data files (including the local certificate copies) get mode 0600; the modes of files deployed to remote servers are unchanged. A file with a format version higher than supported puts its store in the error state and is never overwritten. The only recovery from an error state is a reset (or restoring the file from a copy made by the owner); the status bar and the affected view show: "<store name> data cannot be read (damaged or altered). A reset erases all data and is the only way to start again."
- Changing the password leaves every data file byte-identical (only `auth.json` changes); the old password stops working and the new one reads everything.

#### Scenario: Plain file after migration
- **WHEN** the migration is complete and a plain `hosts.json` appears
- **THEN** the hosts store enters the error state and the file is not read or migrated

### Requirement: Rulings on architect review
- Data format number: `auth.json` carries a data format number. 1 means plain data files may still exist; 2 means sealed files only. The number is part of the authenticated data used when the data key is wrapped, so editing it by hand makes unwrapping fail (shown as a wrong password). An `auth.json` without the number is format 1. Format 2 is written only after a complete, verified migration; from then on a plain data file at a data location is an error (never read, never migrated, never overwritten). Changing the password re-wraps with the current number and reads no data file. The password-derived key stays in memory until the migration after unlock or setup has finished, then is wiped.
- After-unlock hook: the tool contract (`architecture-scaffold`) gains a hook that the core calls after every successful unlock and every successful password setup, never while locked. The certificate tool moves its expiry check from `onAppStart` to this hook; `onAppStart` no longer reads any data. The core sets the tray to its default state at every lock.
- Hold expiry: when a hold ends or reaches its 2 hour limit, the next access to any store is refused as locked; a run stops at its last saved state and continues through the existing recovery after unlock without reissuing a certificate that was already issued.
- Search in acceptance tests covers the whole data folder; any hit in a file not written by this app is reported first, not excluded.

#### Scenario: Format number edited by hand
- **WHEN** the data format number in `auth.json` is changed from 2 to 1 and the owner unlocks with the correct password
- **THEN** unwrapping the data key fails, the unlock is refused as a wrong password and no plain file is accepted

#### Scenario: Expiry check after unlock
- **WHEN** the owner unlocks the app
- **THEN** the core calls the after-unlock hook once and the certificate tool checks expiry then, and not at application start

#### Scenario: Hold expires during a run
- **WHEN** a hold ends while a run is in progress and the owner unlocks later
- **THEN** the run resumes from its last saved state and a certificate already issued is not issued again

### Requirement: Rulings on developer re-review
- Migration blocks normal access: from the start of the migration until it ends (success or failure), every data channel, every tool background task and every log write answers or waits with "migration in progress"; nothing reads or writes a data file concurrently with the migration. `design.md` fixes how (the spec requirement is the outcome: no lost write).
- Changing the password during a migration is refused with "migration in progress". Writing data format 2 re-checks that the key wrapping in `auth.json` is unchanged and runs in the serialized authentication queue.
- Reset order: first end all holds and stop running work, wipe the key from memory and wait for writes in progress to finish; only then delete files, `auth.json` last. Clearing stored secrets during reset or setup deletes the file instead of writing an empty one (a write fails while locked). The reset path list includes the data folders of tools that failed to load.
- The after-unlock hook runs after the migration has finished (or when none is needed). The daily reminder timer is created once at application start, not by the hook.
- Domain normalization is one function (lower case, trailing dot removed, internationalized names converted to ASCII, wildcard kept) used for new names and for old folder names during migration.
- Superseding earlier wording: key separation follows `design.md` (data key encrypts files; only the folder-name hash key is derived with its own label); Electron's own files are handled by the fixed delete list of `design.md`, not by an allow-list; the time bound for the first page of a 10,000-line log is a number set in `design.md`.

#### Scenario: Password change during migration
- **WHEN** the owner changes the password while the migration runs
- **THEN** the change is refused with "migration in progress" and the old password still works

#### Scenario: Reset with a run in progress
- **WHEN** the owner resets while a run holds the key
- **THEN** the hold ends and the key is wiped before any file is deleted, and no file exists afterwards

#### Scenario: Write during migration
- **WHEN** a run tries to save its state while the migration is running
- **THEN** the write waits or is refused as "migration in progress" and no saved state is lost

### Requirement: Rulings on QA re-review
- Month index: follows `design.md` (several writers, no line number in the authenticated data). Changing, moving or re-sealing a line is detected; removing or reordering whole lines of the month index is not detected and is a known limit, stated in the README. This replaces the earlier wording that gave the month index a line number.
- `design.md` writes down, so that QA can decrypt independently and test each crash point: the exact bytes of the authenticated data for files and for log lines (including how the line number is encoded and joined), the error code and text returned as "migration in progress" and which channels it affects, how the interface shows it, the rule that migration-time writes wait or are refused, the list of failure injection hooks (name, signature, trigger point) for every migration step, and the numeric time bound for the first page of a 10,000-line log.
- Known limit added: while the data format is 1 (a migration left failed files), replacing a sealed file with a plain one is still accepted.
- Without a password (no password state) the app needs no encrypted data; data writes are refused there by design and password setup comes first.

#### Scenario: Month index line removed
- **WHEN** a whole line is removed from a month index file
- **THEN** it is not detected, and this limit is stated in the README

### Requirement: Rulings on architect final design
- Single instance: at start the app requests Electron's single-instance lock; an instance that cannot get it exits. Two processes must never migrate or append to the same files.
- Migration runs inside the unlock or password-setup call; the call returns after it ends, so the first unlock waits for it. During it, every call that needs the key (data channels, tool background tasks, log writes, password change, unlock, setup, reset) is refused with the error code MIGRATING and the text "Data migration in progress. Try again in a moment." The authentication status gains `migrating` and `migrationFailed` (number of files that failed last time).
- Texts. While migrating, the lock and set-password forms are disabled and show: "Encrypting existing data. Keep the app open." After a failed migration the status bar shows: "Some existing data could not be encrypted. It will be retried at the next unlock."
- If the migration failed and an old certificate folder named by domain still exists, every certificate store read and write is refused as MIGRATING until a later unlock migrates it, so an older app version can still find its data.
- Final texts, hooks, byte layout and numbers are those of `design.md` (authenticated data, `MIGRATING`, 15 failure injection points, first page of a 10,000-line log within 500 ms in automated tests).

#### Scenario: Second instance
- **WHEN** the app is started while another instance is running
- **THEN** the second instance exits and the first keeps running

#### Scenario: Access during migration
- **WHEN** the data is being migrated and a data channel is called
- **THEN** the call fails with MIGRATING and changes nothing

### Requirement: Rulings on developer final check
- A system lock event received during a migration locks the app as soon as the migration ends.
- If one file keeps failing, the certificate tool stays unavailable until a later unlock migrates it or the owner resets; the status bar message names the relative path of each failed file.

#### Scenario: Lock during migration
- **WHEN** the system screen locks while the migration runs
- **THEN** the app locks right after the migration ends

### Requirement: Rulings on QA final review
- While a migration runs, reading a file that does not exist may answer "file not found" instead of "migration in progress", because no key is needed and no data is exposed; every call that needs the key still answers MIGRATING.

#### Scenario: Missing run key during migration
- **WHEN** a missing run key file is read during a migration
- **THEN** the call may fail with "file not found" and no data is exposed
