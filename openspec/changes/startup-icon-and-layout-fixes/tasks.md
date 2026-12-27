## 1. Fixes

- [x] 1.1 Give the local Electron bundle the app icon before `npm run dev` (design decision 1): a script under `scripts/`, a `predev` entry in `package.json`, and a test on a temporary folder; no change to runtime code or the packaged app
- [x] 1.2 Wrap the values of the "Validation CNAME" line in `src/tools/cert/ui/Page.tsx` (styles `.cname`, `.chip`, `.inline-code` in `src/renderer/styles.css`)
- [x] 1.3 Stop the window from scrolling as a whole: find the cause first and record it in `review.md` (unverified hypothesis: absolutely positioned `.sr-only` elements inside the scrolling `.content` extend the document because no ancestor is positioned)

## 2. Checks

- [x] 2.1 Add to `scripts/capture/` a scene with fake data and a step that reads element sizes; reproduce 1.2 and 1.3 with it before the fix and check them after it; record the measurements in `review.md`. Also measure the other four sidebar pages, focus moving below the visible area, and scrolling to the end of the pages without a sidebar at 900x600
- [x] 2.2 `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`, `npm run package` and `npm run smoke` pass
- [x] 2.3 The start of the app and the trackpad bounce cannot be checked automatically: the developer checks the icon files of both app bundles and the document sizes; the owner confirms both by eye (macOS caches icons, so the Dock may need a restart); record the result in `review.md`
