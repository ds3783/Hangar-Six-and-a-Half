# Design: ui-redesign

## 1. Context

Sources read for this design:

- `openspec/changes/ui-redesign/proposal.md`, `specs/ui-theme/spec.md`, `tasks.md`.
- `docs/design/README.md`, `tokens.css`, `components.css`, `components.js`, and the screen pages under `docs/design/pages/`.
- Renderer: `src/renderer/*.tsx`, `src/renderer/styles.css`, `src/renderer/index.html`, `src/tools/cert/ui/Page.tsx`.
- Main process: `createWindow` in `src/main/index.ts`, `CSP` and `WEB_PREFERENCES` in `src/main/window-security.ts`.
- Build and tests: `package.json` (`build` block), `electron.vite.config.mts`, `vitest.config.mts`, `eslint.config.mjs`, `test/helpers/import-boundary.ts`, `test/ui/*.test.tsx`, `test/repo-hygiene.test.ts`, `.gitleaks.toml`.

This change is presentation only. It adds no IPC channel, no stored data, no dependency, and does not touch the content security policy, the lock gate or the workflow.

Facts not checked by running the app are marked "unverified" and have a verification step in section 10.

## 2. Decisions in short

| Topic | Decision |
|---|---|
| Styles | Plain global CSS, two files: tokens and everything else. No CSS framework, no CSS modules, no inline style attributes. |
| Shared pieces | Small React components in `src/shared/ui/`, used by the shell and by the cert page. |
| Icons | Inline SVG React component, shapes taken from `docs/design/components.js`. No icon library. |
| App icon | One file in the repo, `src/renderer/assets/app-icon.png`, byte-identical to `docs/app-icon.png`; renderer, main process and packaging all use this one file. |
| Theme | CSS `prefers-color-scheme` only. The main process does not set a theme. |
| Modal dialogs | A shared `Dialog` component with hand-written focus handling on a `div role="dialog"`. The native `<dialog>` element is not used. |
| Copy | `navigator.clipboard.writeText` in the renderer. No new IPC channel. |
| Existing markup contract | Roles, accessible names, `data-testid` values, `data-status` attributes and the class names that tests query stay. Design classes are added next to them. |

## 3. Style organization

### 3.1 Files

- `src/renderer/tokens.css`: the custom-properties block from `docs/design/README.md`, unchanged (light values on `:root`, dark values under `prefers-color-scheme: dark`). This is the only file in the renderer that may contain color literals.
- `src/renderer/styles.css`: base rules and component rules ported from `docs/design/components.css`. It replaces the current content of the file.
- Both are imported once, in `src/renderer/main.tsx` (today `styles.css` is imported by `App.tsx`, which is not rendered on the set-password and lock screens).

Rejected: one file (the "no color literals outside tokens" check becomes a parser instead of a file-level scan); CSS modules or a utility framework (new build behavior or dependency for about 200 lines of CSS); per-tool stylesheets (the step list and cards are design-system components, and the cert page is the only tool).

### 3.2 Porting rules for `docs/design/components.css`

The design stylesheet draws static mockups. These rules must change when ported, because copying them would remove behavior the app has today:

- `.window` has a fixed 1100 x 720 size and a border. The app root fills the window (`100vh`) instead.
- `.content`, `.ops` and `.lines` use `overflow: hidden`. In the app they scroll (`overflow: auto`), as they do today.
- `.panes` has a fixed height of 540 px. In the app the log panes fill the remaining height of the content area.
- `.scrim` is positioned inside the mock window. In the app it is `position: fixed` and covers the whole window.
- `.focus` and `.side.hover` exist to draw states in the mockups. Only the real `:focus-visible` and `:hover` rules are ported.
- `.h6board`, `.h6frame` and `.pane` are preview scaffolding and are not ported.
- The mock draws inputs, selects and checkboxes as `span` elements. The app keeps the native `input`, `select`, `textarea` and `input type="checkbox"` elements (their roles and keyboard behavior are relied on) and restyles them with `appearance: none`. The select arrow and the check mark are drawn with an inline SVG next to the control or with CSS borders, so that their color comes from a token. A background image with a color written inside a data URL is not allowed.
- The fixed two-column grid on the Run tab (420 px plus rest) must not cause horizontal overflow at the minimum window width; the content area is 700 px wide there, minus padding.

The `.h6` scope class goes on the root element of each top-level screen (shell, set-password, lock). Short generic class names from the design (`.btn`, `.row`, `.field`, `.error`) are therefore always scoped.

### 3.3 Class names and attributes that must stay

