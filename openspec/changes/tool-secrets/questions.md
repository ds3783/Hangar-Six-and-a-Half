# Questions for the owner: tool-secrets

Non-blocking, defaults applied; answer only if you want otherwise.

1. (Corrected 2026-12-21) Host passphrases and passwords are not entered in Settings > Secrets but in the host form (`HostsPanel`); the Secrets page listed only tool secrets. With the two credentials moved, the Secrets page would always be empty, so it is removed with its tab (Settings keeps Security). Say so if you want it kept.
2. Multiple accounts (item "多个 Namecheap 账户的需求澄清"): this change only makes the model ready (accounts as a list, credentials stored per account, one account on screen). The screen to add and choose accounts is a later change, once you tell me how many accounts and domains you manage. Default as stated.
3. Reply to the architecture rules I cited earlier: you are right that they are implementation constraints and must not decide the user interface or the data model. They are being changed here (the tool-declared secret names become tool-owned families). The security rule that secret values are never returned to the page stays, because entering a value does not need it to be returned.
