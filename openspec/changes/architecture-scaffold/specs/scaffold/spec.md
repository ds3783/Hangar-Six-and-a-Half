## ADDED Requirements

### Requirement: Isolated renderer
The renderer SHALL have no direct access to the filesystem, network, or secrets; it SHALL only call whitelisted IPC channels exposed by the preload script.

#### Scenario: Renderer isolation flags
- **WHEN** the main window is created
- **THEN** contextIsolation is true and nodeIntegration is false

#### Scenario: Unknown channel
- **WHEN** the renderer invokes a channel not in the whitelist
- **THEN** the call is rejected and nothing executes


### Requirement: Tool registry
The main process SHALL load tool modules listed explicitly in the registry (no directory scanning) and register each tool's IPC handlers via the registry without modifying other tools.

#### Scenario: Register a tool
- **WHEN** a tool module is present
- **THEN** it appears in the registry list and its channels are callable


### Requirement: Secret storage
Secrets SHALL be encrypted with Electron `safeStorage`, decrypted only in main-process memory, and never returned over IPC. Status returned over IPC is `{isSet, last4?}` per the "Secret status by slot kind" requirement. If `safeStorage.isEncryptionAvailable()` is false, saving a secret SHALL be refused; plaintext fallback is forbidden.

#### Scenario: Long secret
- **WHEN** the secrets service describes an API-key secret of at least 12 characters
- **THEN** it receives set=true and the last four characters

#### Scenario: Short secret
- **WHEN** the secret is a passphrase, or an API key shorter than 12 characters
- **THEN** it receives isSet=true and no last4

#### Scenario: Encryption unavailable
- **WHEN** encryption is unavailable and the user saves a secret
- **THEN** the save is refused and nothing is written to disk


### Requirement: Log redaction
Redaction SHALL replace sensitive values with the fixed string `[REDACTED]`. It SHALL cover: query parameters named `ApiKey`/`api_key`/`token`; `Authorization` header values; `user:pass@` in URLs; PEM private key blocks (`-----BEGIN ... PRIVATE KEY-----` through END); and any exact secret value held by the secrets service.

#### Scenario: Credentialed URL
- **WHEN** `https://u:s3cretPw@example.com/x?ApiKey=abc123` is logged
- **THEN** the line contains `[REDACTED]` and neither `s3cretPw` nor `abc123`

#### Scenario: PEM block
- **WHEN** a message contains a PEM private key
- **THEN** the whole block is replaced by `[REDACTED]`

#### Scenario: Password and exact secret
- **WHEN** a message contains a stored secret value or the app password
- **THEN** it is replaced by `[REDACTED]`


### Requirement: Repository hygiene
The repo SHALL ignore `*.pem`, `*.key`, `*.csr`, `*.p12`, `.env*`, `userData/`, `certs/`, `logs/`. Secret scanning SHALL use gitleaks and be proven effective by a negative test.

#### Scenario: Clean repo
- **WHEN** gitleaks runs on the repo
- **THEN** it reports no findings

#### Scenario: Scan is effective
- **WHEN** a fake secret fixture is added in a temp copy
- **THEN** gitleaks reports a finding (otherwise the check is invalid)



### Requirement: Core services
`hosts` SHALL persist host records under `userData`; `ssh` SHALL run commands and upload files to a host via `ssh2`; `notify` SHALL show system notifications; each exposes a typed interface used by tools.

#### Scenario: Host persistence
- **WHEN** a host is saved and the app restarts
- **THEN** it is loaded unchanged

#### Scenario: Notification
- **WHEN** a tool calls notify
- **THEN** a system notification call is made with the given title and body


### Requirement: Registry failure handling
The registry SHALL isolate tool failures.

#### Scenario: Tool load throws
- **WHEN** a tool module throws on load
- **THEN** the error is logged, that tool is skipped, other tools still register

#### Scenario: Duplicate channel
- **WHEN** two tools register the same channel name
- **THEN** startup fails with an error naming the channel; the IPC whitelist is derived solely from registered handlers


### Requirement: Pinned toolchain
`package.json` SHALL pin the Node major (22 LTS) via `engines` and a specific Electron version.

#### Scenario: Reproducible build
- **WHEN** installed on Node 22
- **THEN** `npm install && npm run build` succeeds


### Requirement: Single IPC dispatcher
All IPC channels, including those registered by tools, SHALL be registered only through the registry's dispatcher (tools cannot call `ipcMain` directly). The dispatcher SHALL allow a pre-dispatch guard (used by app lock) and SHALL be able to enumerate all registered channels. Tool channels SHALL be automatically prefixed with the tool id. The whitelist check and the guard SHALL be pure logic testable without launching Electron.

#### Scenario: Enumerate
- **WHEN** tools are registered
- **THEN** the dispatcher lists every channel including core ones

#### Scenario: Guard rejects
- **WHEN** a guard returns reject for a channel
- **THEN** the handler is not executed

#### Scenario: Prefixing
- **WHEN** tool `cert` registers `start`
- **THEN** the channel is `tool:cert:start`

### Requirement: Core channels
The scaffold SHALL provide the typed services for hosts, secrets and logs (including paged operation listing and line reading); the `core:*` IPC channels over them are registered by `basic-ui` and `password-protection`. The Host record fields are those in `basic-ui`; deployment settings belong to the cert tool.

#### Scenario: Secrets channel
- **WHEN** the secrets service describes a secret
- **THEN** it returns only the status object

### Requirement: Replaceable crypto backend
Secret encryption SHALL go through an interface with the `safeStorage` implementation for runtime and a fake for tests, so `npm test` runs without Electron.

