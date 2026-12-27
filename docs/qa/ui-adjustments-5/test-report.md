# Test report: ui-adjustments-5 (QA, 2026-12-21)

Conclusion: PASSED. No defect. Seven spec silences are listed as NOT ASSERTED (TBD) and are not reported as passed.

Snapshot: src+test+scripts c6825582d2e7e9a4, snap id 4e1e13974180; identical at start and end of the full run and at my own re-check. An earlier run on f596a50e5727d7a7 was stopped before producing results (placement ruling changed).
Details: results.md, test-cases.md, tests/, evidence/.

## Evidence
- Groups C and R (jsdom, real certificate handlers): 55 of 55 pass (C 48, R 7). My own re-run in a fresh copy: C-ui, R-request, test/ui/cert-config-sections, test/ui/cert-tabs: 4 files, 84 tests, all pass.
- Mutations: 41 mutants, 40 killed, 1 equivalent (M29, replaced by killed M29b). M05 (checkbox recomputed after save) first survived; test UA5-C-20b added; now killed. My own mutation (one character of the IPv4 help text): UA5-C-08 fails.
- Real Electron, 900x600 and 1280x800, light and dark: 8 runs, 0 failures; screenshots in evidence/E. Real-Electron save/validation/Reload: SKIPPED (manual), the run used a canned bridge; jsdom covers those paths.
- Gates on a copy without QA files: npm test 49 files, 704 tests pass; lint, typecheck, build, scan, smoke, package exit 0. gitleaks docs/qa: exit 0.
- Old QA regression: 1205 tests, 28 failures = the known 23 plus 5 stale tests in ui-adjustments-3 U-ui.test.tsx (UA3-U-005, -006, -014, -030, -040) that look for the old labels, old heading "Namecheap and Cloudflare", the old secrets sentence and "no checkbox". Adapted copy tests/U3-ui.test.tsx (marker [UA5 2026-12-21]): 52 of 52 pass. ui-adjustments-4 U-ui: 51 of 51.
- Baseline text dumps: 20 of 102 differ; 10 cert-config dumps explained by spec items; the other 10 are the lock/set-password dumps already known from data-encryption; 0 undecided.
- Request baseline: namecheap.ts has the same hash as in the ui-adjustments-4 and data-encryption baselines; requests carry ApiUser, UserName, ClientIp, ApiKey, Command as before (R tests). config.ts and index.ts: no newer recorded hash; only Page.tsx is newer than the data-encryption final report (checked by file time). Behaviour end to end (save through the real handler, then a request) is covered by the R tests.
- Task 1.3: confirmed by me on the Namecheap global-parameters page (all five parameters Required=Yes).

## NOT ASSERTED (TBD), for PM
1. Username with leading/trailing spaces is stored and would be sent with the spaces. 2. Username of 40 characters is accepted (Namecheap maximum is 20; questions 4 says no check). 3. IPv4 with surrounding spaces is refused (no trimming). 4. Order of the "kept while a run is not finished" note inside the Certificate section differs between table and code. 5. Status line when last four is missing. 6. Label wording beyond the spec. 7. Checkbox state right after a save: only the architect's literal sentence (not recomputed) is asserted (UA5-C-20b).
Manual/skipped: real-Electron save, validation and Reload.
