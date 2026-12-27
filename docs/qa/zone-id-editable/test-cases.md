# zone-id-editable test cases

Source of expected results: `openspec/changes/zone-id-editable/specs/zone-id-editable/spec.md`. Not executed yet. Fake Cloudflare with two zones (A, B), temporary data folders, fictional values only.

| ID | Kind | Requirement / scenario | Steps | Expected |
|---|---|---|---|---|
| N1 | normal | Correct a wrong zone id and retry | Fail the record step with a wrong id, save the correct one, retry | Field shows the new id; the retried requests go to it |
| N2 | normal | Record under the previous zone id | Record created in A, save B, keep waiting; repeat with retry step, resume, re-trigger validation | Deleted in A, written in B; later cleanup goes to B |
| N3 | normal | Cloudflare note | Open the Configuration tab | "While a run is not finished, the zone name is kept as it is when you save." |
| B1 | boundary | Issued before any rewrite | Save B during a running wait, then issue | Wait not interrupted; nothing written in B; delete goes to A |
| B2 | boundary | Step already executing | Save B while a Cloudflare step is executing | That step finishes with A; later steps use B |
| B3 | boundary | Empty or malformed saved id | Record in A, save an empty id, then a malformed one; abandon, retry cleanup | Deletion is sent to A |
| B4 | boundary | Unchanged id | Save the same id, continue | No delete, no second create |
| B5 | boundary | Reused record | Reuse an existing record in A, save B, keep waiting | The reused record is not deleted; written in B |
| E1 | error | Old record cannot be deleted | Make the delete in A fail: before rewrite, after download, on abandon, on retry cleanup | Run or abandon continues; message names the record and zone A |
| E2 | error | Creation never confirmed | Fail or interrupt the create in A, save B, A not queryable | Run continues; message says the record may remain in A |
| U1 | regression | Old run, same record found | Run file without a zone id, record with the same id in the saved zone | Kept, nothing created |
| U2 | regression | Old run, record not found | Saved zone does not hold that id | Written in the saved zone; message about an unknown previous zone |
| U3 | regression | Old run, delete before lookup | Abandon such a run | Delete sent to the saved zone id |
| R1 | regression | Kept fields | Change zone name, wildcard name, certificate id, accounts during a run | Stored values unchanged |
| R2 | regression | Full suite and earlier QA suites | `npm test`, adapted earlier suites | Pass, apart from expectations that the zone id is kept, each listed |
| E3 | error | Re-trigger, unchanged zone id | Record name or target changes, the delete fails, zone id unchanged | The step stops as it does today |
