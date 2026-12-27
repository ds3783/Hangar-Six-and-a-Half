## ADDED Requirements

### Requirement: Rounded Dock icon
The application icon used for the Dock and for the packaged application bundle SHALL have rounded corners in the macOS style (transparent corners, content inside the standard icon margin). It SHALL be generated reproducibly from `docs/app-icon.png` by a script in the repository, and the generated file SHALL be the single icon file used by the main process and by packaging. The in-window mascot image is unchanged. This replaces the "byte-identical copy" rule of `ui-redesign` for the Dock and package icon only; the source image `docs/app-icon.png` is untouched.

#### Scenario: Rounded corners
- **WHEN** the generated icon is inspected
- **THEN** its four corner pixels are fully transparent and the pixel at the center is opaque

#### Scenario: Reproducible
- **WHEN** the generation script runs twice
- **THEN** both outputs are byte-identical

### Requirement: Show password and password manager support
Every application password field (set password, repeat password, unlock, current password, new password, repeat new password) SHALL have a button inside the field that toggles between hidden and shown text, with the accessible names "Show password" and "Hide password" and the pressed state exposed. The default is hidden; the state returns to hidden when the field's form is submitted successfully, when the app locks, and when the screen is left. The fields SHALL be ordinary editable inputs with the standard autocomplete values (`current-password` for unlock and current password, `new-password` for set, repeat and new password), SHALL allow paste, and SHALL NOT disable autocomplete, block synthetic input or clear themselves on focus changes, so that desktop password managers (1Password) can fill and generate. The set-password form SHALL include a visually hidden, non-focusable username field with a fixed account name so that password managers can save the entry. Stored secrets are still never shown: no control reveals a stored value, and the secret-slot and host secret inputs get no show control.

#### Scenario: Toggle
- **WHEN** the user presses "Show password" in the unlock field
- **THEN** the typed text is visible, the button reads "Hide password", and pressing it hides the text again

#### Scenario: Reset on lock
- **WHEN** the app locks while a password was shown
- **THEN** the next lock or setup screen shows the field hidden and empty

#### Scenario: Manager attributes
- **WHEN** the set-password form is inspected
- **THEN** the password fields have autocomplete new-password and the form has the hidden username field

### Requirement: Password length 6 to 20
A new or changed application password SHALL have 6 to 20 Unicode characters (counted as NFC code points). This replaces the 10 to 128 rule of `password-protection` for setting and changing. The unlock attempt SHALL NOT apply a length rule (a password set earlier, up to 128 characters, still unlocks; the existing 4096-unit input bound is unchanged). All texts that state the limit (set-password text and error, change-password error, main-process validation error, README and docs) show "6 to 20". A password outside the range is rejected in the main process, not only in the form.

#### Scenario: Limits
- **WHEN** a password of 5, 6, 20 or 21 characters is submitted for setup or change
- **THEN** 5 and 21 are rejected with the "6 to 20" message, 6 and 20 are accepted

#### Scenario: Earlier password
- **WHEN** a password of 40 characters set before this change is used to unlock
- **THEN** unlocking works

### Requirement: Certificate chain check removed
The "Check a certificate chain" section of the Certificates Configuration tab, its pasted-chain text area, its channel and its renderer, main-process and test code SHALL be removed, as well as the planned run of that check before the first production run. The verification of a downloaded certificate (key match, names, validity, chain links and chain ending in a trusted root) is part of the renewal run and SHALL stay unchanged.

#### Scenario: Gone
- **WHEN** the Configuration tab is opened
- **THEN** no chain-check section is shown and no channel for it is registered

#### Scenario: Download still verified
- **WHEN** a downloaded certificate has a broken chain
- **THEN** the run still fails at the download verification step

### Requirement: Deployment targets live in the Certificates Configuration tab
Deployment targets (certificate path, key path, owner, group, mode, services and commands, command confirmation) SHALL be configured only in the Certificates tool's Configuration tab. Settings (Hosts, Secrets, Security) SHALL NOT contain deployment settings.

