# Design: ui-adjustments-2

## 1. Context

Sources read: `proposal.md`, `specs/adjustments/spec.md`, `tasks.md`, `questions.md` of this change; `src/main/index.ts`, `src/main/app-icon.ts`, `src/main/window-security.ts`, `src/main/tray-icon.ts`, `src/main/core/auth.ts`, `src/main/core/redactor.ts`, `src/shared/api-types.ts`, `src/shared/ui/*`, `src/renderer/SetPasswordScreen.tsx`, `LockScreen.tsx`, `SecurityTab.tsx`, `HostsTab.tsx`, `SecretsTab.tsx`, `App.tsx`, `index.html`, `src/tools/cert/csr.ts`, `src/tools/cert/index.ts`, `src/tools/cert/ui/Page.tsx`, `package.json`, `test/redesign/*.test.ts(x)`.

No new dependency and no new IPC channel. One channel is removed. Statements not checked by running the app are marked "unverified" and have a check in section 9.

## 2. Product name "Hangar 6½"

### 2.1 Where the name changes

| Place | File | Today |
|---|---|---|
| Window title constant | `WINDOW_OPTIONS.title` in `src/main/window-security.ts` | "Hangar6" |
| Page title | `src/renderer/index.html` | "Hangar6" |
| Sidebar header text | the brand element in `src/renderer/App.tsx` | "Hangar6" |
| Tray tooltip | `src/main/index.ts` | "Hangar6" |
| Packaged display name | `build.productName` in `package.json` | "Hangar6" |

Already correct and not touched: `description` in `package.json`, the Cloudflare record comment in `src/tools/cert/cloudflare.ts`, `README.md`.

Not changed (technical identifiers): `name` in `package.json` ("hangar6"), `build.appId` ("local.hangar6"), temporary-folder prefixes, the `title` of `.gitleaks.toml`.

### 2.2 Packaged bundle name

