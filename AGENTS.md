# Hangar 6½

> Authorized personnel only. Personnel count: 1.
>
> 闲人免进。在编人员：1 名。

[中文](#中文) · [English](#english)

---

## 中文

> **动手之前先读 [architecture.md](architecture.md)。** 目录结构、工具模块接口和公共服务边界以架构文档为准，本文件只是概览。使用说明见 [README_zh.md](README_zh.md)。

### 这是什么

**Hangar 6½**（六号半机库）是一个跑在自己电脑上的 Electron 桌面工具箱。地图上找不到这个机库，前六个机库也不存在。里面停放的是各种个人运维工具，每个工具是一个独立模块。

代码里的短名是 `hangar6`，因为 `½` 放进路径和包名里会出事。

### 当前状态

**`cert` 工具已实现。** 下面描述的是现有功能。

**目前是私有仓库，将来可能开源。** 因此从第一次提交起就按公开仓库的标准管理：任何密钥、私钥、真实域名和主机信息都不得进入仓库。详见"安全守则"。

### 机库里的工具

| 工具 | 作用 | 状态 |
|---|---|---|
| `cert` | wildcard SSL 证书重签并存到本机，再部署到各设备（两个单独的操作） | 已实现 |
| 以后的工具 | 还没想好 | - |

### 第一个工具：`cert`

**要解决的问题**：证书有效期越来越短（现在 200 天，2027 年 3 月起 100 天，2029 年起 47 天），同一张 wildcard 证书装在很多设备上，每次手动重签、下载、逐台替换很烦。

**做法**：Run 页上是两个分开的操作，每一步显示进度，失败的部分可以单独重试。**Start reissue** 要先粘贴或从文件载入你自己生成的 CSR（通用名须是配置的 wildcard 域名；私钥留在你手里，应用不生成、不索要），走到证书存到本机为止，不连接任何主机。**Deploy** 把本机最新的一张证书发到你选中的部署目标：点击后弹出对话框，列出全部部署目标及其地址和上次结果，默认选中所有就绪的主机（设置需要修正或命令未确认的主机不能选）；只替换选中主机的结果，其他部署目标保留上次结果，已不是部署目标的主机的结果会删除；全部部署目标都验证通过后（可以分几次部署）这张证书才算已部署。不需要 API key，失败的主机可以单独重试；应用重启后不会自己继续部署。部署只写证书文件，不创建、不修改、不备份主机上的私钥文件；主机上的私钥必须与 CSR 配对，配错时只能由部署目标配置的预检、状态命令或 TLS 检查发现（发现后恢复旧证书）。

**从旧版本升级**：旧版本用应用生成的私钥做出的证书不能再部署或重试，需要用自己的 CSR 重新 reissue。尚未被 Namecheap 受理的旧运行只能放弃；已受理的会照常下载证书，但私钥不会保存，同样需要再做一次 reissue。部署目标的私钥路径和密钥文件权限两项已删除，每台主机的命令需要重新确认。

```
Start reissue：提供 CSR → Namecheap 重签 → Cloudflare 写验证记录
               → 等待签发 → 下载并存到本机 → 删除验证记录
Deploy：       逐台部署 → 逐台验证
```

**为什么是人工点击而不是全自动**：三个月点几下鼠标不算成本，而且每次都有人看着结果，不会静默失败。到期前 30 天应用会发系统通知。

### 技术栈

| 层 | 选择 |
|---|---|
| 外壳 | Electron |
| 语言 | TypeScript |
| 界面 | React |
| SSH | `ssh2` |
| 密钥存储 | Electron `safeStorage`（系统钥匙串加密） |
| 本地数据 | `userData` 目录下的文件；设置密码后全部用密码绑定的数据密钥加密 |

### 目录结构

```
hangar6/
├── src/
│   ├── main/
│   │   ├── index.ts        # 入口、窗口、托盘
│   │   ├── registry.ts     # 工具注册表
│   │   └── core/           # 公共服务：secrets / hosts / ssh / notify / logs
│   ├── tools/
│   │   └── cert/           # 证书工具
│   ├── preload/
│   └── renderer/           # 外壳界面
├── architecture.md         # 架构文档
├── AGENTS.md               # 本文件
├── README.md               # 使用手册（英文）
└── README_zh.md            # 使用手册（中文）
```

### 开发

```bash
npm install
npm run dev      # 开发模式启动
npm run build    # 构建
npm run package  # 打包到 dist/
```

命令说明：

| 命令 | 作用 |
|---|---|
| `npm test` | 运行单元测试（不需要启动 Electron） |
| `npm run lint` / `npm run typecheck` | 代码检查与类型检查 |
| `npm run smoke` | 构建后用真实 Electron 启动一次，验证沙盒预加载和界面能加载 |
| `npm run icon` | 由 `docs/app-icon.png` 重新生成带圆角的 Dock 和安装包图标 `src/main/assets/dock-icon.png`（只用 Node 内置模块；两次运行结果逐字节相同） |
| `npm run capture` | 构建后用真实 Electron 以浅色和深色主题给每个界面截图（使用内置的示例数据，不连接任何真实服务），默认保存到 `docs/qa/ui-redesign/screens/` |
| `npm run scan` | 用 gitleaks 扫描整个工作区 |

**需要先安装 gitleaks**（密钥扫描和提交前钩子都依赖它）：macOS 上 `brew install gitleaks`；没有 Homebrew 时从 gitleaks 官方发布页下载对应系统的二进制，放到 `PATH` 里的目录。`npm install` 会通过 `prepare` 脚本把 git 钩子目录设为 `.githooks`；没装 gitleaks 时提交会被明确拒绝，而不是悄悄放行。

### 使用前需要准备

1. **Namecheap**：在 Profile → Tools 里开通 API Access，把调用方的 IPv4 加入白名单。
2. **Cloudflare**：建一个只限目标域名、DNS 编辑权限的 API token。
3. **目标设备**：每台设备准备一个能写证书目录、能重载对应服务的 SSH 账号；或者一个能用免密 `sudo` 的账号，并在该主机上勾选 "Use sudo"。

### 部署：以 root 运行和服务类型

- **Use sudo**（主机表单里，默认关闭）：打开后，这台主机上部署的每一步（写入前检查、写文件、备份、替换、服务命令、失败后的恢复）都用 `sudo -n sh -c '<命令>'` 以 root 运行。应用不发送 sudo 密码，所以需要免密 sudo；账号必须被允许用 `sudo` 运行 `sh`，这等于完整的 root 权限，只放行个别命令的规则不能用。要求分配终端的主机（`requiretty`）会失败。即使用 root 登录，打开后也要求主机上有 `sudo`。跳板机不受影响。
- 打开后，未指定 owner 时证书文件归 root 所有；这类主机的证书目录应当只有 root 可写。开关的值和上次确认时不同，需要重新确认该主机的命令，确认文字首行是 `runs as root (sudo)`。
- 旧版本会忽略这个选项，并在保存该主机时丢掉它。
- **服务类型**：`nginx`、`shadowsocks`、`trojan`、`v2ray`，都使用该目标的证书路径，默认命令可以修改。`v2ray` 默认用 `systemctl restart v2ray` 和 `systemctl is-active v2ray`，没有预检查命令；单元名请按你的机器核对。

所有密钥在应用内录入，由系统钥匙串加密保存。

### 安全守则

本项目将来可能开源，Git 历史一旦公开就无法收回。以下规则从第一次提交起生效。

**绝不进入仓库的内容**

- API key 和 token（Namecheap、Cloudflare 等）
- 证书私钥、SSH 私钥及其口令
- 签发下来的证书文件、CSR
- 真实的域名、IP 地址、主机名、登录用户名、主机清单
- 证书 ID、订单号、账户名
- 运行日志和状态文件

**代码与数据分离**

- 所有运行数据（密钥、主机清单、证书、日志、状态）只存在应用的 `userData` 目录，该目录在仓库之外。
- 仓库里只放不含真实信息的示例，例如 `hosts.example.json`，域名统一用 `example.com`，IP 用文档保留网段（`192.0.2.0/24`）。
- 测试用例只使用伪造的数据和 Namecheap 沙盒账户的密钥。

**密钥的存取**

- 密钥只在应用内录入，由 `safeStorage` 调用系统钥匙串加密后落盘，不使用 `.env` 文件存放生产密钥。

**数据加密**

- 设置密码后，应用写入 `userData` 的所有数据文件都用密码绑定的数据密钥加密并认证（AES-256-GCM）：主机清单、密钥、证书配置、运行状态、证书版本和元数据、提醒状态、每一行日志。只有校验密码用的 `auth.json` 是明文。文件名和文件夹名不含主机名、地址或域名。
- 锁定时不读取任何数据。证书到期提醒因此只在解锁后检查，应用锁定时不会弹出。
- 已有的明文文件在第一次解锁时一次性转换，转换期间界面提示"Encrypting existing data. Keep the app open."。转换失败的文件保持明文，状态栏提示并在下次解锁时重试。
- 重置会删除应用的全部数据：主机、证书配置、证书（含旧版本留下的私钥文件）、运行记录、日志、API key、口令和密码，因为旧数据密钥丢失后这些数据无法读取。忘记密码无法找回。修改密码只重新包装数据密钥，不改动任何数据文件。
- 已知限制：不防止用旧的有效副本替换文件，也不防止删除文件（读作空）；转换前的明文被删除后，仍可能留在磁盘空闲块以及更早的备份或快照里；Electron 自己的文件、进程内存、交换文件、剪贴板和屏幕截图不在保护范围；保护强度等于密码强度（6 到 20 个字符）和 scrypt 参数；日志的月索引整行被删除或重排不会被发现（只有改动某一行的内容才会被发现）；日志文件尾部被截断不会被发现；数据格式号为 1 期间（转换完成前）仍接受明文文件，格式号写成 2 之后明文文件一律按错误处理。
- 密钥只在主机进程内存中解密，用完即弃，不通过 IPC 传给界面进程。界面上只显示"已设置"或末四位。
- 已知限制:版本 1 的证书配置若缺少 namecheap 或 cloudflare 对象(只有手工改过的文件可能),转换每次都失败,证书工具停在未转换状态,需要重新建立配置。
- 已知限制:旧密钥条目若永远读不出(例如加密它的钥匙串密钥丢失),该项每次解锁都转换失败,证书工具停在未转换状态,只能重置。
- Namecheap API key 和 Cloudflare token 在 Certificates > Configuration 里按账号录入（当前账号为 `main`），设置页没有 Secrets 标签页。已保存的凭据在输入框里显示固定掩码 `******`；输入文字即替换，把改过的框清空即删除，没改的框保持原样。“Save configuration”按输入原样保存所有值（含无效值），问题以警告显示在字段旁；因此运行可能在一次无效修改后停下，改正后可继续。从旧版本更新后第一次解锁会把旧配置和旧密钥名转换到账号 `main`；转换完成前证书工具提示 "Certificate data was not converted yet. Lock and unlock the app to try again."。数据加密迁移失败（格式号仍为 1）时转换不执行，证书工具不可用，直到迁移成功。转换之后不要在这份数据上启动旧版本；旧版本把证书配置显示为损坏时也不要重置，数据是完好的，重置会销毁它。
- 证书工具的数据直接放在 `userData` 目录下（全部加密）：
  - `certificates/`：只放证书，每个版本一个文件 `<时间>.cert.enc`，没有子目录。删掉它只会丢失已保存的证书，配置和部署目标不受影响。
  - `certificate-config.json`：证书配置和部署目标；`certificate-state.json`：最新一张证书的部署状态、各主机的部署结果；`certificate-reminder.json`：到期提醒状态；`reissue-runs/`：重签运行记录。
  - `old-private-keys/`：只在升级过的安装上存在，是旧版本留下的私钥文件（应用不再读取）。
- 每个域名只保存并列出最新的一张证书。新证书存到本机后，同一域名的旧版本会被删除，无法找回；正在部署的旧版本等部署结束后才删。重签没有走到保存这一步时什么都不删。新证书部署到全部目标之前，到期提醒仍按主机上那张证书的到期日，并提示去部署已保存的证书。
- **数据目录**：打包后的应用用 `hangar6`；开发模式（`npm run dev`、`electron .`）用 `hangar6-dev`，不读写 `hangar6`。冒烟启动和截图用临时目录。`hangar6-dev` 第一次启动是空的，需要重新设置密码、录入配置和凭据。下文的 `userData` 指当前使用的那个目录。
- **目录布局的升级**：旧版本把以上内容都放在 `cert/` 下，解锁时自动转换。升级前请先复制一份 `userData` 目录：旧版本看不到新位置，会以空配置启动，回退只能用这份副本。转换失败的文件原样保留，状态栏列出它的路径，修好前证书工具不可用。
- **恢复了旧备份且配置不同时**：状态栏列出 `cert/config.json`，新旧两份都保留。要继续用现在的配置，删除 `cert/config.json`；要改用备份里的配置，删除 `certificate-config.json`。然后锁定再解锁。
- 应用不生成、不保存、不读取证书私钥，只向 Namecheap 提交你提供的 CSR。CSR 输入里除一个 CSR 外还有别的内容（例如私钥）时整段拒绝，不保存、不发送、不回显。
- 日志在写入前做脱敏：凡是密钥、私钥内容、带凭据的请求 URL 一律不记录。Namecheap 的 API key 在查询参数里，记录请求时必须去掉。

**防止误提交**

- `.gitignore` 预先排除 `*.pem`、`*.key`、`*.csr`、`*.p12`、`.env*`、`userData/`、`certs/`、`logs/`。
- 提交前用 `gitleaks`（或同类工具）做密钥扫描，配置为 pre-commit 钩子；开源前对完整 Git 历史再扫一遍。
- 报错信息和截图发到 issue 或聊天前，先检查有没有带出密钥或真实主机信息。

**如果密钥已经泄露**

删除那次提交没有用，历史里仍然能找到。正确做法是**立刻作废并重新生成**该密钥（Namecheap、Cloudflare 后台重置；证书私钥则重签并吊销旧证书），然后再清理历史。

**运行时的权限**

- 界面进程不直接接触密钥、文件和网络，有副作用的操作都在主进程执行。
- Cloudflare token 只给单个域名的 DNS 编辑权限；部署用的 SSH 账号只能写证书目录和重载对应服务；打开 "Use sudo" 的主机是例外，该账号实际拥有完整 root 权限。
- 应用不分发私钥；wildcard 私钥放在多台设备上，一台失陷等于全域名失守，设备清单要保持精简。

### 如何加一个新工具

1. 在 `src/tools/` 下新建一个目录。
2. 实现 `ToolModule` 接口：`id`、`title`、`register(ctx)`。
3. 通过 `ctx` 使用公共服务，不直接调用其他工具。

接口定义见 [架构文档](architecture.md)。

### 常见问题

**为什么是 6½？**
因为 6 号被老六占了，7 号听着太正经。

**前六个机库在哪？**
无可奉告。

**可以给别人用吗？**
现在不可以，这还是私人机库。将来可能开源，到时候欢迎参观，但不保证有人接待。

### 许可

目前为私有项目，未开放授权。将来如果开源，会在此处注明许可证。

---

## English

> **Read [architecture.md](architecture.md) before doing anything.** The architecture document is authoritative for the directory layout, tool module interface and shared service boundaries; this file is only an overview. The user manual is [README.md](README.md).

### What this is

**Hangar 6½** (Hangar Six and a Half) is an Electron desktop toolbox that runs on its owner's computer. The hangar is not on any map, and Hangars 1 through 6 do not exist either. It houses personal operations tools, each one an independent module.

The short name in code is `hangar6`, because putting `½` in a path or package name ends badly.

### Status

**The `cert` tool is implemented.** What follows describes the existing features.

**The repository is private today and may be open-sourced later.** It is therefore managed to public-repository standards from the first commit: no secret, private key, real domain or host detail may ever enter the repository. See "Security rules".

### Tools in the hangar

| Tool | Purpose | Status |
|---|---|---|
| `cert` | Reissue a wildcard SSL certificate and store it on this computer, then deploy it to every device (two separate actions) | Implemented |
| Future tools | Undecided | - |

### First tool: `cert`

**The problem**: certificate lifetimes keep shrinking (200 days today, 100 days from March 2027, 47 days from 2029), and one wildcard certificate sits on many devices. Reissuing, downloading and replacing it by hand on each device is tedious.

**The approach**: two separate actions on the Run tab, each with progress for every step and retry of what failed. **Start reissue** takes a CSR you generated yourself, pasted or loaded from a file (its common name must be the configured wildcard name; you keep the private key, the app neither generates nor asks for one), runs the flow up to storing the certificate on this computer and connects to no host. **Deploy** sends the newest stored certificate to the deployment targets you choose: it opens a dialog that lists every target with its address and last result, with every ready host selected (a host whose settings need correction or whose commands are not confirmed cannot be selected). Only the results of the selected hosts are replaced; other targets keep theirs, and results of hosts that are no longer targets are removed. The certificate counts as deployed once every target is verified, also over several deployments. It needs no API key and lets a failed host be retried on its own; it does not continue by itself after a restart. Deploy writes only the certificate file: it does not create, change or back up the private key file on a host. That key must match your CSR; a mismatch is found only by the pre-check, status command or TLS check configured for the target, each of which restores the old certificate.

**Upgrading**: a certificate made with a key generated by an earlier version can no longer be deployed or retried; reissue with your own CSR. An old run that Namecheap had not accepted can only be abandoned; an accepted one still downloads its certificate, but the key is not saved, so it needs another reissue. The private key path and key file mode fields of a deployment target are gone, and every host's commands must be confirmed again.

```
Start reissue: provide your CSR → reissue at Namecheap → write validation record in Cloudflare
               → wait for issuance → download and store → remove validation record
Deploy:        deploy to each host → verify each host
```

**Why a manual click and not full automation**: a few clicks every three months cost nothing, and a person watches the result every time, so nothing fails silently. The app sends a system notification 30 days before expiry.

### Stack

| Layer | Choice |
|---|---|
| Shell | Electron |
| Language | TypeScript |
| UI | React |
| SSH | `ssh2` |
| Secret storage | Electron `safeStorage` (encrypted by the OS keychain) |
| Local data | Files under `userData`; once a password is set, all of them are encrypted with the password-bound data key |

### Layout

```
hangar6/
├── src/
│   ├── main/
│   │   ├── index.ts        # entry, window, tray
│   │   ├── registry.ts     # tool registry
│   │   └── core/           # shared services: secrets / hosts / ssh / notify / logs
│   ├── tools/
│   │   └── cert/           # certificate tool
│   ├── preload/
│   └── renderer/           # shell UI
├── architecture.md         # architecture document
├── AGENTS.md               # this file
├── README.md               # user manual (English)
└── README_zh.md            # user manual (Chinese)
```

### Development

```bash
npm install
npm run dev      # start in development mode
npm run build    # build
npm run package  # package the app into dist/
```

Commands:

| Command | Purpose |
|---|---|
| `npm test` | Unit tests (no Electron needed) |
| `npm run lint` / `npm run typecheck` | Lint and type checks |
| `npm run smoke` | Builds, then starts real Electron once to verify the sandboxed preload and the UI load |
| `npm run icon` | Regenerates the rounded Dock and package icon `src/main/assets/dock-icon.png` from `docs/app-icon.png` (Node built-ins only; two runs give identical bytes) |
| `npm run capture` | Builds, then screenshots every screen in the light and the dark theme with real Electron, using canned sample data (no real service); default output `docs/qa/ui-redesign/screens/` |
| `npm run scan` | Scans the whole working tree with gitleaks |

**Install gitleaks first** (the secret scan and the pre-commit hook need it): on macOS `brew install gitleaks`; without Homebrew, download the binary for your system from the official gitleaks releases page and put it in a directory on your `PATH`. `npm install` runs the `prepare` script, which points git at the `.githooks` directory; a commit without gitleaks installed is refused with a clear message instead of passing silently.

### Before first use

1. **Namecheap**: enable API Access under Profile → Tools and allowlist the caller's IPv4 address.
2. **Cloudflare**: create an API token limited to DNS edit on the target zone.
3. **Target devices**: give each one an SSH account that can write to the certificate directory and reload the relevant service, or one with passwordless `sudo` and tick "Use sudo" on that host.

### Deployment: running as root, and service kinds

- **Use sudo** (on the host form, off by default): every step of a deployment on that host (checks before writing, the file write, backup, swap, service commands, restore after a failure) runs as root with `sudo -n sh -c '<command>'`. The app sends no sudo password, so sudo must not ask for one. The account must be allowed to run `sh` through `sudo`, which amounts to full root rights; rules that allow only single commands do not work. A host that requires a terminal (`requiretty`) fails. A root login with the option on needs `sudo` as well. Jump hosts are not affected.
- With the option on and no owner set, the certificate file belongs to root; the certificate folder on such a host should be writable by root only. When the option differs from its value at the last confirmation, the commands of the host have to be confirmed again; the text then starts with `runs as root (sudo)`.
- An older build ignores the option and drops it when it saves that host.
- **Service kinds**: `nginx`, `shadowsocks`, `trojan`, `v2ray`. All use the certificate path of the target and come with editable commands. `v2ray` defaults to `systemctl restart v2ray` and `systemctl is-active v2ray`, without a pre-check; check the unit name on your machines.

All secrets are entered inside the app and stored encrypted by the OS keychain. The Namecheap API key and the Cloudflare token are entered in Certificates > Configuration, next to the account they belong to (the account in use is `main`); the configuration keeps lists of Namecheap and Cloudflare accounts, and a run uses the accounts it recorded when it started. Settings has no Secrets tab. A stored credential shows the mask `******` in its field; typing replaces it, emptying a field you edited removes it, and a field you did not edit stays as it is. "Save configuration" stores every value as entered, including invalid ones, and shows what is wrong as warnings next to the fields; a run can therefore stop after an invalid edit (the run refuses to continue with the message of the invalid value) and continue after the value is corrected.

**After updating from an earlier version:** the first unlock converts the old configuration and the two old secret names to the account `main`. Until that has finished the certificate tool shows "Certificate data was not converted yet. Lock and unlock the app to try again.". If the encryption migration of the data folder failed, the conversion does not run and the certificate tool stays unavailable until that migration has succeeded. After the conversion do not start an older build on this data folder, and do not reset if an older build shows the certificate configuration as damaged: the data is intact and a reset would destroy it.

**Where the certificate tool keeps its data** (directly in `userData`, all of it encrypted):

- `certificates/`: certificates only, one file `<time>.cert.enc` per version, no subfolders. Deleting it loses the stored certificates and nothing else: configuration and deployment targets stay.
- `certificate-config.json`: configuration and deployment targets. `certificate-state.json`: which certificate is deployed and the deployment results per host. `certificate-reminder.json`: expiry reminder state. `reissue-runs/`: reissue run records.
- `old-private-keys/`: only on upgraded installations; key files left by earlier versions, which the app no longer reads.

Only the newest certificate of each domain is stored and listed. Once a newer one is stored, the older versions of that domain are removed and cannot be restored; a version that is being deployed is removed when that deployment ends. A reissue that does not reach storage removes nothing. Until the new certificate is deployed to every target, the expiry reminder follows the expiry date of the certificate on the hosts and asks to deploy the stored one.

**Data folder:** the packaged app uses `hangar6`; a development run (`npm run dev`, `electron .`) uses `hangar6-dev` and neither reads nor writes `hangar6`. Smoke and capture runs use temporary folders. `hangar6-dev` starts empty: set a password and enter the configuration and credentials again. `userData` in this text means the folder in use.

**Layout upgrade:** earlier versions kept all of this under `cert/`; it is converted at unlock. Copy the `userData` folder before upgrading: an older build does not see the new places and starts with an empty configuration, so going back needs that copy. A file that cannot be converted is kept, the status bar names its path, and the certificate tool is unavailable until it is sorted out.

**A restored old backup with a different configuration:** the status bar names `cert/config.json` and both configurations are kept. To keep the current one delete `cert/config.json`; to use the one from the backup delete `certificate-config.json`. Then lock and unlock.

### Security rules

This project may be open-sourced later, and Git history cannot be taken back once it is public. These rules apply from the first commit.

**Never in the repository**

- API keys and tokens (Namecheap, Cloudflare and others)
- Certificate private keys, SSH private keys and their passphrases
- Issued certificate files and CSRs
- Real domains, IP addresses, host names, login user names, the host inventory
- Certificate IDs, order numbers, account names
- Runtime logs and state files

**Code and data stay apart**

- All runtime data (secrets, host inventory, certificates, logs, state) lives only in the app's `userData` directory, which is outside the repository.
- The repository holds only examples with no real information, such as `hosts.example.json`. Domains use `example.com` and IPs use the documentation range (`192.0.2.0/24`).
- Tests use fabricated data and Namecheap sandbox credentials only.

**Handling secrets**

- Secrets are entered inside the app and encrypted through `safeStorage` with the OS keychain before they reach disk. Production secrets are never kept in `.env` files.

**Data encryption**

- Once a password is set, every data file the app writes under `userData` is encrypted and authenticated with the password-bound data key (AES-256-GCM): the host list, secrets, certificate configuration, run state, certificate versions and their metadata, reminder state and every log line. Only `auth.json`, which is needed to check the password, is plain. File and folder names contain no host name, address or domain.
- While the app is locked nothing is read. The certificate expiry reminder is therefore checked after unlocking and does not fire while the app is locked.
- Existing plain files are converted once at the first unlock; during it the screen says "Encrypting existing data. Keep the app open." A file that fails stays plain, the status bar says so, and the conversion is retried at the next unlock.
- Reset erases all data the app stores: hosts, certificate configuration, certificates (including key files left by an earlier version), run records, logs, API keys, passphrases and passwords, because without the old data key they cannot be read. A forgotten password cannot be recovered. Changing the password only re-wraps the data key and leaves every data file untouched.
- Known limits: replacing a file with an older valid copy is not detected, nor is deleting a file (it reads as empty); plain files deleted by the conversion can remain recoverable in free disk blocks and in earlier backups or snapshots; Electron's own files, process memory, swap, the clipboard and screenshots are out of scope; the protection is as strong as the password (6 to 20 characters) and the scrypt parameters; removing or reordering whole lines of a log month index is not detected (only a change inside a line is); truncating the end of a log file is not detected; while the data format number is 1 (before the conversion has finished) plain files are still accepted, and once it is 2 any plain file is an error.
- Known limit: a version 1 certificate configuration that lacks the `namecheap` or the `cloudflare` object (only a hand-edited file can) fails to convert at every unlock; the certificate tool stays "not converted" and the configuration has to be created again.
- Known limit: an old secret entry that can never be read (for example because the keychain key that encrypted it is lost) fails to convert at every unlock; the certificate tool stays "not converted" and only a reset helps.
- Secrets are decrypted only in main-process memory, discarded after use, and never sent to the UI process over IPC. The UI shows "set" or the last four characters at most.
- The app generates, stores and reads no certificate private key; only the CSR you provide goes to Namecheap. Input that holds anything besides one CSR (a private key, for example) is refused as a whole and is not stored, sent or shown back.
- Logs are redacted before writing: secrets, private key content and request URLs that carry credentials are never recorded. Namecheap passes the API key as a query parameter, so it must be stripped before a request is logged.

**Preventing accidental commits**

- `.gitignore` excludes `*.pem`, `*.key`, `*.csr`, `*.p12`, `.env*`, `userData/`, `certs/` and `logs/` from the start.
- A secret scanner such as `gitleaks` runs as a pre-commit hook. Before open-sourcing, the full Git history is scanned once more.
- Error output and screenshots are checked for secrets and real host details before they go into an issue or a chat.

**If a secret has leaked**

Deleting the commit does not help; the value is still in history. The correct response is to **revoke and regenerate the secret immediately** (reset it at Namecheap or Cloudflare; for a certificate key, reissue and revoke the old certificate), and only then clean the history.

**Runtime privileges**

- The UI process never touches secrets, files or the network. Everything with side effects runs in the main process.
- The Cloudflare token is limited to DNS edit on one zone. The SSH account used for deployment can only write to the certificate directory and reload the relevant service; on a host with "Use sudo" that account effectively has full root rights.
- The app distributes no private key. A wildcard private key on many devices means one compromised device exposes the whole domain, so keep the device list short.

### Adding a tool

1. Create a directory under `src/tools/`.
2. Implement the `ToolModule` interface: `id`, `title`, `register(ctx)`.
3. Use shared services through `ctx`. Do not call other tools directly.

The interface is defined in the [architecture document](architecture.md).

### FAQ

**Why 6½?**
Six was taken by 老六 ("Lao Liu", the resident sneaky one), and seven sounded too respectable.

**Where are the first six hangars?**
No comment.

**Can other people use it?**
Not yet. This is still a private hangar. It may be open-sourced later, at which point visitors are welcome, though nobody promises to be at the front desk.

### License

Private for now, with no license granted. If the project is open-sourced, the license will be stated here.	
