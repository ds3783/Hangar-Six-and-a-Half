# Spec Delta

## Purpose

Defines which hosts a deployment of the stored certificate runs on, how the owner chooses them, and what happens to the results of chosen and other hosts.

## ADDED Requirements

### Requirement: Deploy asks for the hosts first
"Deploy" on the Stored certificate card SHALL open the dialog "Deploy certificate" and SHALL NOT contact any host or change any result. Layout, texts and states SHALL be those of `docs/design/run/RunDeploySelect*.html`. The dialog SHALL list every deployment target with its name, address and port, and its last result for the shown certificate ("not deployed", "verified" or "failed").

#### Scenario: Open
- **WHEN** the owner presses "Deploy" on the card
- **THEN** the dialog opens, no connection is made and the results on the card are unchanged

#### Scenario: Cancel
- **WHEN** the owner presses "Cancel" or Escape
- **THEN** the dialog closes, no connection is made and the results on the card are unchanged

#### Scenario: Host that is not a target
- **WHEN** a host exists without "Deploy to this host"
- **THEN** the dialog does not list it

#### Scenario: No deployment target
- **WHEN** no host is a deployment target and "Deploy" is pressed
- **THEN** no dialog opens, nothing is deployed and "Add a deployment target first" is shown

#### Scenario: Hosts or settings cannot be read
- **WHEN** "Deploy" is pressed and the host list or the configuration cannot be read
- **THEN** no dialog opens, nothing is deployed and the page shows the error

### Requirement: Hosts that are ready are selected
Each time the dialog opens, every host that is ready SHALL be selected, whatever its last result and whatever was selected before. A host whose deployment state is "Needs correction" or "Needs confirmation" is not ready: its checkbox SHALL be disabled and not selected, and the row SHALL show the warning of the mockup for that state.

#### Scenario: All ready
- **WHEN** the dialog opens with three ready hosts, one of them "verified"
- **THEN** all three are selected and "3 of 3 hosts selected" is shown

#### Scenario: Some not ready
- **WHEN** of three targets one is ready, one has unconfirmed commands and one has a relative certificate path
- **THEN** only the first is selected, the other two are disabled with their warnings, and "1 of 3 hosts selected" is shown

#### Scenario: Opened again
- **WHEN** the owner deselects a host, cancels and presses "Deploy" on the card again
- **THEN** every ready host is selected

### Requirement: Select all and deselect all
A button below the list SHALL read "Deselect all" while every ready host is selected and "Select all" otherwise. It SHALL never select a host that is not ready.

#### Scenario: Select all
- **WHEN** one of two ready hosts is selected, a third host is not ready, and "Select all" is pressed
- **THEN** both ready hosts are selected, the third is not, and the button reads "Deselect all"

#### Scenario: Deselect all
- **WHEN** "Deselect all" is pressed
- **THEN** no host is selected and the button reads "Select all"

### Requirement: At least one host
"Deploy" in the dialog SHALL be disabled while no host is selected.

#### Scenario: None selected
- **WHEN** at least one host is ready and none is selected
- **THEN** "Deploy" is disabled and "Select at least one host." is shown

#### Scenario: None ready
- **WHEN** no target is ready
- **THEN** "Select all" and "Deploy" are disabled and "No host is ready to deploy to." is shown

### Requirement: Deployment runs on the selected hosts only
"Deploy" in the dialog SHALL deploy the certificate shown in the dialog to the selected hosts and SHALL NOT connect to any other target. When the deployment is accepted the dialog closes and the card shows its progress. Per-host steps, restore after a failure and the TLS check are unchanged.

#### Scenario: One of three
- **WHEN** only web-2 of web-1, web-2 and db-1 is selected and "Deploy" is pressed
- **THEN** only web-2 is connected to

#### Scenario: Pressed twice
- **WHEN** "Deploy" in the dialog is pressed again before the first request is answered
- **THEN** only one deployment starts

#### Scenario: Waiting for the answer
- **WHEN** the request sent by "Deploy" in the dialog is not yet answered
- **THEN** the checkboxes, "Select all" / "Deselect all", "Cancel" and "Deploy" are disabled, and Escape does not close the dialog

#### Scenario: Many hosts
- **WHEN** 20 hosts are listed in a window of 900 x 600
- **THEN** the list scrolls inside the dialog and its buttons stay visible

#### Scenario: Request names a host with unconfirmed commands
- **WHEN** a request names one confirmed and one unconfirmed target
- **THEN** the confirmed host is deployed to, the unconfirmed host is not connected to and its result is "failed" with the existing message

#### Scenario: Request that names no valid host
- **WHEN** a deploy request names no host, or a host that is not a deployment target
- **THEN** it is refused, no host is connected to and no result changes

### Requirement: Other hosts keep their results
A deployment from the dialog SHALL replace the results of the selected hosts and remove the results of hosts that are no longer deployment targets; results of targets that are not selected SHALL stay. "Retry host" and "Force redeploy" SHALL replace only the result of their host. The certificate SHALL count as deployed when every configured target is verified for it, also when that took several deployments.

#### Scenario: Host that is no longer a target
- **WHEN** a host that was deployed to has "Deploy to this host" turned off and other hosts are deployed to from the dialog
- **THEN** its result is removed from the card

#### Scenario: Result kept
- **WHEN** web-1 is "verified", web-2 is "failed" and only web-2 is deployed to
- **THEN** web-1 stays "verified" with its steps, during and after the deployment

#### Scenario: App quits during a deployment
- **WHEN** A and B are selected, C is not, and the app is ended after A finished and before B finished
- **THEN** after a restart C keeps its result, A shows its new result, B shows "not deployed" and the certificate does not count as deployed

#### Scenario: An earlier result of an unselected host
- **WHEN** web-1 was verified, its settings were then changed and confirmed again, and only web-2 is deployed to and verified
- **THEN** web-1 keeps "verified" and the certificate counts as deployed, as after "Retry host" today

#### Scenario: Completed in two deployments
- **WHEN** web-1 is deployed and verified, and later web-2, the only other target, is deployed and verified
- **THEN** the certificate counts as deployed and the expiry reminder follows it

#### Scenario: A target left out
- **WHEN** every selected host is verified and one target was never deployed to
- **THEN** the certificate does not count as deployed and the expiry reminder follows the earlier certificate

### Requirement: Only processed hosts are checked
A deployment, a retry and a forced redeploy SHALL check the wildcard name and the settings of the hosts they process. Incomplete settings of another target SHALL NOT refuse them.

#### Scenario: Another host is incomplete
- **WHEN** db-1 has a relative certificate path and web-1 is deployed to, retried or redeployed
- **THEN** web-1 is processed

#### Scenario: A processed host is incomplete
- **WHEN** a request names a host with incomplete settings
- **THEN** it is refused, no host is connected to and no result changes

### Requirement: Refused deployment
If the deployment is refused, the dialog SHALL stay open with its selection and show the reason. No result changes.

#### Scenario: Newer certificate
- **WHEN** a newer certificate was stored after the dialog opened and "Deploy" is pressed
- **THEN** nothing is deployed and the dialog shows "A newer certificate is stored. Deploy that one."
- **AND** after "Cancel" the card shows the newer certificate

### Requirement: Retry and forced redeploy open no dialog
"Retry host" and "Force redeploy" SHALL act at once on their one host, as before.

#### Scenario: Retry
- **WHEN** the owner presses "Retry host" of a failed host
- **THEN** no dialog opens and only that host is processed
