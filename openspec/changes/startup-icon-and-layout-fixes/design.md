# Design

## Context

Three independent defects. No request, main-process behaviour or stored data changes.

### Why the Electron logo appears

`npm run dev` starts the binary inside `node_modules/electron/dist/Electron.app`. macOS takes the Dock icon from that bundle (`CFBundleIconFile` = `electron.icns`) as soon as the process starts, before any JavaScript of the app runs. `app.dock.setIcon` in `src/main/index.ts` runs after `app.whenReady()` and can only replace the icon afterwards. **No code in `src/main` can prevent the first Electron icon**, including `app.dock.hide()`.

The packaged app has its own bundle: `package.json` `build.mac.icon` makes electron-builder write `icon.icns` from `src/main/assets/dock-icon.png`. The built bundle under `dist/mac-arm64/` names that file, and it differs from Electron's. No change is needed there.

### Why a blank area appears below the status bar

Derived from the style rules; not yet measured in a window.

- `.sr-only` in `src/renderer/styles.css` is `position: absolute`.
- No ancestor in the main screen is positioned: `.shell`, `.body` and `.content` are all static. The containing block of such an element is therefore the document, not the scrolling `.content`.
- An absolutely positioned element is clipped by and scrolls with a scroll container only when that container is, or is inside, its containing block. So an `.sr-only` element far down a long page keeps its position below the window and makes the document itself scrollable. Scrolling then moves the whole shell and shows blank space below the status bar.
- Such elements in the main screen: the live region of every `CopyButton` (`src/shared/ui/CodeBlock.tsx`, for example on the "Validation CNAME" line) and the hidden user name field of `src/shared/ui/PasswordField.tsx`. That is why it happens only on some pages and states.

### Why the CNAME line scrolls sideways

`.inline-code` is a flex container and the `code.chip` inside it is a flex item. A flex item does not shrink below the width of its longest unbreakable string, and a CNAME name or target has no break points.

## Goals / Non-Goals

**Goals:** fix the three defects with the smallest change.

**Non-Goals:** the application name shown by macOS for the development run stays "Electron" (Dock tooltip, menu bar). It is not a logo and not requested.

## Decisions

### 1. Development run: give the local Electron bundle the app icon before it starts

A Node script, run by a `predev` entry in `package.json`, replaces `Contents/Resources/electron.icns` of the local `Electron.app` with the app icon.

- Source: `src/main/assets/dock-icon.png`, the image the packaged app and `setIcon` already use. The `.icns` container can be written with Node built-ins (one 1024 px PNG entry, type `ic10`). If macOS does not accept a single entry, use the system tools `sips` and `iconutil`. No new dependency.
- Write to a temporary file and rename over the target; write nothing when the content is already equal. After a write, update the modification time of the `.app` folder so that macOS reads the icon again.
- Do nothing on other systems than macOS. If the bundle is not there, print one line and let `dev` continue.
- Code signing is not changed by the script. The bundle carries only the ad-hoc linker signature of the executable, with no sealed resources and an unbound `Info.plist` (`codesign -dv`). `codesign --verify --strict` already fails on the unmodified bundle ("code has no resources but signature indicates they must be present"), so there is no valid bundle signature to preserve. The script writes only the icon file; the executable and its code hash, which identify the app to the system, stay the same.
- Keep `app.dock.setIcon`; it sets the same image.

Trade-offs: it changes a file under `node_modules` (a reinstall restores it, the next `npm run dev` applies it again), and it only works through `npm run dev`, not when `electron-vite` is started directly.

Limits: macOS caches icons per bundle path, so the old icon can still appear until the cache is refreshed (restarting the Dock does it). This cannot be checked by a test; it needs one look at a real start.

Rejected:

- `LSUIElement` in `Info.plist` plus `app.dock.show()`: changes start-up behaviour in the code and depends on timing.
- A copy of the bundle started through `ELECTRON_EXEC_PATH`: keeps `node_modules` untouched but needs a copy of the whole runtime and its upkeep.

### 2. CNAME line

Let the two values break anywhere: the chip may shrink (`min-width: 0`) and wraps with `overflow-wrap: anywhere`, and `.inline-code` is limited to the width of its line. Scope the rules to `.cname`. The full text stays in the DOM and the Copy buttons already copy the value, not the layout.

### 3. Window scrolling

Make `.content` the containing block: `position: relative` on `.h6 .content`. Its absolutely positioned descendants then scroll and are clipped inside it. Dialogs are unaffected (`.scrim` is `position: fixed`), and so is the sticky form bar.

- Do not add `overflow: hidden` to `html`, `body` or `.shell`. The set-password and locked screens have no sidebar or status bar and must still scroll when taller than the window; and a hidden-overflow box can still be moved by focusing something outside it.

## Risks / Trade-offs

- [The blank-area cause is not measured yet] → Task 1.3 reproduces it first. If the document still scrolls after decision 3, find the remaining element before changing anything else.

## Migration Plan

None.

## Tests

- Icon script: on a temporary folder laid out like the bundle, the icon file is replaced, a second run writes nothing, a missing bundle does not fail.
- Rendered window with fake data, main screen at 900 x 600, on the Run tab with a long CNAME scrolled to the end: `document.documentElement.scrollHeight` equals `clientHeight`, and `.content` has no horizontal overflow. Measure before and after. The test environment of `npm test` does not lay out pages, so this is a measurement in a real window.
- Manual: one `npm run dev` start on macOS, watching the Dock.
