# docs/qa 旧测试代码清理清单(只列出,未删除任何东西)

日期:2026-12-27。按当前代码判断。没有运行任何新旧测试。路径相对 `docs/qa/`。

## 合计(不含报告、用例文档、证据)

| 判定 | 文件 | 行 |
|---|---|---|
| 删 | 180 | 29446 |
| 其中“删(后)” | 88 | 20662 |
| 并入 test/ 后删 | 97 | 21223 |
| 保留(单个文件) | 93 | 21233 |
| 保留(整目录:基线和截图) | 572 | 22498(不含图片) |

## 怎么读、怎么执行

- 删:现在可删。删(后):旧回归脚本 `user-csr/tests/adapted/CSR-regr.sh` 会复制它。现在删,旧回归会悄悄变少(有些复制命令屏蔽了错误)。建议 cert-storage-layout 验收后删。负责人若不再要旧回归,可立即删。
- 并入:开发先补进 `test/`,通过后再删原件。说明里只列未覆盖的用例。
- 保留里的“依赖”文件:依赖它的用例并完后可删。“待裁定”:没有项目测试能替代,但能否在当前代码运行未验证。
- [布局]:受 cert-storage-layout 影响。这类并入项等该变更落地后按新目录写。
- 旧用例多数不能照抄(依赖应用生成私钥、旧配置结构),要用 `test/helpers` 重写。

## 风险和未核实

- 删除不可恢复(docs/qa 不在 git)。
- `/private/tmp/ssa-orig`(改动前源码)在临时目录,随时可能被清掉。`CSR-old`、`CSR-ui` 依赖它。需要的话先复制走(本次未做)。
- 覆盖判断靠阅读断言,没有做变异验证。部分 `test/` 文件只读了相关段落或用例标题。说明里标“名”的,并入时要复核。
- 最新版副本 `U3-ui`、`P-ui`、`C-ui`、`W-run`、`W-save`、`R-request` 没有逐例对照 `test/`,所以保留。其中 UA3-U-034/035/044/055/059 在 `test/ui/cert-tabs.test.tsx` 里按名字没找到。
- 一次性脚本判删。有些报告把它们写在复现命令里,删后命令失效,报告本身保留。
- `test/`、`package.json` 不引用 docs/qa。只有 `scripts/capture/main.cjs` 默认把截图写到 `ui-redesign/screens`。

## architecture-scaffold

| 判定 | 文件 | 行 | 说明 |
|---|---|---|---|
| 删(后) | `architecture-scaffold/tests/part1-009-unlisted.test.ts` | 32 | 被 -r3 版替代 |
| 删(后) | `architecture-scaffold/tests/part1-049-import-throw.test.ts` | 31 | 旧设计已移除;test/tool-loader.test.ts |
| 删(后) | `architecture-scaffold/tests/part1-049-lazy-r3.test.ts` | 64 | test/tool-loader.test.ts、registry.test.ts |
| 删(后) | `architecture-scaffold/tests/part1-dispatcher-registry.test.ts` | 138 | 与 -r3 版只差一行打印 |
| 删(后) | `architecture-scaffold/tests/part1-index-wiring.test.ts` | 113 | 被 -r3unlocked 版替代 |
| 删(后) | `architecture-scaffold/tests/part1-index-wiring-r3.test.ts` | 121 | 被 -r3unlocked 版替代 |
| 删(后) | `architecture-scaffold/tests/part2-157-boundary-r3.test.ts` | 91 | test/repo-hygiene.test.ts;另一半在 part2-hygiene 并入 |
| 删(后) | `architecture-scaffold/tests/part2-bridge-defaults-r3.test.ts` | 33 | test/context-bridge.test.ts、auth.test.ts |
| 删(后) | `architecture-scaffold/tests/part2-index.test.ts` | 97 | 被 -r3unlocked 版替代 |
| 删(后) | `architecture-scaffold/tests/part2-index-r3.test.ts` | 100 | 被 -r3unlocked 版替代 |
| 并入 | `architecture-scaffold/tests/part1-009-unlisted-r3.test.ts` | 36 | AS-009 未列出的工具不注册 → test/tool-loader.test.ts |
| 并入 | `architecture-scaffold/tests/part1-047-bad.ts` | 12 | AS-047 错误参数类型须过不了类型检查 → 新建类型夹具 |
| 并入 | `architecture-scaffold/tests/part1-047-good.ts` | 12 | AS-047 的对照 |
| 并入 | `architecture-scaffold/tests/part1-core.test.ts` | 129 | 056/057 engines 和 electron 版本 → repo-hygiene;072 offset 超末行返回空页 → logs |
| 并入 | `architecture-scaffold/tests/part1-dispatcher-registry-r3.test.ts` | 138 | 004 相似通道名被拒 → test/dispatcher.test.ts |
| 并入 | `architecture-scaffold/tests/part1-gitleaks-fixture.mjs` | 7 | gitleaks 抓 AKIA key 和 PEM 私钥 → test/repo-hygiene.test.ts |
| 并入 | `architecture-scaffold/tests/part1-index-wiring-r3unlocked.test.ts` | 128 | 001 主窗口安全 webPreferences;044 装配下系统通知;003 preload 拒非法通道 → test/window-security.test.ts |
| 并入 | `architecture-scaffold/tests/part1-no-electron.test.ts` | 29 | 066/075 导入 electron 抛错时核心仍可用 → test/import-boundary.test.ts |
| 并入 | `architecture-scaffold/tests/part1-redactor-secrets.test.ts` | 183 | 016 → secrets.test;024/025/031/080 → redactor.test |
| 并入 | `architecture-scaffold/tests/part2-core.test.ts` | 438 | 082/100/135 → secrets;129 → hosts;131 → import-boundary;144 → redactor;150/151 → logs |
| 并入 | `architecture-scaffold/tests/part2-hygiene.test.ts` | 104 | 090/156/160 外部域名和 IP 拦截,157A 已跟踪文件检查 → test/repo-hygiene.test.ts |
| 并入 | `architecture-scaffold/tests/part2-index-r3unlocked.test.ts` | 118 | 132 全部响应和事件不含已存密钥 → test/core-channels.test.ts |
| 并入 | `architecture-scaffold/tests/part2-ssh.test.ts` | 178 | 108/115/117/138/139 指纹和 probe → test/ssh.test.ts |
| 保留 | `architecture-scaffold/tests/part2-helper-ssh.ts` | 75 | 依赖:part2-ssh |

## basic-ui

