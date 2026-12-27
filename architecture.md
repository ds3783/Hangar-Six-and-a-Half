# 个人工具箱架构文档 / Personal Toolbox Architecture

- 版本 / Version: 0.1 (draft)
- 日期 / Date: 2026-12-17
- 状态 / Status: 设计阶段，尚未开工 / Design stage, not yet implemented

> 本文档先中文、后英文，两部分内容一致。
> Chinese first, English second. Both parts carry the same content.

---

# 第一部分：中文

## 1. 概述

一个运行在本人电脑上的 Electron 桌面应用，作为个人运维工具箱。外壳提供公共服务，具体功能以独立的"工具模块"形式接入。第一个工具是 **SSL 证书重签与分发**。

### 1.1 目标

- 一次点击完成 wildcard 证书的重签、域名验证、下载、分发到所有设备、逐台验证。
- 每一步可见、可单独重试；失败不会留下半成品状态。
- 证书到期前主动提醒。
- 新增工具时不改动已有工具的代码。

### 1.2 非目标

- 不做无人值守的自动续期。触发方式是人工点击（当前每 200 天一次，2027 年 3 月起约每 100 天一次）。流程本身全自动，将来可以直接挂到定时任务上。
- 不做多用户、不做云端同步、不对外分发。
- 第一版不预先设计暂时用不上的抽象。

## 2. 技术选型

| 层 | 选择 | 理由 |
|---|---|---|
| 外壳 | Electron | 全 JavaScript 技术栈，Node 生态可直接使用 |
| 语言 | TypeScript | 模块接口需要类型约束 |
| 界面 | React（或 Vue，按习惯） | 仅用于渲染进程 |
| SSH | `ssh2` | 纯 Node 实现，支持执行命令和 SFTP |
| CSR 与密钥 | 系统 `openssl` 或 `node-forge` | 私钥只在本机生成 |
| 密钥存储 | Electron `safeStorage` | 由系统钥匙串加密（macOS Keychain / Windows DPAPI） |
| 本地数据 | 应用 `userData` 目录下的 JSON 文件 | 第一版数据量小，不需要数据库 |

## 3. 总体架构

```
┌──────────────────────────────────────────────────────┐
│ 渲染进程 (UI)                                         │
│   侧边栏：工具列表   主区域：当前工具的页面              │
└───────────────▲──────────────────────────────────────┘
                │ IPC（preload 中用 contextBridge 暴露白名单接口）
┌───────────────▼──────────────────────────────────────┐
│ 主进程                                                │
│  ┌────────────────────────────────────────────────┐  │
│  │ 工具注册表：显式列表加载工具，统一分发 IPC 处理器 │  │
│  └────────────────────────────────────────────────┘  │
│  ┌──────────┐ ┌──────────┐                           │
│  │cert      │ │ 未来工具  │   ← 工具模块               │
│  └────┬─────┘ └────┬─────┘                           │
│  ┌────▼────────────▼──────────────────────────────┐  │
│  │ core：secrets / hosts / ssh / notify / logs     │  │
│  └────────────────────────────────────────────────┘  │
└──────────┬──────────────┬──────────────┬─────────────┘
           │              │              │
     Namecheap API   Cloudflare API   目标设备 (SSH)
   （可经 VPS 隧道）
```

原则：渲染进程不直接接触密钥、文件系统和网络；所有有副作用的操作都在主进程执行。

## 4. 目录结构

```
hangar6/
├── src/
│   ├── main/
│   │   ├── index.ts            # 应用入口、窗口、托盘
│   │   ├── registry.ts         # 工具注册表
│   │   └── core/
│   │       ├── secrets.ts
│   │       ├── hosts.ts
│   │       ├── ssh.ts
│   │       ├── notify.ts
│   │       └── logs.ts
│   ├── tools/
│   │   └── cert/
│   │       ├── index.ts        # 模块定义与注册
│   │       ├── workflow.ts     # 状态机
│   │       ├── namecheap.ts    # API 客户端
│   │       ├── cloudflare.ts   # API 客户端
│   │       ├── adapters/       # 各类设备的部署适配器
│   │       └── ui/             # 该工具的界面
│   ├── preload/
│   └── renderer/               # 外壳界面
├── openspec/
│   ├── specs/                  # 已归档的需求规格
│   └── changes/                # 进行中的变更提案
└── package.json
```

