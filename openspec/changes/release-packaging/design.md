# Design: release-packaging

## Context

- `package.json` → `scripts.package` builds an unpacked macOS app only. `build` holds `appId`, `productName` (`Hangar 6½`, not ASCII), `files: ["out/**"]`, `mac.identity: null`, `mac.icon`, `npmRebuild: false`.
- electron-builder 26.18.0 and Electron 45.8.2 are installed.

## Feasibility

All eight installers can be built on an Apple silicon Mac with the installed electron-builder. No new npm dependency, no Wine, no Docker, no virtual machine. This comes from reading `node_modules/app-builder-lib`; no cross build has been run yet.

| Target | How electron-builder does it |
|---|---|
| macOS dmg arm64, x64 | native tools |
| Windows exe x64, arm64 (NSIS) | downloaded macOS build of `makensis`; icon and version resources are written in JavaScript; on macOS the uninstaller is extracted without Wine |
| Linux deb x64, arm64 | downloaded `fpm` (a native arm64 macOS build exists) and downloaded GNU `ar`/`tar` |
| Linux AppImage x64, arm64 | downloaded `mksquashfs` for macOS plus a downloaded runtime for the target architecture |

Needs:

- Network access on the first run: the Electron archive for each system and architecture not yet cached, and the tools above, from GitHub. electron-builder caches them.
- Possibly Rosetta 2, if the downloaded `makensis` or `mksquashfs` is an Intel binary (unverified; record the result of `file` on them in task 2.1). Rosetta is present on the current machine.

## Decisions

### 1. A small script runs the eight builds one by one

`scripts/package-all.mjs`, exposed as `npm run dist`:

1. Delete `dist/installers/` (nothing else). This is done before the app build, so a failed app build leaves no installer behind.
2. Run `electron-vite build` once, with `HANGAR_SMOKE` removed from the environment. If it fails, report `build` and stop.
3. For each of the eight (system, format, architecture) entries, run electron-builder for that one target, with `--publish never` and the output folder `dist/installers`.
4. A failed entry is recorded and the remaining entries still run.
5. After an entry reports success, check that its expected file exists; a missing file counts as a failure.
6. Print one line per entry. Exit non-zero if any entry failed, naming each failed target.

A single electron-builder call for all targets was rejected: its error does not reliably name the target, and it stops at the first failure.

The target list and the pass/fail summary are pure and unit tested with a fake runner.

`npm run package` stays as it is.

### 2. File names

Set `artifactName` explicitly for each system, because the default contains `productName` with `½`:

- `hangar6-${version}-mac-${arch}.${ext}`
- `hangar6-${version}-win-${arch}.${ext}`
- `hangar6-${version}-linux-${arch}.${ext}`

`${version}` comes from `package.json`. For x64, `${arch}` expands to `amd64` in the deb name and to `x86_64` in the AppImage name; these are the usual Linux names and are accepted as the architecture. The script's target table holds the expected file name pattern of each entry.

`productName` is unchanged, so the app is still shown as `Hangar 6½`.

### 3. Windows: one installer per architecture

`build.nsis.buildUniversalInstaller: false`. Without it, electron-builder puts x64 and arm64 into one installer. Set `differentialPackage: false` (no auto update, no block map file). Other NSIS options stay at their defaults (one-click, per-user install).

The NSIS installer program itself is a 32-bit x86 executable, also for arm64. The architecture check in task 2.1 is about the app executable, not the installer program (see section 8).

### 4. macOS

Targets `dmg` for `arm64` and `x64`; `identity: null` stays; `dmg.writeUpdateInfo: false`.

### 5. Linux: deb and AppImage

Targets `deb` and `AppImage`, each for `x64` and `arm64`.

**deb.** The builder refuses to run without a project home page and a maintainer e-mail. Use placeholders, as the repository security rules require: `homepage` `https://example.com/hangar6`, `build.linux.maintainer` `Hangar 6½ <maintainer@example.com>`. The install folder becomes `/opt/Hangar 6½` (space and non-ASCII character); inspect the installed paths and the `Exec` line of the `.desktop` file in task 2.2.

**AppImage.** Keep electron-builder's default tool set (`toolsets.appimage` unset). The newer static-runtime sets are marked beta and are not used. Consequences of the default:

- The AppImage needs FUSE 2 (`libfuse2`) on the machine that runs it. README says so.
- Chromium process sandbox (owner decision, `questions.md` Q3: keep the default). It depends on how the AppImage is started:
  - Menu entry (`.desktop` inside the AppImage, used when the system or a tool integrates it): the command passes `--no-sandbox`, so the sandbox is always off.
  - Run directly: the start script (`AppRun`) adds `--no-sandbox` only when `unshare -Ur true` fails, that is, when a normal program cannot create user namespaces (or `unshare` is missing). Otherwise the sandbox is on.
  - The deb is not affected.
  - README states these cases. To remove the argument from the menu entry later: `build.appImage.executableArgs: []`.
- The `usr/lib` libraries it adds to the x64 AppImage are runtime libraries from the tool set, not development files. No such libraries are added for arm64.

Whether the app starts on Linux is not verified by this change.

### 6. Package content

