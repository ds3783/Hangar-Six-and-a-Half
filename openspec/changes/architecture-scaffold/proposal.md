# Change: architecture-scaffold

## Why
The repo has only README.md and architecture.md (draft 0.1). There is no code. All other changes depend on a working Electron + TypeScript + React skeleton with the core services boundary.

## What
- Create the project skeleton per `architecture.md` (directory layout, build/dev scripts, TypeScript config, lint, test runner).
- Main process entry, window, tool registry (`registry`), preload bridge exposing a whitelisted IPC surface only.
- Core services with typed interfaces and minimal implementations: `secrets` (Electron `safeStorage`), `hosts`, `ssh`, `notify`, `logs` (with secret redaction).
- Repo hygiene from README "安全守则": `.gitignore` entries, `hosts.example.json`, secret-scan pre-commit config.

## Out of scope
UI beyond an empty shell window, password protection, any cert logic.

## Acceptance
- `npm install && npm run build` succeeds; `npm test` runs unit tests for registry, secrets, logs redaction.
- Renderer has no direct access to fs/network/secrets (contextIsolation on, nodeIntegration off).
- No real domain/IP/key in the repo (checked by gitleaks and the fixture check in spec).

## Owner of design
架构师 writes design.md. Open decisions go to questions.md.
