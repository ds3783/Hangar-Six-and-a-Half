## ADDED Requirements

### Requirement: The zone id can be corrected during an unfinished run

While a run is not finished, saving the configuration SHALL store the entered Cloudflare zone id. Run steps started after the save SHALL use the stored zone id; a step already executing finishes with the value it started with. This replaces the zone id part of the earlier rule; the wildcard name, zone name and certificate ids are still kept. The note in the Cloudflare section SHALL read "While a run is not finished, the zone name is kept as it is when you save." (this replaces the text for that section in `ui-adjustments-5`).

#### Scenario: Correct a wrong zone id and retry

- **WHEN** a run has failed at a Cloudflare step because the zone id is wrong, the owner enters the correct zone id, saves and retries the step
- **THEN** the field shows the new zone id and the retried request uses it

#### Scenario: Other kept fields

- **WHEN** a run is not finished and the owner changes the zone name and saves
- **THEN** the stored zone name is unchanged

### Requirement: A validation record follows the corrected zone id

When a run next reaches the step that writes the validation record (retry step, resume, keep waiting, re-trigger validation) and the record was written under another zone id, the record this run created SHALL be deleted in that previous zone and written in the saved zone. A save alone SHALL NOT interrupt a running wait. Every deletion of a validation record (before a rewrite, after download, on abandon, on retry cleanup) SHALL be sent to the zone the record was written in, also when the saved zone id is then empty or malformed; when it fails, the message SHALL name the record and that zone id, and the run or the abandon continues. Re-trigger validation with an unchanged zone id keeps today's behavior: a failed delete stops the step.

#### Scenario: Record already created under the previous zone id

- **WHEN** this run created the record under one zone id, the owner saves another and then chooses keep waiting
- **THEN** the old record is deleted in the previous zone and the record is written in the new zone

#### Scenario: The certificate is issued before any rewrite

- **WHEN** the zone id is changed during a running wait and the certificate is issued before the run reaches the writing step again
- **THEN** no record is written in the new zone and the old record is deleted in the previous zone

#### Scenario: The old record cannot be deleted

- **WHEN** the deletion in the previous zone fails
- **THEN** the run continues and a message names the record and the previous zone id

#### Scenario: Creating the record was never confirmed

- **WHEN** a create request failed or was interrupted, the zone id is changed and the previous zone cannot be queried
- **THEN** the run continues and a message says the record may remain in the previous zone

### Requirement: Runs started by the previous version

For an unfinished run that has a record, or a record creation that was never confirmed, but no stored zone id, the record SHALL be kept when the same record is found in the saved zone. Otherwise it SHALL be written in the saved zone and a message SHALL say that the old record may remain in an unknown previous zone. A deletion for such a run that happens before the record is looked up or rewritten is sent to the saved zone id.

#### Scenario: Same record found

- **WHEN** such a run continues and the saved zone holds the record with the same id
- **THEN** it is kept and nothing is created

#### Scenario: Record not found

- **WHEN** such a run continues and the saved zone does not hold that record
- **THEN** the record is written in the saved zone and the message about the old record is shown
