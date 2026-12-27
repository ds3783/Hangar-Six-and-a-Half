# Design: ui-adjustments-5

## 1. Context

Sources read: `proposal.md`, `specs/cert-config-ui/spec.md`, `tasks.md`, `questions.md` of this change; `ConfigPanel` in `src/tools/cert/ui/Page.tsx`; `validateConfig` and the default configuration in `src/tools/cert/config.ts`; the `setConfig` handler in `src/tools/cert/index.ts`; the request body built in `NamecheapClient` in `src/tools/cert/namecheap.ts`; `test/ui/cert-tabs.test.tsx`.

Renderer only. No channel, payload, stored data, validation or request change. No new dependency.

## 2. Facts that shape the design

- The stored configuration has `namecheap.apiUser`, `namecheap.userName`, `namecheap.clientIp`, `namecheap.baseUrl`, `cloudflare.baseUrl`, and at the top level `wildcardName`, `zoneName`, `zoneId`, `currentCertificateId`.
- `NamecheapClient` sends `ApiUser`, `ApiKey`, `UserName`, `ClientIp`, `Command` in every request, taking the first, third and fourth from the stored configuration as they are.
- `validateConfig` in the main process requires a non-empty API user, a non-empty user name and a valid IPv4 address, and reports errors under the keys `namecheap.apiUser`, `namecheap.userName`, `namecheap.clientIp`.
- `ConfigPanel` renders every text field through one local helper that takes a label, a path into the draft and an error key. The helper has no help text today.
- The Configuration tab has two headings today, "Certificate" and "Namecheap and Cloudflare", one sentence about both secrets ending in "Both are entered in the Secrets tab.", and one note under "Certificate" saying which fields are kept while a run is not finished. `test/ui/cert-tabs.test.tsx` asserts the second heading and the secrets sentence.
- Whether Namecheap requires `ApiUser`, `UserName` and `ClientIp` on every request is unverified in this change (the documentation page could not be read by the PM or by the architect). The design does not depend on the answer because nothing sent changes.

## 3. Decisions

### 3.1 Stored shape and main process stay as they are

Superseded by the change `tool-secrets` (its design sections 3.4 and 3.6): the stored configuration holds accounts as lists, and the two credentials are entered in this page. The text below describes the state before that change.

The stored configuration keeps both `apiUser` and `userName`. `validateConfig`, the `setConfig` handler, the configuration store, the sealed file and the data format number are not touched. There is no migration and no new field: whether the second user name is shown is not stored.

Reason: an existing configuration loads unchanged, an older build reads what this build writes, and the request to Namecheap is built from the same two values as before.

Rejected: removing `userName` from the stored shape and sending the API user twice (changes stored data and removes a parameter value the API documents separately, for a case that cannot be verified here); storing the checkbox as a flag (a second source of truth that can disagree with the two values).

### 3.2 The second user name is chosen in the renderer at save time

The checkbox "Use a different user name for commands" is renderer state of `ConfigPanel`.

- It is computed when the configuration is read from the store (first load and "Reload configuration"): on when `apiUser` and `userName` are not the same string, off otherwise. An empty new configuration gives off.
- It is not recomputed from the answer of a successful save in the same visit: a checkbox the owner turned on stays on until the tab is loaded again.
- The text of "Command user name" is its own renderer state, separate from the draft. It is set from the stored `userName` when the configuration is read from the store (first load and "Reload configuration") and is otherwise changed only by typing in that field. Unchecking the checkbox hides the field and leaves this text as it is; checking it again shows the same text. A successful save does not change it.
- The configuration sent to `setConfig` is built at save time from the draft: `apiUser` is the text of "Namecheap username"; `userName` is the text of "Command user name" when the checkbox is on, and the text of "Namecheap username" when it is off. This happens before the call, so the main process validates the values that will be stored and is unaware of the checkbox.
- Consequence: with the checkbox off, a text typed earlier in "Command user name" is never stored, and it is lost when the configuration is read from the store again.

Rejected (ruling of the PM after developer and QA review): copying the username into the second value at the moment of unchecking. A misclick would then destroy what was typed.

Field errors: the error under `namecheap.apiUser` is shown at "Namecheap username"; the error under `namecheap.userName` is shown at the second field when it is visible. With the checkbox off the two sent values are equal, so a `namecheap.userName` error never exists without the same `namecheap.apiUser` error; it is not shown, and no error is left without a visible field.

### 3.3 Sections and texts

- Three headings in this order: "Certificate", "Namecheap", "Cloudflare". One save button for the tab, as today.
- The note about fields kept during an unfinished run names fields of two sections after the regrouping (wildcard name and certificate id in Certificate, zone name and zone id in Cloudflare). It is split in two, each next to the fields it names: one in the Certificate section about the wildcard name and the certificate id, one in the Cloudflare section about the zone name and the zone id, with the texts fixed in the spec. Rejected (ruling of the PM): one note above the first heading.
- The sentence about both secrets is split: one in the Namecheap section about the API key, one in the Cloudflare section about the token, each with the same "set (ends …)" or "not set" wording as today and a pointer to the Secrets tab. The exact sentences are fixed in the spec because tests match them.
- "Namecheap API URL" and "Cloudflare API URL" stay plain, always visible fields, last in their section. Nothing is collapsed.

### 3.4 Help text

The field helper gains an optional help text, rendered below the input in the muted text style and linked to the input with `aria-describedby`. Help texts contain no real address; an example address, when one is given, is from `192.0.2.0/24`.

## 4. Impact

- `src/tools/cert/ui/Page.tsx` (`ConfigPanel` only).
- `test/ui/cert-tabs.test.tsx`: the assertions on the heading "Namecheap and Cloudflare" and on the combined secrets sentence change to the new headings and sentences.
- No change in `src/main`, `src/tools/cert/config.ts`, `src/tools/cert/namecheap.ts`, `src/shared/api-types.ts`.

## 5. Compatibility and rollback

Stored data is byte-compatible in both directions. Rolling back the build restores the old form; a configuration saved by the new form has equal or different user names exactly as the old form could have saved them.

## 6. Risks

- Security: none added. No secret is shown or moved; the API key and token stay in the Secrets tab.
- Performance: none.
- Correctness: the only new logic is choosing the second value at save time; covered by the tests in section 7.

## 7. Tests

Besides the spec scenarios: with the checkbox off, typing a username and saving sends a configuration whose `apiUser` and `userName` are equal; a stored configuration with different values loads with the checkbox on and both fields unchanged, and saving without edits sends the same two values; turning the checkbox off with different values hides the second field and the next save sends the first value for both, and checking it again after that save shows the text typed before; a `Required` error for an empty username is shown at the single field; a request built by `NamecheapClient` from a configuration saved by the new form carries the same parameter names as before.