| 判定 | 文件 | 行 | 说明 |
|---|---|---|---|
| 删(后) | `basic-ui/tests/run2-longsecret.test.tsx` | 31 | test/core-channels.test.ts |
| 删(后) | `basic-ui/tests/ui1-hostkey.test.tsx` | 130 | test/ui/hosts.test.tsx、hosts、core-channels、ssh |
| 删(后) | `basic-ui/tests/ui2-secrets.test.tsx` | 272 | Secrets 页已移除;规则在 secrets、tool-secrets 测试 |
| 删(后) | `basic-ui/tests/ui3-secrets.test.tsx` | 134 | 同上 |
| 删(后) | `basic-ui/tests/ui3-hosts.test.tsx` | 283 | test/hosts、core-channels、ui/hosts、ssh;139 由 ua6 adapted/ui3-hosts 并入 |
| 并入 | `basic-ui/tests/ui1-hosts.test.tsx` | 262 | 020/024/025/035/041 → test/hosts.test.ts |
| 并入 | `basic-ui/tests/ui1-shell.test.tsx` | 165 | 001/004 → ui/shell;012 → tool-loader |
| 并入 | `basic-ui/tests/ui2-hosts.test.tsx` | 191 | 087/089-095/098/099 标签和跳板 → test/hosts.test.ts(与 ua6 adapted 同项,只并一次) |
| 并入 | `basic-ui/tests/ui2-logs.test.tsx` | 194 | 100/080b → test/ui/logs.test.tsx |
| 并入 | `basic-ui/tests/ui3-logs.test.tsx` | 261 | 101/134 → ui/logs;137 → logs |
| 并入 | `basic-ui/tests/ui3-shell.test.tsx` | 142 | 121b/122/140 失败工具提示 → test/ui/shell.test.tsx |
| 并入 | `basic-ui/tests/ui3-hygiene.test.ts` | 86 | 145 拦 example.org → repo-hygiene(与 part2-hygiene 同项) |
| 保留 | `basic-ui/tests/ui1-harness.ts` | 144 | 依赖:ui1 用例和快照套件 |
| 保留 | `basic-ui/tests/ui2-harness.ts` | 61 | 依赖:ui2 用例 |
| 保留 | `basic-ui/tests/ui3-harness.ts` | 87 | 依赖:ui3 用例和快照套件 |

## cert-auto-renew(A)

| 判定 | 文件 | 行 | 说明 |
|---|---|---|---|
| 删(后) | `cert-auto-renew/tests/crA-reissue.test.ts` | 175 | test/cert/workflow.test.ts |
| 删(后) | `cert-auto-renew/tests/crA-dns.test.ts` | 158 | test/cert/workflow、cloudflare、namecheap |
| 删(后) | `cert-auto-renew/tests/crA-key.test.ts` | 166 | 应用不再生成密钥;csr、config-saving |
| 删(后) | `cert-auto-renew/tests/crA-keyspy.test.ts` | 91 | 功能已移除 |
| 删(后) | `cert-auto-renew/tests/crA-fixtures.test.ts` | 84 | 被 cert-download-parse/tests/adapted 同名版替代 |
| 删 | `cert-auto-renew/tests/crA-mutate.mjs` | 55 | 针对已移除代码 |
| 删 | `cert-auto-renew/tests/crB-mutations.mjs` | 81 | 针对已移除代码 |
| 删 | `cert-auto-renew/tests/crD-mutate.sh` | 26 | 针对已移除代码 |
| 删 | `cert-auto-renew/tests/crC-mutate.mjs` | 82 | 一次性变异脚本;报告点名 |
| 删 | `cert-auto-renew/tests/crC-run.sh` | 10 | 一次性脚本;报告点名 |
| 删 | `cert-auto-renew/tests/crD-sync.sh` | 8 | 一次性脚本;报告点名 |
| 删(后) | `cert-auto-renew/tests/crC-ui.test.tsx` | 67 | test/ui/cert.test.tsx、cert/workflow |
| 删(后) | `cert-auto-renew/tests/crD-locked.test.ts` | 138 | test/auth、auth-channels |
| 删(后) | `cert-auto-renew/tests/crD-tool.test.ts` | 167 | test/cert/index、workflow、config、config-saving |
| 删(后) | `cert-auto-renew/tests/crD-toolrig.ts` | 161 | 原件只供 crD-tool;新版在 tool-secrets/tests/adapted |
| 删(后) | `cert-auto-renew/tests/crD-deploy.test.ts` | 217 | 密钥部分已移除;test/cert/ssh-file、workflow |
| 并入 | `cert-auto-renew/tests/crA-poll.test.ts` | 309 | 207/029/032b/033 → test/cert/workflow [布局] |
| 并入 | `cert-auto-renew/tests/crA-verify.test.ts` | 288 | 041/042 时间边界 → cert/csr [布局] |
| 并入 | `cert-auto-renew/tests/crB-config.test.ts` | 84 | 051 certPath 空串和 ~/ → cert/config(与 ua6 adapted 同项)[布局] |
| 并入 | `cert-auto-renew/tests/crB-adapter.test.ts` | 276 | 062/067/071/077 → cert/ssh-file |
| 并入 | `cert-auto-renew/tests/crB-workflow.test.ts` | 377 | 064/074/081后半/095 → cert/deploy、workflow |
| 并入 | `cert-auto-renew/tests/crB-ui.test.tsx` | 91 | 093 Retry step 和 Resume 显示条件 → ui/cert |
| 并入 | `cert-auto-renew/tests/crB-lock.test.ts` | 119 | 090 锁超 2 小时 run 失败后可重试 → cert/workflow |
| 并入 | `cert-auto-renew/tests/crB-reminder.test.ts` | 137 | 105 按本地日去重 → cert/reminder |
| 并入 | `cert-auto-renew/tests/crC-flow.test.ts` | 531 | 127/128/156 → cert/workflow [布局] |
| 并入 | `cert-auto-renew/tests/crC-secrets.test.ts` | 250 | 111 回显 token 被遮盖 → cert/workflow |
| 并入 | `cert-auto-renew/tests/crC-trust.test.ts` | 201 | 122 同名不同密钥的根要拒绝 → cert/csr |
| 并入 | `cert-auto-renew/tests/crD-parsers.test.ts` | 150 | 162-166 解析器缺字段、空值、HTML → cert/namecheap |
| 并入 | `cert-auto-renew/tests/crD-chain.test.ts` | 100 | 211 issuer 名不匹配要拒绝 → cert/csr |
| 并入 | `cert-auto-renew/tests/crD-flow.test.ts` | 448 | 159/161/210 → cert/workflow [布局] |
| 并入 | `cert-auto-renew/tests/crD-reminder.test.ts` | 161 | 194/196a/206 → cert/reminder |
| 保留 | `cert-auto-renew/tests/crA-harness.ts` | 552 | 依赖:crA 用例 |
| 保留 | `cert-auto-renew/tests/crC-harness.ts` | 400 | 依赖:crC 用例 [布局] |
| 保留 | `cert-auto-renew/tests/crD-harness.ts` | 579 | 依赖:crD 用例 |

