# host-page-redesign test cases

Expected results come from `openspec/changes/host-page-redesign/specs/`. HPR cases are in `tests/` (HPR-ui: real UI on the real backend; HPR-main: real main entry with a fake `electron`). Temporary data folders, fake safeStorage.

## host-management

| Scenario | Case | Category |
|---|---|---|
| Four states; View commands (Already confirmed) | HPR-01 | normal |
| Loading, empty and failure | HPR-01, HPR-02 | boundary, error |
| Run tab when the host list cannot be read | HPR-27 | error |
| One save for both groups; Save without warnings | HPR-03 | normal |
| Connection field is invalid; Cancel | HPR-04 | error |
| Deployment value needs correction; Save again after warnings | HPR-05 | boundary |
| A part cannot be stored | HPR-06 (connection, add and edit), HPR-07 (deployment) | error |
| Secret of a new host cannot be stored | HPR-08, HPR-10 | error |
| Secret of an existing host cannot be stored | HPR-09 | error |
| Saving a host that is not deployed to; first deployed host on a never-saved configuration | HPR-11 | boundary |
| Unsaved configuration survives a host save; configuration save keeps deployment; host warnings | HPR-12 | regression |
| Leaving the tab drops unsaved sub-page values | HPR-13 | boundary |
| Stored secret: untouched, replace | HPR-14 | normal |
| Field emptied | HPR-15 | boundary |
| Authentication type changed; switched back | HPR-16 | boundary |
| Unverified host key; Close; save that changes nothing that runs | HPR-17 | normal |
| Confirmation fails | HPR-18 | error |
| Remove | HPR-19 | normal |
| Cleanup of deployment settings fails | HPR-20 | error |
| Refused | HPR-21 | error |
| Comparison | 59 mockup states, light and dark (developer screenshots, viewed pair by pair) | regression |

## data-storage

| Scenario | Case | Category |
|---|---|---|
| Review is complete | design table against `paths.ts` and the files listed by HPR-25 | normal |
| Upgrade keeps confirmed hosts | project test `test/data/host-page-storage.test.ts`; HPR-25 (restart) | regression |
| Interrupted removal (one interruption) | HPR-22 | error |
| Host list cannot be read | HPR-23 | error |
| Secret list cannot be read | HPR-23, HPR-24 | error |
| Leftover secrets; leftovers of removed hosts | HPR-22 | boundary |
| Reset | HPR-25 | normal |
| (host-management) Removal of the stored secret fails | HPR-26 (channel), HPR-28 (page) | error |
