## ADDED Requirements

### Requirement: Only the newest certificate per domain is stored

For each domain the app SHALL keep and list only the newest stored certificate. When a newer certificate of a domain has been stored, the older ones of that domain SHALL be removed; Removal happens when a newer certificate is stored; versions already on disk at upgrade stay until then. A version being deployed while a newer one is stored SHALL be removed only after that deployment ends, and the deployment runs to its end. A reissue that does not reach storage removes nothing. This replaces keeping the current and previous version (`cert-auto-renew`, `local-cert-deploy`). Certificates of other domains are not touched.

#### Scenario: New certificate

- **WHEN** a newer certificate of a domain is stored
- **THEN** only that certificate of the domain remains

#### Scenario: Reissue fails before storage

- **WHEN** a reissue ends without storing a certificate
- **THEN** the stored certificate is still there

#### Scenario: Stored during a deployment

- **WHEN** a newer certificate is stored while the older one is being deployed
- **THEN** the deployment finishes and the older version is removed afterwards

### Requirement: Deploy again at any time

A deployment SHALL NOT remove the stored certificate.

#### Scenario: Deploy again

- **WHEN** a certificate has been deployed to every target and the owner deploys again later
- **THEN** it is sent again without any Namecheap request

### Requirement: Certificate details are shown

The Run tab SHALL show, for the stored certificate, its domain names, the issue date written in the certificate, the expiry date, the date it was stored and the certificate id.

#### Scenario: Details

- **WHEN** a certificate is stored
- **THEN** the Run tab shows these five values

### Requirement: Expiry reminder before the new certificate is deployed

While a newer certificate is stored but not deployed, the expiry reminder SHALL still be based on the expiry date of the certificate on the hosts, and its text SHALL say to deploy the stored certificate rather than to reissue.

#### Scenario: Reissued, not yet deployed

- **WHEN** the deployed certificate is close to expiry and a newer one has been stored but not deployed
- **THEN** the reminder is sent and asks to deploy the stored certificate

The newer certificate counts as deployed only when every configured target has been deployed successfully; until then the reminder follows the earlier expiry date. When no certificate is stored, no reminder is sent.

#### Scenario: Partly deployed

- **WHEN** the newer certificate reached only some targets
- **THEN** the reminder still follows the earlier expiry date and asks to deploy

#### Scenario: Stored file deleted

- **WHEN** the stored certificate has been deleted by hand
- **THEN** no reminder is sent

### Requirement: An older version that cannot be removed

When an older version cannot be removed, or the app quits before removing it, the run or deployment SHALL NOT fail; a warning is logged, the page lists only the newest, and the older version is removed when a later certificate of the domain is stored.

#### Scenario: Removal fails

- **WHEN** an older version cannot be removed
- **THEN** the new certificate is stored and listed and a warning is logged