## cert-download-parse

| 判定 | 文件 | 行 | 说明 |
|---|---|---|---|
| 删 | `cert-download-parse/tests/CDP-retest-r1.sh` | 17 | 一次性复测脚本;报告点名 |
| 并入 | `cert-download-parse/tests/CDP.test.ts` | 180 | N1 CRLF → cert/namecheap;B2 伪造锚点 → cert/csr |
| 并入 | `cert-download-parse/tests/adapted/crA-fixtures.test.ts` | 86 | 003 只许虚构域名;004 按目录枚举 → cert/namecheap |

## local-cert-deploy

| 判定 | 文件 | 行 | 说明 |
|---|---|---|---|
| 删(后) | `local-cert-deploy/tests/LCD-race.test.ts` | 84 | C1 见 test/cert/deploy;C2 无断言 |
| 删(后) | `local-cert-deploy/tests/LCD-extra.test.ts` | 72 | test/cert/workflow、ssh-file;私钥部分已移除 |
| 删 | `local-cert-deploy/tests/LCD-reset.test.ts` | 43 | test/data/flow;K2 依赖已删文件 |
| 删 | `local-cert-deploy/tests/LCD-upgrade.test.ts` | 61 | test/cert/deploy、index |
| 删 | `local-cert-deploy/tests/LCD-oldgen.test.ts` | 35 | 只能在更早代码上跑 |
| 删 | `local-cert-deploy/tests/LCD-mutate.mjs` | 63 | 一次性变异对照 |
| 删 | `local-cert-deploy/tests/LCD-retest-r1.sh` | 22 | 一次性复测;报告提到 |
| 删 | `local-cert-deploy/tests/LCD-electron.cjs` | 249 | 启动不填 CSR,跑不通;由 CSR-electron 接替(不含重启和重试步骤) |
| 删 | `local-cert-deploy/tests/adapted/run-adapted.sh` | 20 | 新版 safestorage-async/SSA-run-adapted.sh |
| 并入 | `local-cert-deploy/tests/LCD-main.test.ts` | 645 | E2/E5b/E7/E7b/E9b/B4/B5/N4/R2/S1/X2 → cert/deploy [布局] |
| 并入 | `local-cert-deploy/tests/LCD-ui.test.tsx` | 201 | P3/P6/P7/P8 → test/ui/cert [布局] |
| 保留 | `local-cert-deploy/tests/LCD-harness.ts` | 323 | 依赖:LCD-main、LCD-ui [布局] |
| 删 | `local-cert-deploy/tests/LCD-electron-patch.sh` | 12 | 已删(第 5 批):env-data-folder 改数据目录那行后它匹配不上且不报错,会读写 `hangar6-dev` |
| 保留 | `local-cert-deploy/tests/adapted/partD-cert.test.ts` | 188 | 仅旧回归链用 |
| 保留 | `local-cert-deploy/tests/adapted/crD-tool.test.ts` | 168 | 仅旧回归链用 |
| 保留 | `local-cert-deploy/tests/adapted/crB-ui.test.tsx` | 92 | 仅旧回归链用 |
| 保留 | `local-cert-deploy/tests/adapted/crC-flow.test.ts` | 533 | 仅旧回归链用 [布局] |
| 保留 | `local-cert-deploy/tests/adapted/crB-workflow.test.ts` | 378 | 仅旧回归链用 |
| 保留 | `local-cert-deploy/tests/adapted/ua6/W-run.test.ts` | 405 | 仅旧回归链用 |
| 保留 | `local-cert-deploy/tests/adapted/lcd-emul.ts` | 54 | 旧回归链的适配层 |

## zone-id-editable

| 判定 | 文件 | 行 | 说明 |
|---|---|---|---|
| 删 | `zone-id-editable/tests/ZID-oldgen.test.ts` | 39 | 改动前源码已无副本;cert/zone-id 覆盖 |
| 删 | `zone-id-editable/tests/ZID-retest-r1.sh` | 28 | 一次性复测;报告提到 |
| 删 | `zone-id-editable/tests/ZID-regr.sh` | 30 | 新版 CSR-regr.sh |
| 删 | `zone-id-editable/tests/ZID-mutate.mjs` | 41 | 一次性变异对照 |
| 删 | `zone-id-editable/tests/ZID-electron.cjs` | 229 | 启动不填 CSR,跑不通;cert/zone-id |
| 并入 | `zone-id-editable/tests/ZID-main.test.ts` | 446 | B1/B2/B3/B5/E1/E2/S2/S3/S5/C1 → cert/zone-id;R1 → cert/config |
| 并入 | `zone-id-editable/tests/ZID-upgrade.test.ts` | 159 | U2b/U2c/U3/U3b/U5/U6 → cert/zone-id |
| 并入 | `zone-id-editable/tests/ZID-ui.test.tsx` | 139 | 残留记录提示、Retry cleanup → ui/cert |
| 并入 | `zone-id-editable/tests/adapted/own/M-accounts.test.ts` | 358 | M-accounts 最新版:M-523 缺账户停止、M-545 第二账户存凭据 → cert/accounts |
| 保留 | `zone-id-editable/tests/ZID-harness.ts` | 351 | 依赖:ZID-main、upgrade、ui [布局] |
| 删 | `zone-id-editable/tests/ZID-electron-layout.cjs` | 188 | 已删(第 5 批):依赖的补丁脚本已删,不能运行;缺陷已关闭 |
| 保留 | `zone-id-editable/tests/adapted/extra/C-ui.test.tsx` | 585 | C-ui 最新版;未逐例核对 |
| 保留 | `zone-id-editable/tests/adapted/ua6/W-run.test.ts` | 405 | W-run 最新版;未逐例核对;依赖 W-harness |
| 保留 | `zone-id-editable/tests/adapted/ua6/W-save.test.ts` | 419 | W-save 最新版;未逐例核对;依赖 W-kit |

## user-csr

