# Design: ui-adjustments-6

## 1. Context

After testing `tool-secrets` the owner wants two changes on Certificates > Configuration: the two credentials are saved with the page by "Save configuration" and a stored one shows a mask; and a save is no longer refused because a field is empty or invalid, since the values are collected from several platforms over time. The behaviour is in `specs/cert-config-saving/spec.md`, including its rulings on the developer's and QA's reviews. This document fixes how the save works in the main process, what is still refused and where, how credentials travel with the save, and what an invalid stored configuration means for every reader.

## 2. Facts that shape the design

From reading the code; nothing was run.

- `ConfigStore.save` in `src/tools/cert/config.ts` runs `validateConfig` and throws `ConfigValidationError` when any message exists. The same function also refuses a stale certificate id (`STALE_CONFIG`), keeps the fields a run depends on while a run is not finished (wildcard name, zone name, zone id, certificate id, the two account references, the account entries in use), and passes the wildcard name through `checkWildcardName`, which throws on an invalid name.
- `validateConfig` holds rules about values the owner types (required fields, IPv4, URLs, zone, wildcard name, paths, modes, service commands) and rules about accounts (lists non-empty, ids well-formed and unique, the two references name an entry).
- The account id is a segment of the stored secret name (`namecheapKeyName`, `cloudflareTokenName`); the per-tool secrets object refuses a malformed name. The id is also used as a key of the credential status object in the view.
- `Workflow.preflight` in `src/tools/cert/workflow.ts` runs `validateConfig` and the credential checks when a run starts.
- Later steps of a run read the configuration again from the store and do not validate it. Every Namecheap and Cloudflare client of a run is built in two private functions of `Workflow` (`namecheap` and `cloudflare`), which resolve the account the run recorded. Every deployment to a host goes through `deployOne`, which refuses a host whose target text is not confirmed (`isConfirmed`).
- The entries of the workflow are `startRun`, `resumeRun`, `retryStep`, `retryHost`, `sendReissue`, `keepWaiting`, `retriggerValidation`, `retryCleanup` and `abandonRun`. A waiting run also polls in the background between entries.
- The expiry check (`checkExpiry` in `src/tools/cert/reminder.ts`) reads the certificate's `meta.json` and its own state, not the configuration. The conversion check of `tool-secrets` (`src/tools/cert/upgrade.ts`) looks at the version number only and the conversion copies values without validating them.
- The store behind `ConfigStore` checks on every read that `targets` and `confirmed` are objects and the two account lists are lists; a file that fails is reported as damaged, with the reset note.
- `config.json` and `secrets.json` are two files. There is no write that covers both.

## 3. Decisions

### 3.1 Save stores what was entered; validation moves to the places that use the values

`ConfigStore.save` no longer calls the value validation and never throws `ConfigValidationError`. It refuses only:

- a request that is not structurally a configuration: not an object, a field of the wrong type (a list that is not a list, `targets` or a target that is not an object, a target whose `services` is not a list, a text field that is not text). This is the shape the store checks on read and the shape `describeTarget` walks; storing a violation would make the next read report the file as damaged;
- a violation of the account rules: an empty account list, a malformed or duplicate account id, a reference to an account that is not in its list. The page has no account controls and cannot produce these; only a call that does not come from the page can. The id is a segment of the stored secret name and a key of the status object, so every reader may rely on these rules holding for a stored configuration;
- a stale certificate id (`STALE_CONFIG`), as today.

These refusals keep the code `VALIDATION` with the message under the key of the list or reference. Everything else is stored as entered: empty and invalid values, and an invalid wildcard name (normalised to trimmed lower case only when it is valid, otherwise as typed). The fields kept while a run is not finished keep their stored values as today; this is not validation.

### 3.2 Readers of a configuration that may be invalid

One function gives the warnings: the existing rules of `validateConfig`, unchanged in text and keys, so the page, the run start and the run entries all speak with the same messages.

| Reader | Behaviour |
|---|---|
| Page load (`getConfig`) and the answer of a save | Never fails because of values. Answers the configuration and `warnings` (field key to message). When no configuration file exists yet the warnings are empty, so a page that was never saved shows none. |
| Credential status in the view, the account in use | Unchanged in how they resolve accounts: the account rules hold for every stored configuration (3.1). The answer carries `isSet` only (3.4). |
| Text and digest of a target | Unchanged; they work on any text. |
| Confirmation | A target with any warning is never confirmed: `isConfirmed` answers no for it whatever digest is stored, and `confirmHostCommands` refuses it with a message (text for product to fix; proposed "Correct the values of this host before confirming."). Stored digests are not rewritten; a target that becomes valid again with the same text is confirmed again by its old digest, since the owner confirmed exactly that text. |
| Conversion check and conversion of `tool-secrets` | Unchanged. |
| Expiry check | Unchanged. It does not read the configuration. |
| Removal guard of hosts | Unchanged; it reads the keys of `targets`. |

