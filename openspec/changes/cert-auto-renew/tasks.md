## 1. Sandbox first
- [x] 1.1 Hand-built fixtures from Namecheap documentation examples marked unverified; real sandbox capture only if owner supplies credentials (manual, skipped otherwise)
## 2. Config and clients
- [x] 2.1 Tool configuration: credentials via secret slots, zone id, per-host deploy targets and services, path validation (test: relative path rejected, secrets masked)
- [x] 2.2 Namecheap client: reissue, getInfo, editDCVMethod; fixture-based parsing; error mapping; request URL/body never logged (test)
- [x] 2.2b Parser strictness: unknown structure raises explicit error (test)
- [x] 2.3 Cloudflare client: find, create (proxied=false), delete by stored id; conflict handling (test)
- [x] 2.4 Key and CSR generation, certificate verification (test: mismatch, wildcard name missing, bare domain missing is a warning, expired, broken chain, unknown root)
## 3. Workflow
- [x] 3.1 State machine with persisted intent/result; no duplicate reissue; resume (test: restart in reissue-sending)
- [x] 3.2 Polling schedule, timeout actions, unknown status, keep-waiting reopens 60 minutes, re-trigger with changed target (test with fake clock)
- [x] 3.3 Local certificate store with meta.json (test)
- [x] 3.4 CNAME cleanup and abandon (test)
## 4. Deployment
- [x] 4.1 ssh-file adapter: temp upload, backups, two-file swap with rollback, modes (test: key upload fails, second rename fails, one host fails)
- [x] 4.2 Services: pre-check, reload/restart, status, fingerprint check, restore (test: none, pre-check fail, reload fail, fingerprint mismatch)
- [x] 4.3 Call session.hold before opening connections or starting timers; no secret reads in onAppStart; session hold only while steps execute, new hold per user action (test)
- [x] 4.4 Command confirmation per host with digest, chown failure before replace, jump-host TLS check skipped as not checked (test)
- [x] 4.5 Register "target host cannot be removed" check (test)
## 5. UI and reminder
- [x] 5.1 Cert run page with steps, retry, abandon, per-host retry; configuration page
- [x] 5.2 Expiry reminder with injectable clock (test: 30 days, twice a day, none, expired, locked)
## 6. Manual (skipped without credentials)
- [ ] 6.0 Manual: connect to a real host with the packaged app (ssh2 runs without native acceleration)
- [ ] 6.1 Before production: replace unverified fixtures with real captures and fill U1-U10; then real Namecheap production, Cloudflare and SSH run (skipped without credentials)
