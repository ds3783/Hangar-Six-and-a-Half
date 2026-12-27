## 1. Cause

`ConfigStore.saveDetailed` (`src/tools/cert/config.ts`) keeps the stored `zoneId`, with other fields, while a run is not finished. A wrong zone id can therefore not be corrected in the run it breaks.

## 2. Save

- Remove `zoneId` from the kept fields in `saveDetailed`. Update the doc comment on `save`.
- The wildcard name, zone name, certificate id and account references stay kept. No change to the stale-form check or to host confirmations.
- `src/tools/cert/ui/Page.tsx`, Cloudflare section note: name only the zone name as kept.

`Workflow` already reads the configuration at the start of every step and builds the Cloudflare client from `cfg.zoneId`, so a failed step that is retried uses the new value. A step that is already executing when the owner saves finishes with the value it started with.

## 3. A validation record written under the previous zone id

A valid but wrong zone id can let the record be created in another zone. Today `writeCname` returns as soon as `run.dcv.recordId` is set, so the record would never be written in the corrected zone, and cleanup would send the old record id to the new zone.

**Data.** Add optional `zoneId` to `Run.dcv`: the zone the record was looked up or created in. `writeCname` sets it together with `recordId` (reused record) or with `creating` (before the create call).

**Writing (`writeCname`, receives the configuration instead of a ready client).**

1. `recordId` set and `dcv.zoneId` equals the configured zone id: nothing to do.
2. `dcv.zoneId` set and different from the configured one, with `recordId` or `creating`: release the old record, then continue with find-then-create in the configured zone.
   - Release: run the existing delete logic against `dcv.zoneId` (it deletes only a record this run created). If it fails, do not stop the run: add to `run.notices` that the CNAME `<full name>` may remain in zone `<old zone id>` and must be deleted there. Then clear `recordId`, `createdByRun`, `creating`, `cleanupError` and `zoneId`, and save.
3. `recordId` set without `dcv.zoneId` (run file written before this change): look the name up in the configured zone. Same record id: store `zoneId` and stop. Otherwise clear `recordId`, `createdByRun`, `creating`, clear `cleanupError` too, add the same kind of notice (old zone id unknown), **save the run**, and only then continue with find-then-create. A failed step reloads the run from disk, so an unsaved notice would be lost. If the first lookup itself fails, nothing is changed and the next attempt repeats it. The same order holds for case 2: the notice is part of the release's save.
4. `creating` set, no `recordId`, no `dcv.zoneId` (old run file, create never confirmed): look the name up in the configured zone. Found with the content this run writes: set `recordId`, `createdByRun` true, `zoneId`, clear `creating`, and stop. Otherwise clear `creating`, add the unknown-zone notice, **save the run**, and continue with find-then-create. A failed first lookup changes nothing. Without this case the run would go straight to find-then-create and give no notice. A deletion that comes before this step (abandon) is sent to the saved zone id and adds no notice.

`poll` calls `writeCname` unconditionally (it returns at once in case 1) instead of only when `recordId` is missing.

In case 2, build the client for the configured zone first. If the saved zone id is empty or malformed this fails the step before the old record is touched.

**Deleting (`deleteCreatedRecord`).** The client is always built for `dcv.zoneId`, or the configured zone id when the field is absent. Remove the optional client parameter. This covers cleanup after download, abandon, "retry cleanup" and re-trigger validation: a record is deleted in the zone it was written in.

**Client check.** Today the client is refused when the saved zone id is empty or malformed, because `accountWarnings` for Cloudflare includes the `zoneId` warning. That would block a delete in the recorded zone. When `dcv.zoneId` is given, the check skips the `zoneId` warning and keeps the account field warnings; the account must still exist and have its token.

**Failure message.** `dcv.cleanupError` names the record and the zone the delete was sent to: "The validation CNAME `<full name>` in zone `<zone id>` could not be deleted: …". This applies to cleanup after download, abandon and "retry cleanup". For an old run file with no `dcv.zoneId` and an empty saved zone id, it says the zone is unknown.

**Re-trigger validation.** When the record name or target changed and `dcv.zoneId` differs from the saved zone id, use the release of case 2 (a failed delete becomes a notice, the run continues). With the same zone id, today's behavior stays: a failed delete stops the step with the failure message. A record without `dcv.zoneId` counts as the same zone: the delete goes to the saved zone id and a failure stops the step. The run is not stuck: "keep waiting" then reaches case 3.

**When the rewrite happens.** At the next step that reaches `writeCname`: retry step, resume, keep waiting, re-trigger validation. A save during an executing 60-minute poll window does not interrupt it; the record is written under the new id after "keep waiting" or "re-trigger validation".

## 4. Impact, compatibility, rollback

- Files: `config.ts`, `workflow.ts`, `ui/Page.tsx`, `ui/types.ts` (the `dcv` shape).
- Run files: one optional field, no migration. An older build ignores it and keeps working.
- No new IPC, dependency or stored file.
- Security: the request host and credentials are unchanged; the zone id is URL-encoded by `CloudflareClient` and format-checked before a run is continued.
- Risk: a failed delete in the old zone leaves a harmless validation CNAME there; the notice names it.

## 5. Tests

- Existing tests that expect `zoneId` to be kept during a run change their expectation (`test/cert/config.test.ts`, `test/cert/config-saving.test.ts`, `test/cert/index.test.ts`).
- Wrong zone id makes the record step fail; save the correct one; retry: requests use the new id.
- Zone name is still kept during a run.
- Record created under zone A, zone id changed to B, keep waiting: deleted in A, created in B; cleanup deletes in B.
- Same with the delete in A failing: run continues, notice present.
- Zone id changed after the record was written, run finishes without a rewrite: the delete goes to A.
- Saved zone id empty or malformed: abandon and "retry cleanup" still delete in the recorded zone; a failed delete names record and zone id.
- Run file without `dcv.zoneId`: same id found keeps the record; not found rewrites it.
- Run file without `dcv.zoneId` with `creating` and no `recordId`: same content found is kept as this run's record, no notice; nothing found writes it and shows the notice, which survives a failing create.