### 3.3 Where a run validates

Saving no longer protects a run, so the run protects itself in three layers. All use the existing messages ("The configuration is incomplete: <first message>", "The Namecheap API key is not set", "The Cloudflare token is not set", and the deployment message about unconfirmed commands).

1. Start: `startRun` keeps `preflight` as it is.
2. Every entry that continues a run validates the whole configuration and both credentials before it does anything: `resumeRun`, `retryStep`, `retryHost`, `sendReissue`, `keepWaiting`, `retriggerValidation`. A refusal changes nothing in the run record; the owner corrects the configuration (the save is not refused) and uses the entry again.
3. Points of use, which also cover the background polling of a waiting run and the two entries that are not gated:
   - The two functions of `Workflow` that build the Namecheap and the Cloudflare client validate the resolved account before a client exists: its URL must pass the https rule and its required fields must be present. A client is never built for an account that fails, so a credential is never sent to an address that fails the rule. A client holds the account values it was built with and is not affected by a later save: an edit takes effect when the next client is built, not in the middle of a request sequence of an existing one. The longest such sequence is the waiting poll: `poll` in `Workflow` builds one Namecheap client when the wait starts and uses it for every status query until the current poll window ends (at most 60 minutes), so after an edit these queries keep going to the address the client was built with. The step that asked for the client fails with the configuration message, as any step failure does today.
   - `deployOne` refuses a host whose target has a warning, through `isConfirmed` (3.2), before any connection.

`retryCleanup` and `abandonRun` are not gated at entry: the owner must always be able to leave a run. If they need a client, layer 3 still applies, and a refused cleanup is recorded as the cleanup failure it is today.

The values the run depends on beyond the accounts and targets (wildcard name, zone name, zone id, certificate id) cannot change while a run is not finished, and were valid at the start.

### 3.4 Credentials travel with the save

`tool:cert:setConfig` gets an optional part `credentials`, beside `config`, never inside it:

```
credentials: { namecheap?: Change, cloudflare?: Change }
Change = { accountId, action: 'set', value } | { accountId, action: 'remove' }
```

A provider that is absent is the untouched state: the request then holds no value field for it at all. The three states are told apart by this form only; no text is ever compared with the mask, so the six characters `******` typed by the owner arrive as `action: 'set'` with that value and are stored. The mask text exists in the page only and is in no request, file or log.

The channels `tool:cert:setCredential` and `tool:cert:clearCredential` are removed; nothing else calls them.

Order inside the handler, and what a failure leaves behind, since two files cannot be written as one:

1. Shape of the whole request, including the credential part (known provider, known action, `accountId` and `value` are text). A failure refuses the call; nothing is written.
2. The configuration save of 3.1. If it fails (stale id, write error) the call fails and no credential is written.
3. Each credential change, one after the other, each on its own:
   - `set`: the account must be an entry of the saved configuration; the value goes through the per-tool secrets object and its length rule (6 to 4096), with no trimming. Allowed while a run is not finished: the run reads the stored value when it uses it.
   - `remove`: refused while a run is not finished, with "A run is not finished. This credential can be removed after the run is finished or abandoned."; otherwise deleted.
   - A failure of one change (length, unknown account, removal during a run, keychain not available) is caught and reported for that credential; its stored value is unchanged, and neither the other credential nor the saved configuration is undone.

Answer of `setConfig`: the view of `getConfig` (configuration, target texts, `warnings`, credential status) plus

```
result: {
  kept: string[],
  credentials: { namecheap?: Outcome, cloudflare?: Outcome }
}
Outcome = { outcome: 'stored' | 'removed' | 'failed', message? }
```

The configuration fields are one file and one write, so they are stored all together or the call fails; `kept` names the fields whose sent value was not stored because a run is not finished. A provider that was untouched has no outcome. No answer contains a value.

The credential status in every answer is `isSet` only. The last four characters are no longer sent to the page, since the page does not show them; the function of the secrets service that computes them stays.

### 3.5 The page

