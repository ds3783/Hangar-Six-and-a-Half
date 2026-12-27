# ui-redesign screenshots

Produced by `npm run capture` (script: `scripts/capture/main.cjs`; canned data and scenarios: `scripts/capture/fixtures.cjs`;
bridge stand-in: `scripts/capture/preload.cjs`). Nothing under `scripts/capture/` is shipped (`build.files` is `out/**`).

- The real built renderer (`out/renderer/index.html`) runs in a real Electron window of 1100 x 720. Only the preload bridge is replaced
  by canned answers, so no main-process service, real credential, real host or real network is involved. Data is handwritten and marked
  as such ("not a real response"); only example.com and 192.0.2.0/24 are used.
- Each scenario is captured twice. The theme is forced through `nativeTheme.themeSource` (script only; the shipped app never sets it).
  `CAPTURE.txt` lists, per file, the `prefers-color-scheme` value and the body background the page reported; a mismatch would be marked `MISMATCH`.
  All 56 files report the forced scheme.
- Files: `<scenario>-light.png`, `<scenario>-dark.png`. Scenarios (28): set-password, set-password-existing-secrets, lock, lock-throttled, lock-reset,
  lock-damaged, hosts, hosts-empty, host-form, host-form-errors, remove-dialog, hostkey-first, hostkey-changed, hostkey-matches, hostkey-failed,
  hosts-removed-notice, secrets, security, logs, cert-run-idle, cert-run-running, cert-run-timeout, cert-run-abandon, cert-run-deploy-failed, cert-run-finished,
  cert-config, cert-targets, status-error.

Not captured (not a pass):

- Live throttle countdown: the screenshot shows one moment of "Try again in 42 s"; ticking and re-enabling is covered by the unit test only.
- Host-key dialog in the "probing" state, busy buttons (`aria-busy`), set-password validation errors, Security tab errors, secrets Save error,
  log "More lines/operations" paging, warn/error status bar with a live event: need timing or typed input; covered by unit tests, not by pixels.
- Focus ring on every control, Tab trap, Escape, focus return: unit tests (`test/redesign/ui.test.tsx`); not photographed.
- Clipboard in a real window ("Copied" label), real Dock/window icon on macOS, system theme switching while the app runs: manual.
- Pixel comparison with `docs/design/pages/` is QA's job; visual taste is the owner's.
