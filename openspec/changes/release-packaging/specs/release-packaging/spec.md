## ADDED Requirements

### Requirement: One command builds all installers

A single npm command SHALL build, from a clean checkout with dependencies installed and, on the first run, a network connection, on an Apple silicon Mac, these eight installers: macOS arm64 and x64 (dmg), Windows x64 and arm64 (exe), Linux x64 and arm64 as `.deb` and as AppImage. No 32-bit installer is built. The command SHALL exit with a non-zero status and name the target when any installer cannot be built. It SHALL NOT publish or upload anything.

#### Scenario: All targets succeed

- **WHEN** the command is run
- **THEN** eight installers exist in the output folder and the exit status is 0

#### Scenario: A target fails

- **WHEN** one target cannot be built
- **THEN** the exit status is not 0 and the output names that target

#### Scenario: The app itself does not build

- **WHEN** the build of the app fails before any installer is made
- **THEN** the exit status is not 0, the output says that the build failed, and no installer is left in the output folder

### Requirement: File names carry the version, system and architecture

The file names SHALL be `hangar6-<version>-<system>-<arch>.<ext>`, where `<version>` is the `version` value of `package.json`, `<system>` is `mac`, `win` or `linux`, and `<arch>` is `x64` or `arm64` (for x64 the `.deb` uses `amd64` and the AppImage `x86_64`). The version SHALL NOT be written anywhere else by hand.

#### Scenario: Version change

- **WHEN** `version` in `package.json` is changed and the command is run again
- **THEN** every new installer file name contains the new version

### Requirement: Installers contain only the app

Each of the eight installers SHALL contain the built app and its runtime dependencies. Files that those dependency packages ship (sources, notes, source maps) MAY be in it, and the optional native modules `cpu-features`, `buildcheck` and `nan` MAY be left out. It SHALL NOT contain user data, secrets, the project's tests or development files, development dependencies, or compiled native modules (`.node`).

#### Scenario: Inspecting the packages

- **WHEN** the content of the eight installer files themselves is listed; where one cannot be opened, its unpacked build folder is listed instead
- **THEN** it holds nothing that this requirement excludes; an installer that could not be opened is recorded as not verified, which does not fail the scenario

#### Scenario: A native module is present before packaging

- **WHEN** a `.node` file exists under `node_modules` when the command runs
- **THEN** no installer contains it

### Requirement: The packaged macOS app works

The app installed from the arm64 dmg SHALL start and SHALL connect to a host over SSH as before.

#### Scenario: Owner check

- **WHEN** the owner installs the arm64 dmg, unlocks the app and verifies the host key of one host
- **THEN** the app starts and the fingerprint is shown

### Requirement: App icon

The installed app on each of the three systems, and each Windows installer program, SHALL carry the app icon (the picture in `src/main/assets/dock-icon.png`, scaled where a system needs a smaller size). On Linux the icon SHALL be installed in a size the `hicolor` theme lists (at most 512x512).

#### Scenario: Built packages

- **WHEN** the icon resources are inspected, those of the Windows executables with `resedit` (already installed)
- **THEN** they show the app icon; where an executable cannot be read, the record that `icon.ico` was generated from the app picture is enough and the embedded icon is recorded as not verified

### Requirement: The manuals describe packaging

`README.md` and `README_zh.md` SHALL state the command, the output folder, that the first run needs a network connection, that the installers are unsigned and how to open a downloaded one on macOS and Windows, that the AppImage needs libfuse2, and the Linux sandbox behaviour: an AppImage started from its menu entry (`.desktop`) always runs without the Chromium process sandbox; an AppImage file started directly runs without it only when the system cannot create user namespaces (`unshare -Ur true` fails); an app installed from the `.deb` keeps it.

#### Scenario: Reading the manual

- **WHEN** the packaging section of either manual is read
- **THEN** it states each of these points
