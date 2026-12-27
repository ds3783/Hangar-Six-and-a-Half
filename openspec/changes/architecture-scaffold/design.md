# Design: architecture-scaffold

Basis: `architecture.md` (sections 2 to 6, 8), `README.md` ("安全守则" / "Security rules"), `proposal.md` of this change. The repository contains no code yet, so every decision below is a first decision, not a migration.

## 1. Naming (resolves a conflict between the two root documents)

`architecture.md` section 4 names the root `toolbox/` and the tool directory `tools/cert-renew/`; `README.md` names them `hangar6/` and `tools/cert/`; all four proposals say `cert`.

Decision:

- npm package name and app short name: `hangar6`.
- First tool id and directory: `cert` (`src/tools/cert/`).
- `architecture.md` must be updated to match (sections 3, 4, 6 comment, 7 title). This file is outside the architect's write scope, so it is a task for this change.

## 2. Tooling

| Concern | Choice | Reason | Rejected alternative |
|---|---|---|---|
| Build / dev | `electron-vite` | One config builds main, preload and renderer; TypeScript and React work without extra loaders | Electron Forge with webpack: more configuration for the same result |
| Packaging | `electron-builder`, unsigned local build for the developer's own OS only | The app is not distributed (`architecture.md` 1.2) | Signing / notarization: no user outside the owner |
| UI | React | Already fixed in `README.md` | Vue |
| Tests | `vitest` | Same Vite pipeline; runs main-process unit tests in Node with Electron APIs injected as interfaces | Jest: second transform pipeline |
| Lint | ESLint with `typescript-eslint` | Needed to enforce the import boundaries in section 3 | - |
| Secret scan | `gitleaks` called from a repository hook in `.githooks/pre-commit`; `npm run prepare` sets `core.hooksPath` | No extra npm dependency; hook fails with a clear message when the binary is missing | husky / lefthook: a dependency for one hook |

Dependency list, as reported by the developer and present in `package.json` (exact versions, no ranges; the lockfile pins the rest):

| Package | Version | Kind | Used for |
|---|---|---|---|
| `electron` | 45.8.2 | build-time (must be listed under `devDependencies`: `electron-builder` refuses to package when it is under `dependencies`) | Shell |
| `react`, `react-dom` | 19.3.1 | runtime (bundled into the renderer) | UI |
| `ssh2` | 1.17.0 | runtime | `ssh` service |
| `electron-vite` | 6.0.0 | dev | Build and dev server |
| `vite` | 8.4.4 | dev | Bundler under `electron-vite` |
| `@vitejs/plugin-react` | 6.3.1 | dev | React transform |
| `typescript` | 5.9.3 | dev | Language |
| `vitest` | 5.1.2 | dev | Tests |
| `eslint` | 9.39.5 | dev | Lint |
| `typescript-eslint` | 8.76.0 | dev | Lint rules for TypeScript |
| `electron-builder` | 26.18.0 | dev | Local packaging |
| `@testing-library/react` | 16.3.3 | dev | Component tests (used from `basic-ui` on) |
| `@testing-library/dom` | 10.4.2 | dev | Peer of the above |
| `jsdom` | 31.3.0 | dev | DOM for component tests |
| `@types/node`, `@types/react`, `@types/react-dom`, `@types/ssh2` | as in `package.json` | dev | Type definitions |

`gitleaks` is a system binary, not an npm dependency. Adding a package that is not in this table requires updating the table first.

Target OS for v1: the OS the owner develops on (macOS). No OS-specific code is written except what `safeStorage` already abstracts. Windows is not blocked by this design, but is not tested.

## 3. Process boundaries

- `BrowserWindow` is created with `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`. Navigation to any origin other than the app's own and `window.open` are denied.
- A Content-Security-Policy that allows only the app's own scripts and styles is set on the renderer page.
- Import boundary, enforced by an ESLint rule and by a unit test that scans import statements:
  - `src/renderer/**` and `src/tools/*/ui/**` must not import from `src/main/**`, from the non-`ui` part of a tool, or from `electron`, `fs`, `net`, `child_process`, `ssh2`.
  - `src/tools/<a>/**` must not import from `src/tools/<b>/**`.
  - Types shared by both sides live in `src/shared/` and contain no runtime code with side effects.

