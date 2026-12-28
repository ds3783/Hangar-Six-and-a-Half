# Review

| # | Who | Comment | Status |
|---|---|---|---|
| 1 | Architect | AppImage starts with `--no-sandbox` by default | Owner: keep the default (2026-12-28). Closed |
| 2 | Architect | Optional native modules (cpu-features, buildcheck) could put macOS binaries into other packages | Design section 6; task 2.2 added. Closed |
| 3 | Architect | Architecture must be checked on the app inside the installer | Task 2.1 |
| 4 | Architect | `.deb` needs homepage and maintainer; design uses example.com placeholders | In design. Noted |
| 5 | Architect | Manuals: unsigned installers, libfuse2 | Task 1.4 |
| 6 | Architect | First run needs a network connection | Spec updated |
| 7 | Developer | No tool on this machine reads inside the Windows installer or the AppImage | Task 2.2: check the unpacked build folders, nothing to install. Design section 8, architect agrees. Closed by developer |
| 8 | Developer | Unit tests of design section 1 missing from tasks | Task 1.2. Closed by developer |
| 9 | Developer | "Clean checkout" cannot be verified: most files are not committed | Noted: will be reported as not verified. Closed by developer |
| 10 | QA (high) | Q3 and design 5 describe the AppImage sandbox incompletely | Confirmed in `appImageUtil.js`. Q3 rewritten, owner told. Design section 5 corrected by architect. Closed by QA |
| 11 | QA | The `.node` check cannot fail today; clean checkout not exercised | Spec scenario and task 2.2. Closed by QA |
| 12 | QA | "Only the app" has no single expected result | Spec: dependency package files allowed, exclusions listed. Closed by QA |
| 13 | QA | No scenario that the packaged macOS app starts | Spec and task 2.4 (owner only). Closed by QA |
| 14 | QA | Manuals content not a requirement | Spec requirement. Closed by QA |
| 15 | QA | Icon scenario too weak; Windows installer icon unclear | Spec: app icon, installer included. Closed by QA |
| 16 | QA | File name values not in spec | Spec. Closed by QA |
| 17 | QA | No scenario for a failed app build | Spec. Closed by QA |
| 18 | Architect | Not readable on this machine: content of the Windows installer and AppImage files themselves, and the icon embedded in the Windows executables | Report as not verified; for the icon record only that `icon.ico` was generated from the app picture. Closed by QA. Two old sentences in design sections 6 and 8 sent to architect |
| 19 | Architect (implementation review) | Linux icon installed as 1024x1024, which the `hicolor` theme does not list; menus may show a default icon | Design section 7, spec and task 1.3 updated. Fixed, all eight rebuilt. Closed by architect; architect implementation review passed |
| 20 | Developer | The "repository is clean" test has twice exceeded its 20 s limit under high machine load; passed when the load dropped | Noted: not part of this change; tell the owner |

## Admission

- PM: proposal, spec, design and tasks consistent; no open owner questions; `opsx validate` passes
- Architect: agrees to start development (2026-12-28)
- Developer: agrees to start development (2026-12-28)
- QA: agrees to start development (2026-12-28)

## Implementation results (developer, 2026-12-28)

### Task 2.1: the run in the working project

`npm run dist` exit 0, eight lines `ok`. Version 0.1.0, output `dist/installers/`.

| File | Bytes | App executable inside | Read from |
|---|---|---|---|
| hangar6-0.1.0-mac-arm64.dmg | 129518323 | Mach-O arm64 | the dmg |
| hangar6-0.1.0-mac-x64.dmg | 133685102 | Mach-O x86_64 | the dmg |
| hangar6-0.1.0-win-x64.exe | 114290520 | PE32+ x86-64 | unpacked folder |
| hangar6-0.1.0-win-arm64.exe | 109130435 | PE32+ Aarch64 | unpacked folder |
| hangar6-0.1.0-linux-amd64.deb | 106894944 | ELF x86-64 | the deb |
| hangar6-0.1.0-linux-arm64.deb | 101644532 | ELF aarch64 | the deb |
| hangar6-0.1.0-linux-x86_64.AppImage | 131619302 | ELF x86-64 | unpacked folder |
| hangar6-0.1.0-linux-arm64.AppImage | 132748668 | ELF aarch64 | unpacked folder |

The downloaded `makensis` and macOS `mksquashfs` are x86_64 programs (`file`), so Rosetta 2 is needed; both manuals say so.

### Task 2.2: clean copy

A file copy of the working tree without `node_modules`, `out`, `dist` and `.git`, then `npm ci` (not a git checkout). `node_modules` held 13 `.node` files, all of development packages; `cpu-features` had no compiled file (npm did not run the `ssh2` install script). A dummy was placed at `node_modules/ssh2/lib/dummy.node` and `version` set to 0.2.0.

