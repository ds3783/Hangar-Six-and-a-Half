## ADDED Requirements

### Requirement: A host can deploy with sudo

A host SHALL have a "use sudo" option, off by default. When it is on, every command and file write of a deployment on that host, including the checks before writing and the restore after a failure, SHALL run as root. Existing hosts keep it off. When the option differs from the value at the last confirmation, the commands of that host SHALL be confirmed again, and the confirmation text SHALL say when they run as root. With the option on and no owner set, the certificate file is owned by root.

#### Scenario: Root is needed

- **WHEN** the certificate path is writable by root only, "use sudo" is on and the owner deploys
- **THEN** the certificate is written and the service commands run

#### Scenario: Option off

- **WHEN** "use sudo" is off
- **THEN** deployment behaves as before

#### Scenario: Option changed

- **WHEN** "use sudo" of a host differs from its value at the last confirmation
- **THEN** that host asks for confirmation of its commands before deployment, saying whether they run as root

#### Scenario: Root cannot be obtained

- **WHEN** "use sudo" is on and root cannot be obtained through `sudo`, including when `sudo` asks for a password (the app sends none) or is not installed, even for a root login
- **THEN** the deployment to that host fails with that reason and nothing on the host is changed

### Requirement: v2ray service

A deployment target SHALL offer `v2ray` beside `nginx`, `shadowsocks` and `trojan`. It uses the target's certificate path and has editable default commands.

#### Scenario: Add v2ray

- **WHEN** the owner adds the `v2ray` service to a target
- **THEN** reload is `systemctl restart v2ray`, status is `systemctl is-active v2ray`, the pre-check is empty, all three are editable, and the certificate path is the target's

#### Scenario: Deploy with nginx and v2ray

- **WHEN** a target has both services and the owner deploys
- **THEN** the certificate file is written once and the commands of both services run
