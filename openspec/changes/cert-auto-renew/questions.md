# Questions for owner (non-blocking; do not stop development)
1. Before production use: does Namecheap revoke the old certificate soon after the reissued one is issued (design U8)? Sandbox may not tell; Namecheap support may.
2. Does the Namecheap sandbox ever move a reissued certificate to issued (U6)? If not, download/verify are tested with fixtures only; architecture.md phase-2 completion "sandbox from reissue to download" cannot be met.
3. Namecheap production API enablement and device list with services (real-environment testing only).
Assumptions: macOS; deployment account has passwordless permission to run the configured commands (README prerequisite).
4. Wildcard certificates from Namecheap may not include the bare domain. The tool warns but still deploys; bare-domain visits would then get a certificate error. Tell me if you want it to be a hard failure instead. (Default if no answer: warn and continue.)
