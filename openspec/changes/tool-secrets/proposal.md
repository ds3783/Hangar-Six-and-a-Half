# Change: tool-secrets

## Why
The owner (2026-12-21): "你这个设计,没有考虑过系统未来的可扩展性,是非常糟糕的设计,namecheap 的api key 就应该放在 Certificates namecheap 栏目下面设置,而不是放到系统的settings里面 同时 cloudflare 也是一样。刚刚你说的要求是架构层面的要求 不是用户ui和数据结构设计的要求".

The owner is right. The first phase put every secret into one Settings page and allowed only secret names that tools declare in advance (`architecture-scaffold`, `basic-ui`). That is an implementation constraint of the architecture, and it was allowed to decide where the user enters a credential and how credentials are modelled. It forces two things the owner does not want: the Namecheap and Cloudflare credentials are entered far from the settings they belong to, and the credentials are two fixed global slots, so a second Namecheap account cannot be added without redoing the design.

## What
- The Namecheap API key is entered in the Namecheap section, and the Cloudflare token in the Cloudflare section, of Certificates > Configuration (`ui-adjustments-5`), next to the fields they belong to. Settings > Secrets no longer lists them.
- Credentials belong to an account, not to a fixed global slot. This change has exactly one Namecheap account and one Cloudflare account on screen, but the stored names, the configuration shape and the secret channel must not assume there is only one. Existing stored keys are carried over to the single account without the owner re-entering them.
- The security properties stay: a secret value is written, never returned to the page; shown as "set (ends ...)" or "not set"; stored encrypted with the data key.
- The architecture rule that tools declare their secret names in advance is changed so that a tool may also own a family of names for its accounts; the architect fixes the rule in `design.md`.

## Out of scope
A user interface to add more accounts (this change only makes the model ready for it); the host passphrases and host passwords (see `questions.md`); the password rules; data encryption.

## Acceptance
Both credentials can be entered, replaced and cleared in the Certificates Configuration page; the Settings Secrets page no longer shows them; a run works with a key entered there; an installation that already has a stored key keeps working without re-entry.
