# Spec Delta

## Purpose

Defines how the deployment result of each host is shown on the Stored certificate card of the Run tab.

## ADDED Requirements

### Requirement: Host steps are collapsed by default
Each host entry SHALL show a summary line with the host name, the result badge and, when it applies, "(TLS not checked)". The steps of a host SHALL be hidden until the owner presses its summary line, and hidden again when it is pressed once more. Each host SHALL open and close on its own. Layout SHALL be that of `docs/design/run/RunDeployFailed*.html` and `docs/design/run/RunHostExpanded*.html`.

#### Scenario: Default
- **WHEN** the Run tab is opened and hosts have results
- **THEN** no step is shown

#### Scenario: Open and close
- **WHEN** the owner presses the summary line of web-1 and then presses it again
- **THEN** the steps of web-1 are shown and then hidden, and the other hosts do not change

#### Scenario: Progress arrives
- **WHEN** the steps of web-1 are open and the progress of a deployment updates the card
- **THEN** they stay open, and a host that gets its result meanwhile is collapsed

#### Scenario: Host deployed again
- **WHEN** the steps of web-1 are open and web-1 is deployed to again
- **THEN** its new steps are shown open when its new result arrives

#### Scenario: Tab opened again
- **WHEN** the owner leaves the Run tab and returns
- **THEN** all hosts are collapsed

### Requirement: Error and action are visible while collapsed
The error text of a failed host and its "Retry host" or "Force redeploy" button SHALL be visible without opening the steps. Pressing the button SHALL NOT open or close them. When the button is shown is unchanged.

#### Scenario: Failed host
- **WHEN** a host failed and no deployment is executing
- **THEN** its collapsed entry shows "failed", the error text and "Retry host"

#### Scenario: Button pressed
- **WHEN** the owner presses "Force redeploy" on a collapsed host
- **THEN** the redeploy starts and the steps stay collapsed

### Requirement: Nothing to open without steps
A host without a result, or with a result that has no steps, SHALL show its summary line without an arrow and without a control to open it.

#### Scenario: Not deployed
- **WHEN** a target has no result
- **THEN** its entry shows "not deployed" and cannot be opened

#### Scenario: Failed before the first step
- **WHEN** a host failed because its commands are not confirmed
- **THEN** its entry shows "failed" and the error text, and cannot be opened

### Requirement: Usable by keyboard and screen reader
The summary line SHALL be reachable by keyboard and SHALL report whether the steps are expanded. Its accessible name SHALL contain the host name and the result.

#### Scenario: Keyboard
- **WHEN** the summary line has the focus and Enter or Space is pressed
- **THEN** the steps open or close and the focus stays on the summary line
