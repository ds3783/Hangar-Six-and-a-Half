## ADDED Requirements

### Requirement: Sandbox fixtures first
Fixtures SHALL contain only fictional account names, certificate ids, domains, IPs and hashes. Real sandbox capture requires owner-provided sandbox credentials and an allowlisted IPv4 and is a manual task (skipped without them). Without it, fixtures are hand-built from Namecheap documentation examples, marked "unverified, not a real response" in the test report, and design.md section 1.3 items stay open.

#### Scenario: Fixtures exist
- **WHEN** parser tests run
- **THEN** with sandbox credentials they read real captured fixtures; without them they read documentation-example fixtures and the test report contains the text "unverified, not a real response"

### Requirement: Local key and CSR
The tool SHALL generate an RSA 2048 key and a CSR locally for the configured wildcard name (which must start with `*.`); only the CSR leaves the machine. The private key SHALL be stored encrypted with the password-bound cipher, mode 0600, and never written unencrypted.

#### Scenario: CSR local only
- **WHEN** a renewal starts
- **THEN** no request contains the private key

#### Scenario: Non-wildcard name
- **WHEN** the configured name does not start with `*.`
- **THEN** the run does not start

### Requirement: Reissue is never sent twice
The run state SHALL be persisted before and after each side effect. If the app stops after the intent to reissue was recorded and before the result, resuming SHALL NOT resend; it checks the old certificate's replacement; if undetermined it asks the user to choose "send reissue" or "abandon".

#### Scenario: Restart before result
- **WHEN** the app restarts in the reissue-sending state
- **THEN** no reissue call is made automatically

#### Scenario: Replacement found
- **WHEN** the old certificate shows a replacement
- **THEN** the new certificate id is adopted and the run continues

### Requirement: DNS validation record
The CNAME target SHALL come from the reissue response and be used as returned; the name SHALL come from the response and be completed to a full domain name (zone name appended) when it is relative. The Cloudflare record SHALL be DNS-only (proxied=false), TTL 60, in the configured zone id. The tool first looks up an exact-name CNAME: none -> create; same content -> reuse; different content -> fail showing both and never overwrite. It deletes only the record whose id it stored.

#### Scenario: Create
- **WHEN** no record exists
- **THEN** a CNAME with proxied=false is created and its id stored

#### Scenario: Conflict
- **WHEN** a record with the same name and different content exists
- **THEN** the step fails and nothing is overwritten

#### Scenario: Missing reissue values
- **WHEN** the reissue response has no HostName or Target
- **THEN** the step fails and no record is written

### Requirement: Waiting for issuance
Polling SHALL run every 30 s for 5 minutes then every 2 minutes, 60 minutes in total. On timeout the run stays waiting with "keep waiting" and "re-trigger validation" actions and the CNAME is kept. A status that is neither pending nor issued stops polling and shows the raw status.

#### Scenario: Timeout
- **WHEN** 60 minutes pass without issuance
- **THEN** the run stays waiting, the CNAME remains, and the two actions are offered

#### Scenario: Unknown status
- **WHEN** Namecheap returns an unexpected status
- **THEN** polling stops and the raw status text is shown

#### Scenario: Network failure while polling
- **WHEN** one poll fails because of a network error
- **THEN** the wait does not end; the next poll runs on schedule and the 60-minute window continues

### Requirement: Download and verification
The certificate SHALL be fetched with getInfo returning the certificate. Before it is stored as current it SHALL pass: public key matches the private key; names include the configured wildcard name (coverage of the bare domain is reported as a warning, not a failure); within validity; each certificate in the chain is issued by the next. The fullchain is leaf plus intermediates in order.

#### Scenario: Normal issuance
- **WHEN** the certificate is issued and valid
- **THEN** it is stored and the temporary CNAME is deleted

#### Scenario: Mismatch
- **WHEN** the certificate does not match the key
- **THEN** nothing is stored as current and distribution does not start