## 5. 公共服务 (core)

| 服务 | 职责 | 第一版范围 |
|---|---|---|
| `secrets` | 存取 API key、SSH 私钥口令等。用 `safeStorage` 加密后落盘。每个工具只拿到自己的 `ToolContext.secrets`：它只接受本地名（如 `namecheap.main.apiKey`），由核心加上工具 id 前缀后存储，工具表达不出别的工具或主机密钥的名字；长度规则（6 到 4096 个字符）只在服务里实现一次 | 读、写、删除 |
| `hosts` | 主机清单：名称、地址、端口、登录用户、认证方式（密钥文件或密码）、主机密钥指纹、跳板机、标签。不含部署适配器和证书路径，这些属于具体工具，保存在该工具自己的配置里（以主机 id 为键）。主机管理界面在证书工具的 Deployment targets 标签页顶部的 Hosts 区块，设置页没有主机管理 | 增删改查 |
| `ssh` | 建立连接、执行命令、上传文件；支持经跳板机转发。必须先校验主机密钥指纹：未保存或不一致一律拒绝连接，只有“探测指纹”操作例外 | 单主机串行执行 |
| `notify` | 系统通知、托盘图标状态 | 到期提醒 |
| `logs` | 记录每次操作的步骤、时间、结果。**不记录密钥和私钥内容** | 按操作追加写入 |

只实现证书工具实际用到的部分。等第二个工具出现时，再把重复逻辑提炼进 core。

## 6. 工具模块约定

```ts
interface ToolModule {
  id: string;                    // 例如 "cert"
  title: string;                 // 侧边栏显示名
  upgradeNeeded?(ctx: ToolContext): Promise<boolean>;        // 可选：只读检查，本工具是否有数据要转换（解锁内、数据格式 2 时调用）
  upgradeData?(ctx: ToolContext, env: UpgradeEnv): Promise<void>; // 可选：在迁移窗口内转换本工具的数据；失败项记入 env.attempt
  register(ctx: ToolContext): void;   // 注册本工具的 IPC 处理器
  onAppStart?(ctx: ToolContext): void; // 可选：启动时启动定时器等；不读任何数据，此时应用是锁定的
  onUnlock?(ctx: ToolContext): void;   // 可选：每次解锁成功和设置密码成功后、迁移结束后调用，从这里起可以读数据，例如到期提醒
  migrateData?(env: MigrationEnv): Promise<void>; // 可选：把本工具的旧明文文件转换为加密文件（解锁时一次性执行）
}

interface ToolContext {
  secrets: ToolSecrets;          // 本工具的密钥：本地名，自动加工具 id 前缀；write/clear 只回答状态，不回答值
  hosts: HostsService;
  ssh: SshService;
  notify: NotifyService;
  logs: LogsService;
  ipc: ScopedIpc;                // 通道名自动加上工具 id 前缀：tool:<id>:<action>
  session: { hold(reason: string): () => void };   // 长任务期间保持会话，返回释放函数
  cipher: { encrypt(name: string, data: Buffer): Buffer; decrypt(name: string, data: Buffer): Buffer }; // 工具自有文件的加解密
  data: DataCipher;              // 用数据密钥封装和打开本工具的数据文件和日志；工具看不到密钥
}
```

工具之间不互相调用，只依赖 `ToolContext`。

## 7. 第一个工具：证书重签与分发 (cert)

### 7.1 流程

```
生成 CSR → 调 reissue → 取 CNAME 验证值 → 写入 Cloudflare
   → 轮询 getInfo 直到签发 → 下载证书 → 逐台部署 → 逐台验证
```

### 7.2 状态机

状态落盘保存，应用中途关闭后可以从断点继续。

