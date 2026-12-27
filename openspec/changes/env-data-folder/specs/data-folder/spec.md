## ADDED Requirements

### Requirement: Folder chosen by environment

The packaged app SHALL use the data folder `hangar6`. A development run (not packaged) SHALL use `hangar6-dev` and SHALL NOT read or write `hangar6`. The smoke and capture runs keep using temporary folders.

#### Scenario: Development run

- **WHEN** the app is started with `npm run dev`
- **THEN** its data is in `hangar6-dev` and `hangar6` is untouched

#### Scenario: Packaged app

- **WHEN** the packaged app is started
- **THEN** its data is in `hangar6`

### Requirement: Upgrades at start in every environment

Data written by an earlier version SHALL be upgraded when the app starts, in development and in the packaged app alike. Where the data is encrypted and a password is set, the upgrade runs as soon as the app is unlocked. "At start" means at the first unlock after start, including the first password setup. The existing conversions (credential names, configuration structure, old folder layout) SHALL keep deciding from the data itself at every unlock, so a restored old folder is converted too. The data folder SHALL record a data version, which decides upgrade steps added from now on.

#### Scenario: Older data

- **WHEN** either kind of run opens data of an older version
- **THEN** it is upgraded and the recorded version is the current one

#### Scenario: Current data

- **WHEN** the data already has the current version
- **THEN** the existing checks find nothing to convert and no upgrade step runs

#### Scenario: Upgrade not completed

- **WHEN** a conversion fails, a check reports an error or a step is skipped
- **THEN** the unlock still succeeds, the current version is not recorded, the upgrade is retried at the next unlock, and the version is recorded only after everything has succeeded

#### Scenario: Unexpected recorded value

- **WHEN** the recorded value is not a valid version
- **THEN** it is treated as not recorded and does not prevent unlocking
- **AND** a recorded version higher than the current one is left as it is
