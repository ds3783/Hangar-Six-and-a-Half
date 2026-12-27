# Change: ui-adjustments-5

## Why
The owner (2026-12-21), about the Configuration tab of Certificates: "1. namecheap的 配置 和 cloudflare的配置分开,现在乱七八糟的 2. namecheap 不是应该输入api key 就行么?为什么还需要 Allowlisted public IPv4 of this computer,Namecheap API user 这些,请参考 namecheap api 明确具体字段的正确性".

Verified against Namecheap's API FAQ (https://www.namecheap.com/support/knowledgebase/article.aspx/9739/63/api-faq/):
- "Your Namecheap account username will act as API username." So the API user and the user name are normally one value.
- "you should whitelist at least one IP before your API access begin to work ... only IPv4 addresses can be used."
- The API key is created in Profile > Tools > Namecheap API Access.

Not verified (the page with the global request parameters returned HTTP 403): that every request must carry ApiUser, ApiKey, UserName, Command and ClientIp. The current code (`namecheap.ts`) sends all of them, and the Namecheap API documents them as global parameters; the developer must confirm this against the live documentation or the sandbox before removing any field.

## What
- Group the settings by provider on the Configuration tab: a Certificate section (wildcard name, current certificate id), a Namecheap section and a Cloudflare section (zone name, zone id, API URL). Each provider section shows its own secret status and a pointer to the Secrets tab.
- Namecheap section fields, in this order, with help text: Namecheap username (used as both API user and user name), allowlisted public IPv4, API URL. A separate "executing user name" is shown only when the owner opts in ("Use a different user name for commands"), because it is normally identical.
- The API key stays in the Secrets tab; the Namecheap section says whether it is set.
- Cloudflare zone name and zone id move from the Certificate section to the Cloudflare section.
- Stored configuration keeps working: no migration beyond reading the old `apiUser` and `userName` fields (if they differ, the opt-in is on).

## Out of scope
Detecting the public IP automatically; changing what the app sends to Namecheap or Cloudflare; the Secrets tab; other tabs.

## Acceptance
The Configuration tab shows separate Certificate, Namecheap and Cloudflare sections; a new user only fills in the Namecheap username, the whitelisted IPv4 and, in Secrets, the API key; an existing configuration loads unchanged and a request to Namecheap still carries the same parameters as before.