Decision: `build.productName` becomes "Hangar 6½", so the application bundle is named "Hangar 6½.app" and the Dock label, the Finder name and the application menu in the menu bar show the name with the half sign (the menu-bar name is not set separately; when the app runs unpackaged the menu bar shows the development runtime's own name, as today). macOS file names are Unicode, so the character is safe in the bundle name. The developer checks every script that refers to the packaged path and quotes it (space and non-ASCII character).

Fallback, only if packaging or launching the packaged app fails because of the character: keep the bundle file name ASCII and set the bundle's name and display name keys through the packaging configuration's extra property-list entries. In that case the Dock label follows the file name and will not show the half sign; this is reported to the PM, not decided silently.

### 2.3 The name must not move the data or the keys (binding)

Two things are derived from the application name that Electron reports at run time, not from what the user sees:

- the application data folder (today "hangar6" under the user's application-support folder; this folder exists on the development machine);
- the name of the operating-system keychain entry that protects `safeStorage` (unverified that it follows the same name; treated as true because the cost of being wrong is that every stored secret becomes unreadable).

Rules:

1. `package.json` gets no top-level `productName` field, and `name` stays "hangar6". The display name lives only in the `build` block and in the strings of section 2.1.
2. The code does not call an Electron API that renames the application.
3. The main process sets the data folder explicitly to the folder named "hangar6" under the application-data root, before any service reads it, except in the smoke and capture runs, which keep their temporary folders. This makes the data location independent of the display name.
4. A test asserts rules 1 and 3 (reading `package.json`, and the folder computation as a pure function).
5. The smoke run prints the application name Electron reports and the data folder it would use. Before changing `build.productName`, the developer records both values from the current sources, unpackaged and from the packaged bundle. After the change the unpackaged values must be "hangar6" and the packaged values must equal what the packaged bundle reported before (the comparison is with the earlier build, because whether the packaged name already differs from "hangar6" today is unverified). If the packaged application name changed, the change is not finished: secrets saved earlier with the packaged app would not decrypt. The developer reports it to the PM and does not work around it.

## 3. Rounded Dock and package icon

### 3.1 Files

- Source: `docs/app-icon.png` (unchanged) and its byte-identical copy `src/renderer/assets/app-icon.png`, which stays the in-window mascot. The existing hash test stays.
- Generated: `src/main/assets/dock-icon.png`, committed. `src/main/app-icon.ts` imports this file; `build.mac.icon` points at it. The main process no longer imports from the renderer folder.
- Generator: `scripts/make-dock-icon.mjs`, which calls a pure function (input PNG bytes to output PNG bytes) that the tests import.

### 3.2 Generation, with Node built-ins only

The source is an 8-bit RGB, non-interlaced PNG, 1254 x 1254. The generator:

1. Decodes it with `zlib` and the five PNG row filters. It supports 8-bit RGB and RGBA, non-interlaced, and stops with an error for anything else.
2. Produces a 1024 x 1024 RGBA canvas, fully transparent, with the picture scaled by area averaging into the centered 824 x 824 square (the macOS icon grid), clipped by a rounded rectangle with a corner radius of 185 px. Edge pixels get partial alpha from 4 x 4 sub-samples so the curve is smooth.
3. Encodes the PNG with a fixed compression level and no time or text chunks. The repository already has a small encoder in `src/main/tray-icon.ts`; the generator may reuse its chunk and checksum helpers by moving them to a module both can import, or carry its own copy in the script (the script is not shipped).

Rejected: an image library such as `sharp` or `pngjs` (new dependency for one build-time file); generating inside Electron with its image API (the reproducibility test would have to start Electron); rounding at run time in the main process (the packaged bundle icon is read by the system before any code runs); macOS command-line image tools (they cannot apply a mask, and the result would depend on the system version).

### 3.3 Tests

- Run the pure function twice on the source: equal bytes.
- Decode the output: size 1024 x 1024, four corner pixels alpha 0, center pixel alpha 255, a pixel in the margin (for example 50 px from the left edge at mid height) alpha 0.
- The committed `src/main/assets/dock-icon.png` decodes to the same pixels as a fresh generation. Pixels are compared, not file bytes, because compressed bytes can differ between `zlib` versions.
- The path used by the main process and the packaging configuration is the generated file and contains no `docs/`.

## 4. Password fields

### 4.1 Shared component

New `PasswordField` in `src/shared/ui/`. Used by the six application password fields: two on the set-password screen, one on the lock screen, three in the Security tab. Not used by the host secret input in `HostsTab.tsx` or the slot inputs in `SecretsTab.tsx`; those stay `type="password"` with `autoComplete="off"` and get no control.

Markup: a wrapper that contains the existing `label.field` (label text plus `input`) and, as a sibling of the label, the toggle button positioned over the right end of the input. The button is not inside the `label` element, so the input's accessible name stays the label text alone and existing queries by label keep working.

- Input: `type` switches between `password` and `text`; `autoComplete` is passed through unchanged (`current-password` or `new-password`); when shown, spell checking, automatic capitalization and automatic correction are off, so the typed password is not sent to the system spelling service or learned by it. No handler blocks paste, and the value is set only through the normal change event, so programmatic filling works.
- Button: `type="button"` (it never submits the form), accessible name "Show password" or "Hide password", `aria-pressed` reflecting the shown state, icon from the shared icon set (two new icon names: eye and crossed eye). It is reachable with Tab after the input.
- State: local to the component, default hidden. It returns to hidden when the value becomes empty (all three forms clear their fields after a successful submit). A failed submit that leaves the typed text in place keeps the shown state; where today's code clears a field after a failure (the lock screen after a wrong password), the emptied field is hidden again and when the component unmounts (leaving the screen, or the lock replacing the whole tree). No global state and no timer.

The shown value exists only in the input element, as it does today when hidden. It is not copied into any other element, attribute, log line or status text. `CopyButton` is never placed next to it.

### 4.2 Hidden username field

The set-password form, the unlock form and the change-password form contain one extra input before the password fields: `type="text"`, `name="username"`, `autoComplete="username"`, fixed value "hangar" (ruling in the spec), read-only, `tabIndex={-1}`, `aria-hidden="true"`, visually hidden with the existing `sr-only` class (not `display: none`, which password managers skip). It is not sent anywhere; the submit handlers ignore it.

Tests that count or iterate over all `input` elements of these forms see one more input. Within `test/**` the only such query found is in `test/ui/lock.test.tsx` and it checks values, not the count; the QA suite `docs/qa/ui-redesign/tests/B-ui-behavior.test.tsx` iterates over inputs and filters password inputs, and is QA's to adjust.

Whether the 1Password desktop app fills or saves through these attributes in an Electron window is unverified and is a manual check (already in `questions.md`).

## 5. Password length 6 to 20

The split asked for already exists in `src/main/core/auth.ts`: `checkNewPassword` applies the length rule and is used by setup and by the new password of a change; unlock and the current password of a change go through `normalizePassword`, which only normalizes and applies the large input cap. So an earlier, longer password keeps working without new code.

Changes:

- The two limits are defined twice today (`src/shared/api-types.ts` and `src/main/core/auth.ts`). They become one definition in `src/shared/api-types.ts` (values 6 and 20), imported by the main process, so the form text and the main-process error cannot disagree.
- The renderer checks in `SetPasswordScreen.tsx` and `SecurityTab.tsx` and their messages use the constants already; they need no logic change.
- The unlock field and the current-password field get no client-side length check and no `maxLength` attribute.
- The redactor ignores values shorter than 6 characters (`register` in `src/main/core/redactor.ts`), so a 6-character password is still registered for the duration of the call. The minimum must not go below 6 without changing the redactor too; a test registers a 6-character password and checks that it is redacted.

Risk (already listed for the owner in `questions.md`): the stored key is protected by scrypt over the password; a 6 to 20 character password can be guessed offline far faster than the earlier minimum of 10 if the data folder is copied. The attempt throttle only protects against guessing through the app.

## 6. Chain check removal

Removed:

- `precheckChain` in `src/tools/cert/csr.ts`, and `splitPem` there if nothing else uses it afterwards.
- The `precheckChain` handler and its import in `src/tools/cert/index.ts`.
- The "Check a certificate chain" section, its state and its call in `src/tools/cert/ui/Page.tsx`.
- Its tests in `test/cert/csr.test.ts`, `test/cert/index.test.ts`, `test/ui/cert.test.tsx`, and the chain-check hint case in `test/redesign/ui.test.tsx`.
- Documentation that tells the owner to run the check before the first production run.

Kept, unchanged: `checkRoot`, `checkChain`, `builtInRoots`, `orderChain` and the download verification that uses them.

This supersedes the `precheckChain` entry in the channel list of `openspec/changes/cert-auto-renew/design.md`. The open question it served (whether the chain Namecheap issues ends in a root this app trusts, item U11 there) stays open and is now answered only by the first real run: if the chain is not trusted, the run stops at the download verification, nothing is deployed, and the servers keep the old certificate.

## 7. Deployment targets

No code change. The heading "Deployment targets" exists only in `src/tools/cert/ui/Page.tsx`. The test renders Settings (all three tabs) and the cert Configuration tab and checks where the heading appears.

## 8. Impact

| Area | Files |
|---|---|
| Name | `src/main/window-security.ts`, `src/main/index.ts`, `src/renderer/index.html`, `src/renderer/App.tsx`, `package.json` |
| Data folder | `src/main/index.ts` and a pure helper beside `WINDOW_OPTIONS` |
| Icon | `scripts/make-dock-icon.mjs` (new), `src/main/assets/dock-icon.png` (new), `src/main/app-icon.ts`, `package.json` |
| Password fields | `src/shared/ui/PasswordField.tsx` (new), `src/shared/ui/Icon.tsx`, `src/renderer/styles.css`, the three screens |
| Length | `src/shared/api-types.ts`, `src/main/core/auth.ts` |
| Chain check | `src/tools/cert/csr.ts`, `src/tools/cert/index.ts`, `src/tools/cert/ui/Page.tsx` |

Existing tests that must change: the name assertions in `test/redesign/styles.test.ts` and `test/redesign/ui.test.tsx`; the length boundaries in the auth and lock tests; the chain-check tests listed in section 6; the icon-path assertion of the main process. Content security policy, preload, channels other than the removed one, and stored data formats are untouched.

Compatibility: an existing password longer than 20 characters still unlocks and can be changed to a new one that fits the rule. Stored data is not migrated. Rollback is reverting the change; no stored file changes shape.

## 9. Checks that need the built app

- Packaged bundle named with the half sign builds and starts.
- The smoke output of section 2.3 reports "hangar6" for the application name and the data folder, unpackaged and packaged.
- The rounded icon appears in the Dock (visual, manual).
- A password manager fills the fields (manual).
