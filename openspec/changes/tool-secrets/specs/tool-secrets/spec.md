## ADDED Requirements

### Requirement: Credentials are entered in the tool page
The Namecheap section of Certificates > Configuration SHALL contain a secret input "Namecheap API key" and the Cloudflare section SHALL contain "Cloudflare token". Each input SHALL be a password field with the show and hide control of the other password fields, with a status line ("<name>: set (ends with <last four>)" or "<name>: not set", the last four only under the existing rule for API keys of 12 or more characters) and with the actions "Save" and "Clear". The Settings > Secrets page SHALL no longer list these two credentials. The old note "Both are entered in the Secrets tab." and the two status lines pointing to the Secrets tab are replaced by these inputs.

#### Scenario: Enter the key
- **WHEN** the owner types a key of at least 6 characters in "Namecheap API key" and chooses Save
- **THEN** the key is stored encrypted, the status line shows "set", and the input is cleared

#### Scenario: Clear the key
- **WHEN** the owner chooses Clear for a stored credential
- **THEN** the status line shows "not set"

#### Scenario: Short value
- **WHEN** the owner saves a value shorter than 6 characters
- **THEN** it is refused with the existing message and nothing is stored


### Requirement: Write-only secrets
A secret value SHALL be written from the page and never returned to it; no channel, event, log line or error message SHALL contain it. Saving and clearing SHALL work only while the app is unlocked (and not during a migration), with the existing messages.

#### Scenario: No value returned
- **WHEN** the page asks for the state of a credential
- **THEN** it receives only "set" or "not set" and, where allowed, the last four characters

### Requirement: Credentials belong to an account
A credential SHALL be stored under a name that includes the provider account it belongs to, and the configuration SHALL hold the accounts as a list, so that adding a second account needs no change of the storage format. In this change exactly one Namecheap account and one Cloudflare account exist and the page shows no account selector. An existing stored Namecheap key and Cloudflare token SHALL be moved to that single account the first time the app unlocks after the update, without re-entry, and the old names SHALL not remain.

#### Scenario: Existing key carried over
- **WHEN** an installation with a stored Namecheap key is updated and unlocked
- **THEN** the key is available to the run for the single account, the status line shows "set", and the old name is gone

#### Scenario: Second account is possible
- **WHEN** a second account entry is added to the configuration by a later change
- **THEN** its credentials are stored under their own names without touching the first account's

### Requirement: Rulings on QA and developer review
- Write-only form: the write channel takes the account and the value and answers only `set` or `not set` and, under the existing rule (12 or more characters), the last four characters. The value appears in no response, event, log line, status bar text or error message, including the errors of a failed save (too short, locked, migration in progress, write failure). QA scans channel replies, logs, the status bar, error texts and every file of the data folder except sealed files for a canary value; zero hits are required. One implementation of the length rule (6 to 4096 characters) and of "never returned" is shared by every channel that writes secrets.
- Accounts: the configuration holds a list of accounts per provider; the certificate record names the account of each provider it uses; a run records those account ids when it starts, resumes with the same accounts, and stops with the error "The account of this run no longer exists." if one is gone. The account of an existing installation gets the fixed id `main`; ids of later accounts are generated and are not part of this change. Allowed characters, length and the exact field names are fixed in `design.md`. A credential name contains the provider and the account id.
- Old configuration and keys: the single `namecheap` and `cloudflare` objects of an old configuration are converted into one account `main` each, and the old keys are moved to the names of that account, in the same migration step after the unlock that follows the update (the architect decides whether it is a new data format number). Per key: write the new name, verify it reads back, then delete the old name; never the reverse. If both names exist after a crash, the verified new name wins and the old one is deleted; migrating again changes nothing; if neither exists the credential stays "not set"; the two keys are migrated independently. The architect lists the failure injection points (at least: new name written, verified, before the old name is deleted, after it is deleted, configuration converted) as `data-encryption` does.
- While the migration runs every secret read and write is refused with the existing migration message, so a run cannot read a half-moved key; afterwards only the new names are read. Going back to an older app version after the migration is not supported and is stated in the README.
- Behaviour of the inputs (same as the Settings page today): a failed save keeps the typed text; Clear needs no confirmation and clearing an unset credential keeps "not set" without an error; empty or shorter input is refused with the existing message "a secret needs at least 6 characters"; text is not trimmed; Save and Clear are disabled only while a request is running; Save and Clear of one provider never change the other. The minimum length of the Cloudflare token is the same 6 characters.
- Texts: status line `Namecheap API key: not set`, `Namecheap API key: set`, `Namecheap API key: set (ends with <last four>)`; the same with `Cloudflare token`. Locked and migration messages are the existing ones of the secrets channel ("Data migration in progress. Try again in a moment." during a migration).
- Independence from the configuration: Save of a credential and "Save configuration" are separate actions; saving a credential changes neither the configuration draft nor its stale warning and does not reload the configuration, only the status line is refreshed. The single account `main` is shown before the configuration was ever saved, so a key can be stored first (while unlocked).
- Replaced assertions: the two status lines and the note of `ui-adjustments-5` ("... Enter or change it in the Secrets tab.", "Both are entered in the Secrets tab.") and that change's statement that the stored configuration shape is unchanged are replaced by this change. The developer lists every test and screenshot case affected in `tasks.md`; QA treats failures of those cases in the old suites (UA3, UA5) as expected changes, not defects.
- Test level: the isolation of two accounts, deletion of one account, and the run-account rules are tested at service level (no screen exists); the inputs and status lines at page level.
- Order of work: `tool-secrets` is done before `test-slimming` continues; `test-slimming` is re-frozen on the new snapshot if the owner still wants it.