#### Scenario: Wrong name, expired or broken chain
- **WHEN** the certificate lacks the wildcard name, is outside validity, or the chain does not link
- **THEN** verification fails and distribution does not start

#### Scenario: Cleanup failure
- **WHEN** deleting the CNAME fails
- **THEN** a warning is shown, it is retryable, and deployment continues

### Requirement: Per-host deployment configuration
Deployment settings SHALL live in the cert tool's configuration keyed by host id: certificate path (receives the full chain), key path, optional owner/group/mode (key default 0600), and services (kind nginx, shadowsocks or trojan, optional pre-check, reload-or-restart command, status command, optional TLS endpoint). Paths are absolute. Commands are shown in full before the first run against a host.

#### Scenario: Relative path
- **WHEN** a certificate path is relative
- **THEN** the configuration is rejected

### Requirement: Distribution
Per host the tool SHALL upload cert and key to temporary names in the target directory with final modes, copy the current files to backups (key backup mode 0600), then rename both over the targets. If the second rename fails the first SHALL be restored so both old files remain. Hosts are processed one at a time; each host's step results are stored and a failed host can be retried alone.

#### Scenario: Key upload fails
- **WHEN** the cert uploaded but the key upload fails
- **THEN** neither target file is replaced

#### Scenario: Second rename fails
- **WHEN** the cert rename succeeds and the key rename fails
- **THEN** the cert is restored and both old files are in place

#### Scenario: One host fails
- **WHEN** a host fails
- **THEN** other hosts are unaffected and that host can be retried alone

#### Scenario: Permissions
- **WHEN** files are uploaded
- **THEN** the key is 0600 and the backup of the key is 0600

### Requirement: Service reload and restore
Only services listed for a host that received files in this run are acted on. Order: pre-check (if it fails, restore both files and mark the host failed without reloading), reload or restart, status command exit 0 and, if configured, a TLS handshake presenting the new certificate fingerprint. If a service is not up afterwards, the backups are restored, the reload is run again and the host is marked failed.

#### Scenario: No services
- **WHEN** a host has none configured
- **THEN** only files are replaced and no command runs

#### Scenario: Pre-check fails
- **WHEN** the nginx pre-check fails
- **THEN** both files are restored and no reload runs

#### Scenario: Reload fails
- **WHEN** a service is not up after reload
- **THEN** old files are restored, the host is failed with host and service named

#### Scenario: Fingerprint mismatch
- **WHEN** the TLS endpoint presents a different fingerprint
- **THEN** the host is failed

### Requirement: Run completion and session hold
A run is DONE only when every target host is verified. While steps are executing it SHALL hold the session open (see password-protection); each user-initiated start, resume, retry or keep-waiting takes a new hold, and no hold is kept while the run waits for the user; a second run cannot start until the current is DONE or abandoned.

#### Scenario: Partial
- **WHEN** one host is not verified
- **THEN** the run is not DONE and the previous version remains the deployed reference

### Requirement: Step visibility, retry and abandon
The page SHALL list the steps with status pending/running/ok/failed and a retry action on failed steps; earlier steps are not rerun. An abandon action stops the run and deletes the temporary CNAME recorded by this run.

#### Scenario: Retry
- **WHEN** a step fails
- **THEN** it shows failed with reason and a retry button; earlier steps are not rerun

#### Scenario: Abandon
- **WHEN** the user abandons a run
- **THEN** the run stops and its recorded CNAME is deleted

### Requirement: Expiry reminder
The date SHALL come from the current certificate's `meta.json` and work while the app is locked. Reminders: once per day while 30 days or fewer remain (30 included) and after expiry (labelled expired); none when no certificate is stored; the day boundary is local time; the clock is injectable.

#### Scenario: Exactly 30 days
- **WHEN** 30 days remain
- **THEN** a notification is sent

#### Scenario: Twice in a day
- **WHEN** the check runs twice on one day
- **THEN** only one notification is sent

#### Scenario: No certificate
- **WHEN** none is stored
- **THEN** nothing is shown