| 状态 | 进入条件 | 失败时 |
|---|---|---|
| `IDLE` | 初始 | - |
| `CSR_GENERATED` | 新私钥和 CSR 已生成并保存 | 可重做，无副作用 |
| `REISSUE_REQUESTED` | Namecheap 返回新证书 ID 和 DCV 值 | 重试；**不要重复调用 reissue**，先用 getInfo 查状态 |
| `DCV_WRITTEN` | Cloudflare 上 CNAME 已创建 | 重试写入 |
| `ISSUED` | getInfo 状态为 Active | 持续轮询，超时后提示人工检查 |
| `DOWNLOADED` | 证书和中间证书链已保存到本地 | 重试下载 |
| `DEPLOYING` | 开始逐台推送 | 按主机记录结果，失败的主机可单独补推 |
| `DONE` | 所有主机验证通过 | - |

### 7.3 Namecheap API 对应关系

| 步骤 | 方法 | 关键参数与返回 |
|---|---|---|
| 发起重签 | `namecheap.ssl.reissue` | `CertificateID`、URL 编码的 `CSR`、`DNSDCValidation=true`。返回新证书 `ID`，以及每个域名的 `HostName` / `Target` |
| 轮询与下载 | `namecheap.ssl.getInfo` | `CertificateID`、`Returncertificate=true`、`Returntype=Individual`。返回 `Status`、`Expires`、PEM 证书、中间证书 |
| 验证卡住时重试 | `namecheap.ssl.editDCVMethod` | 待查文档 |

注意事项：

- wildcard 证书不能用 HTTP 文件验证，只能用 DNS CNAME 或邮件。CSR 的 Common Name 必须以 `*.` 开头。
- 重签后证书 ID 会变。必须把新 ID 持久化，下次重签用新 ID。旧证书的 `ReplacedBy` 字段指向新 ID。
- API 要求调用方 IPv4 在白名单内，不支持 IPv6。本机 IP 不固定时，把请求经一台固定 IP 的 VPS 用 SSH 隧道转发，白名单只填 VPS 的 IP。
- Cloudflare 上的验证 CNAME 必须为"仅 DNS"（灰云），不能开代理。
- CNAME 的 `Target` 直接使用 API 返回的值，不写死域名。Namecheap 正在把签发方从 Sectigo 换成 SSL.com，目标域名可能变化。

### 7.4 部署适配器

不同类型设备的部署方式不同，统一成一个接口：

```ts
interface DeployAdapter {
  type: string;                                   // 例如 "ssh-nginx"
  deploy(host: Host, bundle: CertBundle): Promise<void>;  // 上传并重载服务
  verify(host: Host, bundle: CertBundle): Promise<VerifyResult>;
}
```

- `deploy`：先把新文件写到临时路径，再原子替换，然后重载服务。替换前备份旧文件。
- `verify`：对目标地址和端口发起 TLS 握手，比对服务端证书指纹是否等于新证书。

第一版先实现通用的"SSH 上传文件 + 执行重载命令"适配器，路径和命令保存在证书工具自己的配置里（以主机 id 为键），不放进主机清单。其余适配器按设备清单再补。

### 7.5 本地证书存储

```
userData/cert/certs/index.json                   # 加密：标识到域名的对应表，只用于列出域名
userData/cert/certs/<域名标识>/current.json       # 加密：当前版本和上一版的标记
userData/cert/certs/<域名标识>/<签发时间>/
    privkey.enc      # 私钥，加密
    cert.pem.enc     # 加密
    fullchain.pem.enc  # 加密
    meta.json        # 加密：证书 ID、到期日、指纹
```

文件夹名里的域名标识是域名（规范化后）的带密钥哈希（数据密钥派生出的名字密钥做 HMAC-SHA-256，取前 16 字节的十六进制），所以磁盘上的名字不含域名。所有文件都用数据密钥加密，格式见 `openspec/changes/data-encryption/design.md`。

按版本保留，不覆盖。全部主机验证通过前，不删除上一版。

### 7.6 到期提醒

每次解锁成功后和托盘常驻期间每天一次读取当前证书到期日（数据是加密的，应用锁定时读不到，所以锁定期间不检查）。剩余不到 30 天时发系统通知，托盘图标变色。Namecheap 在手动模式下也会提前 30 天发邮件，作为第二重提醒。

