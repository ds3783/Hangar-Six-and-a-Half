# QA UA3-U results: cert page tabs (Run, Configuration, Deployment targets)

Snapshot under test: `c23732fa13af` at start and at end (`bash docs/qa/final/snap-hash.sh <root>`, identical). Scratch copy used for all runs; the real repo was only written under docs/qa/ui-adjustments-3/ (no `test/qa` or stray dir in the real repo, checked).
Spec: openspec/changes/ui-adjustments-3/specs/cert-tabs/spec.md (all sections incl. rulings). design.md used only for how to test.
Tests: tests/U-ui.test.tsx (53 vitest cases, rendered CertPage with fake window.hangar and a stateful fake main process), tests/U-electron.cjs (real Electron), tests/U-mutate.sh (39 mutation controls).

## Case table (all PASS; evidence: evidence/U/ui-vitest-clean.txt = "53 passed (53)"; electron: evidence/U/electron-clean.txt + electron-result.json + PNGs)

| ID | Spec ref | Expectation | Result |
|---|---|---|---|
| UA3-U-001 | Tabs / dev ruling | tablist "Certificate views": exactly 3 role=tab named Run, Configuration, Deployment targets in order | PASS |
| UA3-U-002 | QA ruling | default selected tab is Run | PASS |
| UA3-U-003 | QA ruling | aria-selected correct after every click, all 9 transitions | PASS |
| UA3-U-004 | QA ruling | keyboard identical to first two tabs (compared: same element kind, attributes, tabIndex; ArrowLeft/Right, Home, End, Enter, Space give the same outcome on all three) | PASS |
| UA3-U-005/006 | Tabs | Configuration has only the config fields, no deployment fields/controls; only headings Certificate and Namecheap and Cloudflare, only Save button | PASS |
| UA3-U-007/008 | Tabs | new tab has all deployment fields, enable switch, add/remove service | PASS |
| UA3-U-009 | words rule | "Deployment targets" = tab name (getByRole tab) and heading (getByRole heading) separately, exactly 2 occurrences | PASS |
| UA3-U-010 | words rule | not in Configuration panel text (case-insensitive), nor Run | PASS |
| UA3-U-011 (x3) | Not in Settings | not in Settings Hosts / Secrets / Security text | PASS |
| UA3-U-012/013 | QA ruling | "Add hosts in the Hosts tab first." only in new tab with no hosts; absent in Configuration; absent with hosts | PASS |
| UA3-U-014 | QA ruling | secrets line only in Configuration | PASS |
| UA3-U-020 | QA ruling | one "Save configuration" per config tab, none on Run | PASS |
| UA3-U-021 (x2) | Save from either tab | whole draft (edits of both tabs) + loaded certificate id; payload keys exactly config, loadedCertificateId | PASS |
| UA3-U-022/023 | Same request | two setConfig payloads from same draft deep-equal (separate sessions, and same session) | PASS |
| UA3-U-024 | QA ruling | other tab's stored values kept | PASS |
| UA3-U-025 | QA ruling | saved notice same text on both tabs | PASS |
| UA3-U-026 (x2) | stale | STALE_CONFIG from either tab: error and exactly one Reload on both tabs; reload calls getConfig and replaces drafts of both tabs; next save uses new id | PASS |
| UA3-U-027 | stale | no Reload before a stale save | PASS |
| UA3-U-028/029 | field error | shown-tab field marked (aria-invalid, message), no hidden-tab sentence | PASS |
| UA3-U-030/031 | Error on the other tab | banner is exactly "<msg> Some fields on the Deployment targets tab are not valid." (resp. Configuration), field marked after switching | PASS |
| UA3-U-032/033 | prefix rule | targets.* belongs to Deployment targets, namecheap.*, cloudflare.*, zoneId etc. to Configuration; sentence once; none when no hidden error | PASS |
| UA3-U-034/035/036 | QA ruling | plain error on both tabs; errors clear on next successful save; load failure on both tabs | PASS |
| UA3-U-040/041/042 | Shared draft | edits (several fields, add service, toggle enable, remove) survive tab round trips both directions; survive a failed save; retry sends them | PASS |
| UA3-U-043 | Leaving to Run | unsaved edits dropped; getConfig called again on return; stored values shown | PASS |
| UA3-U-044/045 | Shared draft | switching between the two tabs does no reload and no IPC; spec scenario | PASS |
| UA3-U-050 | QA ruling | confirmation section/cards/buttons/copy only in new tab | PASS |
| UA3-U-051 | data unchanged | confirmHostCommands payload exactly {hostId, digest}; "Confirmed." only in new tab | PASS |
| UA3-U-052 (x3) / 053 / 054 | Confirmation unchanged | changing certPath, keyPath, reload then saving needs new confirmation (also when saved from Configuration); a zone change keeps it | PASS |
| UA3-U-055/056 | QA ruling | command text is the saved version; unsaved edits never enter it; copy copies exactly shown text; Copied / Copy failed | PASS |
| UA3-U-057/058/059 | QA ruling | per-host cards with "Copy commands for <host name>"; no secret value or last4 in command blocks or new tab; no cards with no hosts | PASS |
| UA3-E-01 (4 runs: 900x600 and 1400x900, light and dark; tab "Run", "Configuration", "Deployment targets" selected in turn) | QA ruling | three tabs on one line (top within 1 px; all top 64), 1 text line each, no overflow, last tab right edge 536 <= tablist right 876/1376 <= viewport, size 47x32 / 106x32 / 150x32 (>= 28), 2px solid focus ring (token --focus) on real Tab for each tab, Tab order Run, Configuration, Deployment targets, Shift+Tab goes back, no horizontal page scroll; checker control (forced narrow probe wraps to 2 lines) | PASS (0 failures) |

