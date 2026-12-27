## 1. Design

- [x] 1.1 Architect: design.md (runs and stored certificates made with an app-generated key; host verification and restore without a key; the private key path field, per questions.md)

## 2. Implementation

- [x] 2.1 Reissue takes a pasted or loaded CSR; verification against the CSR's public key
- [x] 2.2 Deploy writes certificate files only
- [x] 2.3 Runs and stored certificates made with an app-generated key
- [x] 2.4 Target configuration fields and confirmation text
- [x] 2.5 Remove the private key path field (design.md section 5 a); refuse certificates made with an app-generated key
- [x] 2.6 Update both README sections that describe the flow, the key written on deploy and the key generated locally, and `scripts/capture/fixtures.cjs`
- [x] 2.7 D-CSR-2: refuse a target whose certificate path or its backup holds a private key, or cannot be checked (design.md 4.1)
- [x] 2.8 D-CSR-1: refuse a CSR whose body is not exactly one request; add the test for a matching EC certificate