## 8. 安全

- 渲染进程开启 `contextIsolation` 和 `sandbox`，关闭 `nodeIntegration`；所有 IPC 经主进程中唯一的分发器，通道名只能是 `core:<服务>:<动作>` 或 `tool:<工具>:<动作>`。
- SSH 连接必须校验已确认的主机密钥指纹；该通道会传送 wildcard 私钥，不允许连到未验证的主机。
- API key、私钥口令只经 `secrets` 服务读写，不进配置文件、不进日志、不进代码仓库。证书工具的 Namecheap API key 和 Cloudflare token 在 Certificates > Configuration 里按账号录入，通道只写不读，回答只含“已设置/未设置”和末四位；设置页没有 Secrets 标签页。
- 证书配置有账号列表（`namecheapAccounts`、`cloudflareAccounts`，当前账号 id 为 `main`）。运行开始时记录所用账号，之后的步骤只用记录的账号。
- 从旧版本升级后的第一次解锁会把旧配置（版本 1）和旧密钥名转换为账号 `main`；转换完成前证书工具的通道回答 `NOT_CONVERTED`（到期提醒不受影响）。数据加密迁移失败（数据格式仍为 1）时转换不执行，证书工具同样不可用，直到迁移成功。转换后不支持再启动旧版本：旧版本会把证书配置显示为损坏并提供重置，此时不要重置，数据是完好的。
- 私钥只在本机生成，不上传到 Namecheap（只提交 CSR）。
- Cloudflare token 权限收窄到单个 zone 的 DNS 编辑。
- 用于部署的 SSH 账号权限尽量小：只能写证书目录和重载对应服务。
- wildcard 私钥分发到多台设备，任何一台失陷等于全域名失守。暴露面大的设备将来可考虑单独签子域名证书。
- 数据加密：除 `auth.json` 外，数据目录里的所有应用数据都用数据密钥加密；设计见 `openspec/changes/data-encryption/design.md`。
- 重置会清空全部应用数据：先结束所有占用并清除密钥，等待正在进行的写入结束，再依次删除 `hosts.json`、`secrets.json`、各工具文件夹、`logs/` 和顶层临时文件，最后删除 `auth.json`；Electron 自己的文件不动。删除中途失败则停止，`auth.json` 仍在，可重复重置。
- 已知限制：用旧的有效副本替换文件、删除文件（读作空）不会被发现；日志月索引整行被删除或重排、日志文件尾部被截断不会被发现；数据格式号为 1 期间接受明文文件，为 2 之后明文文件按错误处理；转换前的明文被删除后可能仍留在磁盘空闲块和更早的备份或快照里；Electron 自己的文件、进程内存、交换文件、剪贴板和屏幕截图不在保护范围；保护强度等于密码强度和 scrypt 参数。

## 9. 实施阶段

| 阶段 | 内容 | 完成标准 |
|---|---|---|
| 1 | 外壳、工具注册表、`secrets`、`hosts` | 能添加主机和密钥，侧边栏显示工具 |
| 2 | Namecheap 与 Cloudflare 客户端、状态机 | 在 Namecheap 沙盒里从重签跑到下载 |
| 3 | `ssh` 服务、通用 SSH 适配器、验证 | 一台测试机完成部署并验证通过 |
| 4 | 接入全部设备、到期提醒、日志界面 | 用真实证书完整跑通一次 |

## 10. 待确认事项

| # | 事项 | 影响 |
|---|---|---|
| 1 | 电脑系统：macOS 还是 Windows | 打包方式、钥匙串实现 |
| 2 | 设备清单：每台设备的类型和所跑服务 | 需要写哪些部署适配器，是主要工作量 |
| 3 | 是否有固定公网 IPv4 的 VPS 可用于转发 | 决定白名单方案 |
| 4 | Namecheap 生产环境 API 的开通条件 | 需在后台确认，可能要审核 |
| 5 | getInfo 的参数名是 `Returncertificate` 还是 `Returncert` | 官方文档前后不一致，需沙盒实测 |
| 6 | 换成 SSL.com 签发后 reissue 响应格式是否变化 | 需实测 |
| 7 | 工具箱里接下来打算加哪些工具 | 决定 core 的边界 |