## 4. IPC

All renderer-to-main calls go through one dispatcher in the main process. This is the single point where later changes attach cross-cutting checks (the lock gate of `password-protection` attaches here).

- Channel name format: `core:<service>:<action>` for shell services, `tool:<toolId>:<action>` for tools. `ScopedIpc` given to a tool can only register names under its own `tool:<toolId>:` prefix; the prefix is added by the dispatcher, the tool passes the short action name.
- Every registration carries metadata: `{ access: 'requires-unlock' | 'always' }`. The default is `requires-unlock`. In this change no lock exists, so the guard list is empty, but the metadata is stored and the dispatcher already calls an ordered list of guard functions before the handler. A guard receives the channel name and its metadata and either returns or throws a typed error.
- The dispatcher keeps the list of registered channels and exposes it to tests. Registering the same channel twice throws at startup.
- Preload exposes exactly three functions through `contextBridge`:
  - `invoke(channel, payload)`: rejects in preload when the channel does not match the two prefixes above; main rejects when the channel is not registered. Main is the authority; the preload check only narrows the surface.
  - `on(channel, listener)`: subscribe to main-to-renderer events (progress, status). Returns an unsubscribe function. The raw Electron event object is never passed to the listener.
  - `listTools()`: returns `{ id, title, status: 'ok' | 'failed', error? }[]` from the registry; `error` is the redacted message of a tool that failed at startup.
- Handlers validate their payload shape in the main process and return `{ ok: true, data }` or `{ ok: false, error: { code, message } }`. Error messages pass through the log redactor before they leave the main process.

## 5. Tool registry

- `src/main/registry.ts` holds an explicit array of imported `ToolModule` objects. Adding a tool is one new directory plus one line in this array; no existing tool file changes. Directory scanning at runtime is rejected: it does not work the same way in a packaged app and adds nothing for a handful of tools.
- At startup the registry validates each module (non-empty unique `id` matching `^[a-z][a-z0-9-]*$`, non-empty `title`), builds its `ToolContext`, calls `register(ctx)`, then `onAppStart(ctx)` if present. A failure in one tool is logged and that tool is marked failed; the app still starts.
- `ToolContext` also has `dataDir`, the tool's own directory `userData/<toolId>/`, set by the registry per tool; a tool writes its files only there.
- `ToolContext` has two members beyond `architecture.md` section 6: `session` with `hold(reason)` returning a release function, and `cipher` with `encrypt(name, data)` / `decrypt(name, data)` for tool-owned files that must be protected like secrets. In this change `session.hold` does nothing and `cipher` passes data through unchanged; `password-protection` supplies the real ones. Tools call them unconditionally.
- `ToolModule` and `ToolContext` otherwise follow `architecture.md` section 6. One optional field is added to `ToolModule` for use by `basic-ui`: `secretSlots?: { key: string; label: string; kind: 'apiKey' | 'passphrase' }[]`, the list of secrets the tool needs the owner to enter. Scaffold only defines the type.

## 6. Core services

All services are created in `src/main/index.ts` and receive their Electron dependencies (`safeStorage`, `app.getPath('userData')`, `Notification`, `Tray`) as constructor arguments, so unit tests replace them with fakes.

### 6.1 JSON store helper

One internal helper is used by every service that persists JSON: read with schema-version check, and write by creating a temporary file in the same directory with mode `0600`, flushing it, then renaming it over the target. A crash therefore leaves either the old or the new file, never a partial one. Every change is a read-modify-write, and the helper runs these one after another per file (an internal queue), so two overlapping calls cannot both read the old content and overwrite each other's change. A file that parses but does not have the expected shape (for example no `hosts` array) is treated like invalid JSON. A missing file is treated as empty. A file that is not valid JSON or whose `version` is unknown puts that service into an error state: reads return the error for display, every write is refused, and the file is left untouched. The app still starts.

