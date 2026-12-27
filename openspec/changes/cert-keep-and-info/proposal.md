# Keep the newest certificate per domain and show its details

## Why

Owner, 2026-12-27:

> 证书文件保存在本地， deploy 之后， 不要删，要留着 随时准备 重新deploy，并 需要显示 证书的 签发日期， 过期日期 域名 等基本信息
>
> 每个域名 只保存并列出最新的 一张证书， 因为一旦 issue  旧证书就作废了

Today the app keeps the current and the previous version, and removes older ones only after every target is verified. The Run tab shows the certificate id, the date stored and the expiry date, not the issue date or the domain.

## What Changes

- For each domain only the newest certificate is kept and listed. Storing a new one removes the older ones of that domain.
- A deployment does not remove the stored certificate; it can be deployed again at any time.
- The Run tab also shows the domain names and the issue date.