## 11. 需求管理

本项目使用 OpenSpec（命令行工具 `opsx`）管理需求，规格文档放在仓库的 `openspec/` 目录，随代码一起提交。

- 需求变更以 OpenSpec change 的形式提出，包含规格、设计和任务清单，放在 `openspec/changes/` 下。
- 实现并验证通过后归档到 `openspec/specs/`，成为长期生效的主规格。
- 规格描述要求的行为，而不是实现细节。实现与规格冲突时以规格为准；确需偏离规格时，在同一次改动里更新规格。
- 规格与代码保持同步：凡是影响行为、接口、参数或数据结构的改动，必须同时更新对应的规格文档。

---

# Part 2: English

## 1. Overview

An Electron desktop app that runs on the owner's computer and serves as a personal operations toolbox. The shell provides shared services; each feature plugs in as an independent tool module. The first tool is **SSL certificate reissue and deployment**.

### 1.1 Goals

- One click reissues the wildcard certificate, completes domain validation, downloads it, deploys it to every device and verifies each one.
- Every step is visible and can be retried on its own; a failure never leaves a half-finished state.
- The app reminds the owner before the certificate expires.
- Adding a tool does not require changing existing tools.

### 1.2 Non-goals

- No unattended renewal. The trigger is a manual click (every 200 days today, about every 100 days from March 2027). The workflow itself is fully automated, so it can be attached to a scheduler later.
- No multi-user support, no cloud sync, no distribution to others.
- Version 1 does not add abstractions that nothing uses yet.

## 2. Technology choices

| Layer | Choice | Reason |
|---|---|---|
| Shell | Electron | All-JavaScript stack; the Node ecosystem is available directly |
| Language | TypeScript | Module interfaces need type contracts |
| UI | React (or Vue, by preference) | Renderer process only |
| SSH | `ssh2` | Pure Node; supports command execution and SFTP |
| CSR and keys | System `openssl` or `node-forge` | Private keys are generated locally only |
| Secret storage | Electron `safeStorage` | Encrypted by the OS keychain (macOS Keychain / Windows DPAPI) |
| Local data | JSON files under the app's `userData` directory | Small data volume in v1; no database needed |

## 3. Architecture

```
┌──────────────────────────────────────────────────────┐
│ Renderer process (UI)                                 │
│   Sidebar: tool list     Main area: active tool page  │
└───────────────▲──────────────────────────────────────┘
                │ IPC (allowlisted API exposed via contextBridge in preload)
┌───────────────▼──────────────────────────────────────┐
│ Main process                                          │
│  ┌────────────────────────────────────────────────┐  │
│  │ Tool registry: explicit list, one IPC dispatcher │  │
│  └────────────────────────────────────────────────┘  │
│  ┌──────────┐ ┌────────────┐                         │
│  │cert      │ │future tools│   ← tool modules        │
│  └────┬─────┘ └─────┬──────┘                         │
│  ┌────▼─────────────▼─────────────────────────────┐  │
│  │ core: secrets / hosts / ssh / notify / logs     │  │
│  └────────────────────────────────────────────────┘  │
└──────────┬──────────────┬──────────────┬─────────────┘
           │              │              │
     Namecheap API   Cloudflare API   Target devices (SSH)
  (optionally via a VPS tunnel)
```

Principle: the renderer never touches secrets, the file system or the network. Every operation with side effects runs in the main process.

## 4. Directory layout

```
hangar6/
├── src/
│   ├── main/
│   │   ├── index.ts            # app entry, window, tray
│   │   ├── registry.ts         # tool registry
│   │   └── core/
│   │       ├── secrets.ts
│   │       ├── hosts.ts
│   │       ├── ssh.ts
│   │       ├── notify.ts
│   │       └── logs.ts
│   ├── tools/
│   │   └── cert/
│   │       ├── index.ts        # module definition and registration
│   │       ├── workflow.ts     # state machine
│   │       ├── namecheap.ts    # API client
│   │       ├── cloudflare.ts   # API client
│   │       ├── adapters/       # deployment adapters per device type
│   │       └── ui/             # this tool's UI
│   ├── preload/
│   └── renderer/               # shell UI
├── openspec/
│   ├── specs/                  # archived requirement specs
│   └── changes/                # in-progress change proposals
└── package.json
```