| 判定 | 文件 | 行 | 说明 |
|---|---|---|---|
| 删 | `user-csr/tests/adapted/U-ui.test.tsx` | 539 | 与 U3-ui 同 47 个用例号,U3 为新版 |
| 并入 | `user-csr/tests/CSR-main.test.ts` | 393 | E1/N1/E2/N2 → cert/csr、app-key、ssh-file [布局] |
| 并入 | `user-csr/tests/CSR-retest-r1.test.ts` | 203 | 私钥检查命令在真 sh 上跑;CSR 排版变体 → cert/ssh-file、csr |
| 并入 | `user-csr/tests/CSR-ui.test.tsx` | 222 | P1/P6 无私钥输入;P9 私钥未保存提示 → ui/cert、cert-tabs |
| 保留 | `user-csr/tests/CSR-harness.ts` | 364 | 依赖:CSR 用例 [布局] |
| 保留 | `user-csr/tests/CSR-old.test.ts` | 357 | 造旧数据,下次布局转换验证要用 [布局] |
| 保留 | `user-csr/tests/CSR-electron.cjs` | 267 | 真实 Electron 验证工具 |
| 保留 | `user-csr/tests/CSR-electron-patch.sh` | 14 | 同上;依赖 SSA-electron-patch.sh |
| 保留 | `user-csr/tests/CSR-mutate.mjs` | 63 | test-report 变异对照引用 |
| 保留 | `user-csr/tests/adapted/CSR-shim.sh` | 64 | 报告引用;旧回归链 |
| 保留 | `user-csr/tests/adapted/CSR-regr.sh` | 31 | 旧回归链入口 |
| 保留 | `user-csr/tests/adapted/U3-ui.test.tsx` | 540 | 最新版;未逐例核对 |
| 保留 | `user-csr/tests/adapted/P-ui.test.tsx` | 863 | 最新版;未逐例核对 |

## password-protection

| 判定 | 文件 | 行 | 说明 |
|---|---|---|---|
| 删(后) | `password-protection/tests/partA-ui.test.tsx` | 30 | test/ui/lock |
| 删(后) | `password-protection/tests/partB-ui.test.tsx` | 60 | test/ui/lock |
| 删(后) | `password-protection/tests/partB-locking.test.ts` | 109 | test/auth、auth-channels;清零项在 secrets-setup 并入 |
| 删(后) | `password-protection/tests/partB-running.test.ts` | 156 | test/auth 的 hold 用例;清零项同上 |
| 删(后) | `password-protection/tests/partB-wiring.test.ts` | 81 | 新版 safestorage-async/adapted |
| 删(后) | `password-protection/tests/partC-wiring.test.ts` | 102 | 新版 safestorage-async/adapted |
| 删(后) | `password-protection/tests/partC-ui.test.tsx` | 78 | test/ui/lock、auth-channels |
| 删(后) | `password-protection/tests/partD-cert.test.ts` | 185 | 功能已移除(cleanup-candidates) |
| 删(后) | `password-protection/tests/partD-ui.test.tsx` | 72 | PW-170 已移除;其余 ui/cert |
| 删 | `password-protection/tests/partA-mutate.sh` | 40 | 一次性变异脚本 |
| 删 | `password-protection/tests/partB-mutations.sh` | 70 | 一次性变异脚本 |
| 删 | `password-protection/tests/partC-mutate.mjs` | 37 | 一次性变异脚本 |
| 删 | `password-protection/tests/partB-mutate-edit.mjs` | 4 | 只供 final/partB-m10.sh(也删) |
| 并入 | `password-protection/tests/partA-channels-throttle.test.ts` | 236 | 051/053 → test/auth(以 tool-secrets/adapted 版为准) |
| 并入 | `password-protection/tests/partA-secrets-setup.test.ts` | 228 | 001/003/004 → test/auth(以 tool-secrets/adapted 版为准) |
| 并入 | `password-protection/tests/partB-change-reset.test.ts` | 210 | 106/117 → test/auth |
| 并入 | `password-protection/tests/partB-new.test.ts` | 93 | 304/305 → test/auth |
| 并入 | `password-protection/tests/partC-auth.test.ts` | 533 | 130/133/134/151/152/214/120/182 → test/auth |
| 并入 | `password-protection/tests/partC-redact.test.ts` | 119 | 320/324 → test/auth |
| 保留 | `password-protection/tests/partA-harness.ts` | 153 | 依赖:多个旧套件和快照工具 |
| 保留 | `password-protection/tests/partB-harness.ts` | 96 | 依赖:partB 用例、crD-locked 副本 |
| 保留 | `password-protection/tests/partC-harness.ts` | 198 | 依赖:partC 用例、A-password |
| 保留 | `password-protection/tests/partD-harness.ts` | 145 | 依赖:partD 副本 |

## safestorage-async

| 判定 | 文件 | 行 | 说明 |
|---|---|---|---|
| 删 | `safestorage-async/tests/SSA-oldcode.test.ts` | 77 | 只对改动前源码运行 |
| 删 | `safestorage-async/tests/SSA-lockorder.test.ts` | 21 | 只对改动前源码运行 |
| 删 | `safestorage-async/tests/SSA-ui.test.tsx` | 30 | 只探查,不是需求 |
| 删 | `safestorage-async/tests/SSA-mutate.mjs` | 59 | 一次性 |
| 删 | `safestorage-async/tests/SSA-run.sh` | 11 | 一次性 |
| 删 | `safestorage-async/tests/SSA-retest-r1.sh` | 27 | 一次性 |
| 删 | `safestorage-async/tests/SSA-rerun.sh` | 28 | 一次性 |
| 删 | `safestorage-async/tests/SSA-gates.sh` | 16 | 一次性 |
| 删 | `safestorage-async/tests/SSA-electron.sh` | 14 | 写死临时目录 |
| 删 | `safestorage-async/tests/SSA-electron.cjs` | 71 | 一次性,证据已留 |
| 删 | `safestorage-async/tests/SSA-regr.sh` | 31 | 新版 CSR-regr.sh |
| 删(后) | `safestorage-async/tests/adapted/crA-fixtures.test.ts` | 86 | 与 cert-download-parse/adapted 版完全相同 |
| 删(后) | `safestorage-async/tests/adapted/part1-009-unlisted.test.ts` | 32 | 随原件删 |
| 删(后) | `safestorage-async/tests/adapted/part1-049-import-throw.test.ts` | 31 | 随原件删 |
| 删(后) | `safestorage-async/tests/adapted/part1-049-lazy-r3.test.ts` | 64 | 随原件删 |
| 删(后) | `safestorage-async/tests/adapted/part1-index-wiring.test.ts` | 113 | 随原件删 |
| 删(后) | `safestorage-async/tests/adapted/part1-index-wiring-r3.test.ts` | 121 | 随原件删 |
| 删(后) | `safestorage-async/tests/adapted/part2-index.test.ts` | 97 | 随原件删 |
| 删(后) | `safestorage-async/tests/adapted/part2-index-r3.test.ts` | 100 | 随原件删 |
| 并入 | `safestorage-async/tests/SSA-main.test.ts` | 298 | 改密/锁定/reset 与保存读取并发;密钥库不可用 → test/safestorage-async |
| 并入 | `safestorage-async/tests/SSA-ipc.test.ts` | 157 | 配置和主机保存未返回时的删改锁 → test/safestorage-async |
| 并入 | `safestorage-async/tests/SSA-run.test.ts` | 56 | 读凭据时锁定 → test/safestorage-async |
| 并入 | `safestorage-async/tests/adapted/partB-wiring.test.ts` | 81 | 069/073 锁屏休眠即锁、15 秒轮询 → test/data/gate |
| 并入 | `safestorage-async/tests/adapted/partC-wiring.test.ts` | 102 | 330 启动解锁后不发 core:status → test/data/gate |
| 保留 | `safestorage-async/tests/SSA-harness.ts` | 69 | 依赖:三个 SSA 用例 |
| 保留 | `safestorage-async/tests/SSA-run-adapted.sh` | 21 | CSR-regr 调用 |
| 保留 | `safestorage-async/tests/SSA-electron-patch.sh` | 9 | CSR-electron-patch 调用 |
| 保留 | `safestorage-async/tests/adapted/A-name.test.ts` | 127 | 并入来源(A-name 现行版) |
| 保留 | `safestorage-async/tests/adapted/B-main-process.test.ts` | 99 | 并入来源 |
| 保留 | `safestorage-async/tests/adapted/part1-009-unlisted-r3.test.ts` | 36 | 并入来源 |
| 保留 | `safestorage-async/tests/adapted/part1-index-wiring-r3unlocked.test.ts` | 128 | 并入来源 |
| 保留 | `safestorage-async/tests/adapted/part2-index-r3unlocked.test.ts` | 118 | 并入来源 |

