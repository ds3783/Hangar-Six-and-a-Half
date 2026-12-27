## Why

Owner request (2026-12-26, with a screenshot of the Certificates > Run tab), quoted:

1. "这个界面应该 列出 本地最近已经reissue 的 的 证书， 应该支持直接从本地 deploy"
2. "应该把 reissue 和 deploy 拆成两个 步骤"

Scope set by the owner the same day, quoted:

> "没有过期提醒，不要自己私自添需求。 只有 reissue 和 deploy 。 证书列表只列本地最近的1份（每个域名）目前也只有1个域名需要"

## What Changes

- Reissue ends when the certificate is stored locally. It does not connect to any host.
- The Run tab shows the newest certificate stored on this computer for the configured domain, one entry only.
- Deploy sends that certificate to the configured deployment targets, as the deploy step does today.

## Out of scope

Everything else. In particular: no change to expiry reminders, to the "current version" rule or to retention; no choosing of hosts; no older versions in the list; one domain only.

## Impact

`src/tools/cert` (workflow, IPC, page), its tests and `README.md`. The deploy step of `cert-renew` (change `cert-auto-renew`) moves out of the reissue run; its behaviour is otherwise unchanged.
