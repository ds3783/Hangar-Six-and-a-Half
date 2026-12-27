## ADDED Requirements

### Requirement: The stored data structure is reviewed
`design.md` SHALL list every stored file of the app with its content, and state for each whether it changes and why. The review SHALL at least answer: where one host's connection settings, secrets, deployment settings and confirmation are kept and how one save or removal stays consistent; what is left behind after a host or service is removed; which stored fields no longer have a use; which files grow without bound; whether provider accounts can still be more than one.

#### Scenario: Review is complete
- **WHEN** the files the app writes are compared with the list in `design.md`
- **THEN** none is missing

### Requirement: Existing data is carried over at app start
If the stored format changes, existing data SHALL be converted when the app starts (at unlock), in every environment, decided by the stored data version. Leftover deployment settings and confirmations of hosts that no longer exist SHALL be checked for and removed at every unlock; nothing is removed when the host list cannot be read. Hosts, host key fingerprints, secrets (except those of hosts that no longer exist), deployment settings, confirmations, configuration, the stored certificate, run records and logs SHALL be kept. A missing host list file counts as a list that cannot be read. A failed or interrupted conversion SHALL leave the old data intact and be retried at the next start. Converted data SHALL remain encrypted.

#### Scenario: Upgrade keeps confirmed hosts
- **WHEN** data of the current version with a confirmed host is opened by the new version
- **THEN** the host has the same connection and deployment settings and still shows "Commands confirmed"

#### Scenario: Interrupted removal
- **WHEN** the app is killed after a removed host left the host list but before its deployment settings were removed, and is started again
- **THEN** unlock removes that host's deployment settings, confirmation and stored password or passphrase, and changes nothing else

#### Scenario: Host list cannot be read
- **WHEN** the host list file is damaged or missing while deployment settings exist
- **THEN** no deployment setting, confirmation or host secret is removed

#### Scenario: Leftover secrets of removed hosts
- **WHEN** a stored password or passphrase belongs to a host that no longer exists
- **THEN** unlock removes it and no other secret

#### Scenario: Secret list cannot be read
- **WHEN** the stored secrets or the host list cannot be read
- **THEN** no secret is removed

#### Scenario: Leftovers of removed hosts
- **WHEN** existing data holds deployment settings of a host that no longer exists
- **THEN** they are removed at unlock and nothing else is touched, apart from the secrets of hosts that no longer exist

#### Scenario: Reset
- **WHEN** the owner resets the app
- **THEN** all stored data is erased, including any new file
