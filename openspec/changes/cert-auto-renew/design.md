# Design: cert-auto-renew

Basis: `architecture.md` section 7 and 8, `README.md` "Security rules", `proposal.md` of this change, and the `design.md` of `architecture-scaffold`, `basic-ui` and `password-protection`. Depends on all three.

Naming: the tool id is `cert` (`src/tools/cert/`). The flow is a manually triggered **reissue**; "auto-renew" in the change name does not mean unattended scheduling, which stays a non-goal (`architecture.md` 1.2).

## 1. Namecheap API findings

### 1.1 How these were obtained (read this before relying on them)

The official method pages refuse automated requests (HTTP 403 for every page, checked in this session), so the architect could not read the pages directly. The statements below come from search-engine extracts of those official pages, restricted to the `namecheap.com` domain. The parameter tables and response-field tables were visible in the extracts; the example XML responses were **not** (the extracts showed them with empty values). Every item marked "unverified" must be settled by the sandbox task in section 1.4 before the parser is written.

Pages:

- reissue: https://www.namecheap.com/support/api/methods/ssl/reissue/
- getInfo: https://www.namecheap.com/support/api/methods/ssl/get-info/
- activate: https://www.namecheap.com/support/api/methods/ssl/activate/
- editDCVMethod: https://www.namecheap.com/support/api/methods/ssl/editdcvmethod/
- Intro (allowlist, access conditions): https://www.namecheap.com/support/api/intro/
- Error codes: https://www.namecheap.com/support/api/error-codes/

### 1.2 Answers to the two questions in the proposal

**Can `getInfo` return the certificate content with a parameter? Yes, per the documented parameter table.**

| Parameter | Required | Documented meaning |
|---|---|---|
| `CertificateID` | Yes | Unique ID of the SSL certificate |
| `Returncertificate` | No | Flag for returning the certificate in the response |
| `Returntype` | Required when `Returncertificate` is true | `Individual` (X.509) or `PKCS7` |

- The page is internally inconsistent: the parameter table says `Returncertificate`, the note under `Returntype` calls the same flag `Returncert`. The client sends `Returncertificate` (the table name). This is open item 5 of `architecture.md` section 10 and stays unverified until the sandbox call.
- Documented response fields: `Status`, `StatusDescription`, `Type`, `Issuedon`, `Expires`, `ActivationExpireDate`, `OrderID`, `ReplacedBy`, `SANSCount`, and a `Provider` sub-node.
- Unverified: the names of the response elements that carry the certificate and the intermediate certificates when `Returncertificate=true`.

**Where does the DCV CNAME come from? From the `reissue` response, not from `getInfo`.**

- `reissue` and `activate` accept `DNSDCValidation` (boolean): "sets all domains in certificate requested domains to be validated through CNAME DCV".
- Their response tables list: `DNSDCValidation` with attribute `ValueAvailable` (whether CNAME DCV was set for at least one domain), `HostName` (left / alias part of the CNAME record) and `Target` (right part).
- The `reissue` response also carries `ID`. The page states that reissuing changes the Namecheap certificate ID, so the ID that later calls must use is the one returned here.
- The `getInfo` response-field list contains no DCV field. The proposal's wording "from the response/`getInfo`" must therefore be read as: from the `reissue` response.
- `editDCVMethod` (`CertificateID`, `DCVMethod`; for a wildcard certificate the value for DNS validation is `CNAME_CSR_HASH`) returns `HostName` and `Target` again. The page says it works only while the certificate's `getInfo` status is `PURCHASED` (reissue or activation started, not yet issued) and may be used as a retry by setting the method that is already set. This is the only documented way to read the CNAME values again after the `reissue` response is lost.
- `activate` is not called by this tool. It applies to a newly purchased, not yet activated certificate; an existing certificate is replaced through `reissue`. Its page was checked only because it documents the same DCV fields.

Other documented facts used below: only allowlisted IPv4 addresses may call the API; HTTP file validation is not available for wildcard certificates; relevant error codes are `2011294` (invalid `CertificateID`), `2013900` (invalid `DNSDCValidation`), `3022296` (failure retrieving DNS DCV details).

### 1.3 Unverified items