#### Scenario: Location
- **WHEN** Settings and the Certificates Configuration tab are searched for "Deployment targets"
- **THEN** it appears only in the Certificates Configuration tab

### Requirement: Product name "Hangar 6½"
The product name shown to the user SHALL be "Hangar 6½" in: the window title, the sidebar header, the tray tooltip, the packaged application's display name, text on the lock and set-password screens if any, documentation and package description. This replaces the "Hangar6" naming of `ui-redesign`. The Cloudflare validation record comment keeps its existing text (it already says "Hangar 6½"). Technical identifiers (npm package name, application id, folder and file names) are not changed. If the packaged bundle file name cannot safely contain "½", the file name may stay ASCII while the display name is "Hangar 6½"; the architect decides in `design.md`.

#### Scenario: Names
- **WHEN** the app runs
- **THEN** the window title, sidebar header and tray tooltip read "Hangar 6½"

### Requirement: Rulings on developer review
- (Superseded by "Rulings on architect review": the packaging `productName` now becomes "Hangar 6½"; the runtime name, user data folder and keychain entry still do not change. Kept only as history.)
- Icon generation SHALL NOT add a dependency (pure Node script; the architect fixes corner radius and margin in `design.md`).
- The unlock path applies no minimum or maximum rule of the new 6 to 20 range; it keeps only the existing input bound (4096 UTF-16 units, unchanged); input over that bound is rejected exactly as today, with the same error and the same failure counting as today. Setup and change use the 6 to 20 rule. The old-password unlock test writes the stored data with the underlying derivation directly.
- The removal of the chain check covers the Configuration section, the `precheckChain` channel, the `precheckChain` function and their tests (the chain verification used at download stays). The mention of a planned pre-production run of that check exists only in documents; it is removed from the documents of this change and the older documents are left as history.
- Name and length texts are changed in `src/`, `test/`, `README.md` and `architecture.md`. `docs/design/`, `docs/qa/**/evidence` and `docs/design-prompt.md` are historical or reference material and are left as they are.

#### Scenario: Rulings apply
- **WHEN** the developer implements the change
- **THEN** the rulings above are followed

### Requirement: Rulings on QA review
- Icon files: the generated rounded icon is a new file `src/renderer/assets/app-icon-dock.png` (1024 x 1024, with alpha). The main process (Dock) and packaging (macOS icon) use only this file. Windows (`App`, lock and set-password screens) keep using `src/renderer/assets/app-icon.png`, which stays byte-identical to `docs/app-icon.png`. Geometry: the macOS standard grid, a 824 x 824 content square centered in the 1024 canvas (100 px margin on every side) with corner radius about 185 px (22.37 percent of 824); alpha 0 outside the rounded square. The packaged `icon.icns` comes from the generated file. The architect may refine the numbers in `design.md`; tests then follow `design.md`.
- Measurable checks: the outer 100 px ring and the four corner regions outside the rounded square have alpha 0; the center pixel has alpha 255; size is 1024 x 1024.
- Length rule applies only to the new password and the repeated new password in setup and change. The current password of the change form has no length rule (only the existing 4096-unit input bound applies). Messages about length appear only for an out-of-range new password; the "two passwords differ" message is unchanged.
- Counting: NFC composition first, then code points; one emoji counts as 1; whitespace counts and is not trimmed.
- (Superseded by "Final rulings on show-password and username field": the show state returns to hidden whenever the value becomes empty, including after a wrong unlock; otherwise it is kept after a failed submit that keeps the typed text.)
- The show/hide button is a `type="button"`, placed after its input and before the submit button in the tab order.
- Hidden username field: `name="username"`, `autocomplete="username"`, fixed value "hangar", `aria-hidden`, `tabindex="-1"`, positioned off-screen or clipped to 1 px (never `display:none`); present in the set-password, unlock and change-password forms; its value never appears in visible text.
- Removed chain check: the `precheckChain` channel is unregistered (calling it returns the same unknown-channel error as any other unknown channel); `checkChain` used by the download verification stays. The pre-production chain check is removed from the `cert-auto-renew` spec and tasks (done by the PM).
- Name: window title, sidebar header, tray tooltip, `index.html` title and the packaged display name read "Hangar 6½" (one space, then the half sign). The packaging `build.productName` becomes "Hangar 6½" (see "Rulings on architect review"); the technical identifiers and the runtime name stay. Whether the macOS menu-bar app name also changes is decided in `design.md`. Code comments are out of scope.
- The deployment-targets test asserts rendered text only: it appears in the certificate Configuration tab and in none of the three Settings tabs.

