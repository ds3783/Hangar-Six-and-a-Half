# local-cert-deploy test cases

Source of expected results: `openspec/changes/local-cert-deploy/specs/local-cert-deploy/spec.md`, and `cert-renew` where it is silent. Not executed yet.

Data: temporary data folders, fictional domains, fake Namecheap, Cloudflare and SSH. Never the owner's real app data.

| ID | Kind | Requirement / scenario | Steps | Expected |
|---|---|---|---|---|
| N1 | normal | Reissue only | Run a reissue to the end with targets configured | Run is DONE, certificate stored, 0 SSH connections, CNAME cleanup attempted |
| N2 | normal | Newest local certificate | Open the Run tab after N1 | One entry with certificate id, date stored, expiry date, Deploy action |
| N3 | normal | Newer certificate issued | Reissue twice | Only the newer certificate is shown |
| N4 | normal | Deploy from local | Press Deploy with two targets | Both receive the shown certificate, 0 Namecheap and Cloudflare requests; current version changes and old versions are removed only after both are verified |
| N5 | normal | Deploy without API credentials | Remove the Namecheap key, press Deploy | Deployed |
| B1 | boundary | Nothing stored | Open the Run tab on empty data | No certificate and no Deploy action |
| B2 | boundary | Reissue without a target | Start a reissue with no deployment target | Starts and finishes |
| B3 | boundary | No target | Press Deploy (and call it directly) with no target | Refused with a message to add a target; current version and stored versions unchanged |
| B4 | boundary | Expired certificate | Deploy an expired stored certificate | Deploy is available and runs; expiry date shown |
| B5 | boundary | Validation scope | Leave API credentials and account settings invalid, targets valid | Deploy accepted; with an invalid wildcard name or target setting it is refused and no host is contacted |
| E1 | error | One host fails | Fail host 1 of 2 | Host 2 deployed; host 1 can be retried alone; current version unchanged until it succeeds |
| E2 | error | Deploy pressed while executing | Request Deploy during execution, also twice at the same time | One deployment; the other request is refused |
| E3 | error | Newer certificate after a failed host | Fail a host, reissue, open Run tab, press Deploy | Only the newer certificate, no old results; Deploy sends the newer one to all targets |
| E4 | error | Retry keeps the certificate | Fail a host, retry it; force redeploy a verified host | Same certificate as the deployment |
| E5 | error | Deploy again after a failed host | Press Deploy | All targets processed again, previous results replaced |
| E6 | error | Restart during deployment | Restart while executing | 0 connections after restart and unlock; Deploy starts again for all targets |
| E7 | error | Session hold | Let the lock timeout pass while executing, then after it stops | Not locked while executing; hold released afterwards, also after a failed host |
| E8 | error | Host removal | Remove any configured target while executing, and while a configured target has failed for the newest certificate; then untick the failed target and save; separately, store a newer certificate | Refused in the first two states; allowed after unticking and saving, or once a newer certificate is stored |
| E9 | error | No blocking | Deploy while a reissue waits for issuance; start a reissue while a deployment is executing or has a failed host | Both accepted; the reissue run is unaffected by the deployment |
| E10 | error | Unconfirmed host | Deploy with one unconfirmed host | No connection to it, reported failed with the reason |
| U1 | regression | Update during deployment | Load a run left in the deploying state by the previous version | Counts as finished, certificate shown with Deploy, 0 connections |
| R1 | regression | cert-renew per-host behaviour | Run the existing distribution, restore, TLS check, jump host, command confirmation and redaction tests against Deploy | Pass |
| R2 | regression | Unchanged rules | Reminder, current version and retention tests; full `npm test` | Pass, apart from tests the change supersedes, each listed with the reason |