## data-encryption

| 判定 | 文件 | 行 | 说明 |
|---|---|---|---|
| 删(后) | `data-encryption/tests/G-baseline-text.test.tsx` | 935 | 新版 ui-adjustments-6/adapted/extra |
| 删 | `data-encryption/tests/E-mutate.sh` | 23 | 一次性 |
| 删 | `data-encryption/tests/E-mutate.mjs` | 45 | 一次性 |
| 删 | `data-encryption/tests/M-mutate.sh` | 30 | 一次性 |
| 删 | `data-encryption/tests/M-mutations.mjs` | 52 | 一次性 |
| 删 | `data-encryption/tests/G-run-regression.sh` | 22 | 一次性 |
| 删 | `data-encryption/tests/G-run-snapshot.sh` | 11 | 一次性 |
| 删 | `data-encryption/tests/G-classify-diff.mjs` | 49 | 一次性 |
| 并入 | `data-encryption/tests/E-flow.test.ts` | 381 | 004/007/014/017 → test/data/flow [布局] |
| 并入 | `data-encryption/tests/E-failclosed.test.ts` | 471 | 损坏文件报错且不覆盖、14y、180 → test/data/flow [布局] |
| 并入 | `data-encryption/tests/E-locked.test.ts` | 416 | 204/220/223 → data/flow、cert/workflow [布局] |
| 并入 | `data-encryption/tests/E-logs.test.ts` | 129 | 302/303 → test/logs |
| 并入 | `data-encryption/tests/M-migration.test.ts` | 375 | 002/007/008 → data/flow [布局] |
| 并入 | `data-encryption/tests/M-crash.test.ts` | 156 | 021-024 崩溃点 → data/flow [布局] |
| 并入 | `data-encryption/tests/M-gate.test.ts` | 250 | 035 → data/flow [布局] |
| 并入 | `data-encryption/tests/M-reset.test.ts` | 206 | 046 → data/flow [布局] |
| 并入 | `data-encryption/tests/M-failmodes.test.ts` | 214 | 052(重要)/054/055/056 → data/qa-fixes [布局] |
| 并入 | `data-encryption/tests/G-migrating-ui.test.tsx` | 74 | 迁移中 Show password 禁用 → ui/lock |
| 并入 | `data-encryption/tests/G-store-errors.test.tsx` | 308 | 048/057/058/059 → data/store-status-bar(以 tool-secrets 版为准)[布局] |
| 保留 | `data-encryption/tests/E-harness.ts` | 276 | 依赖:E 用例 |
| 保留 | `data-encryption/tests/E-indep.ts` | 169 | 依赖:E 用例 |
| 保留 | `data-encryption/tests/M-harness.ts` | 690 | 依赖:M 用例 [布局] |
| 保留 | `data-encryption/tests/de-read.ts` | 36 | 依赖:多个旧套件 [布局] |
| 保留 | `data-encryption/tests/M-electron.cjs` | 377 | results-M 引用;真实 Electron 迁移无项目测试 [布局] |
| 保留 | `data-encryption/tests/M-genold.test.ts` | 14 | results-M 引用 [布局] |
| 保留 | `data-encryption/baseline/`(整个目录,107 个文件) | 5061 | 报告基线 |

## tool-secrets(原件和脚本)

| 判定 | 文件 | 行 | 说明 |
|---|---|---|---|
| 删(后) | `tool-secrets/tests/M-accounts.test.ts` | 356 | 最新版 zone-id/adapted/own |
| 删(后) | `tool-secrets/tests/M-check.test.ts` | 209 | 新版 ua6/adapted/own |
| 删(后) | `tool-secrets/tests/M-convert2.test.ts` | 412 | 新版 ua6/adapted/own |
| 删(后) | `tool-secrets/tests/M-stops.test.ts` | 161 | 新版 ua6/adapted/own |
| 删(后) | `tool-secrets/tests/M-gate.test.ts` | 309 | 新版 ua6/adapted/own |
| 删(后) | `tool-secrets/tests/S-canary.test.ts` | 263 | 新版 ua6/adapted/own |
| 删(后) | `tool-secrets/tests/S-integration.test.ts` | 140 | 新版 ua6/adapted/own |
| 删(后) | `tool-secrets/tests/S-rules.test.ts` | 381 | 新版 ua6/adapted/own |
| 删(后) | `tool-secrets/tests/S-harness.ts` | 173 | 只供原件 S 用例 |
| 删(后) | `tool-secrets/tests/R-channels.test.ts` | 10 | test/cert/index |
| 删(后) | `tool-secrets/tests/S-lastfour.test.ts` | 91 | 新版 ua6/adapted/own |
| 删(后) | `tool-secrets/tests/S-removal.test.ts` | 84 | 新版 ua6/adapted/own |
| 删(后) | `tool-secrets/tests/S-ui.test.tsx` | 347 | 按钮已移除;新版 ua6/adapted/own |
| 删(后) | `tool-secrets/tests/M-expiry.test.ts` | 59 | test/data/tool-secrets-upgrade |
| 删 | `tool-secrets/tests/S-electron.cjs` | 260 | 按钮已移除 |
| 删 | `tool-secrets/tests/S-mutate.mjs` | 81 | 一次性 |
| 删 | `tool-secrets/tests/S-run.sh` | 10 | 一次性 |
| 删 | `tool-secrets/tests/M-mutate.sh` | 22 | 一次性 |
| 删 | `tool-secrets/tests/M-mutations.mjs` | 56 | 一次性 |
| 删 | `tool-secrets/tests/M-run.sh` | 11 | 一次性 |
| 删 | `tool-secrets/tests/G-mutate.sh` | 41 | 一次性 |
| 删 | `tool-secrets/tests/G-docs-check.sh` | 30 | 一次性 |
| 并入 | `tool-secrets/tests/M-convert.test.ts` | 173 | 005/006/007/010/013 → data/tool-secrets-upgrade [布局] |
| 并入 | `tool-secrets/tests/G-shape.test.ts` | 45 | v2 配置缺账户字段按损坏拒读 → cert/config |
| 并入 | `tool-secrets/tests/M-ui.test.tsx` | 110 | M-403 页面显示损坏文案(现测试没看到)→ ui/cert-credentials |
| 保留 | `tool-secrets/tests/M-harness.ts` | 290 | 依赖:M-convert、M-ui |

