## 1. Crypto and storage
- [x] 1.1 scrypt KEK, wrapped DEK in `auth.json`, SecretCipher with DEK, verify unlock time on this machine (test: no plaintext on disk, wrong password fails, ciphertext swap fails)
- [x] 1.2 Setup (length rule, erase leftover secrets when auth.json absent) and forged file test
## 2. Enforcement
- [x] 2.1 Lock guard on the dispatcher (test: runtime channel enumeration; allowed set equals exactly the four channels status, setup, unlock, reset)
- [x] 2.2 Throttling with persisted counter, injectable clock (test: delay table, lockout rejects correct password, restart)
## 3. Lock lifecycle
- [x] 3.1 Idle via system idle time, lock-screen and suspend events, range 1-60 (test: fake idle; confirm APIs on the pinned Electron)
- [x] 3.2 Session holds with 2 h limit (test: hold, release, timeout)
- [x] 3.3 Change password (test)
- [x] 3.4 Reset with RESET phrase (test)
- [x] 3.5 UI: set password, lock screen replacing the shell tree, settings for timeout (test: no state survives lock)
- [x] 3.6 Password never in logs or files (test)
- [x] 3.7 Corrupt auth.json state (test: only status and reset accepted)
- [x] 3.8 Erase warning on set-password screen (test)
