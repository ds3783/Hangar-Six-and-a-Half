# Certificate storage layout

## Why

The owner deleted the files under `cert/` believing it held only certificates, and lost the certificate tool's configuration with them. Owner, 2026-12-27:

> 1. 这个设计不对, cert目录 不是应该只保存证书么? 命名 完全错了 2. 请重构系统,不让 cert目录那么多层级

`cert/` is the certificate tool's whole data directory, named after the tool id: configuration, reminder state, run records, an index and, several levels down, the certificates.

## What Changes

- A folder whose name says certificates holds stored certificates only.
- Configuration, run records and reminder state move out of it, to places named for what they hold.
- Stored certificates sit directly in that folder, without subfolders.
- Data in the old layout is converted automatically.

## Unchanged

- Every file stays encrypted and no file or folder name contains a domain (`data-encryption`).
- What the app does with certificates (reissue, deploy, which versions are kept).

## Not included

- Recovering files that were already deleted.

## Order

Development starts after `user-csr` has passed review; both change the same files.