### 6.2 `secrets`

- Storage: `userData/secrets.json`, `{ version, entries: { [name]: base64 ciphertext } }`.
- Encryption: value passes through a `SecretCipher` interface, then `safeStorage.encryptString`. In this change the `SecretCipher` is the identity function. `password-protection` replaces it with a password-bound cipher; the interface exists now so that change does not rewrite the service.
- If `safeStorage.isEncryptionAvailable()` is false, or (on Linux) the selected backend is the plain-text one, `set` and `get` throw. There is no unencrypted fallback.
- API (main process only): `set(name, value)`, `get(name)`, `delete(name)`, `has(name)`, `describe(name, kind)` returning `{ isSet, last4? }`. The caller of `describe` takes `kind` from the declared slot or from the host secret name, never from renderer input. `get` is never registered on any IPC channel.
- Every value returned by `get` is registered with the log redactor (section 6.5) before it is returned.
- Name format: `<toolId>.<key>` for tool secrets, `host.<hostId>.<key>` for per-host secrets.

### 6.3 `hosts`

- Storage: `userData/hosts.json`.
- Record: `id` (UUID), `name` (unique, 1 to 64 characters), `address`, `port` (default 22), `user`, `auth`, `hostKeyFingerprint`, optional `jumpHostId`, optional `tags`.
  - `auth` is `{ type: 'key', keyPath }` (`keyPath` is required: the path to a private key file on this computer; its passphrase, if any, is the secret `host.<id>.passphrase`) or `{ type: 'password' }` (the secret `host.<id>.password`). There is no other auth type. The app never stores SSH private key content.
  - `tags`: at most 10 entries, each 1 to 32 characters of `a-z`, `0-9`, `-`, `_`.
  - `hostKeyFingerprint` is the SHA-256 fingerprint of the server's host key in OpenSSH form: the text `SHA256:` followed by the base64 digest without trailing `=`. Empty means "not confirmed". See 6.4.
  - The stored fingerprint is cleared whenever `address`, `port` or `jumpHostId` changes. The jump host is included because the same address reached through a different jump host can be a different machine.
  - `keyPath` must be an absolute path; `~` is not expanded.
- Deviation from `architecture.md` section 5: the host record does **not** carry the deployment adapter or any certificate path. Those are specific to the `cert` tool and live in that tool's own configuration, keyed by host id. Reason: the core inventory must not change shape each time a tool needs per-host settings.
- Validation in the main process on create and update: `address` is a hostname or IP literal, `port` is 1 to 65535, `user` is non-empty and matches a conservative POSIX user-name pattern, `jumpHostId` names another existing host, is not the host itself and does not form a cycle. Errors are returned per field.
- Removal is refused when the host is the jump host of another host, or when a removal guard refuses. `hosts.addRemovalGuard(fn)` lets a tool register a function that receives the host id and returns a refusal message or nothing; the `cert` tool uses it to refuse removal of a host that is a target of its active run. The core service knows nothing about tools.
- Deleting a host also deletes its `host.<id>.*` secrets.

### 6.4 `ssh`

- Library: `ssh2` (`architecture.md` section 2).
- Operations: `exec(hostId, command)` returning exit code, stdout, stderr; `upload(hostId, data, remotePath, mode)` over SFTP from an in-memory buffer; `probeHostKey(hostId)`, the only operation exempt from the fingerprint check: it connects, returns the presented SHA-256 fingerprint and disconnects without authenticating, running a command or transferring a file.
- Host key checking is mandatory. A connection is refused when the server key's SHA-256 fingerprint differs from `hostKeyFingerprint`, and refused when no fingerprint is stored. The fingerprint is stored only after the owner confirms the value returned by `probeHostKey` in the UI. Reason: this channel carries the wildcard private key; an unverified host would receive it.
- Jump host: connect to the jump host, open a forwarded stream to the target, run the second SSH session over that stream. One level only.
- One host at a time, one connection per operation batch, closed in a `finally` path. Connect and command timeouts are explicit.
- Command output passes through the redactor before it is logged or returned to the renderer.

