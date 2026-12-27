# Questions for the owner

None open.

## Answered (2026-12-28)

- Q1, 32-bit builds: not supported.
- Q2, Linux package format: both `.deb` and AppImage.
- Confirmed: "x86" for macOS is Intel 64-bit (x64); Windows and Linux installers use the app icon; no signing and no test run on Windows or Linux in this change.
- Q3, AppImage sandbox: keep the electron-builder default (menu entry starts with `--no-sandbox`), for better compatibility; the manuals say so and point to the `.deb`.