The page keeps, per credential, whether its text was edited and the text. It never holds a stored value. Which user action counts as an edit, the mask, the description text and the behaviour of the show and hide control are fixed in the spec; the page maps them to the three request states of 3.4. After a save the fields whose outcome is `stored` or `removed` return to the unedited state according to the new `isSet`; a field whose outcome is `failed` keeps its text and shows the message; when the call itself fails every edited field keeps its text. "Reload configuration" and the stale notice drop edited credential texts.

Warnings are shown beside their fields on both tabs in a tone different from errors; they never disable "Save configuration".

### 3.6 What is replaced

- `tool-secrets` design 3.3 (the two credential channels and their answers) is superseded by 3.4 here; the name rule, the per-tool secrets object, the single implementation of the length rule and the conversion are untouched.
- The rule that a save is refused for invalid values is replaced by 3.1 to 3.3.
- Tests that assert a refused save for invalid values, the credential buttons, status lines and the two channels are replaced; the developer's list in `review.md` is the starting point and the final list goes into `tasks.md`.

## 4. Impact

- `src/tools/cert/config.ts`: `ConfigStore.save` without value validation, with the shape check; warnings function; `isConfirmed` and `confirm` refuse a target with warnings; whether a configuration file exists.
- `src/tools/cert/index.ts`: `setConfig` with the credential part and `result`; `warnings` in the view; status reduced to `isSet`; the two credential channels removed.
- `src/tools/cert/workflow.ts`: validation at the six continuing entries and in the two client-building functions.
- `src/tools/cert/ui/Page.tsx`: credential fields with mask and state, one save, warnings.
- No change to the stored shapes, the secret names, the conversion, the core, or the data format.

## 5. Compatibility and rollback

No stored format changes. A configuration saved with invalid values is read by an older build without error as long as its shape is intact; that build would refuse the next save until the values are valid. Rollback is a code revert.

## 6. Risks

- Security: an account URL that is not https, or a target path with control characters, can now be stored at any time, also during a run. The protection is no longer one check at save but the layers of 3.3; the two client-building functions and `deployOne` are the points that must not be bypassed. A later change that builds a client elsewhere would skip the https rule; a test that fails when a client is built outside these two functions is required (7).
- A run can be stopped in the middle by an edit that makes its account or a target invalid. It continues after the value is corrected.
- A save can end half done: configuration stored, one credential refused. The answer says so per credential and nothing is rolled back.
- The page no longer shows the last four characters, so two keys cannot be told apart on screen. Accepted by the proposal.

## 7. Tests

Besides the scenarios of the spec:

- Save: every value message of the validation alone and all together is stored and answered as a warning; the file reads back with the same values; an invalid wildcard name is stored as typed and a valid one normalised; a request with a wrong shape is refused and the file bytes are unchanged; an empty account list, a malformed id, a duplicate id and a dangling reference are each refused with `VALIDATION` and the file bytes are unchanged.
- Never saved: `getConfig` without a configuration file answers no warnings.
- Run start after a save with warnings: refused with the unchanged messages for the configuration, for a missing Namecheap key and for a missing Cloudflare token; no network call is made.
- Each of the six continuing entries, with a configuration made invalid after the start: refused with the configuration message, the run record unchanged, no network call and no connection.
- Points of use: with an account URL changed to a non-https address during a waiting run, no request ever goes to the new address and the canary credential appears nowhere outside requests to the old one. A client that already exists keeps the account values it was built with, which passed the rules then, so a poll in progress keeps sending its status queries to the old address until the current poll window ends (at most 60 minutes); the next time a client is built (the next step, or the next entry) the account is judged again, no client is built, and the step fails with the configuration message; a target made invalid after confirmation is not deployed and no connection is opened; the target is confirmed again after its text is restored.
- Guard of the guard: clients of a run are built only in the two functions (a source check, as the existing dependency-direction tests do).
- `retryCleanup` and `abandonRun` work with an invalid configuration as far as they need no client, and record a cleanup failure when they need one.
- Credentials with the save: set, remove and untouched for each provider independently; the request of an untouched credential has no value field; `******` is stored as a value; six spaces are stored as typed; one too short while the other is valid; a failed configuration save writes no credential; removal during a run is refused with its message and replacement is stored; unknown account.
- Never returned: no answer holds a value or the last four characters; the canary scan of `tool-secrets` is repeated on the new request form, including the failure answers, and also scans for the mask text in files, logs and channels.
- Removed channels: `tool:cert:setCredential` and `tool:cert:clearCredential` are answered as unknown channels.