#### Scenario: Unit test
- **WHEN** secrets tests run under `npm test`
- **THEN** the fake backend is used and no Electron runtime is needed

### Requirement: Redaction details
Parameter names SHALL match case-insensitively. `Authorization` header values are redacted. Secrets SHALL be at least 6 characters (shorter input is rejected on save), so exact-value redaction applies to every stored secret. Only API-key slots of 12 or more characters return last4.

#### Scenario: Case and header
- **WHEN** `apikey=x1y2z3w4` and `Authorization: Bearer tok123456` are logged
- **THEN** both values are replaced by `[REDACTED]`

#### Scenario: Too-short secret rejected
- **WHEN** a secret shorter than 6 characters is saved
- **THEN** the save is rejected

### Requirement: No real infrastructure data in repo
The repo SHALL contain only `example.com` domains and `192.0.2.0/24` addresses in code, tests and fixtures; gitleaks custom rules plus a test enumerating tracked files SHALL check for other domains/IPs in fixtures.

#### Scenario: Foreign IP in fixture
- **WHEN** a fixture contains an IP outside 192.0.2.0/24
- **THEN** the check fails

### Requirement: Channel naming and duplicates
Channels are named `core:<service>:<action>` for shell services and `tool:<toolId>:<action>` for tools (the dispatcher adds the prefix). Registering the same channel twice SHALL fail startup with an explicit error.

#### Scenario: Tool channel name
- **WHEN** tool `cert` registers action `start`
- **THEN** the channel is `tool:cert:start`

#### Scenario: Duplicate
- **WHEN** a channel is registered twice
- **THEN** startup fails with an error naming the channel

### Requirement: Secret status by slot kind
`last4` SHALL be returned only for API-key slots when the value is at least 12 characters; passphrase and password slots return only `isSet`.

#### Scenario: Passphrase
- **WHEN** status of a passphrase is requested
- **THEN** only isSet is returned

### Requirement: Mandatory host key check
The ssh service SHALL refuse to connect to a host whose stored SHA-256 host key fingerprint is absent or differs from the presented one.

#### Scenario: No fingerprint
- **WHEN** a host has no confirmed fingerprint
- **THEN** the connection is refused

#### Scenario: Changed fingerprint
- **WHEN** the server presents a different fingerprint
- **THEN** the connection is refused

### Requirement: Tool secret slots
A tool module MAY declare `secretSlots` (name and kind: apiKey or passphrase/password); the secrets UI lists them.

#### Scenario: Declared slots
- **WHEN** a tool declares slots
- **THEN** they are returned by the secrets slots channel

### Requirement: Host key probe exception
The ssh service SHALL offer a probe operation, the only exception to the mandatory fingerprint check: it connects, returns the presented SHA-256 fingerprint, and then disconnects without authenticating, executing commands or transferring files.

#### Scenario: Probe
- **WHEN** probe is called for a host without a stored fingerprint
- **THEN** only the fingerprint is returned and no command or upload occurs

#### Scenario: Probe needs no confirmed fingerprint
- **WHEN** exec or upload is called for the same host
- **THEN** it is refused

### Requirement: Tool listing and context
`listTools()` SHALL return for each tool `{id, title, status, error?}` where status is ok or failed. `ToolContext` SHALL provide `session` (hold/release, implemented by password-protection; a no-op before it exists) and `cipher` (the secret cipher; identity-like pass-through before password-protection exists).

#### Scenario: Failed tool listed
- **WHEN** a tool failed to load
- **THEN** listTools returns it with status failed and the error text

#### Scenario: Hold before password-protection
- **WHEN** a tool calls session.hold before the lock exists
- **THEN** it receives a release function and nothing else happens

### Requirement: Host removal guards
The hosts service SHALL refuse removal of a host that is another host's jump host, and SHALL let tools register a removal guard (`hosts.addRemovalGuard`) that can refuse removal with a reason; the core service does not depend on any tool.

#### Scenario: Guard refuses
- **WHEN** a registered guard refuses a host
- **THEN** removal fails with the guard's reason

### Requirement: Clarifications
Secret values are registered with the redactor when saved and when read. A duplicate channel is the same tool registering the same action twice, or any collision with a `core:*` channel. Slot kinds are `apiKey`, `passphrase`, `password`. `Authorization` redaction covers the entire header value. The redactor exposes a register function so password-protection can register the app password. A never-saved secret has isSet=false. Fingerprints are formatted `SHA256:<base64>` and compared exactly.

#### Scenario: Saved but never read
- **WHEN** a secret is saved and then appears in a log line without being read
- **THEN** it is redacted

#### Scenario: Core collision
- **WHEN** a tool channel collides with a `core:*` channel
- **THEN** startup fails

### Requirement: Clarifications 2
A tool id appearing twice in the registry fails startup. Header names and parameter names (`Authorization`, `password`, `apikey`, `token`) are matched case-insensitively and all are redacted. A tool action name containing `:` is rejected. Paged reads use an opaque cursor, newest first for operations, and return an empty page for an out-of-range cursor. Error text from a failed tool is redacted. A tool that throws on load has any channels it registered removed. The repo-data check scans tracked files; `example.com` and its subdomains and version strings are exempt; 2001:db8::/32 is allowed.

#### Scenario: Duplicate tool id
- **WHEN** the registry lists the same tool id twice
- **THEN** startup fails

#### Scenario: Colon in action
- **WHEN** a tool registers an action named `a:b`
- **THEN** it is rejected