| # | Item | Why it matters |
|---|---|---|
| U1 | Exact XML structure of the `reissue` response: where `ID`, `HostName`, `Target` sit, and whether `HostName` is a full name or relative to the domain | Parser; the name written to Cloudflare |
| U2 | `Returncertificate` vs `Returncert`; element names of certificate and intermediates in `getInfo` | Download step |
| U3 | Exact `Status` strings before and after issuance (`PURCHASED` is documented as the pending state; the issued value is assumed to be `ACTIVE`) | Poll termination |
| U4 | Whether the old certificate's `ReplacedBy` is filled as soon as `reissue` is accepted | Crash recovery in section 3.2 |
| U5 | Which contact parameters `reissue` still requires (the change log says several became optional) | Request building |
| U6 | Whether the sandbox ever moves a reissued certificate to the issued state | Whether the download step can be tested outside production |
| U7 | Whether the API accepts the parameters as an HTTP POST form body | Keeping the API key out of URLs |
| U8 | Whether the previous certificate is revoked when the reissued one is issued, and how soon | How long hosts may keep the old certificate after issuance |
| U9 | API endpoint URLs for sandbox and production | Configuration defaults |
| U10 | Whether a certificate issued from a CSR whose only name is `*.<domain>` also lists the bare domain | A missing bare domain is a warning, not a failure (section 3.3 step 5), so this does not block a run; it tells the owner whether the bare domain is covered |
| U11 | Whether the intermediates returned by `getInfo` lead to a root in the trust store used in section 3.3 step 5 | If not, validation fails after the reissue has already been sent. Unverified, with no verification step before the first production run: the chain check on a pasted chain was removed by change `ui-adjustments-2`. The first real run answers it; if the chain is not trusted the run stops at the download verification, nothing is deployed and the servers keep the old certificate |

### 1.4 Required first task

Before any parser or state-machine code: with the sandbox account, call `getInfo` (with and without the certificate flag), `reissue` with `DNSDCValidation=true`, and `editDCVMethod`; save each raw XML response as a test fixture with account names, IDs, domains and hashes replaced by fabricated values; record the answer to U1 to U10 in this file (U11 cannot be answered this way, see its row). If U6 turns out to be "never issued", the download and validation steps are tested only against fixtures and that limit is reported to product.

Fallback when no sandbox credentials are available during development (product decision): fixtures are written by hand from the documentation's field tables, each one carries the marker `unverified` in its file header, and the test report lists them as not real responses. Two rules then apply:

- Parsers fail with an explicit error on any structure they do not recognise (missing element, unexpected nesting, empty value). They never substitute a default. A wrong guess in a hand-written fixture then shows up as a visible failure on the first real call, not as a wrong record or a wrong certificate ID.
- The manual production run is not started until every `unverified` fixture has been replaced by a captured response and U1 to U10 are answered; U11 stays unverified until that run. Until then this change is "implemented against assumed response shapes", and product states it that way.

## 2. Components (`src/tools/cert/`)

| File | Responsibility |
|---|---|
| `index.ts` | `ToolModule`: declares secret slots, registers IPC handlers, starts the expiry check |
| `workflow.ts` | State machine and its persistence; exported `startRun()` / `resumeRun()` callable without IPC (for a later scheduler) |
| `namecheap.ts` | Request building, XML parsing, error mapping |
| `cloudflare.ts` | DNS record find / create / delete |
| `csr.ts` | Key pair and CSR generation, certificate validation |
| `store.ts` | Local certificate versions (`architecture.md` 7.5) |
| `adapters/ssh-file.ts` | The one deployment adapter of v1 |
| `config.ts` | Tool configuration and per-host deploy targets |
| `ui/` | Run page, configuration page. `ui/types.ts` repeats the view types it needs, because renderer code may not import from main-process files (import boundary of the scaffold) |

New dependencies and why:

- `fast-xml-parser`: the Electron main process has no XML parser. Extracting fields with regular expressions is rejected as fragile on nested and repeated elements.
- `node-forge`: used only to build and sign the PKCS#10 CSR. Node's `crypto` generates the key pair and validates certificates but cannot create a CSR. Calling the system `openssl` binary is rejected: it is a platform dependency, differs between LibreSSL and OpenSSL, and would require passing the private key to a child process.

HTTP uses the `fetch` built into the Electron main process. No HTTP client library.

## 3. Workflow

### 3.1 States

Extends `architecture.md` 7.2 with the steps the proposal adds (validation, CNAME cleanup, service reload).

