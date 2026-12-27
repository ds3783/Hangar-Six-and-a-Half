## 1. Name
- [x] 1.1 Replace "Hangar6" with "Hangar 6½" in the window options, sidebar header, tray tooltip, `index.html` title, packaging display name only (build.productName becomes "Hangar 6½"; the technical identifiers, runtime name, user data path and keychain entry stay; record the runtime name and data path of the unpackaged and packaged app BEFORE changing it, and compare after), README and docs; update the tests and QA cases that assert the old name (list them in the review notes)
## 2. Password
- [x] 2.1 Length 6 to 20 in the shared constants, main-process validation (setup, change; not unlock), form texts and errors, docs; update the tests with boundaries 5/6/20/21 and the earlier-long-password unlock case
- [x] 2.2 Show/hide button in every application password field with accessible names and pressed state; reset to hidden on success, lock and unmount; hidden username field in the set-password, unlock and change-password forms; keep autocomplete values; no show control on secret or host-secret inputs (tests: toggle, reset on lock, attributes, absence on secret inputs)
## 3. Icon
- [x] 3.1 Script that generates the rounded Dock/package icon from `docs/app-icon.png`; use the generated file as the single icon for the main process and packaging; test corner transparency, center opacity and reproducibility; the existing hash test of `app-icon.png` stays unchanged; add the pixel comparison test and the two-run byte test
## 4. Cert tool
- [x] 4.1 Remove the chain-check section, its channel and code and tests; keep download verification (test: no channel registered, UI absent, broken chain still fails the download)
- [x] 4.2 Test that "Deployment targets" appears only in the Certificates Configuration tab
## 5. Verification
- [x] 5.1 Run lint, typecheck, tests, build, smoke, package, scan; refresh screenshots under `docs/qa/ui-redesign/screens/` for the changed screens
- [x] 5.2 Update `README.md`/`architecture.md` where they state the old password length, the chain check or the old name
