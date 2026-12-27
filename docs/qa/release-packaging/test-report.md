# release-packaging test report

## Verdict: 通过,带遗留项 (0 defects)

Snapshot: src ff287c8221d22d90, test 2651e07632ec10ce, scripts 8ba15d311f6d1351, all a00656e4b899bf3f, README.md b6fe6c0d9250ee09, README_zh.md 1e8b7b47e39676db, package.json f9ca5e8bbf89eda5. Recomputed after testing: unchanged.

## Results

| ID | Result | Evidence |
|---|---|---|
| RP-01 | pass: exit 0, 8 calls, 8 files; the real output folder holds the 8 files; each call has `--publish never`, `HANGAR_SMOKE` removed | evidence/dist-scenarios.log |
| RP-02 | pass: exit 1, last line names the target, the other 7 still built | same |
| RP-03 | pass: exit 1, names the target | same |
| RP-04 | pass: exit 1, `FAILED: build`, packager not called, no `dist/installers/` | same |
| RP-05 | pass: all 8 names carry 7.6.5 | same |
| RP-06 | pass: all 8 installer files opened (none needed the folder fallback) | evidence/unpack.log, asar-list.txt, asar-list-windows.diff |
| RP-07 | NOT RUN by QA. Developer's record (before the Linux icon fix): dummy `.node` absent from all 8; `build.files` is unchanged by that fix. The 8 current installers hold 0 `.node` files | openspec review.md |
| RP-08 | NOT RUN (owner) | |
| RP-09 | pass: 4 Windows executables carry 7 images equal to `icon.ico`; mac icns (same for both), Windows and Linux images show the app picture; deb and AppImage hold only hicolor/512x512, byte-equal to the committed 512 px file | evidence/icons.log, icons/ |
| RP-10 | pass: both manuals state every point | README.md, README_zh.md |
| RP-11 | pass: 68 files, 1314 tests; typecheck and lint 0 | evidence/npm-test.log, gates.log |

## RP-06 details

- `app.asar`: `out/`, `package.json` and 14 runtime packages; no development package; only `cpu-features`, `buildcheck`, `nan` left out. Same content in mac, deb and AppImage.
- `out/` in the package is identical to a fresh `npm run build` of this snapshot.
- No `.node` file anywhere in the 8 trees. No `app-update.yml`, `latest*.yml` or block map. No private key block, user name or home path inside `app.asar`; no user name in the unpacked trees.
- Windows differs by one file, `ssh2/util/pagent.exe` (shipped by the `ssh2` package, allowed), and keeps a copy of `ssh2` in `app.asar.unpacked`.
- App executables: arm64 / x86-64 as named, all 8.

## Not verified / left open

1. Task 2.4, owner: install the arm64 dmg, unlock, verify one host key.
2. Nothing was run on Windows or Linux; icon display on Linux desktops not checked.
3. Build from a real git checkout.
4. `codesign --verify`: arm64 app "code has no resources but signature indicates they must be present", x64 app not signed (signing is out of scope).