## tool-secrets/adapted

| 判定 | 文件 | 行 | 说明 |
|---|---|---|---|
| 删(后) | `tool-secrets/tests/adapted/B-ui-behavior.test.tsx` | 604 | 新版 ua6/adapted |
| 删(后) | `tool-secrets/tests/adapted/B-ui.test.tsx` | 458 | 新版 ua6/adapted |
| 删(后) | `tool-secrets/tests/adapted/A-chain.test.ts` | 109 | 新版 ua6/adapted |
| 删(后) | `tool-secrets/tests/adapted/U-ui.test.tsx` | 536 | 新版 user-csr/adapted |
| 删(后) | `tool-secrets/tests/adapted/crC-flow.test.ts` | 532 | 新版 local-cert-deploy/adapted |
| 删(后) | `tool-secrets/tests/adapted/crD-locked.test.ts` | 139 | 随原件删 |
| 删(后) | `tool-secrets/tests/adapted/extra/G-baseline-text.test.tsx` | 936 | 新版 ua6/adapted/extra |
| 删(后) | `tool-secrets/tests/adapted/extra/C-ui.test.tsx` | 590 | 新版 zone-id/adapted/extra |
| 删(后) | `tool-secrets/tests/adapted/extra/E-locked.test.ts` | 417 | 新版 ua6/adapted/extra |
| 删(后) | `tool-secrets/tests/adapted/extra/U3-ui.test.tsx` | 536 | 新版 user-csr/adapted |
| 删 | `tool-secrets/tests/adapted/run-adapted.sh` | 17 | 新版 SSA-run-adapted.sh |
| 删 | `tool-secrets/tests/adapted/run-extra.sh` | 15 | 新版 ua6/adapted |
| 删 | `tool-secrets/tests/adapted/run-snapshot.sh` | 11 | 新版 ua6/adapted |
| 保留 | `tool-secrets/tests/adapted/ui1-shell.test.tsx` | 167 | 并入来源 |
| 保留 | `tool-secrets/tests/adapted/ui3-shell.test.tsx` | 143 | 并入来源 |
| 保留 | `tool-secrets/tests/adapted/ui3-logs.test.tsx` | 262 | 并入来源 |
| 保留 | `tool-secrets/tests/adapted/partA-channels-throttle.test.ts` | 237 | 并入来源 |
| 保留 | `tool-secrets/tests/adapted/partA-secrets-setup.test.ts` | 229 | 并入来源 |
| 保留 | `tool-secrets/tests/adapted/partD-harness.ts` | 147 | 依赖 |
| 保留 | `tool-secrets/tests/adapted/part2-core.test.ts` | 433 | 并入来源 |
| 保留 | `tool-secrets/tests/adapted/crA-harness.ts` | 553 | 依赖 |
| 保留 | `tool-secrets/tests/adapted/crC-harness.ts` | 403 | 依赖 [布局] |
| 保留 | `tool-secrets/tests/adapted/crC-secrets.test.ts` | 251 | 并入来源 |
| 保留 | `tool-secrets/tests/adapted/crD-harness.ts` | 580 | 依赖 |
| 保留 | `tool-secrets/tests/adapted/crD-toolrig.ts` | 164 | 依赖:local-cert-deploy/adapted/crD-tool |
| 保留 | `tool-secrets/tests/adapted/extra/C-harness.ts` | 103 | 依赖:C-ui |
| 保留 | `tool-secrets/tests/adapted/extra/R-request.test.tsx` | 141 | R-request 最新版;未逐例核对 |
| 保留 | `tool-secrets/tests/adapted/extra/E-harness.ts` | 278 | 依赖 [布局] |
| 保留 | `tool-secrets/tests/adapted/extra/E-flow.test.ts` | 382 | 并入来源 [布局] |
| 保留 | `tool-secrets/tests/adapted/extra/E-failclosed.test.ts` | 472 | 并入来源 [布局] |
| 保留 | `tool-secrets/tests/adapted/extra/G-store-errors.test.tsx` | 310 | 并入来源 [布局] |
| 保留 | `tool-secrets/tests/adapted/extra/M-harness.ts` | 691 | 依赖 [布局] |

## ui-adjustments-2

| 判定 | 文件 | 行 | 说明 |
|---|---|---|---|
| 删(后) | `ui-adjustments-2/tests/A-chain.test.ts` | 108 | 新版 ua6/adapted;203 已过时 |
| 删 | `ui-adjustments-2/tests/A-mutate.mjs` | 54 | 一次性 |
| 删 | `ui-adjustments-2/tests/A-run.sh` | 11 | 一次性 |
| 删(后) | `ui-adjustments-2/tests/B-ui.test.tsx` | 457 | 新版 ua6/adapted |
| 删 | `ui-adjustments-2/tests/B-baseline-text.test.tsx` | 913 | 新版 ua6/adapted/extra/G-baseline-text |
| 删 | `ui-adjustments-2/tests/B-mutate.sh` | 38 | 一次性 |
| 删 | `ui-adjustments-2/tests/B-run-snapshot.sh` | 11 | 一次性 |
| 并入 | `ui-adjustments-2/tests/A-icon.test.ts` | 221 | 005/012/014/015/017 → test/redesign/dock-icon |
| 并入 | `ui-adjustments-2/tests/A-name.test.ts` | 127 | 300 启动时标题、托盘、userData;315 → test/window-security |
| 并入 | `ui-adjustments-2/tests/A-password.test.ts` | 252 | 123/131/132/133/135 → test/auth |
| 保留 | `ui-adjustments-2/tests/B-electron.cjs` | 94 | 待裁定;报告引用 |
| 保留 | `ui-adjustments-2/runtime-name-baseline.txt` | 5 | 证据 |
| 保留 | `ui-adjustments-2/runtime-name-after.txt` | 5 | 证据 |
| 保留 | `ui-adjustments-2/baseline/`(整个目录,98 个文件) | 4492 | 报告基线 |