Existing tests query these, so they stay on the same elements; design classes are added beside them: `.shell`, `nav.sidebar`, `main.content`, `table.hosts`, `.lines` and `.line` (with `warn` and `error`), `label.field` around each form control, `data-testid="fingerprint"`, `data-testid="stored-fingerprint"`, the `data-testid="status-..."` values in the Secrets tab, and `data-status` on step items.

The existing class `error` means "red text" today and is a tone modifier in the design. Each use is mapped to the matching design piece (field error line, banner, badge). The status bar level values are `info`, `warn`, `error` (`StatusEvent` in `src/shared/api-types.ts`); the component maps `warn` to the design's `warning` tone. Nothing in `src/shared` changes.

### 3.4 Content security policy

`CSP` in `src/main/window-security.ts` stays as it is: `style-src 'self'`, `img-src 'self' data:`. Consequences:

- No `style` attribute in markup and no `<style>` element. Layout that the mockups express with inline styles becomes a class.
- Inline SVG elements are allowed (they are elements, not scripts or styles). The turning-arc animation is a CSS animation, disabled under `prefers-reduced-motion`.
- The icon image is loaded from the app's own files, which `img-src 'self'` allows.

## 4. Shared UI pieces

Location: `src/shared/ui/` (ruling in the spec: the cert page then needs no new import from the renderer folder). This folder holds renderer-only code: the main process and the preload script must not import it, and it must not import Node or Electron modules. The lint rule for renderer files in `eslint.config.mjs` and `checkBoundaries` in `test/helpers/import-boundary.ts` cover `src/renderer` and tool `ui` folders only today, so both are extended to treat `src/shared/ui/**` as renderer code.

- `Icon`: one component, name to SVG path, 16 x 16 view box, stroke in `currentColor`, `aria-hidden="true"`. Names: the seven status shapes from the spec plus check, cross, info, chevron and copy.
- `Badge`, `Banner`: tone plus icon plus text. A banner keeps the role the replaced element had (`alert`, `status`, or none).
- `CodeBlock`: see section 7.
- `Dialog`: see section 6.
- Buttons stay plain `button` elements with classes; no wrapper component is required.

Rule for all pieces: they add no visible text of their own, except the copy button. Every status word shown next to an icon is the word the code already renders.

## 5. App icon and window

### 5.1 One source file

`src/renderer/assets/app-icon.png` is a byte-identical copy of `docs/app-icon.png` (1254 x 1254 PNG, about 2 MB, no alpha channel). Nothing reads `docs/` at build time or at run time. A unit test compares the two files' hashes so that a later replacement of one is noticed.

Why inside `src/renderer`: the renderer's Vite root is `src/renderer`, so an import from there needs no extra file-serving permission in the dev server. The `build/` folder named in the task is not shipped (`build.files` in `package.json` is `out/**` only), so a file placed only there cannot be shown by the running app.

### 5.2 Three consumers

1. Renderer: imported as an asset URL and shown with `alt=""` (decorative) at 120 px on the set-password and lock screens and at 32 px in the sidebar header next to the text "Hangar6". A module declaration for `*.png` imports is added to the renderer's type declarations.
2. Packaging: `build.mac.icon` in `package.json` points at the file. electron-builder is expected to convert a PNG of at least 512 x 512 into the bundle icon (unverified for the installed version 26.18.0; see section 10).
3. Main process: the window `icon` option (used on Windows and Linux; macOS ignores it) and, on macOS, the Dock icon set at startup (the spec requires it in both the packaged and the unpackaged app; the smoke run asserts the loaded image is not empty). The path is obtained through electron-vite's `?asset` import, placed in its own small module (`src/main/app-icon.ts`) so that tests which load `src/main/index.ts` with a mocked Electron can replace it. If the image cannot be loaded, startup continues without it.

Because the image has no alpha channel, the Dock and bundle icon is a full square. The owner asked for the file unchanged, so no mask or padding is added.

### 5.3 Window options

The size and title values move to a pure exported constant next to `WEB_PREFERENCES` (same pattern, testable without Electron): width 1100, height 720, minimum width 900, minimum height 600. `createWindow` uses it. The `<title>` in `src/renderer/index.html` and the tray tooltip in `src/main/index.ts` become "Hangar6"; no other name changes (the comment on Cloudflare records is data and stays). `productName` in `package.json` is already "Hangar6".

The window gets a `backgroundColor` equal to the `--bg` token of the current system theme, so that the window does not flash white before the stylesheet loads in dark mode. This duplicates two color values in the main process; a unit test reads `tokens.css` and asserts they are equal.

Not changed: the tray icon and its colors, the close-to-tray behavior, `show` handling for the smoke run.

## 6. Theme

