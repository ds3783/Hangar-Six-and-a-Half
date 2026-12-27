## 1. Storage (after `design.md`)

- [x] 1.1 Stop writing the two fields nothing reads (`design.md` 1); no conversion; compatibility test with data written by the current code
- [x] 1.2 Host save and removal cover connection, secret, deployment settings and confirmation as specified; tests for a failing write
- [x] 1.3 "Save configuration" no longer writes deployment settings or confirmations; test that it keeps them
- [x] 1.4 Remove leftovers of removed hosts at every unlock (nothing when the host list is unreadable)
- [x] 1.7 Remove host passwords and passphrases of removed hosts at every unlock, in the core (`design.md` 2); nothing when the host list or the secrets cannot be read
- [x] 1.5 The Run tab lists existing hosts only
- [x] 1.6 Unsaved Configuration input survives a visit to the Deployment targets tab

## 2. Deployment targets tab

- [x] 2.1 Host list with deployment states and the loading, empty and failure states
- [x] 2.2 Add/edit sub-page with "Connection" and "Deployment", fixed "Save host"/"Cancel", field errors and warnings
- [x] 2.3 Masked stored host secret
- [x] 2.4 Confirmation popup, including its order after the "Host key" dialog
- [x] 2.5 Removal; remove the old "Deployment targets" and "Confirm commands" blocks and their now-unused code

## 3. Other screens

- [x] 3.1 Extend the screenshot script (fake data only) so that every mockup state of every screen, including the Deployment targets tab, is captured in light and dark at full scroll length; compare each pair, correct every visual difference (the dropdown arrow is one), and list in `review.md` each compared state and each remaining difference with its reason

## 4. Verification

- [x] 4.1 Update the project tests; delete tests that describe the replaced layout
- [x] 4.2 Typecheck, lint, tests, build, package, smoke, screenshots (developer; QA does not repeat packaging, smoke or screenshots)