## ui-adjustments-3

| 判定 | 文件 | 行 | 说明 |
|---|---|---|---|
| 删(后) | `ui-adjustments-3/tests/U-ui.test.tsx` | 535 | 新版 user-csr/adapted |
| 删 | `ui-adjustments-3/tests/G-baseline-text.test.tsx` | 936 | 新版 ua6/adapted/extra |
| 删 | `ui-adjustments-3/tests/G-classify-diff.mjs` | 62 | 一次性 |
| 删 | `ui-adjustments-3/tests/G-run-regression.sh` | 20 | 一次性 |
| 删 | `ui-adjustments-3/tests/G-run-snapshot.sh` | 11 | 一次性 |
| 删 | `ui-adjustments-3/tests/U-mutate.sh` | 99 | 一次性 |
| 保留 | `ui-adjustments-3/tests/U-electron.cjs` | 105 | 待裁定 |
| 保留 | `ui-adjustments-3/baseline/`(整个目录,94 个文件) | 4050 | 报告基线 |

## ui-adjustments-4

| 判定 | 文件 | 行 | 说明 |
|---|---|---|---|
| 删 | `ui-adjustments-4/tests/U-old-ui1-hostkey.test.tsx` | 130 | 新版 basic-ui |
| 删 | `ui-adjustments-4/tests/U-old-ui1-hosts.test.tsx` | 262 | 新版 basic-ui |
| 删 | `ui-adjustments-4/tests/U-old-ui2-hosts.test.tsx` | 181 | 新版 ua6/adapted |
| 删 | `ui-adjustments-4/tests/U-old-ui3-hosts.test.tsx` | 274 | 新版 ua6/adapted |
| 删 | `ui-adjustments-4/tests/U-h2.ts` | 61 | 只供 U-old |
| 删 | `ui-adjustments-4/tests/U-h3.ts` | 87 | 只供 U-old |
| 删 | `ui-adjustments-4/tests/G-baseline-text.test.tsx` | 935 | 新版 ua6/adapted/extra |
| 删 | `ui-adjustments-4/tests/G-classify-diff.mjs` | 89 | 一次性 |
| 删 | `ui-adjustments-4/tests/G-mutate.sh` | 19 | 一次性 |
| 删 | `ui-adjustments-4/tests/G-run-regression.sh` | 21 | 一次性 |
| 删 | `ui-adjustments-4/tests/G-run-snapshot.sh` | 11 | 一次性 |
| 删 | `ui-adjustments-4/tests/U-mutate.sh` | 59 | 一次性 |
| 并入 | `ui-adjustments-4/tests/U-ui.test.tsx` | 465 | 005/050/064(名)→ test/ui/cert-hosts、hosts |
| 保留 | `ui-adjustments-4/tests/U-harness.ts` | 143 | 依赖:U-ui |
| 保留 | `ui-adjustments-4/tests/U-electron.cjs` | 102 | 待裁定 |
| 保留 | `ui-adjustments-4/tests/U-preload.cjs` | 27 | 待裁定 |
| 保留 | `ui-adjustments-4/baseline/`(整个目录,106 个文件) | 4326 | 报告基线 |

## ui-adjustments-5

| 判定 | 文件 | 行 | 说明 |
|---|---|---|---|
| 删(后) | `ui-adjustments-5/tests/C-ui.test.tsx` | 589 | 新版 zone-id/adapted/extra |
| 删(后) | `ui-adjustments-5/tests/C-harness.ts` | 99 | 新版 tool-secrets/adapted/extra |
| 删(后) | `ui-adjustments-5/tests/R-request.test.tsx` | 139 | 新版 tool-secrets/adapted/extra |
| 删(后) | `ui-adjustments-5/tests/U3-ui.test.tsx` | 535 | 新版 user-csr/adapted |
| 删 | `ui-adjustments-5/tests/M-mutate.mjs` | 114 | 一次性 |
| 保留 | `ui-adjustments-5/tests/E-electron.cjs` | 109 | 待裁定 |
| 保留 | `ui-adjustments-5/tests/E-preload.cjs` | 19 | 待裁定 |

## ui-adjustments-6

| 判定 | 文件 | 行 | 说明 |
|---|---|---|---|
| 删(后) | `ui-adjustments-6/tests/W-run.test.ts` | 375 | 新版 zone-id/adapted/ua6 |
| 删(后) | `ui-adjustments-6/tests/W-save.test.ts` | 418 | 新版 zone-id/adapted/ua6 |
| 删(后) | `ui-adjustments-6/tests/W-page.test.tsx` | 124 | test/ui/cert-credentials、cert-warnings |
| 删(后) | `ui-adjustments-6/tests/W-scan.test.ts` | 87 | test/cert/config-saving、data/tool-secrets-channels |
| 删(后) | `ui-adjustments-6/tests/P-ui.test.tsx` | 862 | 新版 user-csr/adapted |
| 删 | `ui-adjustments-6/tests/P-mutate.mjs` | 74 | 一次性 |
| 删 | `ui-adjustments-6/tests/W-mutate.mjs` | 94 | 一次性 |
| 删 | `ui-adjustments-6/tests/R-mutate.sh` | 33 | 一次性 |
| 删 | `ui-adjustments-6/tests/R-mutate-pw.mjs` | 13 | 一次性 |
| 删 | `ui-adjustments-6/tests/G-mutate.sh` | 29 | 一次性 |
| 删 | `ui-adjustments-6/tests/G-docs-check.sh` | 22 | 一次性文档短语检查 |
| 并入 | `ui-adjustments-6/tests/W-canary.test.ts` | 138 | 050/051 日志事件无凭据 → data/tool-secrets-channels |
| 并入 | `ui-adjustments-6/tests/R-layout.test.tsx` | 54 | L3 按钮定位样式 → redesign/styles |
| 保留 | `ui-adjustments-6/tests/W-harness.ts` | 186 | 依赖:W-run、W-save [布局] |
| 保留 | `ui-adjustments-6/tests/W-kit.ts` | 104 | 依赖:同上 [布局] |
| 保留 | `ui-adjustments-6/tests/P-harness.ts` | 172 | 依赖:P-ui、R-layout [布局] |
| 保留 | `ui-adjustments-6/tests/R-electron.cjs` | 373 | 最新的真机全应用脚本 |
| 保留 | `ui-adjustments-6/tests/P-electron.cjs` | 301 | 待裁定;未核实 R 是否包含它全部检查 |

## ui-adjustments-6/adapted

