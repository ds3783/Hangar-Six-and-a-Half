## ADDED Requirements

### Requirement: No deprecated system key store calls

The app SHALL NOT call the deprecated synchronous `safeStorage` functions of Electron, and SHALL keep reading data written by the previous version. Behavior when the system key store is unavailable SHALL stay as it is today.

#### Scenario: Data from the previous version

- **WHEN** the previous version stored passwords and credentials and the new version starts
- **THEN** unlock works and the stored credentials are usable without being entered again

#### Scenario: No deprecation warnings

- **WHEN** the app starts, unlocks and saves a credential
- **THEN** the log has no `safeStorage` deprecation warning

#### Scenario: Key store unavailable

- **WHEN** the system key store is unavailable
- **THEN** the app behaves as it does today

### Requirement: Operations during a pending key store call

An operation started while a key store call has not returned SHALL end with the same result as today: an earlier save never undoes a later delete or password reset, and of two saves of the same item the later one wins. When the app is locked during a save or read and no session holds it, the call SHALL fail with the locked error and write nothing.

#### Scenario: Delete during a pending save

- **WHEN** a credential is saved and deleted again before the key store call returns
- **THEN** the credential is deleted

#### Scenario: Password reset during a pending save

- **WHEN** the password is reset before the key store call of a save returns
- **THEN** the saved value is not present after the reset

#### Scenario: Two saves

- **WHEN** the same item is saved twice before the first key store call returns
- **THEN** the second value is stored

#### Scenario: Lock during a save or read

- **WHEN** the app is locked, with no session holding it, before the key store call of a save or read returns
- **THEN** the call fails with the locked error and nothing is written
