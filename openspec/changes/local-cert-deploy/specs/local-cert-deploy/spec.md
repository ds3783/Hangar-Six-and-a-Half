## ADDED Requirements

### Requirement: Reissue ends at local storage
A reissue run SHALL be DONE once the certificate is verified and stored locally and the CNAME cleanup has been attempted. It SHALL NOT connect to any host.

#### Scenario: Reissue only
- **WHEN** a reissue run finishes
- **THEN** the certificate is stored, no SSH connection was made and the run is DONE

### Requirement: Newest local certificate
The Run tab SHALL show one certificate for the configured domain, the newest stored one, with its certificate id, the date stored and the expiry date, and a Deploy action.

#### Scenario: Newer certificate issued
- **WHEN** a second reissue finishes
- **THEN** only the newer certificate is shown

#### Scenario: Nothing stored
- **WHEN** no certificate is stored
- **THEN** no certificate and no Deploy action are shown

### Requirement: Deploy from local
Deploy SHALL send the shown certificate to every configured deployment target without any Namecheap or Cloudflare request. Per-host results, retry of a failed host, forced redeploy, command confirmation, restore and TLS check behave as the deploy step of `cert-renew` does. The current version and old-version removal change at the same moment as before: when every target is verified.

#### Scenario: Deploy without API credentials
- **WHEN** the Namecheap API key is not set and the user presses Deploy
- **THEN** the certificate is deployed

#### Scenario: One host fails
- **WHEN** one host fails
- **THEN** the other hosts are deployed and the failed host can be retried alone

### Requirement: Run left deploying by the previous version
A run that was in the deploying state when the app is updated SHALL count as a finished reissue. Nothing is deployed until the user presses Deploy.

#### Scenario: Update during deployment
- **WHEN** the app is updated while a run was deploying
- **THEN** the certificate is shown with Deploy and no host is contacted

### Requirement: Existing rules applied to the split
Starting a reissue SHALL NOT require a deployment target; Deploy without a target SHALL be refused. Deploy SHALL validate only the wildcard name and the deployment targets. A reissue in progress and a deployment SHALL NOT block each other. A configured target SHALL NOT be removable while a deployment is executing or while a configured target has failed for the newest certificate; removing the failed target from the targets and saving releases it. Results and retry belong to the deployed certificate: once a newer one is stored they are no longer shown.

#### Scenario: Newer certificate after a failed host
- **WHEN** a host failed and a newer certificate is then stored
- **THEN** only the newer certificate is shown, without the old results, and Deploy sends it

### Requirement: One deployment uses one certificate
A deployment SHALL keep the certificate shown when Deploy was pressed; retry and forced redeploy use it. While it is executing, Deploy SHALL NOT be accepted; otherwise, including after a failed host or a restart, Deploy starts again for all targets and replaces the previous results. It SHALL NOT continue by itself after a restart, and it SHALL hold the session open while executing. With no target, Deploy SHALL say to add one and change neither the current version nor old versions. No expiry check is added: the expiry date is shown and Deploy stays available, as the deploy step does today.

#### Scenario: Deploy pressed while executing
- **WHEN** a deployment is executing and Deploy is requested
- **THEN** it is refused

#### Scenario: No target
- **WHEN** no target is configured and Deploy is pressed
- **THEN** nothing is deployed or removed and the message says to add a target