| 判定 | 文件 | 行 | 说明 |
|---|---|---|---|
| 删(后) | `ui-adjustments-6/tests/adapted/U-ui.test.tsx` | 538 | 新版 user-csr/adapted |
| 删 | `ui-adjustments-6/tests/adapted/run-adapted.sh` | 18 | 旧套件运行器 |
| 删 | `ui-adjustments-6/tests/adapted/run-snapshot.sh` | 12 | 旧套件运行器 |
| 删(后) | `ui-adjustments-6/tests/adapted/extra/C-ui.test.tsx` | 585 | 新版 zone-id |
| 删(后) | `ui-adjustments-6/tests/adapted/extra/U3-ui.test.tsx` | 539 | 新版 user-csr |
| 删(后) | `ui-adjustments-6/tests/adapted/own/M-accounts.test.ts` | 357 | 新版 zone-id/adapted/own |
| 删(后) | `ui-adjustments-6/tests/adapted/own/R-channels.test.ts` | 11 | test/cert/index |
| 并入 | `ui-adjustments-6/tests/adapted/A-chain.test.ts` | 110 | 210/211 → cert/workflow |
| 并入 | `ui-adjustments-6/tests/adapted/B-ui.test.tsx` | 459 | 003/021/042/050(名)→ ui/password-field |
| 并入 | `ui-adjustments-6/tests/adapted/B-ui-behavior.test.tsx` | 605 | 133/173/212/294(名)→ redesign/ui |
| 并入 | `ui-adjustments-6/tests/adapted/crB-config.test.ts` | 95 | 051 → cert/config [布局] |
| 并入 | `ui-adjustments-6/tests/adapted/ui2-hosts.test.tsx` | 192 | 087-099 → test/hosts(与 basic-ui 同项) |
| 并入 | `ui-adjustments-6/tests/adapted/ui3-hosts.test.tsx` | 284 | 139 编辑时清空端口被拒 → core-channels |
| 并入 | `ui-adjustments-6/tests/adapted/extra/E-locked.test.ts` | 419 | 203/221-223/234 → data/flow [布局] |
| 并入 | `ui-adjustments-6/tests/adapted/extra/M-gate.test.ts` | 252 | 031(名)→ data/flow [布局] |
| 并入 | `ui-adjustments-6/tests/adapted/own/M-check.test.ts` | 210 | 300/301/305/311-315 → data/tool-secrets-upgrade [布局] |
| 并入 | `ui-adjustments-6/tests/adapted/own/M-convert2.test.ts` | 413 | 025/030/033-038 → data/tool-secrets-upgrade [布局] |
| 并入 | `ui-adjustments-6/tests/adapted/own/M-gate.test.ts` | 310 | 211/212/213 → data/tool-secrets-upgrade |
| 并入 | `ui-adjustments-6/tests/adapted/own/M-stops.test.ts` | 162 | 111-114(名)→ data/tool-secrets-upgrade [布局] |
| 并入 | `ui-adjustments-6/tests/adapted/own/S-canary.test.ts` | 264 | 002-004/223 无凭据 → tool-secrets-channels [布局] |
| 并入 | `ui-adjustments-6/tests/adapted/own/S-integration.test.ts` | 141 | 060-063 → data/tool-secrets-channels |
| 并入 | `ui-adjustments-6/tests/adapted/own/S-lastfour.test.ts` | 92 | R-S11/S12 → test/tool-secrets |
| 并入 | `ui-adjustments-6/tests/adapted/own/S-removal.test.ts` | 85 | 055 主机密码清除(未核实)→ core-channels |
| 并入 | `ui-adjustments-6/tests/adapted/own/S-rules.test.ts` | 380 | 017/019/033/036/042 → test/tool-secrets、registry |
| 并入 | `ui-adjustments-6/tests/adapted/own/S-ui.test.tsx` | 349 | 081 重试转换成功后恢复 → ui/cert-credentials [布局] |
| 保留 | `ui-adjustments-6/tests/adapted/run-extra.sh` | 16 | CSR-regr 调用 |
| 保留 | `ui-adjustments-6/tests/adapted/ui1-harness.ts` | 145 | 依赖:快照套件 |
| 保留 | `ui-adjustments-6/tests/adapted/extra/G-baseline-text.test.tsx` | 937 | 唯一最新的文字快照工具;能否运行未验证 |
| 保留 | `ui-adjustments-6/tests/adapted/own/M-harness.ts` | 315 | 依赖:own M 用例 [布局] |
| 保留 | `ui-adjustments-6/tests/adapted/own/S-harness.ts` | 197 | 依赖:own S 用例 [布局] |

## ui-redesign

| 判定 | 文件 | 行 | 说明 |
|---|---|---|---|
| 删(后) | `ui-redesign/tests/B-color-scan.test.ts` | 146 | test/redesign/styles |
| 删(后) | `ui-redesign/tests/B-ui-behavior.test.tsx` | 604 | 新版 ua6/adapted |
| 删 | `ui-redesign/tests/baseline-text.test.tsx` | 948 | 新版 ua6/adapted/extra |
| 删 | `ui-redesign/tests/run-snapshot.sh` | 17 | 一次性 |
| 删 | `ui-redesign/tests/B-mutate.sh` | 34 | 一次性 |
| 删 | `ui-redesign/tests/B-run.sh` | 12 | 一次性 |
| 并入 | `ui-redesign/tests/B-tokens-theme.test.ts` | 257 | 对比度、171、143、53 → test/redesign/styles |
| 并入 | `ui-redesign/tests/B-main-process.test.ts` | 99 | 44/95 → 与 A-name 合成一个启动测试 |
| 保留 | `ui-redesign/tests/B-css-lib.ts` | 102 | 依赖:B-tokens 等 |
| 保留 | `ui-redesign/tests/B-computed-electron.cjs` | 134 | 全屏计算样式真机检查 |
| 保留 | `ui-redesign/tests/B-design-shots.cjs` | 32 | 待裁定 |
| 保留 | `ui-redesign/tests/B-tall-shot.cjs` | 33 | 待裁定 |
| 保留 | `ui-redesign/baseline/`(整个目录,99 个文件) | 4479 | 报告基线;B-main 读取 |
| 保留 | `ui-redesign/screens/`(整个目录,68 个文件) | 90 | `npm run capture` 可重新生成;报告记录过刷新,暂留 |

## final

| 判定 | 文件 | 行 | 说明 |
|---|---|---|---|
| 删 | `final/final-mutate.mjs` | 38 | 一次性变异对照 |
| 删 | `final/partB-m10.sh` | 16 | 一次性变异对照 |
| 删 | `final/run-groups.sh` | 12 | 有更新的运行器;会覆盖 final/evidence |
| 删 | `final/snapshot.sh` | 14 | 一次性复制脚本 |
| 保留 | `final/snap-hash.sh` | 5 | 多份报告用它记快照 |
| 保留 | `final-snapshot.txt` | 13 | 报告记录 |
