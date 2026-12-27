# cert-download-parse test cases

Source of expected results: `openspec/changes/cert-download-parse/specs/cert-download-parse/spec.md`, and `cert-renew` where it is silent. Not executed yet. The response shape has not been checked against a real Namecheap response.

| ID | Kind | Requirement / scenario | Steps | Expected |
|---|---|---|---|---|
| N1 | normal | Nested intermediates | Response with two intermediates in `Certificates/CaCertificates/Certificate/Certificate` | Leaf and all intermediates stored, run finishes |
| N2 | normal | Run that failed at download | Fail with the old code, retry with the new | Downloaded; no second reissue request |
| E1 | error | No intermediates | No container, empty container, entry without a certificate | Fails naming the element; nothing stored; no certificate text in the message |
| N3 | normal | Cross-signed certificate at the end | Earlier certificate issued by a listed root | Stored; full chain contains the cross-signed certificate |
| E2 | error | No anchor | No certificate issued by or in the root list | Rejected, nothing stored |
| E3 | error | Broken link | A certificate not issued by the next, also after the anchor | Rejected |
| E4 | error | Expired after the anchor | Expired cross-signed certificate | Rejected |
| B1 | boundary | Anchor position | Anchor at the leaf's issuer, in the middle, at the end; a certificate that is itself in the list | Accepted |
| B2 | boundary | Forged anchor | Issuer name matches a listed root, signature does not | Rejected |
| R1 | regression | Other checks | Key mismatch, wildcard name, leaf validity; `npm test`; earlier QA chain tests | Unchanged, apart from tests the new chain rule supersedes, each listed |
| O1 | observe | Old shapes | Old container, direct-text entry | Recorded, not asserted |
