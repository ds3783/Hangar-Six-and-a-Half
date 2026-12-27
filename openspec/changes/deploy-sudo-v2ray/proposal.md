# Deploy as root, and a v2ray service

## Why

Owner, 2026-12-27:

> 1. ssh 需要加一个选项 是否使用sudo，有些机器， 需要使用sudo su   把身份切换到root。
> 2. Service 需要  添加一个 v2ray。 默认配置也是同样用一套 证书配置 。

## What Changes

- A host has an option "use sudo". When it is on, deployment runs on that host as root.
- `v2ray` is added to the services a deployment target can have. It uses the target's certificate, like the other services, and comes with default commands.

## Not included

- Sudo passwords: `sudo` must be passwordless (owner, 2026-12-27). The account must be allowed to run `sh` through `sudo`.
- Other ways of becoming root.
