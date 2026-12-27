# Change: cert-auto-renew

## Why
Wildcard certificate is issued by Namecheap, DNS is on Cloudflare. Renewing, downloading and deploying by hand is repetitive. Depends on `architecture-scaffold`, `basic-ui`, `password-protection`.

## What
The `cert` tool runs this flow, each step visible and individually retryable:
1. **Reissue**: generate private key + CSR locally -> Namecheap `reissue` -> read the DCV CNAME (HostName and Target) from the reissue response (getInfo has no documented DCV fields) -> create the CNAME via Cloudflare API -> poll `getInfo` until issued -> download certificate via getInfo with the return-certificate parameter (see design.md section 1; element names verified in the sandbox first) -> verify chain and key match.
2. **Distribute**: for each configured host, upload cert/key to the configured paths over SSH with correct permissions, atomically.
3. **Restart/reload**: per host, reload nginx, shadowsocks, trojan only if configured and only if that host received the cert; verify the service is up after reload.
Also: expiry notification 30 days before expiry; remove the temporary CNAME after issuance.

## Out of scope
Unattended scheduling (flow must be callable programmatically for later).

## Acceptance
- Unit/integration tests against mocked Namecheap, Cloudflare and SSH servers cover the full flow and each failure/retry step.
- Real-service run requires owner credentials: marked as manual test and skipped (see questions.md).
- Logs never contain API keys, private keys, or credentialed URLs.
