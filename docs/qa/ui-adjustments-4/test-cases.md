# Test cases UA4-G: gates, source/test diff, text baseline, rewritten old QA tests, regression, hygiene

Spec: `openspec/changes/ui-adjustments-4/specs/hosts-move/spec.md` (all rulings; later rulings win). Snapshot under test `c2bc85cf1d3f`. Group U (location, Settings, sync, secrets, status bar, Electron layout) has its own cases in `results-U.md`; the cases below are group G only (prefix `UA4-G`). Four categories: normal, boundary, error, regression. Executed results: `results-G.md`.

| ID | Cat | Requirement | Case | Expected (from spec) |
|---|---|---|---|---|
| UA4-G-001..006 | normal | Final rulings (gates) | `npm test`, lint, typecheck, build, scan, smoke on a copy without docs/qa | all exit 0; test count above the previous 572 |
| UA4-G-007 | regression | "import-boundary and electron-ban tests are not weakened" | read test-tree diff and `eslint.config.mjs` diff | only additions of the rule "shared UI and tool UI must not import src/renderer"; no earlier allowance loosened |
| UA4-G-008 | regression | "no skip/todo/only; no weakened assertions" | grep and read the diff of every changed test | none; changed assertions keep their expected values |
| UA4-G-009 | normal | "main-process host channels and all host rules are unchanged" | hash compare of `src` against the baseline `c23732fa13af` list | no file under `src/main`, `src/preload`, `src/shared` (except new `src/shared/ui` files) differs |
| UA4-G-010 | boundary | architect ruling (one-way dependency) | grep `src/tools` and `src/shared/ui` for imports of `renderer`; `src/renderer/HostsTab.tsx` and `src/renderer/api.ts` | none; both files gone |
| UA4-G-011 | normal | Hosts section in Deployment targets | text dumps of the 14 host states taken on Certificates > Deployment targets | every old Settings > Hosts line appears again; Hosts heading precedes the Deployment targets heading |
| UA4-G-012 | normal | "Settings SHALL have only Secrets and Security, Secrets default" | dumps of settings-secrets, settings-security, shell no-tools | tab strip without Hosts; no-tool fallback selected tab Secrets |
| UA4-G-013 | normal | hint text change | cert-deploy `sections-no-hosts` dump | "Add a host in the Hosts section above first." |
| UA4-G-014 | regression | everything else unchanged | classify every differing dump line | no line outside the decided items; cert-config, cert-run, lock, set-password, logs dumps byte-equal |
| UA4-G-015 | boundary | determinism | snapshot run twice | identical output |
| UA4-G-016 | error | hosts list cannot be read | dump of the load-error state | error text shown by the Hosts section; page banner shown too (spec silent: reported as observation O1) |
| UA4-G-020..024 | regression | location change | old QA suites (ui1/ui2/ui3 hosts, host key, ui-redesign B-ui-behavior, ui-adjustments-2 B-ui, ui-adjustments-3 U-ui) rewritten to Certificates > Deployment targets | same behavior asserts, new place; Settings tabs exactly Secrets, Security |
| UA4-G-025 | regression | whole old QA tree | run before and after rewrites | after: only the 23 known failures |
| UA4-G-026 | regression | stability | flake suspects 5 times solo (and under parallel load) | no failure |
| UA4-G-027 | error | each rewritten test can fail | mutation controls on a scratch copy of src (Hosts section removed, Settings Hosts tab back, old hint, renderer import) | tests go red |
| UA4-G-028 | boundary | hygiene | gitleaks on docs/qa, repo-hygiene test with QA files, documentation addresses only | exit 0 / pass |
| UA4-G-029 | normal | README and architecture statements | grep "Settings > Hosts" / "Hosts tab" | no stale statement (spec ruling: statements updated) |
