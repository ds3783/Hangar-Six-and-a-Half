# startup-icon-and-layout-fixes test cases (run 2026-12-27, see test-report.md)

Expected results come from `openspec/changes/startup-icon-and-layout-fixes/specs/window-appearance/spec.md`. "Evidence" says who produces it; QA does not launch the app.

| Case | Scenario | Category | Evidence |
|---|---|---|---|
| SIL-01 | Development run: no Electron logo in the Dock | normal | owner by eye, recorded in review.md |
| SIL-02 | Packaged app: only the app icon | normal | developer checks the bundle icon file; owner by eye |
| SIL-03 | Icon script on a temporary folder: replaced, second run writes nothing, missing bundle does not fail | boundary | QA runs |
| SIL-04 | Long CNAME name and target, 900x600, with and without "(existing record, reused)": wraps, no horizontal bar, Copy buttons visible | boundary | developer's measurements |
| SIL-05 | Copy buttons copy the full values | normal | QA runs |
| SIL-06 | Run, Configuration, Deployment targets, Settings, Logs: scrolling past the end moves only the content; trackpad bounce leaves no blank area | boundary | developer's document sizes; owner by eye |
| SIL-07 | Focus on a control below the visible area scrolls the content, not the window | boundary | developer's measurements |
| SIL-08 | Set password, unlock with reset confirmation, loading, error pages at 900x600: every control reachable | regression | developer's measurements |
