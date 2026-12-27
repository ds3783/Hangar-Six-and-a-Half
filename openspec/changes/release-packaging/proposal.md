# release-packaging

## Why

Owner request (2026-12-28): one command that builds installers for macOS, Windows and Linux, with the version in the file names taken from `package.json`.

Today `npm run package` only produces an unpacked macOS app directory.

## What Changes

- One npm command builds all installers on the owner's Mac.
- macOS: dmg for arm64 and x64.
- Windows: exe installer for x64 and arm64.
- Linux: `.deb` and AppImage, each for x64 and arm64.
- Every file name carries the version from `package.json`.
- The installers use the app icon.
- Both user manuals describe the command.

## Out of scope

32-bit builds, code signing, notarization, test runs on Windows or Linux, publishing or uploading, automatic updates, and fixing behaviour of the app on Windows or Linux.

