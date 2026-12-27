# Questions for owner (non-blocking)
Password recovery: designed as impossible; "Reset" erases all stored secrets (hosts and certificate metadata kept). Minimum password length 10. Say if you want otherwise.
Accepted risk (tell me if not): "Reset" on the lock screen needs only the typed phrase RESET, not the password. Anyone at the computer can erase secrets and then set a new password and see hosts and certificate metadata; secrets are not exposed.
Verified: the repository contains no application code (only README.md, architecture.md, openspec/), so no secrets have ever been stored by this app; erasing existing secrets at first password setup loses nothing. The setup screen SHALL warn "existing stored secrets will be erased" when any exist.
