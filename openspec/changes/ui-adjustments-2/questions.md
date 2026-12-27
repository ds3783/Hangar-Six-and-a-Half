# Questions for the owner: ui-adjustments-2

None blocking; defaults applied, tell me only if you want otherwise.

1. Deployment targets (item 5): the code already puts them only in Certificates > Configuration; Settings has no deployment settings. Default: no change except a test. If you meant something else (for example per-host settings in the Hosts form), tell me what you saw.
2. Show-password scope (item 2): added to the six application password fields only. API key and host password inputs get none. Default kept because stored values must stay write-only.
3. Accepted risk (item 3): a 6 to 20 character password is much easier to guess offline if someone copies the app data file than the earlier 10 to 128 rule. Default: apply as asked.
4. 1Password (item 2): the browser extension does not run in Electron windows; the 1Password desktop app fill/Quick Access works through standard fields. Real fill is a manual check and is not tested here.
