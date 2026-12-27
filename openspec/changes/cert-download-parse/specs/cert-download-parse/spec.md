## ADDED Requirements

### Requirement: Intermediate certificates are read from the Namecheap response

The download step SHALL read the intermediate certificates from `CaCertificates` inside `CertificateDetails/Certificates`, where each `Certificate` entry holds the certificate in a child `Certificate` element. When no intermediate certificate is present the step SHALL fail with an error naming the missing element, and nothing is stored.

#### Scenario: Response with nested intermediates

- **WHEN** the response holds the certificate and the intermediates in that shape
- **THEN** the certificate and all intermediates are stored and the run finishes

#### Scenario: A run that failed at download

- **WHEN** a run stopped at download with the old parser and the owner retries the step with the new version
- **THEN** the certificate is downloaded without another reissue

#### Scenario: No intermediates

- **WHEN** the response has no intermediate certificate
- **THEN** the step fails with an error naming the element

### Requirement: Chain trust anchor

Certificate verification SHALL accept a chain when any certificate in it is issued by a root in the root list, or is itself in it; every certificate SHALL still be issued by the next one and be within its validity period. This replaces the cert-renew rule that only the issuer of the last certificate is checked.

#### Scenario: Cross-signed certificate at the end

- **WHEN** the chain ends in a certificate signed by a root that is not in the list and an earlier certificate is issued by a listed root
- **THEN** the certificate is stored and the full chain is unchanged
