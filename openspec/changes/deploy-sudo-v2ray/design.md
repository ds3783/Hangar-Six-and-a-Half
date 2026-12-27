## 0. Decision from the owner

`sudo` needs no password on the machines concerned (Q1 a). The app sends no sudo password; the sentence "The tool never sends a sudo password" of `cert-auto-renew` stays.

## 1. Host option

- `Host` and `HostInput` gain `useSudo?: boolean`. Absent means off, so `hosts.json` stays version 1 and existing hosts are unchanged. `isHostShape` accepts a boolean or nothing; validation refuses anything else.
- The host form in `HostsPanel.tsx` gets a "Use sudo" checkbox. Changing it does not clear the host key fingerprint.
- It applies to the target host only, never to its jump host.
- An older build ignores the field and drops it when it saves that host.

## 2. Running as root (core ssh service)

- `SshService.exec(hostId, command, opts?)` with `opts = { asRoot?: boolean; input?: Buffer }`. `input` is written to the command's standard input, which is then closed.
- `asRoot` runs `sudo -n sh -c '<command>'`, the whole command quoted as one argument, so compound commands and the owner's commands run completely as root. `-n` makes `sudo` fail at once instead of waiting for a password. No terminal is requested.
- The command may end without reading its input (a refused `sudo`). The resulting write error on the stream is ignored; the result is the command's exit status and error output. It must never become an unhandled error in the main process.
- A root login with the option on also goes through `sudo`; without `sudo` it fails as the spec says.

## 3. Deploy

`DeployInput` gains `asRoot`. The adapter routes every remote operation through it: private key check, upload, ownership, backup, swap, service commands, restore, temporary file removal. The local TLS check is unchanged. With `asRoot` off the command list is exactly what it is today.

- **First step "become root"**: `test "$(id -u)" = 0` as root. Any other result ends the deployment of that host with that one step and the reason; nothing else is sent. The reason is the error output, bounded to 500 characters but not cut to its first line (the other steps of a deployment as root report it the same way), because a warning (for example about the host name) may come before the real message. This step must come first: the private key check reads exit status 1 as "no key", and a refused `sudo` also exits with 1.
- **Upload**: SFTP runs as the login user and cannot write root-only folders. With `asRoot` the certificate goes through standard input instead: `rm -f <tmp> && (set -C; cat > <tmp>) && chmod 644 <tmp>`. `set -C` does not follow a link somebody else placed at the temporary name. No copy is left in `/tmp` or a home folder.
- **Backup** with `asRoot`: `rm -f <bak>` before the copy, for the same reason.
- The new file is owned by root unless the target sets owner or group.

## 4. Confirmation

- `describeTarget`, `digestOfTarget` and `isConfirmed` take the host's `useSudo`. When on, the text starts with `runs as root (sudo)`. When off, the text is byte for byte what it is today, so existing confirmations stay valid.
- A host needs confirmation when its text differs from the confirmed one, so turning the option on asks again, and turning it back before confirming does not.
- Every place that builds or shows the text passes the option. When the set of hosts with the option changes, the page reads the texts to confirm again and keeps the unsaved form.
- A deployment reads the host record once and uses the same `useSudo` value for the confirmation check and for execution.

## 5. v2ray

- `ServiceKind` gains `v2ray` (`config.ts`, `ui/types.ts`, `KINDS`, the defaults in both `config.ts` and `Page.tsx`, the add buttons).
- Defaults: reload `systemctl restart v2ray`, status `systemctl is-active v2ray`, no pre-check. Restart because v2ray has no reload. No pre-check because the test command and the configuration path differ between v2ray versions and install methods. The unit name `v2ray` has not been checked on the owner's hosts; all fields are editable.
- It uses the target's certificate path like the other services. The file is written once, then each service's commands run.
- An older build shows the kind as unknown and does not deploy that target until the service is removed.

## 6. Security, compatibility, tests

- With the option on, the configured commands run with full root rights. The sudo rule on the host must allow `sh`, which amounts to allowing everything; a rule that lists only single commands does not work. The confirmation text shows that the host runs as root.
- A host whose sudo setting requires a terminal (`requiretty`) fails at "become root".
- The certificate folder on such a host should be writable by root only.
- No new dependency. No data migration.
- Files: `shared/ipc.ts`, `core/hosts.ts`, `core/ssh.ts`, `core-channels.ts`, `HostsPanel.tsx`, `adapters/ssh-file.ts`, `config.ts`, `workflow.ts`, `index.ts`, `ui/Page.tsx`, `ui/types.ts`, `scripts/capture/fixtures.cjs`, README, test fakes.
- Tests: with `asRoot` every command sent is wrapped, on the success path and on every rollback path; a refused `sudo` sends only the first step and shows its message; a command that exits without reading its input does not crash; the upload content arrives on standard input; option off gives today's commands; turning the option on unconfirms the host; a command with quotes and `&&` arrives unchanged inside `sh -c`; adding v2ray fills the defaults; nginx plus v2ray writes the file once.
