## 1. Skeleton
- [x] 1.1 Initialize Electron + TypeScript + React project with dev/build/test/lint scripts (test: `npm run build` succeeds)
- [x] 1.2 `.gitignore`, `hosts.example.json`, gitleaks via pre-commit with scan command and install note in README (test: clean scan plus negative fixture detected)
- [x] 1.3 Dependency list documented in design.md before use
## 2. Main process
- [x] 2.1 Window creation with contextIsolation on, nodeIntegration off; preload whitelist (test: unknown channel rejected)
- [x] 2.2 Tool registry (test: registering and listing tools)
## 3. Core services
- [x] 3.1 secrets via safeStorage (test: describe() returns only isSet and last4 per rule; the IPC-level check is in basic-ui 2.5)
- [x] 3.2 hosts service (test: persists)
- [x] 3.3 ssh service: exec, SFTP upload, host key verification policy per design (test: mock server)
- [x] 3.4 notify service (test: call made)
- [x] 3.5 logs with redaction rules, one test per rule, and paged reading (listOperations by month, read lines with cursor) (test: each rule, paging)
- [x] 3.6 Pure IPC dispatcher with guard hook, enumeration, tool prefix (test: all scenarios, no Electron)
- [x] 3.7 Replaceable crypto backend with fake (test: runs under npm test)
## 4. Docs
- [x] 4.1 Sync architecture.md with design (package hangar6, tool id cert, per-tool deploy config, host key check, secretSlots)
- [x] 4.2 Atomic JSON store helper, import-boundary lint rule, CSP and sandbox verification, tray (test each)
- [x] 4.3 ssh probe operation, listTools with status/error, ToolContext session and cipher (test)