Manual: real Dock/1Password/clipboard/visual taste: SKIPPED (manual); nothing else skipped. Screenshots (light/dark, both sizes, each tab, third-tab focus) are in evidence/U/U-cert-hosts-*.png; I looked at one (900x600 light focus on the third tab: ring visible, tabs on one line); the others were not opened, only measured.
Cert-related PNGs in docs/qa/ui-redesign/screens (listed only, not trusted, not compared): cert-config-{light,dark}, cert-targets-{light,dark}, cert-run-{abandon,deploy-failed,finished,idle,running,timeout}-{light,dark} (16 files).

## Defects
None found (no D-UA3-U ids).

## NOT ASSERTED (TBD)
1. Keyboard behavior is only compared (spec says "like the first two"); the first two tabs are plain buttons with no arrow-key handling, so "identical" means Tab/Shift+Tab/Enter/Space only; no arrow navigation is expected or tested as a requirement.
2. Where the saved notice / Reload / error banner sit relative to the sections: spec silent (not asserted).
3. Whether the Save button on the new tab must be above or below the confirmation section: spec silent (it is between host sections and "Confirm commands" in the code; not asserted).
4. The tablist itself contains the words "Deployment targets" (as the tab name); "Configuration tab text" was interpreted as the panel below the tablist (tablist excluded).
5. Behavior of getConfig failing on Configuration after Run: only the load-failure message on both tabs asserted (UA3-U-036).

## Mutation controls (evidence/U/mutation.txt): 39 applied, 39 KILLED, 0 SURVIVED, 0 not applied
Group 1: third tab removed (M01), order wrong (M02), label typo (M03), default tab (M04), aria-selected (M05), tabIndex -1 (M06), deployment fields left in Configuration (M07), secrets line in new tab (M08), "Add hosts" line in Configuration (M09), "Deployment targets" words in Configuration (M10), tablist label (M11), words in Settings Security (M12).
Group 2: Save missing in Configuration (M20) / in Deployment targets (M21), per-tab partial save (M22), no loaded id (M23), separate drafts via remount (M24), hidden-tab sentence removed (M25), naming the shown tab (M26), wording (M27), wrong prefix rule (M28), saved notice only in one tab (M29), Reload only in one tab (M30), error banner only in one tab (M31), Reload not reloading (M32), old errors kept (M33).
Group 3: remount on switch (M40, M41). Group 4: confirmation left in Configuration (M50), digest wrong (M51), extra payload field (M52), command text from draft (M53), copy name (M54), "Confirmed." text (M55), secret in command block (M56).
Group 5 (real Electron, CSS, rebuilt): tab wraps (M60), target too small (M61), focus ring removed (M62), tablist overflows (M63).

## Commands run
- `D=$(mktemp -d /tmp/qa-hangar-ua3u-XXXX); rsync -a --exclude /out --exclude /.vitest --exclude /dist <repo>/ $D/; cd $D; npx electron-vite build`
- `cd $D && TZ=UTC npx vitest run test/qa/U-ui.test.tsx` -> 53 passed (first run had 1 red from my own fixture lacking host `auth`; fixed in the test, not in source)
- `cd $D && npx electron docs/qa/ui-adjustments-3/tests/U-electron.cjs /tmp/U-electron.json docs/qa/ui-adjustments-3/evidence/U` -> "U-electron: 4 runs, 0 failures"
- `bash docs/qa/ui-adjustments-3/tests/U-mutate.sh <repo> docs/qa/ui-adjustments-3/evidence/U/mutation.txt` (own scratch copy)