#### Scenario: Rulings apply
- **WHEN** QA reviews the implementation
- **THEN** the rulings above are the expected behavior

### Requirement: Rulings on architect review
- The display name change SHALL NOT change the runtime application name, the user data folder (`hangar6`) or the keychain entry that protects stored secrets. The packaging display name (`build.productName`) becomes "Hangar 6½", so the bundle is "Hangar 6½.app"; the top-level `package.json` has no `productName` and its `name` stays `hangar6`; the main process pins the user data path to `hangar6` explicitly. This replaces the first bullet of "Rulings on developer review". The smoke run prints the runtime app name and user data path, run unpackaged and packaged; both must report `hangar6`, otherwise the change is not complete. If packaging or launching fails with the half sign, the developer reports to the PM; the fallback (ASCII bundle name, display name by configuration) is not applied without a ruling.
- Icon generation: the generated file is `src/main/assets/dock-icon.png` (this replaces the path `src/renderer/assets/app-icon-dock.png` above). The existing hash test for `app-icon.png` stays. A new test compares the committed generated file with a fresh generation by decoded pixels; a same-machine test checks two runs give identical bytes. The check also requires that pixels inside the 100 px margin are transparent. The script supports only 8-bit non-interlaced RGB or RGBA input and fails clearly otherwise.
- Show password: the toggle sits next to the label, outside it, so the field's accessible name stays "Password" and so on; "inside the field" is visual only. While text is shown the input has spellcheck, autocapitalize and autocorrect turned off. Hidden state returns when the input value becomes empty (this covers every successful submit and lock).
- The hidden username field (value "hangar", as ruled above) is also in the change-password form; the previous "Hangar 6½" suggestion is not used.
- The length limits are defined once, in the shared constants, and imported by the main process. A test checks that a 6-character password is registered with the redactor while in use.
- Consequence recorded: with the chain check removed, open item U11 (does the issued chain end in a trusted root) can only be answered by the first real run; if the chain is not trusted the run stops at the download verification step, nothing is deployed and the servers keep the old certificate.

#### Scenario: Runtime name unchanged
- **WHEN** the developer first records the runtime app name and user data path of the unpackaged and the packaged app on the current code, and the smoke run later starts both after the change
- **THEN** the unpackaged app still reports `hangar6`, and the packaged app reports the same app name and user data path as the packaged app reported before `build.productName` was changed (recorded by the developer first, on the unchanged code); a password file written before the change still unlocks. If the packaged name changed, the change is not complete and goes back to the PM

### Requirement: Final rulings on show-password and username field
- The show state returns to hidden whenever the input value becomes empty, including after a wrong unlock attempt (the unlock input is cleared) and when the user deletes all text; this supersedes the earlier "failed submit keeps the show state" ruling. On lock and on leaving the screen it also returns to hidden.
- The hidden username field has the value "hangar" in the set-password, unlock and change-password forms (the architect's `design.md` is aligned to this).

#### Scenario: Wrong unlock
- **WHEN** the user shows the password, submits a wrong password and the input is cleared
- **THEN** the field is hidden again