| State | Entered when | Side effect of the step that leads here |
|---|---|---|
| `IDLE` | No active run | - |
| `CSR_GENERATED` | Key and CSR stored locally | Local files only |
| `REISSUE_SENDING` | Intent recorded, request about to be sent | None yet |
| `REISSUE_REQUESTED` | New certificate ID and CNAME name / target stored | Namecheap reissue accepted |
| `DCV_WRITTEN` | Cloudflare record id stored | CNAME exists |
| `ISSUED` | `getInfo` reports the issued status | - |
| `DOWNLOADED` | Certificate and chain validated and stored | Local files only |
| `DCV_CLEANED` | Validation CNAME deleted | Record removed |
| `DEPLOYING` | Per-host work started | Remote changes |
| `DONE` | Every target host verified | Current-version pointer moved |
| `ABANDONED` | The owner abandoned the run from any state before `DONE` | Validation CNAME created by this run deleted |

`DONE` and `ABANDONED` are the two terminal states.

### 3.2 Persistence and the non-repeatable step

- Run state is one JSON file per run under `userData/cert/runs/`, written with the atomic JSON store helper **before** a side effect (intent) and **after** it (result). A second run cannot start while one is not `DONE` or `ABANDONED`.
- Every entry point that starts or continues execution (`startRun`, `resumeRun`, `retryStep`, `retryHost`, `sendReissue`, `keepWaiting`, `retriggerValidation`, `retryCleanup`, `abandonRun`) goes through one serialized queue in the main process, and the run is marked busy inside that queue before the entry point returns. Two calls that arrive together (a double click, two windows) can therefore never both pass the "no active run" or "run is not busy" check; the second one is rejected. The page disabling its buttons is not the guarantee.
- `reissue` must not be sent twice for one run. On resume in `REISSUE_SENDING` the workflow does not resend. It calls `getInfo` on the old certificate ID:
  - `ReplacedBy` present: the request was accepted. Take the new ID from it, then call `editDCVMethod` with `CNAME_CSR_HASH` on the new ID to obtain `HostName` and `Target`, and continue to `REISSUE_REQUESTED`.
  - `ReplacedBy` absent: treat the request as not accepted and show the owner both facts with two explicit actions, "send reissue" and "abandon run". The workflow does not decide this alone, because U4 is unverified.
- The new certificate ID is written to the tool configuration as "pending" at `REISSUE_REQUESTED` and becomes the current ID at `DOWNLOADED`. Resuming a run that already has a new ID writes it to the configuration again if it is missing there (a crash can fall between the two writes). A new run reissues the pending ID when one is stored, not the current ID, because Namecheap has replaced the current one; the start dialog says which ID is used. Whether Namecheap accepts a reissue of a certificate that is still pending is unverified and is answered together with U4.
- Every step from `REISSUE_REQUESTED` onward is safe to repeat: the Cloudflare write is find-then-create, polling and download are reads, cleanup deletes by stored record id, deployment is per host.

### 3.3 Step details

1. **Key and CSR.** RSA 2048 key from Node `crypto`. CSR subject common name is the configured wildcard name and must start with `*.`; this is validated before anything is generated. The private key goes straight into the encrypted store (section 6); it is never written unencrypted and never leaves the main process.
2. **Reissue.** Parameters: old `CertificateID`, the CSR, `DNSDCValidation=true`, plus whatever U5 requires. Parse `ID`, `HostName`, `Target`. If `ValueAvailable` is not true or either value is empty, the step fails visibly; it does not continue with an empty record.
3. **Write CNAME.** Section 4. `Target` is used exactly as returned (`architecture.md` 7.3).
4. **Poll.** `getInfo` on the new ID every 30 seconds for 5 minutes, then every 2 minutes, for 60 minutes in total. On timeout the run stays in `DCV_WRITTEN`, the CNAME is kept, and two actions are offered. "Keep waiting" starts a new 60-minute window with the same schedule. "Re-trigger validation" calls `editDCVMethod` with the same method; if the returned `HostName` or `Target` differs from the stored one, the stored values are replaced, the record this run created is deleted by its stored id, the new record is written through the find-then-create sequence of section 4, and the new id is stored. Status comparison is case-insensitive; any status that is neither pending nor issued stops polling with the raw `Status` and `StatusDescription` shown. Two rules for continuing: a resume after the stored window has passed starts a new window (it never fires the missed polls one after another); and whenever polling starts while the run has no stored record id, the find-then-create sequence of section 4 runs first, so a failed or interrupted rewrite of the record cannot leave the run waiting without a CNAME.
5. **Download and validate.** `getInfo` with `Returncertificate=true`, `Returntype=Individual`. Using Node `crypto.X509Certificate`, all of these must hold or the step fails and nothing is stored as current: the certificate's public key matches the generated private key; its names include the configured wildcard name; it is within its validity period; the intermediates are first put in order by matching each certificate's issuer to the next one's subject (the order in the response is not relied on, U2); each certificate in the chain is issued by the next one, checked by issuer name **and** by verifying the signature with the issuer's public key; the last intermediate is issued by a root in the trust store, checked the same way. The trust store is the root list built into the runtime (`tls.rootCertificates`) and is a parameter of the validation function, so tests pass their own roots. The operating system's keychain is not consulted: the runtime has no stable API for it, and a root that only this computer trusts is not evidence that the deployed hosts' clients will accept the chain. A certificate that does not list the bare domain passes with a warning shown on the run page and recorded in `meta.json` (U10). `fullchain.pem` is the leaf followed by the intermediates in order, without the root.
6. **Clean up CNAME.** Delete the record this run created, by its stored id. A record that already existed and was reused is left in place. A failure here is reported and retryable but does not block deployment.
7. **Deploy, reload, verify.** Section 5.

