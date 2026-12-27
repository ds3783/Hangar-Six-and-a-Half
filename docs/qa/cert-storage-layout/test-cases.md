# cert-storage-layout test cases [CSL 2026-12-27]

Expected results come from `openspec/changes/cert-storage-layout/specs/cert-storage/spec.md`, and from earlier specs where it
is silent. Old data is generated through public IPC by the code before this change (user-csr) and, for key files, by the
older code that still generated private keys. Plain-format data of the data-encryption era is hand-built with
`writeLegacyData`.

| Id | Type | Spec sentence / scenario | Case | Test |
|----|------|--------------------------|------|------|
| N1 | normal | Upgrade (precondition) | The fixture holds configuration, confirmed commands, current and previous certificate, results with one failed host, reminder state, unfinished run with pending id, version key and run key | CSL-upgrade |
| N2 | normal | Upgrade: "all of them are available as before", "remain encrypted", "Domain only inside encrypted content" | IPC answers and decrypted content equal before and after; old folder gone; every file sealed; no domain or PEM in names or bytes; second unlock changes nothing | CSL-upgrade |
| N3 | normal | unfinished run with a pending certificate id; old keys deleted "once its certificate is downloaded" | Run finishes after upgrade without a second reissue request; run key removed | CSL-upgrade |
| N4 | regression | "with their abandoned run", "with their pruned certificate version"; After a reissue | Abandon, two reissues and deploys; only two certificate files, old keys gone | CSL-upgrade |
| N5 | boundary | "unless it holds files the app does not know, which are left there" | Unknown files at six places, .DS_Store, temporary file | CSL-upgrade |
| N6 | boundary | "files the app did not write are ignored"; "only stored certificate files" | Stray files and a subfolder in certificates/; crash temp files | CSL-upgrade |
| N7 | normal | "including data restored from a backup, SHALL be converted"; data-encryption era | Plain data: both migrations in one unlock | CSL-crash |
| N8, N9 | error | Interrupted conversion | A stop at every write, rename, mkdir, delete of the unlock (both kinds of old data) | CSL-crash |
| N10 | error | Interrupted conversion, twice | Every pair of stops | CSL-crash |
| N11 | error | Interrupted conversion with colliding restored data | Single and pair stops with a taken version name | CSL-crash |
| E1 | error | A file cannot be converted | Every kind of source damaged and unreadable; kept, path reported, tool unavailable, retry | CSL-fail |
| E2 | error | same | Folders that cannot be listed | CSL-fail |
| E3 | boundary | "reports its relative path" | Failed item without "/" (the old folder) | CSL-fail, CSL-ui S4 |
| E4 | boundary | "the first five when more fail" | Eight failures | CSL-fail, CSL-ui S2, Electron |
| E5 | error | "no expiry reminder, no host removal" | Unconverted data about to expire; control converted | CSL-fail |
| E6 | error | A file cannot be converted | Plain file at data format 2 | CSL-fail |
| E7 | error | retried at the next unlock | Unreadable version key repaired | CSL-fail |
| R1 | normal | restored backup, identical; repeated | Three restores | CSL-fail |
| R2 | error | Restored backup with a different configuration | Both kept, fails until one is removed, both ways | CSL-fail |
| R3 | boundary | "a differing certificate version is kept under another name" | Each version, twice | CSL-fail |
| R4 | boundary | "of two records of the same run the later updated one is kept" | Later, earlier, equal | CSL-fail |
| R5 | boundary | "converted ... markers, deployment results and reminder state win" | Restored copy differs in all three | CSL-fail |
| R6-R8 | regression | restored backup | After a newer reissue; certificates only; while unlocked | CSL-fail |
| D1 | normal | Certificate folder deleted | Config, targets, runs unchanged; host removable; reissue recreates | CSL-fail, Electron |
| D2 | boundary | Only the newest certificate file deleted | Older shown, no reminder until deployed | CSL-fail |
| D3, D4 | error | Damaged certificate file | Error, unchanged, no older one, config and targets usable | CSL-fail |
| Z | boundary | Reset | Old, new, four half-converted stops, failed, restored | CSL-fail |
| S1-S5 | normal | status bar | Note text | CSL-ui |
| M | regression | tool-secrets "Expiry reminders while not converted" | Only a credential fails to convert | CSL-remind |
| L1 | error | old keys "deleted in the same cases as before" | Stop while a run key is moved | CSL-temp |
| G | regression | gates | npm test, lint, typecheck, build, scan, gitleaks docs/qa; user-csr cases adapted | evidence/ |
| EL | normal | Upgrade, A file cannot be converted, Certificate folder deleted | Real Electron, old build writes, new build reads | CSL-electron.cjs |
| MU | control | - | 23 source mutations | mutate.mjs |