### Requirement: No secret leakage
Logs, UI and IPC responses SHALL NOT contain Namecheap API keys, the Cloudflare token, SSH keys or passphrases, or private key content, including inside error messages. Namecheap request URLs and bodies are never logged.

#### Scenario: Failed API call
- **WHEN** a Namecheap, Cloudflare or SSH call fails with a message containing a credential
- **THEN** logs and UI show `[REDACTED]`

### Requirement: Chain trust
Certificate verification SHALL also require that the chain ends in a root present in the root list (the runtime built-in root list, Node `tls.rootCertificates`, by default; injectable roots in tests); the chain is accepted when the issuer of its last certificate is in the root list (or the last certificate itself is); otherwise it fails.

#### Scenario: Unknown root
- **WHEN** the chain ends in a root not in the root list
- **THEN** verification fails

### Requirement: Waiting actions
"Keep waiting" SHALL start a new 60-minute polling window. "Re-trigger validation" SHALL call editDCVMethod; if the returned HostName or Target differs from the stored ones, the stored values are replaced and the Cloudflare record is rewritten (the old recorded record is deleted by id, the new id stored).

#### Scenario: Keep waiting
- **WHEN** the user chooses keep waiting after timeout
- **THEN** polling resumes for another 60 minutes

#### Scenario: Re-trigger with changed target
- **WHEN** the response has a different Target on a record the tool created
- **THEN** the CNAME is rewritten with the new target

### Requirement: Ambiguous reissue choice
When the reissue state is undetermined, the page SHALL offer "send reissue" and "abandon"; nothing is sent until one is chosen.

#### Scenario: Send
- **WHEN** the user chooses send reissue
- **THEN** exactly one reissue call is made

#### Scenario: Abandon
- **WHEN** the user chooses abandon
- **THEN** no call is made, the run is abandoned and its CNAME (if any) is deleted

### Requirement: Command confirmation
Before the first run against a host, the configured commands SHALL be shown in full and the user SHALL confirm; the confirmed content is stored as a digest; without confirmation the run does not touch that host. Changing the commands requires reconfirmation.

#### Scenario: Unconfirmed host
- **WHEN** a host's commands are not confirmed
- **THEN** the deploy step for it is blocked

### Requirement: Reused records are not deleted
A CNAME that existed with identical content and was reused SHALL NOT be deleted by cleanup or abandon; only records created by this tool and whose id was stored are deleted.

#### Scenario: Reused record
- **WHEN** cleanup runs after reusing an existing record
- **THEN** that record remains

### Requirement: API error mapping
Invalid Cloudflare token, unknown zone, and Namecheap error responses SHALL map to typed errors with the service's code and message, without credentials.

#### Scenario: Bad token
- **WHEN** Cloudflare answers success=false for authentication
- **THEN** the step fails with the Cloudflare code and message

### Requirement: Reminder while locked or expired
The reminder SHALL fire while the app is locked and after the certificate has expired (labelled expired).

#### Scenario: Locked
- **WHEN** the app is locked and 20 days remain
- **THEN** a notification is sent

### Requirement: Bare domain warning
A certificate that lacks the bare domain SHALL produce a warning and not stop the run.
#### Scenario: No bare domain
- **WHEN** the certificate lacks the bare domain
- **THEN** a warning is shown and the run continues

### Requirement: Deployment edge cases
Setting owner or group that fails SHALL fail that host before any file is replaced. For hosts reached only through a jump host, the TLS fingerprint check is skipped and marked "not checked" instead of failing.

#### Scenario: Owner change fails
- **WHEN** chown fails
- **THEN** the host is failed and no target file was replaced

#### Scenario: Jump-host target
- **WHEN** the TLS endpoint is unreachable from this computer because of a jump host
- **THEN** the check shows "not checked" and the host can still be verified by the status command

### Requirement: Out of scope
The optional egress host for Namecheap calls is out of scope.

#### Scenario: Direct calls only
- **WHEN** the Namecheap client makes a request
- **THEN** it connects directly