## 5. Shared services (core)

| Service | Responsibility | Scope in v1 |
|---|---|---|
| `secrets` | Stores API keys, SSH key passphrases and similar. Encrypted with `safeStorage` before writing to disk. A tool gets only its own `ToolContext.secrets`: it takes local names (for example `namecheap.main.apiKey`) and the core adds the tool id as prefix, so a tool cannot express the name of another tool or of a host secret; the length rule (6 to 4096 characters) is implemented once, in the service | Read, write, delete |
| `hosts` | Host inventory: name, address, port, login user, auth method (key file or password), host key fingerprint, jump host, tags. No deployment adapter or certificate paths: those belong to the tool and live in its own configuration, keyed by host id. The host management UI is the Hosts section at the top of the Certificates tool's Deployment targets tab; Settings has no host management. | CRUD |
| `ssh` | Connects, runs commands, uploads files; supports a jump host. The host key fingerprint is mandatory: a missing or different fingerprint refuses the connection; only the "probe fingerprint" operation is exempt | One host at a time |
| `notify` | System notifications and tray icon state | Expiry reminders |
| `logs` | Records the steps, timing and outcome of each operation. **Never records secrets or private key content** | Append per operation |

Only what the certificate tool needs is implemented. When a second tool appears, duplicated logic moves into core.

## 6. Tool module contract

```ts
interface ToolModule {
  id: string;                    // e.g. "cert"
  title: string;                 // label in the sidebar
  upgradeNeeded?(ctx: ToolContext): Promise<boolean>;        // optional: read-only check whether this tool has data to convert (called inside the unlock, data format 2)
  upgradeData?(ctx: ToolContext, env: UpgradeEnv): Promise<void>; // optional: converts this tool's data inside the migration window; failed items are recorded through env.attempt
  register(ctx: ToolContext): void;    // registers this tool's IPC handlers
  onAppStart?(ctx: ToolContext): void; // optional: start timers and the like; reads no data, the app is locked at this point
  onUnlock?(ctx: ToolContext): void;   // optional: called after every successful unlock and password setup, after any migration; the first place data may be read, e.g. the expiry reminder
  migrateData?(env: MigrationEnv): Promise<void>; // optional: converts this tool's old plain files to sealed ones (once, at unlock)
}

interface ToolContext {
  secrets: ToolSecrets;          // this tool's secrets: local names, the tool id is added as prefix; write/clear answer the status, never the value
  hosts: HostsService;
  ssh: SshService;
  notify: NotifyService;
  logs: LogsService;
  ipc: ScopedIpc;                // channel names are prefixed with the tool id: tool:<id>:<action>
  session: { hold(reason: string): () => void };   // keeps the session open during a long task; returns the release function
  cipher: { encrypt(name: string, data: Buffer): Buffer; decrypt(name: string, data: Buffer): Buffer }; // for files the tool owns
  data: DataCipher;              // seals and opens this tool's data files and logs with the data key; a tool never sees the key
}
```

Tools never call each other. They depend only on `ToolContext`.

## 7. First tool: certificate reissue and deployment (cert)

### 7.1 Flow

```
Generate CSR → call reissue → read CNAME validation values → write to Cloudflare
   → poll getInfo until issued → download → deploy to each host → verify each host
```

### 7.2 State machine

State is persisted to disk, so the workflow resumes from where it stopped if the app closes midway.

