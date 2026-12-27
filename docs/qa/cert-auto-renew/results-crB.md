# Results crB (CR-TC-049..109, sections 7-12) - change cert-auto-renew

Run 2026-12-18. ONE snapshot for every result below: id 1e3b78c452dd (hash of files under src/ + package.json), fresh scratch copy; tests, npm run scan (no leaks) and the 30-mutation run all on it. Evidence: evidence/crB/crB-tests.log, mutations.log, scan.log, gitleaks.log (docs/qa: no leaks).
Tests: tests/crB-{config,adapter,workflow,reminder,lock}.test.ts, crB-ui.test.tsx (in scratch under test/qa), 69 tests, all passed. Fixtures: developer's hand-written fakes, unverified, not a real response. No real Namecheap/Cloudflare/SSH/keychain/notification/clock.

Totals (cases 049-109 = 61): PASS 60, FAIL 0, SKIPPED 1 (CR-TC-054 UI rendering of commands: manual), NOT ASSERTED 0.
CR-TC-101: row text aligned to the product ruling [Rev3 2026-12-18]; test asserts "expires today" at 12 h and "expired" at 0 ms and after: PASS.
CR-TC-091: observed step statuses only pending/running/ok/failed ('waiting' is allowed by the type but never produced): PASS.
CR-TC-222 (outside my section, extra variant): NOT ASSERTED (TBD OQ-5). Observed: with a 0640 original key the key backup has mode 0600 (the adapter forces chmod 600). With a 0600 original the two rules (Distribution "backup 0600" / Clarifications 2 "backups keep original mode") are indistinguishable. If Clarifications 2 is the ruling, the code deviates for non-0600 originals.
Mutation sanity: 30 mutations, 29 killed; survivor M02 (key-backup chmod 600 removed) survives because the 0600 case is indistinguishable and the 0640 case is deliberately not asserted.
Observations: run-level failure message names neither host nor service (host result and log line do); runs ordered by startedAt (ms ties ambiguous).