#### Scenario: Expired
- **WHEN** the certificate has expired
- **THEN** a notification labelled expired is sent

### Requirement: Ambiguous reissue detection
When no replacement can be detected for the old certificate on resume, the tool SHALL ask the user before sending anything.
#### Scenario: No replacement found
- **WHEN** resuming in the reissue-sending state and the old certificate shows no replacement
- **THEN** the page offers "send reissue" and "abandon" and no request is made until one is chosen

### Requirement: Re-trigger with reused record
When the stored CNAME record was reused rather than created by this tool, a changed HostName SHALL create a new record and leave the reused one untouched; a changed Target at the same HostName SHALL fail with a conflict showing both values (a name cannot hold two CNAMEs and records the tool did not create are never overwritten).
#### Scenario: Reused record then changed host name
- **WHEN** the stored record was reused (not created by this tool) and re-trigger returns a different HostName
- **THEN** a new record is created and the reused record is left untouched

### Requirement: Parser strictness
Parsers SHALL fail with an explicit error on any unrecognised structure (missing element, different nesting, empty value) and SHALL NOT substitute defaults.

#### Scenario: Unexpected XML
- **WHEN** a response lacks an expected element
- **THEN** the step fails with an error naming the element

### Requirement: Relative record name
The Cloudflare record name SHALL be a full domain name; a relative HostName from Namecheap SHALL be completed with the zone name.
#### Scenario: Relative HostName
- **WHEN** Namecheap returns a relative HostName
- **THEN** the Cloudflare record name has the zone name appended

### Requirement: Unverified implementation notice
Before the first production run, unverified fixtures SHALL be replaced with real captured responses and items U1 to U10 filled in; until then the change is reported as "implemented against assumed response shapes".

#### Scenario: Notice
- **WHEN** the change is reported before real captures exist
- **THEN** it is reported as "implemented against assumed response shapes"


### Requirement: Target hosts protected
The cert tool SHALL register a "may this host be removed" check so that hosts that are targets of a running run cannot be deleted.

#### Scenario: Delete running target
- **WHEN** the user deletes a host that is a target of an active run
- **THEN** the deletion is refused

#### Scenario: Commands changed after confirmation
- **WHEN** a host's commands change after confirmation
- **THEN** the digest differs and the host must be reconfirmed before deploy

#### Scenario: Holds per user action
- **WHEN** the run waits for the user and then the user retries
- **THEN** no hold is kept while waiting and a new hold is taken for the retry

### Requirement: Clarifications
Pending status is `PURCHASED` and issued status is `ACTIVE` until sandbox capture (U3) says otherwise, case-insensitive. The 60-minute window is measured from the first poll. Days remaining = floor((notAfter - now) / 24 h); 0 or less means expired. Certificate file mode is 0644 and key 0600. If a later service fails on a multi-service host, files are restored and every service already reloaded on that host is reloaded again, and the host is failed. If deleting the CNAME fails on abandon, a warning is shown and the run is still abandoned. Chain matching requires both the signature check and the issuer name to match. A first deployment to a host without old files makes no backups and, on failure, removes the new files.

#### Scenario: Zero days
- **WHEN** less than 24 hours remain and the certificate has not expired
- **THEN** the reminder is sent with the text "expires today" (not "expired")

#### Scenario: First deployment failure
- **WHEN** deploying to a host without old files fails after upload
- **THEN** the new files are removed

### Requirement: Clarifications 2
Polling includes the attempt at exactly 60:00; an ACTIVE status seen then counts. Backup files keep the mode of their originals except that a private-key backup is always 0600; a configured mode applies to the key file only, and the certificate stays 0644. If deleting the CNAME fails on abandon the user may retry the deletion. Chain-to-root matching uses signature and issuer name as well. The daily reminder rule applies after expiry too. "Keep waiting" restarts the polling rhythm (30 s for 5 minutes, then 2 minutes). A failed pre-check counts as a failure of that service (files restored, no reload). After a failed first deployment removes the new files, no reload is run.