- All eight files were built and named `hangar6-0.2.0-...`.
- dmg and deb (read from the package), Windows and AppImage (read from the unpacked folders): 0 `.node` files in the tree and in `app.asar`; `app.asar` holds `out/`, `package.json` and runtime dependencies only; the dependencies left out are `cpu-features`, `buildcheck`, `nan`.
- Control: with the `!**/*.node` rule removed, the dummy was in the package.
- Deb: everything under `/opt/Hangar 6½` plus the `.desktop` file, changelog and icon under `usr/share`; `Exec="/opt/Hangar 6½/hangar6" %U`.
- With `homepage` removed, both deb targets failed, the six others were built, exit 1, last line `FAILED: linux deb x64, linux deb arm64`.
- With a syntax error in the app, exit 1, `FAILED: build`, and no `dist/installers/`.

Beyond the task: electron-builder downloads a `7zz` that opens both the Windows installers and the AppImages, so they were also read directly. Both Windows installers hold exactly the files of their unpacked folders (102 each, same checksums). Both AppImages hold the folder unchanged plus `.DirIcon`, `AppRun`, `hangar6.desktop`, the icon, and (x64 only) six libraries under `usr/lib`; no `.node` file. The AppImage desktop entry is `Exec=AppRun --no-sandbox %U`.

### Icons

- Both Windows installer programs and both Windows app executables (`resedit`): the seven images are byte-equal to those of the generated `icon.ico`.
- Deb icon: byte-equal to `src/main/assets/dock-icon.png`.
- macOS: `icon.icns` of the arm64 dmg was viewed and shows the app picture.

### Task 2.3

`typecheck` 0, `lint` 0, `test` 0 (68 files, 1313 tests), `package` 0, `scan` 0. Startup check with a fake keystore and a temporary data folder: the first run failed with `Render frame was disposed before the request completed`; three further runs passed (`setupOk`, `unlockOk` true). Cause of the first failure not determined.

### Differences from the design

1. `build.publish: null` added. Without it electron-builder took an update channel from the git remote and put `app-update.yml` (with the GitHub account and repository name) into all packages, and wrote `latest*.yml` files.
2. `test/redesign/styles.test.ts` required `build.files` to equal `['out/**']`; it now requires that entry plus the four exclusions of design section 6.

### Not verified

- Running anything on Windows or Linux; the warning windows of macOS Gatekeeper and Windows SmartScreen that the manuals describe.
- A build from a real git checkout.
- `codesign --verify` fails on the arm64 app ("code has no resources but signature indicates they must be present"), and the x64 app is unsigned. A downloaded arm64 copy may therefore be reported as damaged; the manuals give the command for that case. Signing is out of scope.
- electron-builder warnings left as they are: no `author`, no `desktopName` (Linux desktops may not link the window to its menu entry), Linux category defaults to `Utility`.
- The full test run failed three times afterwards in one test, `repository hygiene > the repository is clean`, on its 20 s limit, while the machine load average was about 32. The same scan took about the same time with and without `dist/installers/`. After the load dropped, all 1313 tests passed.

## Fix for row 19: Linux icon size (developer, 2026-12-28)

- `src/main/assets/linux-icons/512x512.png` added (`sips -z 512 512` of `dock-icon.png`, alpha kept); `build.linux.icon` points to the folder. `npm run icon` does not regenerate this copy.
- Tests: the list of PNG files in `test/redesign/styles.test.ts` now includes the new file; `test/package-all.test.ts` checks that the folder holds only a 512 x 512 PNG.
- All eight installers rebuilt from one snapshot with `npm run dist` (exit 0). Snapshot: src `ff287c8221d22d90`, test `2651e07632ec10ce`, scripts `8ba15d311f6d1351`, all `a00656e4b899bf3f`, package.json `f9ca5e8bbf89eda5`; unchanged after the run. These files replace those of the task 2.1 table:

| File | Bytes |
|---|---|
| hangar6-0.1.0-mac-arm64.dmg | 129518505 |
| hangar6-0.1.0-mac-x64.dmg | 133684936 |
| hangar6-0.1.0-win-x64.exe | 114290521 |
| hangar6-0.1.0-win-arm64.exe | 109130434 |
| hangar6-0.1.0-linux-amd64.deb | 105861496 |
| hangar6-0.1.0-linux-arm64.deb | 100659816 |
| hangar6-0.1.0-linux-x86_64.AppImage | 130696929 |
| hangar6-0.1.0-linux-arm64.AppImage | 131825611 |

- Architectures, content lists and the absence of `.node` files: same results as in tasks 2.1 and 2.2 (all eight read again). The dummy `.node` control was not repeated.
- Both debs and both AppImages hold the icon only as `usr/share/icons/hicolor/512x512/apps/hangar6.png`; in the debs it is byte-equal to the new file. Windows icons are byte-equal to `icon.ico`. Desktop display on Linux is not verified.
- `typecheck`, `lint`, `package`, `scan` 0. `npm test`: one run failed on the 20 s limit of `the repository is clean` under high load; the run at lower load passed, 68 files, 1314 tests.

## Review result

- Architect: implementation review passed (2026-12-28)
- QA: passed with remaining items (2026-12-28): task 2.4; not run on Windows or Linux; not built from a real git checkout; arm64 app fails `codesign --verify` (signing is out of scope); the dummy `.node` scenario rests on the developer record
- PM: ready for the owner check (task 2.4)

## Owner test (task 2.4, 2026-12-28)

Passed (owner answer on the item).
