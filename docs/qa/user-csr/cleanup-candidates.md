# user-csr: old QA cases that no longer fit the design [CSR 2026-12-27]

Nothing was deleted. Paths are under `docs/qa/`. "Project test" means a test under `test/` that covers the part of the behaviour that still applies.

| File | Case id | Why obsolete | Project test |
|---|---|---|---|
| `ui-adjustments-6/tests/W-run.test.ts` | UA6-W-030 rows "key path relative", "key path control chars", "key path equals cert path", "mode" (32) | the two target fields and their rules are removed | not needed; other rules: `test/cert/config.test.ts` |
| `ui-adjustments-6/tests/W-run.test.ts` | UA6-W-034, UA6-W-036 (4 key/mode rows) | they make the target invalid through the removed fields | `test/cert/deploy.test.ts` (only wildcard name and targets are validated); confirmation-before-deploy for an invalid other field has no direct case |
| `ui-adjustments-6/tests/W-save.test.ts` | UA6-W-020 (4 key/mode rows), UA6-W-021 | removed fields | `test/cert/config-saving.test.ts` |
| `cert-auto-renew/tests/crB-config.test.ts` | 4 cases on `keyPath` and key mode | removed fields | `test/cert/config.test.ts` |
| `cert-auto-renew/tests/crB-adapter.test.ts` | 10 cases asserting the key file is written, backed up, restored | deploy no longer touches a key | yes, certificate part: `test/cert/ssh-file.test.ts` |
| `cert-auto-renew/tests/crD-deploy.test.ts` | CR-TC-197, 201, 203, 220, 221, 222, 222c | key file modes, key backup, second rename | yes: `test/cert/ssh-file.test.ts`; "first deployment makes no backup" included |
| `cert-auto-renew/tests/crB-workflow.test.ts` | CR-TC-065/066, CR-TC-081/082 | the fault is injected into the key upload, which no longer exists | yes: `test/cert/deploy.test.ts` (a failed host keeps the previous version current) |
| `local-cert-deploy/tests/LCD-extra.test.ts` | "second rename fails … key backup 0600" | one rename only, no key | yes: `test/cert/ssh-file.test.ts` |
| `local-cert-deploy/tests/LCD-main.test.ts` | LCD-B5 (bad mode; key path equals certificate path) | removed fields. Note defect D-CSR-2 in the report about the second one | `test/cert/deploy.test.ts` for other invalid values |
| `local-cert-deploy/tests/LCD-main.test.ts` | LCD-E2, E4/E5, E6 | they expect two uploads per host (certificate and key); now one. Behaviour under test still applies | yes: `test/cert/deploy.test.ts` |
| `password-protection/tests/partD-cert.test.ts` | PW-TC-141, 170, 171, 172, 173 (CR-TC-180..182) | stored private keys and the "old keys unreadable" notice are removed; 173 expects the key file on the host | the removed behaviour needs none |
| `password-protection/tests/partD-ui.test.tsx` | PW-TC-170 | same | `test/cert/app-key.test.ts` (key-unreadable run: abandon only) |
| `cert-auto-renew/tests/crA-verify.test.ts` | CR-TC-038 | message now says "certificate signing request", not "private key" | yes: `test/cert/csr.test.ts` |
| `ui-adjustments-2/tests/A-chain.test.ts` | UA2-A-203 | the text search for "pasted" now matches a comment about pasted input | behaviour (no chain-check section) has no project test |
| `cert-auto-renew/tests/crA-key.test.ts`, `crA-keyspy.test.ts` | key generation cases | the app no longer generates keys | not needed |
| `ui-adjustments-3/tests/U-ui.test.tsx`, `ui-adjustments-5/tests/U3-ui.test.tsx`, `ui-adjustments-6/tests/P-ui.test.tsx` (and their earlier adapted copies) | cases using "Private key path" or "Key file mode" | replaced by the copies in `user-csr/tests/adapted/` | `test/ui/cert-tabs.test.tsx` |

Suites that start a reissue without a CSR (`crA-*`, `crB-*`, `crC-*`, `E-*`, `M-*`, `W-*`, `LCD-*`) cannot run unchanged. Their behaviour mostly still applies, so they are not listed as obsolete; they run through `user-csr/tests/adapted/CSR-shim.sh`, which changes a scratch copy only.