### 3.4 Namecheap client rules

- Global parameters `ApiUser`, `ApiKey`, `UserName`, `ClientIp`, `Command` on every call. `ClientIp` is the allowlisted IPv4 from the tool configuration.
- Parameters are sent as a POST form body if U7 confirms it; otherwise as a query string. In both cases the client logs only the command name, the certificate ID and the outcome. The request URL and body are never logged, and the API key is registered with the redactor.
- A response whose `Status` attribute is not `OK` is mapped to a typed error carrying the Namecheap error number and text.
- Calls go out directly from this computer, so its public IPv4 address must be on the Namecheap allowlist. Routing the calls through another host is not part of this change.

## 4. Cloudflare

Documentation read directly in this session:

- Create: https://developers.cloudflare.com/api/resources/dns/subresources/records/methods/create/
- List: https://developers.cloudflare.com/api/resources/dns/subresources/records/methods/list/
- Delete: https://developers.cloudflare.com/api/resources/dns/subresources/records/methods/delete/
- Token permissions: https://developers.cloudflare.com/fundamentals/api/reference/permissions/
- Limits: https://developers.cloudflare.com/fundamentals/api/reference/limits/

Design:

- Authentication: `Authorization: Bearer <token>`. The token needs `DNS Write` on the one zone. The zone id is entered in the tool configuration, so the token needs no zone-listing permission.
- Record name: Cloudflare expects the complete name including the zone. The zone name is the configuration field `zoneName`; the wildcard name must belong to it. If the `HostName` from Namecheap does not already end with the zone name, the zone name is appended; a trailing dot is removed (depends on U1).
- Find: `GET /zones/{zone_id}/dns_records` with `type=CNAME` and `name.exact=<full name>`.
  - No record: create.
  - Record with the same content: reuse it. The run stores the id together with `createdByRun: false`; a record the run creates is stored with `createdByRun: true`.
  - Record with different content: fail and show both values. The tool does not overwrite a record it did not create.
- Create: `POST /zones/{zone_id}/dns_records` with `type: "CNAME"`, `name`, `content` (the target), `ttl: 60`, `proxied: false`, and a `comment` marking it as created by this tool. `proxied: false` is required: a proxied record does not answer as a CNAME (`architecture.md` 7.3).
- Delete: `DELETE /zones/{zone_id}/dns_records/{id}`, only for a stored id with `createdByRun: true`. This applies to cleanup, to abandon and to the rewrite after "re-trigger validation".
- A response with `success: false` is mapped to a typed error with Cloudflare's code and message. HTTP 429 stops the step and is retryable; the documented global limit (1,200 requests per five minutes) is far above this tool's handful of calls.
- The documentation does not state what happens when an identical record is created twice; the find-first sequence makes the question irrelevant.

## 5. Deployment

### 5.1 Configuration (in the tool, not in the core host record)

Per target host, keyed by host id: `certPath` (receives the full chain), `keyPath`, optional file `owner`, `group`, `mode` (key default `0600`), and a list of `services`. Each service has a `kind` (`nginx`, `shadowsocks`, `trojan`), an optional pre-check command, a reload-or-restart command, a status command, and an optional `tlsEndpoint` (`address`, `port`, `serverName`).