`ssh2` lists `cpu-features` as an optional dependency, a native module. Today's macOS package contains `cpu-features` (with its C sources) and `buildcheck`, without a compiled binary. On a clean checkout the install step may compile it, and with `npmRebuild: false` that macOS arm64 binary would be copied into Windows, Linux and x64 packages.

Add to `build.files`:

- `!node_modules/cpu-features/**`
- `!node_modules/buildcheck/**`
- `!node_modules/nan/**`
- `!**/*.node`

`ssh2` loads these inside `try` and falls back to its JavaScript implementation, which is what runs today (no `.node` file exists in `node_modules/ssh2` or `node_modules/cpu-features`). No behaviour change. The app has no other native module.

`cpu-features` and `nan` are optional dependencies that are unusable without a compiled module, which the spec forbids, so leaving them out does not remove a working runtime dependency.

Task 2.2 confirms that no package contains a `.node` file. It works on a clean copy: after `npm ci`, record whether `node_modules` holds any `.node` file and, in every case, put a dummy one inside a dependency that **is** packaged (for example `node_modules/ssh2/lib/dummy.node`). A dummy inside `cpu-features` would be dropped by the folder exclusion and would not test `!**/*.node`. Never put it in the working project's `node_modules`.

### 7. Icons

`win.icon` points to `src/main/assets/dock-icon.png` (1024×1024); electron-builder converts it.

`linux.icon` points to a folder, `src/main/assets/linux-icons/`, holding `512x512.png`, scaled from `dock-icon.png` (for example with `sips -z 512 512`; the file is committed). A single 1024×1024 file is not enough: electron-builder installs it under `hicolor/1024x1024`, and the freedesktop `hicolor` theme index lists no 1024 folder (largest: 512×512), so desktops that follow it do not find the icon.

The Windows installer program uses `win.icon` as well (no separate `installerIcon` is set). The picture has the macOS margin around it, so it looks slightly smaller than other icons on Windows and Linux; accepted.

### 8. Checking the packages (tasks 2.1, 2.2 and 2.4)

Nothing is installed for these checks. The `7zz` that electron-builder downloads for the build opens both the Windows installers and the AppImages (the app files of a Windows installer are in an archive nested inside it). Where it opens a file, read the installer itself; the unpacked folder is the fallback.

| Installer | What is read |
|---|---|
| dmg | the dmg itself, mounted read-only and detached afterwards |
| deb | the package itself: system `tar` opens the deb and then its `data.tar` |
| Windows exe | the installer itself with `7zz`; fallback: the unpacked build folder of that architecture |
| AppImage | the AppImage itself with `7zz`; fallback: the unpacked Linux build folder of that architecture |

- In each, read the app executable with `file`, list `app.asar` with the installed `asar` command, and look for `.node` files in the whole tree, including outside `app.asar`.
- The script keeps the unpacked folders. The deb and the AppImage of one architecture share one folder, so the table runs deb before AppImage and the folder left over is the one the AppImage was made from.
- `review.md` says for each result whether it was read from the package or from the unpacked folder.
- Not verified, and recorded as such: for a file that was not read itself, that it holds what the folder holds and what the AppImage step adds (start script, desktop file, icons, `usr/lib`); any Windows icon that `resedit` cannot read (next item).
- The `x64` AppImage adds libraries under `usr/lib`; the `.desktop` entry is `Exec=AppRun --no-sandbox %U`.
- Windows icons: read the icon resources with `resedit` (already installed as a dependency of electron-builder; not added to `package.json`) from both installer programs in `dist/installers/` and from the app executable in both unpacked folders. Compare the images with those in the `icon.ico` the build generated from our picture, in `dist/installers/.icon-ico/`. A one-off read-only script outside the repository is enough. That `resedit` reads an NSIS installer is unverified; where an executable cannot be read, record that `icon.ico` was generated from the app picture and that the embedded icon of that file is not verified.
- Task 2.4 (owner only, because the packaged app uses the real data folder): install the arm64 dmg, unlock, verify one host key. It also covers `ssh2` running without the excluded modules.

## Impact

`package.json` (script, `build` settings, `homepage`), new `scripts/package-all.mjs` and its test, `test/redesign/styles.test.ts` (its assertion on `build.files` includes the exclusions of section 6), new `src/main/assets/linux-icons/512x512.png`, `README.md`, `README_zh.md`. No code under `src/`, no data format, no interface change.

`build.publish` is `null`. Without it electron-builder takes an update channel from the git remote and writes `app-update.yml`, with the account and repository name, into the packages, plus `latest*.yml` files; `--publish never` alone does not stop this.

README content (both manuals): the command; the output folder; the network need on first run (and Rosetta if confirmed); that the installers are unsigned, so macOS and Windows warn or block on a downloaded copy, with the steps to open it; that the AppImage needs `libfuse2`; when the Chromium sandbox is off on Linux (section 5).

## Compatibility and rollback

Remove the script and the added settings. The data folder, `appId` and `productName` are unchanged.

## Risks

- Cross builds cannot be run here on Windows or Linux; only their content can be inspected.
- Unsigned apps are blocked or warned about on other machines (signing is out of scope).
- Downloaded tools are third-party binaries from the electron-builder project; electron-builder checks them against checksums built into the installed version.
