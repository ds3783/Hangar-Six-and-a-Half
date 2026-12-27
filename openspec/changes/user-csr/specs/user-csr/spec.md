## ADDED Requirements

### Requirement: The owner supplies the CSR

Starting a reissue SHALL require a CSR in PEM form, pasted or loaded from a file, and the app SHALL send that CSR to Namecheap unchanged. The app SHALL NOT generate or ask for a private key. A CSR that cannot be read, or whose common name is not the configured wildcard name, SHALL be refused before anything is sent, and no run is created.

#### Scenario: Paste or load a CSR

- **WHEN** the owner pastes a valid CSR or loads it from a file and starts the reissue
- **THEN** that CSR is sent to Namecheap

#### Scenario: Unusable CSR

- **WHEN** the input is empty, unreadable or for another name
- **THEN** the reason is shown and no request is sent

#### Scenario: Certificate does not match the CSR

- **WHEN** the downloaded certificate's public key differs from the CSR's
- **THEN** the download step fails and nothing is stored

### Requirement: Deploy leaves the private key alone

Deploy SHALL write only certificate files on a host. It SHALL NOT create, change, back up or restore a private key file.

#### Scenario: Deploy to a host

- **WHEN** the owner deploys a certificate
- **THEN** the certificate file is replaced and the host's private key file is unchanged

#### Scenario: Certificate file also holds the private key

- **WHEN** the file at a target's certificate path, or its backup copy, contains a private key, or the app cannot check this, and the owner deploys to it
- **THEN** the deployment to that target is refused with that reason and both files are unchanged

### Requirement: Input holds only a CSR

Input that contains a private key, or anything besides one CSR, SHALL be refused; it is not sent, stored or shown back, and no run is created.

#### Scenario: Private key pasted

- **WHEN** the pasted text or file contains a private key
- **THEN** it is refused and nothing is kept

### Requirement: Runs started with an app-generated key

A run whose reissue was not accepted yet SHALL NOT send the app-generated CSR; it can only be abandoned and started again. A run whose reissue was accepted SHALL be able to download the certificate and SHALL say that the private key is not saved and a new reissue with the owner's CSR is needed, except a run already stopped because its key cannot be read, which can only be abandoned. A run whose request was sent with an unknown result SHALL keep the existing check for whether Namecheap replaced the certificate: when it did, the run continues as accepted; when it did not, only abandoning is offered and nothing is sent again.

#### Scenario: Reissue not accepted

- **WHEN** such a run is opened after the upgrade
- **THEN** only abandoning is offered and no request is sent

#### Scenario: Reissue accepted

- **WHEN** such a run continues
- **THEN** the certificate is downloaded and the message about the key is shown

### Requirement: Key file mode is removed

A deployment target SHALL NOT have a file mode field (it only applied to the key file), and every host's commands SHALL be confirmed again after the upgrade.

#### Scenario: Upgrade

- **WHEN** the new version starts with configured targets
- **THEN** each target asks for confirmation of its commands before deployment

### Requirement: No private key path

A deployment target SHALL NOT have a private key path field, and the app SHALL NOT read the private key file on a host.

#### Scenario: Target form

- **WHEN** the owner opens the Deployment targets page
- **THEN** there is no private key path field, and a stored value from the previous version causes no error

### Requirement: Certificates made with an app-generated key are not deployed

Deploy and retry SHALL refuse a stored certificate whose key the app generated, and say that a new reissue is needed.

#### Scenario: Certificate from the previous version

- **WHEN** the newest stored certificate was made with an app-generated key and the owner deploys or retries it
- **THEN** it is refused with that message and no host is changed

#### Scenario: Unknown result, Namecheap accepted it

- **WHEN** such a run has an unknown request result and the check finds the certificate replaced
- **THEN** the run continues and downloads the certificate

#### Scenario: Unknown result, Namecheap did not accept it

- **WHEN** the check finds it was not replaced
- **THEN** only abandoning is offered and no request is sent