`tokens.css` switches by `prefers-color-scheme`. Electron reports the system setting to that media query and re-evaluates it when the system setting changes, as long as `nativeTheme.themeSource` is left at its default; the shipped code does not set it and must not start to. Only the screenshot script of the verification run, which is not shipped, forces the theme source. No theme state exists in React or in the main process, and there is no manual theme switch.

`color-scheme: light dark` stays on `:root`, so native scroll bars and form control internals follow the theme.

## 7. Dialogs and focus

Two dialogs are modal: "Host key" and "Confirm removal" in `src/renderer/HostsTab.tsx`. Both get a visible title equal to their `aria-label` (ruling in the spec). The reset panel on the lock screen and the abandon confirmation on the Run tab are inline panels in the design (`dialog inline`); they stay in the page flow, keep their current elements and roles, and get no focus trap. In the abandon confirmation, Escape does what "Keep run" does, and focus then goes to the "Abandon run" button, which is rendered again at that moment.

The shared `Dialog` component renders, in place (no portal), a fixed scrim and inside it `div role="dialog" aria-modal="true"` with the existing `aria-label`. Behavior:

- On open it remembers the focused element and moves focus to the first focusable element inside, or to the dialog itself when there is none (the "probing" state has no button).
- Tab and Shift+Tab stay inside the dialog. When the content changes (probing to found), focus stays inside.
- Escape runs the dialog's existing dismiss action (Cancel, Reject or Close; in the probing state it closes the dialog like Reject does). Escape never confirms.
- On close it returns focus to the remembered element. If that element is gone (the dialog opened automatically after saving a new host; the removed row's button), focus goes to `main.content`. If that is gone too (the app locked meanwhile), nothing is focused.
- A click on the scrim does nothing.

Rejected: the native `<dialog>` element with `showModal()`. It provides the trap and the Escape key, but the test environment (jsdom 31.3.0) does not implement `showModal` (its dialog implementation file contains no such method), so every dialog test would need a stub, and the existing `getByRole('dialog', { name })` queries would depend on that stub. Also rejected: a focus-trap library (a new dependency for about 40 lines).

The destructive variant ("Replace stored fingerprint", "Confirm remove") uses the danger button style. Focus on open still goes to the first focusable element in document order; the dismiss button is placed first, as in the mockups, so the default focus is never on the destructive action.

## 8. Copy button

`CodeBlock` takes one string. It renders that string in the monospace element and a sibling button that copies the same variable, so the copied text cannot differ from the displayed text.

- The button is a sibling of the text element, not a child. The mockup puts the button inside the `pre`; in the app that would add the word "Copy" to the text content of `data-testid="fingerprint"` and of the commands `pre`, which tests and assistive technology read.
- Mechanism: `navigator.clipboard.writeText` inside the click handler. Rejected: a main-process clipboard channel (a new IPC channel is out of scope), and the Electron `clipboard` module in the preload script (not available to a sandboxed preload).
- Result feedback: the visible label changes from "Copy" to "Copied" for about two seconds, announced through a polite live region; on failure, or when `navigator.clipboard` is missing, it shows "Copy failed". Nothing is logged.
- Accessible name: "Copy" plus what it copies, for example "Copy fingerprint", "Copy stored fingerprint", "Copy commands for web-1", "Copy CNAME name", "Copy CNAME target".
- Used only for: host key fingerprints, the command text on the Configuration tab, and the validation CNAME name and target on the Run tab. `CodeBlock` is never given a value that comes from a password input or from the secrets channels; the Secrets tab does not use it.
- The session has no permission-request handler today (none is registered in `src/main/index.ts`), so the clipboard write is not blocked by the app. Whether Chromium allows it in the sandboxed window loaded from a file is unverified (section 10). If a permission handler is added later, it must allow clipboard writing for the app's own pages.

## 9. Behavior and string constraints

- Visible strings, roles and accessible names come from the code, not from the mockups. Where a mockup shows other wording, punctuation, a heading or a role (for example the reset panel drawn as a dialog while the code has a form named "Reset"), the code wins unless the spec lists the difference as a decision.
- Decision 1 (host name on the Run tab): the Run tab reads the hosts list through the existing `core:hosts:list` channel, as the Configuration tab already does. If the list cannot be read or the id is not in it, the id is shown. The `aria-label` of the command blocks keeps using what it uses today.
- Decision 2 (reset button): the button is enabled only when the typed text equals `RESET` exactly (no trimming, case-sensitive) and no request is running. The submit handler has the same condition. The main-process check of the phrase is untouched and its error message is still displayed if it ever comes back.
- Decision 4 (row actions): visible text "Edit", "Verify", "Remove"; `aria-label` carries the full current name.
- Decision 6: only the words "(open item U11)" are removed from the hint.
- Example data copied from the mockups into code or tests must use `example.com` and `192.0.2.0/24`; the mockups use other address ranges.

## 10. Impact

| Area | Files | Change |
|---|---|---|
| Renderer styles | `src/renderer/tokens.css` (new), `src/renderer/styles.css`, `src/renderer/main.tsx`, `src/renderer/App.tsx` | New stylesheets; import moved |
| Shared pieces | `src/shared/ui/*` (new), `eslint.config.mjs`, `test/helpers/import-boundary.ts` | Icon, Badge, Banner, CodeBlock, Dialog; boundary rules extended to the new folder |
| Screens | `src/renderer/*.tsx`, `src/tools/cert/ui/Page.tsx` | Markup wrappers and classes; decisions 1, 2, 3, 4, 6 |
| Icon | `src/renderer/assets/app-icon.png` (new), renderer type declarations | Asset and `*.png` module declaration |
| Main process | `src/main/index.ts`, `src/main/window-security.ts` (or a new pure module beside it), `src/main/app-icon.ts` (new) | Window options, title, icon |
| Packaging | `package.json` `build.mac.icon` | Icon path |
| Page title | `src/renderer/index.html` | "Hangar6" |

Not touched: the existing files in `src/shared/`, `src/preload/**`, every channel, `src/main/core/**`, `src/tools/cert/*.ts` outside `ui/`, `CSP`, `WEB_PREFERENCES`.

## 11. Tests

- `npm test` runs `test/**` and `src/**` only (`include` in `vitest.config.mts`). The suites under `docs/qa/*/tests` are not part of it.
- Must change because of a spec decision: the reset case in `test/ui/lock.test.tsx` that types `reset`, clicks the button and expects the main-process message (decision 2 makes the button disabled). Any test that reads the U11 hint or the host id on the Run tab changes for decisions 6 and 1.
- Must pass unchanged: every query by role and accessible name (the host row buttons are found by name in `test/ui/hosts.test.tsx`), every `data-testid`, and the class-based queries listed in section 3.3.
- Stylesheet imports are already present in component modules today and the UI tests pass with them, so importing CSS needs no test setup. The `*.png` import is new in the test environment (unverified; if the test runner cannot resolve it, the test setup maps image imports to a fixed string).
- New unit tests: stylesheet scan (no color literal in `src/renderer/**`, `src/shared/ui/**` and `src/tools/*/ui/**` outside `tokens.css`, and no `style` attribute in TSX); each status renders its word and its icon; dialog focus (initial focus, wrap on Tab, Escape dismisses, focus restored, fallback when the opener is gone); copy (the stubbed clipboard receives exactly the displayed text; failure shows "Copy failed"; no copy button on secret fields); reset enable rule; window options constant; icon copy equals `docs/app-icon.png`; `backgroundColor` values equal the `--bg` tokens.
- Computed-style checks (spec, verification method a): the unit-test environment does not load the stylesheets into the test document today, and whether jsdom resolves custom properties in computed values is unverified. Where it cannot compute a value, the same check is made by reading the rule from the stylesheet text, or in the real window during the screenshot run; a check that silently passes because the style is absent is not acceptable.
- Checks that need the built app (task group 4): the packaged bundle contains an icon file and its property list names it; the copy button works in the real window; the dark theme applies when the system is dark; `npm run dev` shows the icon image. These are the unverified points of this design.

## 12. Compatibility and rollback

No data or interface changes, so there is nothing to migrate. Rollback is reverting the change; stored files are unaffected. The class names kept in section 3.3 mean older QA suites keep their selectors.

## 13. Risks

- Security: the copy button is the only new data path out of the app. It is limited by construction to values already displayed (section 8). No secret-bearing component may use `CodeBlock`; the test in section 11 checks the secret screens for the absence of a copy button.
- Security: the policy forbids inline styles; a developer shortcut of relaxing `style-src` is not allowed by this design.
- Repository scan: `docs/design/pages/*.html` contain IPv4 addresses outside `192.0.2.0/24`. The `non-documentation-ipv4` rule in `.gitleaks.toml` reports 29 findings for `docs/design` (scan run during this design), and `docs/design/` is not in that rule's exempt paths, so the "repository is clean" test in `test/repo-hygiene.test.ts` is expected to fail until this is resolved. The resolution is a product decision recorded in the review log.
- Performance: a 2 MB image is decoded for a 32 px and a 120 px display. It is decoded once per window and is acceptable for a desktop app; no resized copies are added because the icon is to be used unchanged.
- Layout: the mockups are drawn at 1100 x 720 only. Behavior at 900 x 600 is defined by the porting rules in section 3.2 and must be checked in task group 4.
