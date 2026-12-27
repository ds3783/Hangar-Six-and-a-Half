# Design: deploy the local certificate as a separate action

## 1. Scope

Reissue ends when the certificate is stored. The Run tab shows the newest stored certificate of the configured domain and can deploy it to all deployment targets. Reminders, the "current" rule, retention, the deploy steps on a host and the stored configuration do not change.

## 2. Reissue run

- After CNAME cleanup the run goes to `DONE`. The `deploy` step leaves the step list and `preflight` no longer requires targets or checks the host list.
- A stored state `DEPLOYING` or `DCV_CLEANED` (cleaned up, deployment not started) is read as `DONE` (in `Workflow.load`, with `failure` cleared). Nothing is written at start and no host is contacted. The new code never stores `DCV_CLEANED`. Other old states continue and end at `DONE`.
- `retryHost` no longer works on a run.

## 3. Deployment

### 3.1 Record

No new file. The per-host results are stored in `hosts` of the version's `meta.json`, which already holds `status`, `at` and `tls`; the entry also gets `steps` and `error` (both optional), so the page can show what it shows today. Results belong to a version by construction, and installations that exist today show their results without conversion. A failure to write a result is reported, not ignored as today.

### 3.2 Entry and execution

- "Newest" is the last version folder of the domain that has a `meta.json` file. A folder without one is an incomplete save. If the newest `meta.json` cannot be read, the error is shown and nothing older is offered.
- `deploy { version }`: the version must still be the newest, else it is refused and the page reloads. After the checks pass, it removes the version's previous host results and processes every configured target, one at a time, including hosts that succeeded before.
- `retryHost { version, hostId, force }`: one host, as today; also only for the newest version. Results of an older version are not shown once a newer one is stored.
- The existing `deployToHost` and `deployOne` are used unchanged, including the confirmation check.
- When every configured target is `ok`: `setCurrent`, `prune`, expiry check, as `finish` does today. This is evaluated at the end of every execution. `deploy` is always available while nothing executes.
- At most one deployment executes; a second call is refused. It uses the existing entry queue and session hold, with its own key in the running map, so it does not block a reissue and a reissue does not block it. It keeps the version and domain it started with.
- Checks before it starts: the wildcard name and the target settings are valid, at least one target exists (else a message says to add one; no result, current mark or old version changes), every target host is in the inventory. No credential or account value is read and no API client is built. No expiry check.
- After a restart nothing runs by itself. Hosts without a result are shown as not deployed.

### 3.3 Host removal

The guard refuses a configured target while a deployment executes, or while any configured target has a `failed` result for the newest version. It no longer depends on the reissue run. Because only configured targets count, the user can always release it: untick the failed target and save. A newer stored certificate also releases it.

## 4. IPC and page

- New `getCertificate` (certificate id, date stored, expiry, host results, executing, current; or nothing), `deploy`, `retryHost` with the new payload, event `deployProgress`. All use the existing wrapper. No key material is returned.
- Run tab: one certificate card with Deploy and the existing host result cards; no card and no Deploy when nothing is stored. The text "finished, certificate deployed" becomes "finished, certificate stored". `ui/types.ts` follows.

## 5. Impact, compatibility, risks

- `workflow.ts`, `store.ts`, `index.ts`, `ui/Page.tsx`, `ui/types.ts`, `README.md`, tests. `adapters/ssh-file.ts`, `reminder.ts` and `config.ts` are unchanged.
- No new data format. Downgrade: the old version ignores the two added result fields and shows an old `DEPLOYING` run as such again.
- Deploy has no expiry check, as the deploy step today; the page shows the expiry date.

## 6. Tests

- Reissue: no SSH connection; starts without targets.
- Old `DEPLOYING` and `DCV_CLEANED` runs: not active, no connection, certificate shown with its results.
- Deploy: no API request without credentials; one failure and retry; current and prune only when all are verified; deploy again replaces all results; newer version hides old results; no target changes nothing; second call refused; stale version refused; no automatic continuation after restart; removal guard during execution and with a failed host, released by unticking it.
- Card: newest only; nothing stored; no key text in answers.