- Defaults per kind are offered in the UI (for `nginx`: pre-check `nginx -t`, reload command; for the other two a restart command, because they do not reload certificates in place), but the stored commands are what runs.
- A service is acted on only if it is listed for that host. A host with no services only receives the files.
- Paths must be absolute and are single-quote escaped when placed into a remote command. Commands are owner-entered configuration. Before the first deployment to a host the page shows that host's paths and commands in full and the owner confirms; the configuration stores a SHA-256 digest of the confirmed text per host. The deploy step for a host is blocked while the digest of its current configuration differs from the confirmed one, so any later edit requires a new confirmation. The check is made in the main process when the deploy step starts.
- While a run is not terminal, saving the configuration does not change the wildcard name, the zone name, the zone id or the certificate IDs; those are taken from the stored configuration. Targets and commands may be edited (a failed host often needs it) and then need a new confirmation.
- A target host that no longer exists in the host inventory is a configuration error shown before the run starts. While a run is not terminal, the tool's removal guard (`hosts.addRemovalGuard`, scaffold design 6.3) refuses removal of its target hosts.
- The deployment account needs write access to the certificate directory and non-interactive permission to run exactly the configured commands. The tool never sends a sudo password.

### 5.2 Per-host sequence (`ssh-file` adapter)

1. Upload the full chain and the key over SFTP from memory to temporary names in the **same directory** as the targets, created with the final mode, then set owner and group if configured. If setting owner or group fails, the host fails here, before anything is replaced.
   If either upload fails, the temporary files are removed and neither target is touched.