| State | Entered when | On failure |
|---|---|---|
| `IDLE` | Initial | - |
| `CSR_GENERATED` | New private key and CSR are generated and saved | Safe to redo; no side effects |
| `REISSUE_REQUESTED` | Namecheap returned the new certificate ID and DCV values | Retry; **do not call reissue again**, check status with getInfo first |
| `DCV_WRITTEN` | CNAME record exists in Cloudflare | Retry the write |
| `ISSUED` | getInfo status is Active | Keep polling; on timeout, ask the owner to check manually |
| `DOWNLOADED` | Certificate and intermediate chain are saved locally | Retry the download |
| `DEPLOYING` | Per-host push has started | Results are recorded per host; a failed host can be pushed again alone |
| `DONE` | Every host passed verification | - |

### 7.3 Namecheap API mapping

| Step | Method | Key parameters and response |
|---|---|---|
| Start reissue | `namecheap.ssl.reissue` | `CertificateID`, URL-encoded `CSR`, `DNSDCValidation=true`. Returns the new certificate `ID` plus `HostName` / `Target` per domain |
| Poll and download | `namecheap.ssl.getInfo` | `CertificateID`, `Returncertificate=true`, `Returntype=Individual`. Returns `Status`, `Expires`, the PEM certificate and intermediates |
| Retry stuck validation | `namecheap.ssl.editDCVMethod` | Documentation still to be checked |

Notes:

- Wildcard certificates cannot use HTTP file validation; only DNS CNAME or email. The CSR Common Name must start with `*.`.
- The certificate ID changes after a reissue. The new ID must be persisted and used for the next reissue. The old certificate's `ReplacedBy` field points to it.
- The API requires the caller's IPv4 address to be allowlisted; IPv6 is not supported. If the computer's IP is not fixed, forward the requests through a VPS with a fixed IP over an SSH tunnel and allowlist only the VPS.
- The validation CNAME in Cloudflare must be "DNS only" (grey cloud), not proxied.
- Use the CNAME `Target` exactly as the API returns it; do not hard-code the domain. Namecheap is moving issuance from Sectigo to SSL.com, so the target domain may change.

### 7.4 Deployment adapters

Device types differ in how a certificate is installed, so they share one interface:

```ts
interface DeployAdapter {
  type: string;                                   // e.g. "ssh-nginx"
  deploy(host: Host, bundle: CertBundle): Promise<void>;  // upload and reload the service
  verify(host: Host, bundle: CertBundle): Promise<VerifyResult>;
}
```

- `deploy`: writes the new files to a temporary path, swaps them in atomically, then reloads the service. The old files are backed up first.
- `verify`: opens a TLS handshake to the target address and port and compares the served certificate's fingerprint with the new certificate.

Version 1 implements a generic "upload files over SSH and run a reload command" adapter, with paths and commands kept in the certificate tool's own configuration (keyed by host id), not in the host inventory. Other adapters follow once the device list is known.

### 7.5 Local certificate store

```
userData/cert/certs/index.json                   # encrypted: identifier to domain, used only to list domains
userData/cert/certs/<domain id>/current.json      # encrypted: markers of the current and the previous version
userData/cert/certs/<domain id>/<issued-at>/
    privkey.enc      # the private key, encrypted
    cert.pem.enc     # encrypted
    fullchain.pem.enc  # encrypted
    meta.json        # encrypted: certificate ID, expiry, fingerprint
```

The domain id in the folder name is a keyed hash of the normalized domain (HMAC-SHA-256 with a name key derived from the data key, first 16 bytes as hex), so no name on disk contains the domain. Every file is encrypted with the data key; the formats are in `openspec/changes/data-encryption/design.md`.

Versions are kept, never overwritten. The previous version is not removed until every host has passed verification.

### 7.6 Expiry reminder

The app reads the current certificate's expiry date after every successful unlock and then once a day while it sits in the tray (the data is encrypted, so nothing is read while the app is locked). With fewer than 30 days left it sends a system notification and changes the tray icon. Namecheap also emails 30 days ahead for manually managed certificates, which serves as a second reminder.

## 8. Security