#### Scenario: Poll at the boundary
- **WHEN** ACTIVE is seen at exactly 60 minutes
- **THEN** the run proceeds to download

### Requirement: Serialized run entry points
All entry points that start or continue execution (start, resume, retry, send reissue, keep waiting, re-trigger, retry host, abandon, retry cleanup) SHALL go through one queue, and a run SHALL be registered as executing before the entry point returns; a second concurrent call is rejected. At most one run exists until it is DONE or abandoned.

#### Scenario: Two concurrent starts
- **WHEN** start is called twice at the same time
- **THEN** only one run exists and the reissue endpoint receives one request

#### Scenario: Two concurrent send-reissue calls
- **WHEN** send reissue is called twice at the same time
- **THEN** the endpoint receives one request

### Requirement: Pending certificate id
When a pending certificate id exists (reissue accepted but not downloaded), a new run SHALL use it for reissue and tell the user which id is used. A missing pending id is rewritten to the configuration when a run resumes.

#### Scenario: After abandon
- **WHEN** a run was abandoned after reissue was accepted and a new run starts
- **THEN** the new run uses the pending id

### Requirement: Record present before polling
When polling starts with no stored CNAME record id, the tool SHALL run find-then-create first. A restarted run whose polling window has expired SHALL open a new window instead of querying in a burst.

#### Scenario: Failed rewrite
- **WHEN** re-trigger deleted the old record and creating the new one failed
- **THEN** the next attempt creates it

#### Scenario: Resume after a long stop
- **WHEN** the app restarts after the polling window ended
- **THEN** a new window starts and polls follow the schedule

### Requirement: Configuration during a run
While a run is not finished, saving configuration SHALL NOT change the wildcard name, zone name, zone id or certificate ids; deployment targets and commands may change.

#### Scenario: Save during a run
- **WHEN** the form is saved with an old certificate id during a run
- **THEN** the stored ids are unchanged

### Requirement: TLS check retries and chain ordering
The TLS fingerprint check SHALL retry for up to about 15 seconds before failing. Verification SHALL sort the intermediates by subject/issuer linkage before checking the chain. A reminder with less than 24 hours left but not yet expired SHALL say "expires today", not "expired".

#### Scenario: Service restarting
- **WHEN** the service port is not yet listening after restart
- **THEN** the check retries and succeeds once it listens

#### Scenario: Unordered intermediates
- **WHEN** Namecheap returns intermediates in another order
- **THEN** verification still passes if they link correctly

#### Scenario: Reused record, same name, changed target
- **WHEN** the stored record was reused and re-trigger returns the same HostName with a different Target
- **THEN** the step fails with a conflict showing both values and nothing is written

### Requirement: Polling window anchor and reset notice
The 60-minute polling window SHALL be anchored at the first poll and persisted, so a resumed run ends at first poll + 3600 s. A run started after a password reset SHALL show a notice that earlier private keys are unreadable (in the start response and as a status message).

#### Scenario: Resume mid-window
- **WHEN** a run is resumed 10 minutes after it reached the waiting step
- **THEN** its last poll is at first poll + 3600 s

#### Scenario: Start after reset
- **WHEN** a run starts after a reset
- **THEN** the user sees the notice that old keys are unreadable

### Requirement: Redaction details
The redaction marker SHALL be exactly `[REDACTED]` everywhere (logs, run files, UI, IPC). Private key content SHALL be removed even without BEGIN/END lines: any run of 64 or more base64 characters in an error text is replaced. A stored secret SHALL also be redacted in its URL-encoded form.

#### Scenario: Marker text
- **WHEN** a Namecheap error echoes the API key
- **THEN** the shown text contains `[REDACTED]` exactly

#### Scenario: Bare base64 key
- **WHEN** an error message contains 200 base64 characters of key material without PEM lines
- **THEN** they are replaced by `[REDACTED]`

#### Scenario: URL-encoded secret
- **WHEN** a secret containing `+` or `/` appears URL-encoded in an error
- **THEN** it is redacted
