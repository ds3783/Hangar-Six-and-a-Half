## 1. Shell
- [x] 1.1 Sidebar, main area, status bar, "No tools", no-page placeholder (test: navigation, placeholder)
- [x] 1.2 Register `cert` placeholder tool and page (test: sidebar shows it)
## 2. Settings
- [x] 2.1 Main-process hosts handlers with per-field validation (test: invalid cases)
- [x] 2.2 Hosts tab: list, add, edit, remove with confirmation (test: refresh after each)
- [x] 2.3 Host key probe and confirm (test: stored only after confirm; address change clears)
- [x] 2.4 Secrets tab and handlers: slot/host names only, min length, last4 rules, input cleared (test: unknown name rejected, 6-char API key shows only "set")
- [x] 2.5 Channel enumeration test: no response contains a stored secret value
## 3. Logs
- [x] 3.1 Operation list and paged lines (test: page two does not re-request page one; empty; unreadable)