- The renderer runs with `contextIsolation` and `sandbox` on and `nodeIntegration` off; all IPC goes through the single dispatcher in the main process, and channel names are only `core:<service>:<action>` or `tool:<tool>:<action>`.
- SSH connections must match a confirmed host key fingerprint; this channel carries the wildcard private key, so an unverified host must never receive it.
- API keys and passphrases are read and written only through the `secrets` service. They never appear in config files, logs or the repository. The Namecheap API key and Cloudflare token of the certificate tool are entered per account in Certificates > Configuration; the channels are write-only and answer only "set"/"not set" (credentials travel with the configuration save, never come back); Settings has no Secrets tab.
- The certificate configuration has account lists (`namecheapAccounts`, `cloudflareAccounts`; the account in use has the id `main`). A run records the accounts it uses when it starts and every later step uses the recorded ones.
- The first unlock after updating from an older version converts the old configuration (version 1) and the old secret names to the account `main`; until the conversion is complete the certificate tool's channels answer `NOT_CONVERTED` (the expiry reminder is not affected). If the encryption migration failed (data format still 1) the conversion does not run and the certificate tool stays unusable until the migration succeeds. Going back to an older build after the conversion is not supported: the older build shows the certificate configuration as damaged and offers a reset. Do not reset; the data is intact.
- Private keys are generated locally and never uploaded to Namecheap (only the CSR is submitted).
- The Cloudflare token is limited to DNS edit on a single zone.
- The SSH account used for deployment has minimal rights: write to the certificate directory and reload the relevant service.
- A wildcard private key copied to many devices means one compromised device exposes the whole domain. Highly exposed devices could later get their own subdomain certificates.
- Data encryption: apart from `auth.json`, all application data in the data folder is encrypted with the data key; the design is in `openspec/changes/data-encryption/design.md`.
- Reset erases all application data: it ends all holds and wipes the keys, waits for writes in flight, then deletes `hosts.json`, `secrets.json`, every tool folder, `logs/` and top-level temporary files, and `auth.json` last; Electron's own files are untouched. If a deletion fails it stops, `auth.json` stays and the reset can be repeated.
- Known limits: replacing a file with an older valid copy and deleting a file (it reads as empty) are not detected; removing or reordering whole lines of a log month index and truncating the end of a log file are not detected; plain files are accepted while the data format number is 1 and are an error once it is 2; plain files deleted by the conversion can remain in free disk blocks and in earlier backups or snapshots; Electron's own files, process memory, swap, the clipboard and screenshots are out of scope; the protection is as strong as the password and the scrypt parameters.

## 9. Implementation phases

| Phase | Content | Done when |
|---|---|---|
| 1 | Shell, tool registry, `secrets`, `hosts` | Hosts and secrets can be added; the sidebar lists tools |
| 2 | Namecheap and Cloudflare clients, state machine | Reissue through download works in the Namecheap sandbox |
| 3 | `ssh` service, generic SSH adapter, verification | One test host is deployed and verified |
| 4 | All devices, expiry reminder, log view | One full run with the real certificate succeeds |

## 10. Open questions

| # | Item | Affects |
|---|---|---|
| 1 | Computer OS: macOS or Windows | Packaging and keychain implementation |
| 2 | Device list: type and service of each device | Which deployment adapters are needed; this is most of the work |
| 3 | Whether a VPS with a fixed public IPv4 is available for forwarding | Allowlist approach |
| 4 | Requirements for enabling the Namecheap production API | To be confirmed in the account; may need review |
| 5 | Whether the getInfo flag is `Returncertificate` or `Returncert` | The official docs are inconsistent; test in the sandbox |
| 6 | Whether the reissue response format changes under SSL.com issuance | Needs testing |
| 7 | Which tools come next in the toolbox | Defines the boundary of core |

## 11. Requirements management

The project uses OpenSpec (the `opsx` command-line tool) to manage requirements. Spec documents live in the repository's `openspec/` directory and are committed with the code.

- A requirement change is proposed as an OpenSpec change containing specs, design and a task list, stored under `openspec/changes/`.
- Once implemented and verified, it is archived into `openspec/specs/` as the long-lived main specification.
- Specs describe required behavior, not implementation details. If the implementation and the spec disagree, the spec is authoritative; an intentional deviation updates the spec in the same change.
- Specs stay in sync with the code: any change that affects behavior, interfaces, parameters or data structures must update the matching spec documents.
