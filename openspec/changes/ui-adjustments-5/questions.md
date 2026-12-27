# Questions for the owner: ui-adjustments-5

Non-blocking, defaults applied; answer only if you want otherwise.

1. You asked why more than the API key is needed. Namecheap's FAQ says the account user name acts as the API user and that an IPv4 address must be whitelisted before the API works, so the username and IP cannot be dropped without breaking requests; the page listing all required request parameters could not be read (HTTP 403), so this is confirmed against the FAQ only. Default: merge API user and user name into one field, keep the IPv4 field with explanatory help text.
2. Detecting this computer's public IPv4 automatically would remove one field but needs a request to an outside service. Default: not done (out of scope).
3. (Closed 2026-12-21) The owner's documentation address https://www.namecheap.com/support/api/global-parameters/ was read in the Orca built-in browser (the plain request gets a Cloudflare challenge). It lists ApiUser (max 20), ApiKey (max 50), Command (max 80), UserName (max 20) and ClientIp (max 15, "only IPv4 can be used") all as required, and says ApiUser and UserName are generally the same. So no field can be removed; merging the two user fields by default is consistent with the page.
4. Namecheap documents maximum lengths: user names 20 characters, API key 50, client IP 15. The app does not check the user name length today. Default: not added (out of scope); say so if you want a length check.
3. Not decided by the spec (QA notes, defaults applied): leading and trailing spaces in the username are saved and sent as typed; a username longer than 20 characters is accepted (Namecheap's maximum is 20); an IPv4 with spaces is refused, not trimmed. Default: unchanged; say so if you want trimming or a length check.
