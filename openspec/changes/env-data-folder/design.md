# Design: data folder per environment and recorded data version

## Context

- `src/main/index.ts` sets `userData` to `userDataPath(appData)` (`src/main/window-security.ts`, folder `hangar6`), or to a temporary folder for the smoke run. The single-instance lock is taken afterwards, so it is per folder.
- Upgrades of earlier data already run in every environment, inside the unlock (`finishUnlock` in `src/main/core/auth.ts`):
  1. **Encryption**: `auth.json` `dataFormat` below 2 runs `runDataMigration` (plain files to sealed files). Setup goes through the same path.
  2. **Tool conversions** (format 2 only): each unlock the certificate tool looks at the data and converts old credential names, the version 1 configuration and the old `cert/` layout (`tools/cert/upgrade.ts`, `convert.ts`).
- Every file has its own `version`, checked when it is read.

## 1. Choosing the folder

- `app.isPackaged` decides: packaged `hangar6`, otherwise `hangar6-dev`. No environment variable or setting, so a development run cannot be pointed at production data by its environment.
- `userDataPath(appDataRoot, packaged)` stays pure. Smoke and capture keep their temporary folders.
- Do **not** call `app.setName`: it would change the keychain entry (section 5).
- `npm run dev`, `npm run smoke` and `electron .` are unpackaged; the output of `npm run package` is packaged. A development run and the packaged app can run at the same time.

## 2. When upgrades run

No change of timing and no difference between environments. "At start" means: at the first unlock after start (and at setup), because the data is encrypted and cannot be read before. Without a password nothing is read or converted.

## 3. Data version

`auth.json` gets an optional field `dataVersion` (integer). It is not secret and not part of the key wrapping. `CURRENT_DATA_VERSION` is **1**, meaning: all conversions that exist today are done. Absent means earlier.

| Number | Describes | Used for |
|---|---|---|
| `dataFormat` (existing) | Are the files sealed | Key wrapping, refusing plain files. Unchanged |
| `dataVersion` (new) | Which upgrade steps the folder has passed | Deciding steps added from now on |
| per-file `version` (existing) | Shape of one file | Validation on read. A future step that changes a shape raises that file's `version` and `CURRENT_DATA_VERSION` |

- **Existing conversions stay found by looking at the data**, on every unlock, whatever the recorded version says. This is required: `cert-storage-layout` converts an old `cert/` folder restored from a backup into an up-to-date folder, which a version number cannot see. On current data these checks find nothing and no step runs.
- **A future step** number N runs, in ascending order, only when the recorded version is below N. No step framework is built now; there is no such step yet.
- **Writing it.** At the end of `finishUnlock`, set `dataVersion` to the current value only when `dataFormat` is 2, the tool check answered without error, nothing needed was skipped (for example because of a hold) and no item failed. Otherwise leave it; the next unlock tries again. `upgrade()` currently swallows an error of the check: it has to report it so that the version is not recorded.
- The write re-reads `auth.json` and keeps the other fields, like `writeFormat2`. A failed write does not fail the unlock.
- Changing the password keeps the field. Reset removes `auth.json` and with it the version.
- A recorded value above the current one (older app, newer folder) is left as it is. The per-file versions already refuse files the app does not know.
- An invalid value counts as absent. `isAuthFile` must not reject the file for it, or the owner would be locked out.

## 4. Existing installations

The first unlock after the update finds current data, runs nothing and records `1`. An installation in an older shape is converted as today and then records `1`.

## 5. Can the packaged app open data written by development runs?

**Yes by design, with one condition; not run.**

- Data files and logs are encrypted with a key derived from the password. They depend neither on the program that wrote them nor on the folder name.
- Stored credentials (`secrets.json`) are additionally encrypted with `safeStorage`, whose key is in the macOS keychain under the application name. The name is `hangar6` in both: development runs report it (smoke logs), and the packaged `app.asar` has `name: "hangar6"` and no `productName` (read from the build in `dist/`).
- Condition: the packaged app is a different, unsigned program (`identity: null`), so macOS may ask whether it may use the keychain item. The owner has to allow it. (Keychain behaviour is unverified.)

In practice:

- Everything now in `hangar6`, including what development runs wrote there before this change, becomes the packaged app's data.
- After the change a development run starts in an empty `hangar6-dev`: set a password, enter configuration and credentials again.
- Both share the keychain item, but never each other's files.

## Delivered together with `cert-keep-and-info`

Shared files: `tools/cert/convert.ts` (that design, section 3), the layout tests and README. This change edits `core/auth.ts`, `main/index.ts` and `window-security.ts`; that one does not. `cert-keep-and-info` adds no upgrade step and does not change `dataVersion`.

## Compatibility and rollback

- No data format change. An older release ignores `dataVersion` and keeps it when it rewrites `auth.json`.
- Rolling back makes development runs use `hangar6` again. `hangar6-dev` is left on disk.

## Tests

- `test/window-security.test.ts` and `test/redesign/styles.test.ts` expect `hangar6` from an unpackaged mock: cover both values.
- New, each able to fail:
  - an old-layout folder is converted and then records `1`;
  - a conversion with a failed item records nothing, and the next successful unlock does;
  - a check that throws, and an unlock during a hold with work pending, record nothing;
  - a folder that records `1` with a restored old `cert/` folder is still converted;
  - a password change keeps the field; current data runs no step.
- README: which folder each way of starting uses.
