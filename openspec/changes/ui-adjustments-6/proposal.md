## Why

The owner tested Certificates > Configuration after `tool-secrets` and found two problems:

1. The two credentials (Namecheap API key, Cloudflare token) have their own Save and Clear buttons. Next to the page's "Save configuration" this is confusing. A stored credential also shows as a blank field, so the owner cannot tell it is filled.
2. Saving the page is refused when any field fails validation. The values (API user, keys, zone id, and so on) come from different platforms and are collected one at a time, so the page cannot be used: the owner cannot save what is already known.

## What Changes

- The credential inputs are saved together with the page by "Save configuration"; their own Save and Clear buttons and status lines are removed.
- A stored credential shows a mask (`******`) in its field, not a blank. Editing clears the mask first. The real value is never returned to the page.
- Saving the page is never refused because of validation. Validation messages are still shown next to the fields, as warnings. Starting a run still requires a valid configuration and complete credentials; the refusal moves from "save" to "run".

## Impact

- Replaces the "Credentials are entered in the tool page" input behaviour, the status line texts and the "Independence from the configuration" rule of `tool-secrets`, and the save-refusal rule of the configuration page.
- Affected: certificate tool configuration save and its validation, the Configuration page, tests and screenshots of those, README.
- No change to the credential name family, accounts, migration, or the write-only rule.
