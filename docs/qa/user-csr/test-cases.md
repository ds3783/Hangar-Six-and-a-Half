# user-csr test cases

Source of expected results: `openspec/changes/user-csr/specs/user-csr/spec.md`, and earlier specs where it is silent. Not executed yet. Fake Namecheap, Cloudflare and SSH; generated test keys only.

| ID | Kind | Requirement / scenario | Steps | Expected |
|---|---|---|---|---|
| N1 | normal | Paste or load a CSR | Start with a pasted and with a loaded CSR | Sent to Namecheap unchanged; no key generated or asked for |
| N2 | normal | Deploy to a host | Deploy, including every failure and restore path | Only certificate files written; key file never read, written, backed up or restored |
| N3 | normal | Target form | Open Deployment targets with a stored key path and mode | No private key path or mode field, no error; each target asks for confirmation again |
| E1 | error | Unusable CSR | Empty, broken, other name | Reason shown, no request, no run |
| E2 | error | Private key pasted | Key alone, key beside a CSR, two CSRs, extra text | Refused; not sent, stored, logged or shown back; no run |
| E3 | error | Certificate does not match the CSR | Download a certificate for another key | Download fails, nothing stored |
| E4 | error | Certificate from the previous version | Deploy, retry, forced redeploy | Refused with the "new reissue" message, no host connection |
| U1 | regression | Reissue not accepted | Open such a run | Only abandon; no request, also by direct calls |
| U2 | regression | Reissue accepted | Continue such a run | Downloaded; message that the key is not saved |
| U3 | regression | Unknown result, replaced | Continue | Downloads the certificate |
| U4 | regression | Unknown result, not replaced | Continue | Only abandon, nothing sent |
| U5 | regression | Key cannot be read | Such a run | Only abandon |
| B1 | boundary | CSR forms | `NEW CERTIFICATE REQUEST` label, surrounding whitespace, name in other case, EC key | Observed; assert only what the spec says (common name is the wildcard name) |
| R1 | regression | Full suite and earlier QA suites | `npm test`, adapted earlier suites | Pass, apart from listed expected changes |