#### Scenario: Failed save keeps input and hides the value
- **WHEN** the owner saves a 4-character value
- **THEN** the message is "a secret needs at least 6 characters", the typed text stays, and the value appears nowhere else

#### Scenario: Crash during key migration
- **WHEN** the app stops after the new name was written and before the old name was deleted, and is started again
- **THEN** after unlock the old name is deleted, the key reads back once under the new name, and nothing is lost

#### Scenario: Account missing at resume
- **WHEN** a run records account "main" and the account is no longer in the configuration at resume
- **THEN** the run stops with "The account of this run no longer exists."

#### Scenario: Key stored before configuration
- **WHEN** the configuration was never saved and the owner saves a Namecheap key
- **THEN** the key is stored for account "main" and the status line shows "set"

### Requirement: Rulings on architect review
- A conversion that fails without a crash (keychain unavailable, an old entry cannot be read, a write is refused) counts as a failed item: old and new names stay as they are and the conversion is retried at the next unlock. The status bar then shows "Some data could not be converted. It will be retried at the next unlock." While the configuration is not converted, every certificate tool channel answers "Certificate data was not converted yet. Lock and unlock the app to try again." and no run can start.
- While the data migration of `data-encryption` still has failed files (data format number 1), the conversion of this change does not run and the certificate tool stays unavailable until both have succeeded. This is stricter than today and is accepted.
- The Settings > Secrets page is removed together with its tab: host passphrases and passwords are entered in the host form, so after this change the page would only ever say "No tool needs secrets." Settings then has only the Security tab, which is its default. This replaces the earlier rulings that kept the page and its empty text.
- Two service-level functions without a screen caller (the credential names of an account, and deleting the credentials of an account) exist so that account isolation and account removal can be tested.
- While a run is not finished, saving the configuration keeps the two account references and the account entries the run uses (their other fields may still change, as today); the note about values kept while a run is not finished covers this.

#### Scenario: Conversion fails without crash
- **WHEN** the conversion of one key fails because the entry cannot be read
- **THEN** old and new names are unchanged, the status bar shows "Some data could not be converted. It will be retried at the next unlock.", and the certificate channels answer "Certificate data was not converted yet. Lock and unlock the app to try again."

#### Scenario: No Secrets tab
- **WHEN** the owner opens Settings
- **THEN** only the Security tab exists and no Secrets tab is shown

### Requirement: Certificate tool state while conversion is skipped
When the conversion is skipped because the data-encryption migration holds the data (the hold case), the certificate channels SHALL answer "Certificate data was not converted yet. Lock and unlock the app to try again." with the code NOT_CONVERTED, no run can start, and the status bar shows no error text; the state ends at the next unlock whose conversion succeeds.

#### Scenario: Conversion skipped by a hold
- **WHEN** the unlock runs while the migration hold is active and the certificate tool is opened
- **THEN** the certificate channels answer NOT_CONVERTED with that sentence and no run starts
- **AND** after the next unlock with a successful conversion the channels work again

