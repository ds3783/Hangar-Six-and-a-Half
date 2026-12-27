# Hangar 6½ —— 使用手册

[English](README.md) | 中文

Hangar 6½ 是六哥的 IT 工具箱，一个桌面程序。目前只有一个工具 **Certificates**（证书）：向 Namecheap 申请重签通配 TLS 证书，在 Cloudflare 写一条 CNAME 记录证明域名归你，把证书存到本机，并在你发出指令时通过 SSH 部署到各台主机。

程序界面是英文，本手册里的按钮和字段名保留英文原文。程序在 macOS 上开发和试用。

## 目录

1. [需要准备什么](#1-需要准备什么)
2. [安装和启动](#2-安装和启动)
3. [密码与锁定](#3-密码与锁定)
4. [配置](#4-配置)
5. [主机与部署目标](#5-主机与部署目标)
6. [重签证书](#6-重签证书)
7. [部署证书](#7-部署证书)
8. [到期提醒](#8-到期提醒)
9. [日志](#9-日志)
10. [数据：位置、备份、重置](#10-数据位置备份重置)
11. [常见问题](#11-常见问题)

## 1. 需要准备什么

- **Namecheap**：一张通配证书；开通 API 访问（Profile → Tools → Namecheap API Access）；一个 API key；本机的公网 IPv4 地址加入 API 白名单。
- **Cloudflare**：域名的 DNS 区域（zone）及其 zone id；一个只允许编辑该区域 DNS 的 API token。
- **主机**：每台服务器有一个能写证书文件、能重载服务的 SSH 账号，或一个可以免密码执行 `sudo` 的账号。
- **你自己的私钥和 CSR**（证书签名请求）：程序不生成、不索要、不保存证书私钥。
- **从源码运行**：Node.js 22。

## 2. 安装和启动

```bash
npm install
npm run dev       # 从源码运行
npm run package   # 打包到 dist/
```

`npm run dev` 和打包后的程序使用**两份独立的数据**（见第 10 节）。打包出的程序没有签名。

### 生成安装包

```bash
npm run dist      # 生成全部安装包到 dist/installers/
```

在 Apple 芯片的 Mac 上、执行过 `npm install` 之后运行。命令先删除 `dist/installers/`，然后生成八个安装包，文件名里带 `package.json` 的 `version`：

| 系统 | 文件 |
|---|---|
| macOS | `hangar6-<版本>-mac-arm64.dmg`、`hangar6-<版本>-mac-x64.dmg` |
| Windows | `hangar6-<版本>-win-x64.exe`、`hangar6-<版本>-win-arm64.exe` |
| Linux | `hangar6-<版本>-linux-amd64.deb`、`hangar6-<版本>-linux-arm64.deb`、`hangar6-<版本>-linux-x86_64.AppImage`、`hangar6-<版本>-linux-arm64.AppImage` |

某个安装包生成失败时，其余的照常生成，命令以错误结束并写出失败的是哪一个。命令不发布、不上传任何东西。

- **网络**：第一次运行需要联网。命令从 GitHub 下载各系统的 Electron 和打包工具，之后运行使用已下载的副本。
- **Rosetta**：下载的工具里有两个（生成 Windows 安装包和 AppImage 用的）是 Intel 程序，所以 Mac 需要装有 Rosetta 2（`softwareupdate --install-rosetta`）。
- **安装包没有签名。** 下载得到的副本会被系统警告或拦截：
  - macOS：先打开一次程序，然后在“系统设置 → 隐私与安全性”里点“仍要打开”（Open Anyway）。如果系统提示程序“已损坏”且没有这个按钮，在终端里去掉下载标记：`xattr -dr com.apple.quarantine "/Applications/Hangar 6½.app"`。只对你自己生成的、或来自你信任的人的文件这样做。
  - Windows：在“Windows 已保护你的电脑”窗口里点“更多信息”，再点“仍要运行”。
- **AppImage 需要 libfuse2**：运行 AppImage 的 Linux 机器上要装有 `libfuse2`。
- **Linux 上的 Chromium 进程沙箱**：
  - 从菜单项（`.desktop`）启动的 AppImage，沙箱总是关闭。
  - 直接运行 AppImage 文件时，只有系统不能创建用户命名空间（`unshare -Ur true` 执行失败）时沙箱才关闭。
  - 用 `.deb` 安装的程序保留沙箱。

Windows 和 Linux 的安装包没有在对应系统上运行过。

关闭窗口后程序仍在托盘（菜单栏）中运行。要退出，请在托盘菜单里选 **Quit**。

## 3. 密码与锁定

**首次启动。** 设置一个 6 到 20 位的密码。它用来保护程序并加密程序保存的数据。忘记密码无法找回。

**自动锁定。** 空闲 10 分钟后锁定（可在 **Settings → Security** 里改为 1 到 60 分钟）；电脑睡眠、屏幕锁定或点击 **Lock now** 时也会锁定。

**修改密码。** **Settings → Security → Change password**。

**忘记密码。** 在锁定页点 **Forgot the password?**，输入 `RESET` 后确认。这会清除程序的**全部**数据。

## 4. 配置

打开 **Certificates → Configuration**。

| 字段 | 填什么 |
|---|---|
| Wildcard name | 通配域名，例如 `*.example.com` |
| Current Namecheap certificate id | 要重签的那张证书在你 Namecheap 账户里的编号 |
| Namecheap username | 账户用户名 |
| Use a different user name for commands | 仅当调用接口时用的用户名与账户名不同时勾选 |
| Allowlisted public IPv4 of this computer | 你加入 Namecheap 白名单的地址 |
| Namecheap API URL | 已有默认值 |
| Namecheap API key | 从 Namecheap 获取 |
| Cloudflare zone name / zone id | 在 Cloudflare 该域名的概览页查看 |
| Cloudflare API URL | 已有默认值 |
| Cloudflare token | 只允许编辑该区域的 DNS |

点 **Save configuration** 保存。填写不完整或不正确的值也能保存，字段旁会显示警告；开始重签前请改正。

已保存的 API key 和 token 显示为 `******`。直接输入即可替换；把改过的框清空，则删除已保存的值。

## 5. 主机与部署目标

打开 **Certificates → Deployment targets**。

### 添加主机

点 **Add host**，填写：

- **Name**（名称）、**Tags**（标签）、**Address**（地址）、**Port**（端口）、**User**（用户名）
- **Authentication**（认证方式）：**Key file**（密钥文件路径，密钥有口令时一并填写）或 **Password**（密码）
- **Jump host**：跳板机，可不选，从列表里的其他主机中选
- **Use sudo**：以 root 执行部署的每一步（见下文）

点 **Save host**。新主机会弹出服务器的 SSH 密钥指纹，请和你预期的指纹核对，再点 **Confirm fingerprint**。程序只连接指纹已确认的主机。列表里的 **Verify** 可以重新核对。

### 部署设置

在同一页面勾选 **Deploy to this host**：

- **Certificate path (receives the full chain)**：主机上要被替换的证书文件，写入的是完整证书链
- **Owner**、**Group**：文件的属主和属组，可不填
- **服务**：添加 `nginx`、`shadowsocks`、`trojan` 或 `v2ray`。每种带默认命令，可以修改。请核对服务名是否和你的服务器一致。

### 确认命令

程序会显示将要执行的完整命令。看过后点 **Confirm these commands**。未确认的主机不能部署；之后命令有任何改动，都要重新确认。列表里的 **Review commands** 或 **View commands** 可以再次打开。

### Use sudo

程序用 `sudo -n sh -c '...'` 执行每一步，不发送 sudo 密码。因此账号需要免密码 `sudo`，并且允许执行 `sh`，这等于完整的 root 权限。要求分配终端才能执行 `sudo` 的主机无法使用。

### 删除主机

**Remove** 会删除主机，连同它保存的密码或口令和部署设置。

## 6. 重签证书

### 生成 CSR

请使用主机上已经在用的那个私钥：

```bash
openssl req -new -key example.com.key -out example.com.csr -subj '/CN=*.example.com'
```

如果换用新私钥，需要你自己把它复制到每台主机；程序只写证书文件。

### 执行

1. 打开 **Certificates → Run**。
2. 粘贴 CSR，或用 **Load CSR from a file** 从文件载入。不要粘贴私钥。
3. 点 **Start reissue**。

步骤依次是：

1. Take your CSR（读取你的 CSR）
2. Request reissue at Namecheap（向 Namecheap 申请重签）
3. Write validation CNAME（在 Cloudflare 写验证记录）
4. Wait for issuance（等待签发）
5. Download and verify certificate（下载并校验证书）
6. Remove validation CNAME（删除验证记录）

完成后证书存在本机。**此时还没有向任何主机发送内容。** 只保留最新的一张证书。

### 重签中途停下时

| 按钮 | 什么时候用 |
|---|---|
| Retry step | 某一步失败；先排除原因再点 |
| Keep waiting | 超时仍未签发，继续等 |
| Re-trigger validation | 让对方重新做一次域名验证 |
| Check again / Send reissue | 不确定 Namecheap 是否收到请求。先点 **Check again** |
| Resume | 运行被中断，例如中途关闭了程序 |
| Retry cleanup | 验证记录没有删除成功 |
| Abandon run | 放弃这次运行 |

## 7. 部署证书

1. 在 **Certificates → Run** 找到 **Stored certificate**，点 **Deploy**。
2. 选择主机。可部署的主机默认全部选中。标有 *Needs correction*（设置需修正）或 *Needs confirmation*（命令未确认）的主机，要先到 Deployment targets 页处理。
3. 点 **Deploy**。

每台主机显示一行结果：**verified**（成功）、**failed**（失败）或 **not deployed**（未部署）。点这一行可以看步骤。失败的主机会显示错误原因，**Retry host** 重试；**Force redeploy** 对已成功的主机重新部署。

全部部署目标都显示 verified 后，这张证书才算部署完成，可以分几次做。

- 某台主机检查不通过时，程序会在那台主机上恢复旧证书。
- **(TLS not checked)** 表示没有对这台主机做 TLS 连接检查，例如它是经跳板机访问的。这类主机请自行检查。
- 程序重启后，部署不会自动继续。

## 8. 到期提醒

证书剩余 30 天或更少时，程序发送系统通知（每天最多一次），并在托盘图标上标记。只有程序正在运行**且已解锁**时才会检查。

## 9. 日志

侧边栏的 **Logs** 按月显示程序做过的操作。在左侧选一项操作，右侧查看它的记录。密钥等敏感内容在写入前已被去除。

## 10. 数据：位置、备份、重置

macOS 上数据位于 `~/Library/Application Support/`：

| 运行方式 | 目录 |
|---|---|
| 打包后的程序 | `hangar6` |
| `npm run dev` | `hangar6-dev` |

设置密码后数据文件是加密的；用于校验密码的 `auth.json` 除外。

**备份**：退出程序，复制整个目录。升级前请先备份，旧版本可能读不了升级后的数据。

**重置**：清除主机、配置、证书、运行记录、日志、密钥和密码，无法撤销。

## 11. 常见问题

| 现象 | 检查什么 |
|---|---|
| Namecheap 拒绝请求 | API 访问是否开通、API key、用户名，以及本机当前公网 IPv4 是否在白名单里 |
| 提示 "Its common name must be …" | CSR 里的域名和配置的 **Wildcard name** 不一致 |
| 长时间停在等待签发 | 查看 Cloudflare 里的验证记录；然后点 **Keep waiting** 或 **Re-trigger validation** |
| 主机显示 "not verified" | 点 **Verify** 并确认指纹 |
| 提示服务器密钥已改变 | 查清原因后再决定是否替换已保存的指纹 |
| 用 `sudo` 部署失败 | 账号能否免密码用 `sudo` 执行 `sh`；主机是否要求分配终端 |
| 服务检查步骤失败 | 命令里的服务名是否正确；主机上的私钥是否与 CSR 配对 |
| `npm run dev` 仍显示 Electron 图标 | macOS 图标缓存，重启 Dock |

---

开发者和 AI agent 请看 [AGENTS.md](AGENTS.md) 和 [architecture.md](architecture.md)。
