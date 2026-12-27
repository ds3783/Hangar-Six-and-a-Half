## Why

Owner (2026-12-27): "For reissue the user should paste or upload the CSR file, and deploy should not update the private key." (translated)

## What Changes

- Starting a reissue requires a CSR that the owner pastes or loads from a file. The app no longer generates a key pair or a CSR.
- Deploy writes the certificate to the hosts and never writes, replaces or restores a private key.

## Impact on existing rules

Supersedes, in `cert-auto-renew` and `local-cert-deploy`, the generation and storage of a private key and the writing of the key file on hosts. Certificate verification compares the certificate with the public key of the CSR.
