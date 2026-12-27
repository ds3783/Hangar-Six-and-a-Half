## ADDED Requirements

### Requirement: The certificate folder holds only certificates

The data folder SHALL have a folder `certificates/`. The app SHALL write only stored certificate files into it, directly, with no subfolders; files the app did not write are ignored. Everything else SHALL be outside it: `certificate-config.json`, `certificate-state.json` (current and previous version, deployment results), `certificate-reminder.json`, `reissue-runs/` and, on upgraded installations, `old-private-keys/`.

#### Scenario: After a reissue

- **WHEN** a certificate has been configured, reissued and deployed
- **THEN** `certificates/` contains only certificate files, directly in it

#### Scenario: Certificate folder deleted

- **WHEN** `certificates/` is deleted while the app is closed and the app is started and unlocked
- **THEN** the configuration, deployment targets and runs are unchanged, the app shows that no certificate is stored, and a target that has deployment results only for deleted certificates can be removed
- **AND** a later reissue creates the folder again and stores the certificate

#### Scenario: Only the newest certificate file deleted

- **WHEN** the newest certificate file is deleted and an older one remains
- **THEN** the app shows the newest of the remaining ones, and sends no expiry reminder until a certificate has been deployed again

#### Scenario: Damaged certificate file

- **WHEN** a certificate file the app needs to read is damaged
- **THEN** an error is shown, the file is not overwritten, no older certificate is offered in its place, and configuration and targets stay usable

### Requirement: Existing data is converted

Data in the previous layout, including data restored from a backup, SHALL be converted to the new layout and remain encrypted. On an upgrade nothing is lost. When restored old data collides with converted data: a differing certificate version is kept under another name; of two records of the same run the later updated one is kept; the converted current/previous markers, deployment results and reminder state win over the restored ones; differing configurations are both kept.

#### Scenario: Upgrade

- **WHEN** an installation with a configuration, targets with confirmed commands, a current and a previous certificate, deployment results, reminder state and an unfinished run with a pending certificate id is unlocked with the new version
- **THEN** all of them are available as before and no old certificate tool folder remains, unless it holds files the app does not know, which are left there

#### Scenario: Interrupted conversion

- **WHEN** the app is stopped during the conversion and unlocked again
- **THEN** the conversion completes, nothing is lost and no certificate version is duplicated

#### Scenario: A file cannot be converted

- **WHEN** any item cannot be converted
- **THEN** its old file is kept, the status bar reports its relative path (the first five when more fail), the certificate tool is unavailable (no certificate action, no expiry reminder, no host removal), and the conversion is retried at the next unlock

"Item" here means a file or folder of the old layout. A failed conversion of a stored credential name alone is not one: `tool-secrets` "Expiry reminders while not converted" still applies and the reminder is sent. For a failed file or folder, this requirement replaces that one and no reminder is sent.

When every old file has been converted and the only failure is that the old folder cannot be removed, the reminder is sent and hosts can be removed as usual; the certificate actions stay unavailable until the folder is removed.

#### Scenario: Restored backup with a different configuration

- **WHEN** an old certificate tool folder with a configuration that differs from the converted one is restored and the app is unlocked
- **THEN** both configurations are kept and the conversion fails as above until the owner removes one of them

### Requirement: Old private keys are not deleted by the upgrade

Key files of app-generated keys left by earlier versions SHALL be moved byte for byte to `old-private-keys/` and SHALL NOT be deleted by the conversion. Afterwards they are deleted in the same cases as before: with their abandoned run or once its certificate is downloaded, or with their pruned certificate version.

#### Scenario: Upgrade with old keys

- **WHEN** an installation with old key files is unlocked
- **THEN** each of them is in `old-private-keys/` with identical bytes

### Requirement: Reset erases both layouts

Reset SHALL erase the old layout, the new layout and a partly converted one.

#### Scenario: Reset

- **WHEN** the app is reset in any of those three states
- **THEN** none of the certificate tool's data remains

### Requirement: Domain only inside encrypted content

This replaces the `data-encryption` wording on per-domain certificate folders, the encrypted domain index, the whole certificate tool folder in the reset list and time-stamp version folders. No file or folder name SHALL contain a domain; the domain SHALL be stored only inside encrypted content. No per-domain folder or domain index is required. Stored version files are named by time stamp.

#### Scenario: Names in the data folder

- **WHEN** a certificate has been stored
- **THEN** no file or folder name in the data folder contains the domain text
