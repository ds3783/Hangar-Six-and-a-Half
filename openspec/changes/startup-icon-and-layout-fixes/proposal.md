# startup-icon-and-layout-fixes

## Why

Three defects found by the owner in local testing (2026-12-27):

1. At start the Electron logo is shown first and is then replaced by the app icon. Only the app icon should be shown.
2. On the Run tab a long "Validation CNAME" value produces a horizontal scroll bar. Its width must be limited.
3. When scrolling vertically, a blank area sometimes appears below the status bar (the sidebar and content move up with it).

## What Changes

- The Electron logo is no longer visible while the app starts, in `npm run dev` and in the packaged app.
- The CNAME name and target wrap within the available width.
- The window as a whole never scrolls; only the areas inside it do.

## Out of scope

Any other change of layout or wording. No new features.