2. Copy the current files to backup names next to them (the key's backup with mode `0600`). The backups are rewritten on every run. On a first deployment, where no current files exist, there is nothing to back up and "restore" below means removing the new files.
3. Rename the temporary files over the targets (a rename within one directory replaces the file in one step). If the second rename fails, the first target is restored from its backup so both old files are in place.
4. For each configured service in order: run the pre-check if present; if it fails, restore both files from the backups and mark the host failed without reloading. Otherwise run the reload-or-restart command.
5. Verify each service: the status command must exit 0, and where a `tlsEndpoint` is configured, a TLS handshake from this computer must present a certificate whose SHA-256 fingerprint equals the new certificate's. The handshake is retried for up to 15 seconds before it counts as failed, because a restarted service needs a moment before it listens again; a different fingerprint after that time, or no connection, is a failure. For a host reached through a jump host the handshake is skipped, because this computer has no direct route to it; the result for that service is recorded and displayed as "TLS not checked", and the host counts as verified on the status command alone.
6. If a service fails to come up after the reload, restore the backups, run the reload-or-restart command again, and mark the host failed. The host is left serving the previous certificate, not a broken state.

- Hosts are processed one at a time. The result of every numbered step is stored per host. A failed host can be retried alone; hosts already verified are skipped unless the owner forces a redeploy.
- A service is reloaded only on a host whose files were replaced in this run.
- The run reaches `DONE` only when every target host is verified. Until then the previous local certificate version is kept and remains the "deployed" reference for the expiry reminder.
- The workflow takes a `session.hold()` (see `password-protection` design) while it is executing steps, and releases it whenever execution stops: on completion, on a failed step, on the polling timeout, on abandon. Each owner-initiated start, resume, retry or "keep waiting" takes a fresh hold. A run that is paused waiting for the owner holds nothing.
- Abandon: stops execution, deletes the validation CNAME whose id this run stored (if any), and marks the run `ABANDONED`. If the reissue was already accepted, the pending certificate ID stays in the tool configuration, because Namecheap has already replaced the old ID.

## 6. Local store

Layout as in `architecture.md` 7.5 under `userData/cert/certs/<domain>/<issued-at>/`, with one change: the private key file holds the key encrypted through `ToolContext.cipher` (the password-bound cipher once `password-protection` is in place), not as a readable PEM, file mode `0600`.

After a password reset the data key is gone, so every stored private key is unreadable. Consequences, all detected by a failed decrypt and shown as a notice, never as a silent fallback:

- A new run generates a new key as it always does, and is unaffected.
- A run that was in progress (its key already generated) cannot complete. Resuming it shows the notice and offers only "abandon"; the owner then starts a new run.
- The current version can no longer be pushed to a failed or new host until the next run produces a new certificate. `meta.json` and the expiry reminder keep working. `meta.json` holds certificate ID, validity dates, fingerprint and the deployment result per host; it contains no secret and is readable while the app is locked.

Versions are never overwritten. Versions older than the previous one are deleted only after a run reaches `DONE`.

## 7. Expiry reminder

At app start and then once every 24 hours, read `meta.json` of the current version. With 30 days or fewer left (30 included), and also after expiry (labelled as expired): one system notification per day and tray state `warning`. "Per day" uses the local-time day boundary; the date of the last notification is persisted so a restart does not repeat it. The clock is injected for tests. This reads no secret and works while locked. With no certificate stored, nothing is shown.

## 8. IPC

All `requires-unlock`. Action names are a single segment, so the full channel is `tool:cert:<action>`: `getConfig`, `setConfig`, `confirmHostCommands`, `getRun`, `startRun`, `resumeRun`, `retryStep`, `retryHost`, `sendReissue`, `keepWaiting`, `retriggerValidation`, `abandonRun`, `retryCleanup` (delete the validation CNAME again after a failed cleanup, also on a finished run); event `runProgress`. (The `precheckChain` action was removed by change `ui-adjustments-2`.) The tool keeps its files under `ToolContext.dataDir` (`userData/cert/`), which the registry provides per tool.

The run page offers `sendReissue` and `abandonRun` when the reissue state is undetermined (section 3.2), `keepWaiting` and `retriggerValidation` after a polling timeout (section 3.3 step 4), and `abandonRun` in every non-terminal state.

Responses contain step names, statuses, timestamps, the CNAME name and target, fingerprints and redacted error texts. They never contain the private key, the CSR's key material, API keys or tokens. Secret slots declared by the tool: `cert.namecheapApiKey`, `cert.cloudflareToken`.

Handlers are thin wrappers around the exported functions of `workflow.ts`.

## 9. Tests

Namecheap and Cloudflare are replaced by a local HTTP server serving the fixtures from section 1.4; SSH targets are in-process `ssh2` servers. No test contacts a real service.

- Full run from `IDLE` to `DONE` with two hosts.
- Kill-and-resume at every state; in particular a resume from `REISSUE_SENDING` asserts that the mock received exactly one `reissue` request in total.
- `reissue` response without CNAME values fails the step.
- Existing CNAME with different content fails; with identical content is reused and is still present after cleanup and after abandon; a record the run created is deleted by both.
- Poll timeout leaves the run waiting with the CNAME in place; "keep waiting" polls for another 60 minutes (fake clock); "re-trigger validation" with a changed target deletes the old created record and writes the new one; an unexpected status stops polling.
- Validation rejects: a certificate for another key, a certificate without the wildcard name, an expired certificate, a chain in which one link's signature does not verify against the next, a chain ending in a root that is not in the injected trust store. A certificate without the bare domain passes and records a warning.
- Parsers: each fixture with one required element removed produces an explicit error, not a default value.
- Command confirmation: an unconfirmed host, and a host whose commands changed after confirmation, are not touched by the deploy step (assert the mock server received no connection).
- Owner or group change fails: neither target file is replaced. Jump-host target: no TLS handshake is attempted and the result says "TLS not checked".
- After a reset (cipher with a new key): resuming an in-progress run offers only abandon; a new run completes.
- Deployment: pre-check failure restores the old files and sends no reload; a service that is down after reload triggers restore and marks the host failed; a wrong served fingerprint marks the host failed; retrying one host does not touch the other; a host without `shadowsocks` configured receives no shadowsocks command (assert on the command log of the mock server).
- Logs of a full run contain neither the API key, the token, any PEM block, nor a URL with credentials.
- Expiry reminder: 31 days left is silent, 29 days notifies once per day.

A run against real services needs the owner's credentials and real hosts; it is a manual test outside the automated suite.

## 10. Compatibility and rollback

New files only, under `userData/cert/`. Rollback of the code is reverting the commits. A reissue that was already sent cannot be undone: the certificate ID has changed at Namecheap, and the pending ID stored in the tool configuration must be kept even if the code is rolled back.

## 11. Risks

| Risk | Handling |
|---|---|
| Namecheap response shapes differ from the documentation extracts | Section 1.4 runs first; parsers are written against captured fixtures |
| Old certificate revoked soon after reissue (U8) | Deploy immediately after issuance; the UI shows undeployed hosts prominently; answer U8 in the sandbox task or from Namecheap support |
| Issuer change from Sectigo to SSL.com changes target domains or response format (`architecture.md` 7.3, open item 6) | Target used as returned; no issuer-specific value in code |
| Wildcard private key reaches a wrong host | Mandatory host key fingerprint check in the `ssh` service |
| Reload breaks a service | Pre-check, backups, automatic restore, per-host status check |
| Reissue does not extend the purchased subscription period | Out of scope; when the subscription itself ends, a renewal at Namecheap is a manual action |
