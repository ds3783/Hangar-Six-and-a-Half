# Hangar 6½ — User Manual

English | [中文](README_zh.md)

Hangar 6½ is BroSix's IT toolbox, a desktop app. It currently has one tool, **Certificates**: it reissues a wildcard TLS certificate at Namecheap, proves domain control through a CNAME record in Cloudflare, stores the certificate on your computer, and deploys it to your hosts over SSH when you tell it to.

The interface is in English. The app is developed and tried on macOS.

## Contents

1. [What you need](#1-what-you-need)
2. [Install and start](#2-install-and-start)
3. [Password and locking](#3-password-and-locking)
4. [Configuration](#4-configuration)
5. [Hosts and deployment targets](#5-hosts-and-deployment-targets)
6. [Reissue a certificate](#6-reissue-a-certificate)
7. [Deploy the certificate](#7-deploy-the-certificate)
8. [Expiry reminder](#8-expiry-reminder)
9. [Logs](#9-logs)
10. [Your data: location, backup, reset](#10-your-data-location-backup-reset)
11. [Troubleshooting](#11-troubleshooting)

## 1. What you need

- **Namecheap**: a wildcard certificate, API access enabled (Profile → Tools → Namecheap API Access), an API key, and the public IPv4 address of this computer on the API allowlist.
- **Cloudflare**: the domain's DNS zone, its zone id, and an API token limited to DNS edit on that zone.
- **Hosts**: an SSH account on each server that can write the certificate file and reload the service, or an account with passwordless `sudo`.
- **Your private key and a CSR**: the app never creates, asks for or stores the certificate's private key.
- **To run from source**: Node.js 22.

## 2. Install and start

```bash
npm install
npm run dev       # run from source
npm run package   # build the app into dist/
```

`npm run dev` and the packaged app keep **separate data** (see section 10). The packaged app is not signed.

### Build installers

```bash
npm run dist      # build all installers into dist/installers/
```

Run it on a Mac with Apple silicon, after `npm install`. It deletes `dist/installers/` first and then builds eight installers. The names carry the `version` of `package.json`:

| System | Files |
|---|---|
| macOS | `hangar6-<version>-mac-arm64.dmg`, `hangar6-<version>-mac-x64.dmg` |
| Windows | `hangar6-<version>-win-x64.exe`, `hangar6-<version>-win-arm64.exe` |
| Linux | `hangar6-<version>-linux-amd64.deb`, `hangar6-<version>-linux-arm64.deb`, `hangar6-<version>-linux-x86_64.AppImage`, `hangar6-<version>-linux-arm64.AppImage` |

If one installer cannot be built, the others are still built, and the command ends with an error that names the failed one. Nothing is published or uploaded.

- **Network**: the first run needs a network connection. It downloads Electron for each system and the packaging tools from GitHub, and keeps them for later runs.
- **Rosetta**: two of the downloaded tools (for the Windows installers and the AppImages) are Intel programs, so the Mac needs Rosetta 2 (`softwareupdate --install-rosetta`).
- **The installers are not signed.** A copy that was downloaded is warned about or blocked:
  - macOS: open the app once, then choose **Open Anyway** under System Settings → Privacy & Security. If macOS says the app is damaged and offers no such button, remove the download mark in Terminal: `xattr -dr com.apple.quarantine "/Applications/Hangar 6½.app"`. Do this only for a file you built yourself or got from someone you trust.
  - Windows: in the "Windows protected your PC" window choose **More info**, then **Run anyway**.
- **AppImage and libfuse2**: an AppImage needs `libfuse2` on the Linux machine.
- **Chromium process sandbox on Linux**:
  - An AppImage started from its menu entry (`.desktop`) always runs without the sandbox.
  - An AppImage file started directly runs without it only when the system cannot create user namespaces (`unshare -Ur true` fails).
  - An app installed from the `.deb` keeps the sandbox.

The Windows and Linux installers have not been run on those systems.

Closing the window keeps the app running in the tray (menu bar). Choose **Quit** from the tray menu to exit.

## 3. Password and locking

**First start.** Set a password of 6 to 20 characters. It protects the app and encrypts the data it stores. A forgotten password cannot be recovered.

**Locking.** The app locks after 10 idle minutes (change it under **Settings → Security**, 1 to 60), when the computer sleeps, when the screen is locked, or when you click **Lock now**.

**Changing the password.** **Settings → Security → Change password**.

**Forgotten password.** On the lock screen choose **Forgot the password?**, type `RESET` and confirm. This erases **all** data of the app.

## 4. Configuration

Open **Certificates → Configuration**.

| Field | What to enter |
|---|---|
| Wildcard name | For example `*.example.com` |
| Current Namecheap certificate id | The id of the certificate in your Namecheap account that you want to reissue |
| Namecheap username | Your account user name |
| Use a different user name for commands | Only if the two differ |
| Allowlisted public IPv4 of this computer | The address you added to the Namecheap allowlist |
| Namecheap API URL | Filled in by default |
| Namecheap API key | From Namecheap |
| Cloudflare zone name / zone id | From the domain's overview page in Cloudflare |
| Cloudflare API URL | Filled in by default |
| Cloudflare token | DNS edit on this zone only |

Press **Save configuration**. Incomplete or invalid values are saved too, and are marked with a warning; correct them before you start a run.

A stored API key or token is shown as `******`. Type to replace it. Clearing a field you edited removes the stored value.

## 5. Hosts and deployment targets

Open **Certificates → Deployment targets**.

### Add a host

Press **Add host** and fill in:

- **Name**, **Tags**, **Address**, **Port**, **User**
- **Authentication**: **Key file** (path, and a passphrase if the key has one) or **Password**
- **Jump host**: optional, another host in the list
- **Use sudo**: run every deployment step as root (see below)

Press **Save host**. For a new host the app shows the server's SSH key fingerprint. Compare it with the one you expect, then **Confirm fingerprint**. The app connects only to confirmed hosts. **Verify** in the list repeats this check.

### Deployment settings

On the same page, tick **Deploy to this host**:

- **Certificate path (receives the full chain)**: the file on the host that is replaced
- **Owner**, **Group**: optional
- **Services**: add `nginx`, `shadowsocks`, `trojan` or `v2ray`. Each comes with default commands that you can edit. Check that the service names match your server.

### Confirm the commands

The app shows the exact commands it will run. Read them and press **Confirm these commands**. A host cannot be deployed to until this is done, and any later change to them needs a new confirmation. Use **Review commands** or **View commands** in the list to open them again.

### Use sudo

The app runs each step with `sudo -n sh -c '...'` and sends no sudo password. So the account needs passwordless `sudo` and must be allowed to run `sh`, which amounts to full root rights. Hosts that require a terminal for `sudo` do not work.

### Remove a host

**Remove** deletes the host together with its stored secrets and deployment settings.

## 6. Reissue a certificate

### Make a CSR

Use the private key that is already on your hosts:

```bash
openssl req -new -key example.com.key -out example.com.csr -subj '/CN=*.example.com'
```

If you use a new key instead, you must copy it to every host yourself; the app only writes the certificate file.

### Run it

1. Open **Certificates → Run**.
2. Paste the CSR, or use **Load CSR from a file**. Never paste a private key.
3. Press **Start reissue**.

The steps are:

1. Take your CSR
2. Request reissue at Namecheap
3. Write validation CNAME (in Cloudflare)
4. Wait for issuance
5. Download and verify certificate
6. Remove validation CNAME

The certificate is then stored on your computer. **Nothing is sent to your hosts yet.** Only the newest certificate is kept.

### When a run stops

| Button | When to use it |
|---|---|
| Retry step | A step failed; fix the cause first |
| Keep waiting | The certificate has not been issued in time |
| Re-trigger validation | Ask for the domain validation again |
| Check again / Send reissue | It is unclear whether Namecheap received the request. **Check again** first |
| Resume | The run was interrupted, for example by closing the app |
| Retry cleanup | The validation record could not be removed |
| Abandon run | Give up this run |

## 7. Deploy the certificate

1. On **Certificates → Run**, find **Stored certificate** and press **Deploy**.
2. Choose the hosts. All ready hosts are selected. A host marked *Needs correction* or *Needs confirmation* has to be fixed on the Deployment targets tab first.
3. Press **Deploy**.

Each host shows one line: **verified**, **failed** or **not deployed**. Click the line to see the steps. A failed host shows its error; **Retry host** tries it again, and **Force redeploy** repeats a successful one.

The certificate counts as deployed when every target is verified. You can do this in several rounds.

- If a check fails on a host, the app restores the old certificate there.
- **(TLS not checked)** means no TLS connection check was made for that host, for example because it is reached through a jump host. Check such a host yourself.
- Deployment does not continue by itself after the app is restarted.

## 8. Expiry reminder

When 30 days or fewer remain, the app sends a system notification, at most once a day, and marks the tray icon. It can check only while the app is running **and unlocked**.

## 9. Logs

**Logs** in the sidebar shows what the app did, by month. Choose an operation on the left to read its lines on the right. Secrets are removed before anything is written.

## 10. Your data: location, backup, reset

On macOS the data is in `~/Library/Application Support/`:

| How you run it | Folder |
|---|---|
| Packaged app | `hangar6` |
| `npm run dev` | `hangar6-dev` |

Once a password is set, the data files are encrypted; `auth.json`, used to check the password, is not.

**Backup**: quit the app and copy the whole folder. Do this before upgrading; an older version may not be able to read upgraded data.

**Reset**: erases hosts, configuration, certificates, run records, logs, keys and the password. It cannot be undone.

## 11. Troubleshooting

| Problem | What to check |
|---|---|
| Namecheap refuses the request | API access enabled, API key, user name, and that your current public IPv4 is on the allowlist |
| "Its common name must be …" | The CSR was made for a different name than **Wildcard name** |
| Waiting for issuance takes too long | The validation CNAME in Cloudflare; then **Keep waiting** or **Re-trigger validation** |
| Host shows "not verified" | Press **Verify** and confirm the fingerprint |
| "the server key has changed" | Find out why before replacing the stored fingerprint |
| Deployment fails with `sudo` | Passwordless `sudo` for `sh`; no terminal requirement |
| Deployment fails at the service check | The service name in the commands; the private key on the host matches the CSR |
| `npm run dev` still shows the Electron icon | macOS icon cache; restart the Dock |

---

Developers and AI agents: see [AGENTS.md](AGENTS.md) and [architecture.md](architecture.md).