### 6.5 `logs`

- One file per operation: `userData/logs/<yyyy-mm>/<operationId>.jsonl`, one JSON object per line: timestamp, step name, level, message, optional structured fields. Append only.
- An index line per operation (id, tool, start time, final outcome) is appended to `userData/logs/<yyyy-mm>/index.jsonl`, so listing operations does not open every file.
- Redaction runs on every string before it is written, in this order:
  1. Exact-value replacement of every secret value registered by `secrets.get`. `secrets.set` rejects values shorter than 6 characters, so every stored secret is long enough to be replaced without damaging unrelated text.
  2. Pattern rules: PEM blocks (`-----BEGIN ...-----` to the matching `END`; private key blocks at the least), query parameters named `ApiKey` / `api_key` / `token` / `password` matched case-insensitively, `Authorization` header values, and the `user:password@` part of URLs.
  The replacement text is the fixed string `[REDACTED]`.
- Reading is paginated: `listOperations({ month, cursor, limit })` and `read(operationId, { offset, limit })`. Nothing loads a whole month into memory. Limits have a hard maximum enforced in the main process.
- No automatic deletion in v1; volume is a few operations per quarter.

### 6.6 `notify`

- `notify(title, body)` shows a system notification; `setTrayState('normal' | 'warning')` switches the tray icon. The tray is created at startup; closing the window keeps the app in the tray.

### 6.7 Ownership of core IPC channels

This change provides the services and the dispatcher, and registers exactly one channel, `core:tools:list`, which backs the preload function `listTools()` (accepted at code review: the function needs a channel, and routing it through the dispatcher keeps a single raw IPC handler). It registers no other `core:*` channel. The `core:hosts:*`, `core:secrets:*` and `core:logs:*` channels are registered by `basic-ui` (listed in its design, section 4) and the `core:auth:*` channels by `password-protection`. All validation rules stated in this section are implemented inside the services, so every channel that calls a service gets them.

## 7. Repository hygiene

- `.gitignore` contains the entries listed in `README.md` "Preventing accidental commits".
- `hosts.example.json` uses `example.com` and addresses from `192.0.2.0/24`.
- `.gitleaks.toml` plus the hook from section 2.
- Tests use only fabricated data.

## 8. Tests required by this design

Each must be able to fail on the defect named:

- Dispatcher: a channel registered under another tool's prefix is rejected; a duplicate registration throws; a guard that throws prevents the handler from running (assert the handler spy was not called).
- Import boundary: a fixture file in the renderer tree importing `fs` makes the boundary test fail.
- `secrets`: the file on disk does not contain the plain value; `describe` never returns the full value; when encryption is unavailable `set` throws and no file is written.
- JSON store: a simulated failure between temp-file write and rename leaves the previous file content intact.
- Redactor: a log line containing a registered secret, a PEM block, and a URL with `ApiKey=...` is written with all three removed.
- `ssh` (against an in-process `ssh2` server): connection is refused when the fingerprint is missing or different.
- `hosts`: invalid port, cyclic jump host and unknown jump host are rejected.

## 9. Compatibility and rollback

No previous version exists. Rollback is reverting the commits. Every persisted file carries `version: 1`.

## 10. Risks

| Risk | Handling |
|---|---|
| `sandbox: true` together with the chosen preload build output format | Verify in the first task that the preload script loads in a sandboxed renderer; adjust the preload build target, do not turn the sandbox off |
| `safeStorage` behaviour differs per OS | Service fails closed (6.2); only macOS is tested in v1 |
| `gitleaks` not installed on the developer machine | Hook fails with an install hint; it does not pass silently |
