# Questions for the owner: data-encryption

Non-blocking, defaults applied; answer only if you want otherwise.

1. Forgotten password now loses everything: reset erases hosts, certificate configuration and certificates too, not only secrets (the old data key is gone). Default: accepted, stated plainly in the reset dialog.
2. Daily certificate expiry reminder while the app is locked: with everything encrypted the app cannot read the expiry. The architect proposes options in `design.md` (for example: remind only when the app is unlocked, or keep one minimal plain date). Default: remind only when unlocked, no plain data.
3. A 6 to 20 character password now protects more data, so the earlier warning about easy offline guessing matters more. Default: unchanged, as you asked.
4. Known limits (for your information, no decision needed; details in `design.md` section 10): plain files deleted by the migration may still be recoverable from the disk and from older backups or snapshots such as Time Machine, which this app cannot clean; replacing a file with its own earlier valid version is not detected; file sizes, modification times, number of operations, month folder names and certificate version time stamps remain visible.