### Requirement: Rulings on developer second review
- Removal scope: the Settings > Secrets page and tab, `SecretsTab.tsx`, its test file, the capture scenario `secrets` and its screenshot, and all three core secret channels (listing slots, set, remove; host passphrases are written through the host channels, not these) are removed, unless the architect rules in writing that a part must stay (then that part and the reason are named in `design.md`).
- Page while not converted: when the certificate channels answer NOT_CONVERTED, the Certificates page shows the sentence "Certificate data was not converted yet. Lock and unlock the app to try again." in the place where it shows a configuration load failure today. It never shows the "damaged, can be reset" note, because reset would erase the data.
- Status bar text "Some data could not be converted. It will be retried at the next unlock." is sent after the migration window has ended and the state is unlocked, not inside the window. The architect states in `design.md` how.
- Unlock without work: when nothing needs converting, the state sequence of unlock is exactly the same as before this change (no Encrypting screen, no delayed unlocked state). The architect states in `design.md` how the check is made and which object the conversion receives inside the window.
- Integration test: one test registers the real certificate tool, stores both credentials through the real tool channels, and shows that the workflow reads the same value back (a fake tool with other names does not count, see the existing defect below).
- Existing defect, first phase: in the current version the Settings page cannot store either credential. A test with the real certificate tool gives UNKNOWN_SECRET for both `cert.cert.namecheapApiKey` and the name the workflow reads. Old installations therefore most likely hold no old key; migration tests use synthetic old data produced by the frozen old code path.

#### Scenario: Not converted page
- **WHEN** the certificate channels answer NOT_CONVERTED and the owner opens Certificates
- **THEN** the page shows "Certificate data was not converted yet. Lock and unlock the app to try again." and no reset hint

#### Scenario: Unlock with nothing to convert
- **WHEN** the owner unlocks and no conversion is needed
- **THEN** the sequence of states is the same as before this change

### Requirement: Rulings on QA second review
- Check failure keeps "not converted": when the check that decides whether conversion is needed fails with a read error (temporary read failure, key store unavailable) while the configuration file is version 1, the certificate channels keep answering NOT_CONVERTED and the page never shows the "damaged, can be reset" note. A failing check never clears the "not converted" state. The architect states in `design.md` how this is done, or why the path cannot be reached.
- Channel removal acceptance: (a) calling `core:secrets:slots`, `core:secrets:set` or `core:secrets:remove` is refused as an unknown channel and the preload allow list no longer holds the three names; (b) no renderer source refers to them (scan); (c) host passphrases still save and clear through the host channels and are never returned.
- Old QA cases that call the three removed channels fail as expected changes; QA records adapted copies under `docs/qa`.

#### Scenario: Check fails on version 1 configuration
- **WHEN** the configuration file is version 1 and reading it for the check fails
- **THEN** the certificate channels answer NOT_CONVERTED and the page shows the not-converted sentence, not the reset note

#### Scenario: Removed channels
- **WHEN** a renderer calls one of the three removed secret channels
- **THEN** the call is refused as an unknown channel

### Requirement: Expiry reminders while not converted
Certificate expiry reminders SHALL keep working while the certificate data is not converted; only the certificate channels answer NOT_CONVERTED. The architect writes this in `design.md` 3.5 in place of "skip the daily expiry check".

#### Scenario: Reminder during failed conversion
- **WHEN** the conversion has failed and a certificate is close to expiry
- **THEN** the expiry reminder is still shown

### Requirement: Rulings on delivery
- On the certificate tool channels, while the migration window runs, the answer is MIGRATING (the lock guard of the real wiring answers before the tool handler); after the window, while conversion is held, failed or its check failed, the answer is NOT_CONVERTED. Core data gate callers answer MIGRATING in the window.
- Old key names in migration tests are the names the code before this change read (`cert.namecheapApiKey`, `cert.cloudflareToken`). The repository has no git history, so no frozen old code path can be run; QA marks the fixtures as hand-built in the report.
- Known test gaps accepted: a call answered "locked" while the check is running (no stop point exists) and the Cloudflare default client's HTTP call (name and value only).

#### Scenario: Tool channel during the window
- **WHEN** a certificate tool channel is called while the migration window runs
- **THEN** it answers MIGRATING; after the window, while conversion is held or failed, it answers NOT_CONVERTED

### Requirement: Rulings on QA review of the delivery
- Old key stays the source until verified: while the old name still exists, the old value is the source of truth. The old name is deleted only when the new name reads back equal to the old value; if the new name exists but differs, the new name is rewritten from the old value, a failed item is recorded if that fails, and the old name is kept. A damaged new value therefore never wins over a correct old key.
- Last four characters are taken by whole characters (code points), never starting in the middle of a surrogate pair.
- Documents: `docs/design-prompt.md` and the prototypes under `docs/design/pages` describing the Secrets page are out of scope of this change (they were already outdated before it) and are accepted as stale; the default screenshot folder `docs/qa/ui-redesign/screens` is refreshed by QA (remove `secrets-*.png`, add `status-upgrade-failed`).

#### Scenario: New name holds a wrong value
- **WHEN** the old key exists and the new name exists with a different value at the next unlock
- **THEN** the new name is rewritten from the old value and the old name is removed only after the read-back equals

#### Scenario: Last four with emoji
- **WHEN** a credential ends with a two-code-unit character
- **THEN** the status line shows whole characters only
