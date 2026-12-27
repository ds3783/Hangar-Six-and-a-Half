# local-cert-deploy 测试报告 (2026-12-26)

## 结论: 不通过 (NOT PASSED)

有 3 个未关闭缺陷。
- D1: 特定时序下, 正在执行的部署不再被记为"执行中"。此时可再次 Deploy, 目标主机可被删除。
- D2: SSH 错误文本里 64 个以上的连续 base64 字符没有被打码。改动前的代码也这样。
- D3: README 的工具表仍是旧描述。

20 个用例 (N1-N5, B1-B5, E1-E10) 中, E2 和 E8 在 D1 的时序下不成立, 其余通过。U1、R1、R2 通过。

## 快照
开始与结束一致 (`evidence/snapshot-start.txt`, `evidence/snapshot-end.txt`)。
src `1bb9742e5f524abc`, test `44c2b884457f6a4e`, scripts `71c4fabc8938ac50`, 合并 `ed9f11c6f36f6fb1`, snap id `1cbfb59b81e4`, README `854a3606067884fa`。

## 门禁 (不含 QA 文件的临时副本)
`npm test` 56 个文件 893 个测试通过。lint、typecheck、build、scan、smoke、package、capture 退出码都是 0。日志和退出码在 `evidence/gates/`。
`gitleaks detect --source docs/qa --no-git --redact`: 没有发现, 退出码 0。

## 用例
测试文件在 `tests/`。表中日志在 `evidence/cases/`。供应商和 SSH 都是假服务。

| 用例 | 结果 | 实际执行与观察 | 证据 |
|---|---|---|---|
| N1 | 通过 | 重签结束为 DONE, 证书已存, 0 次 SSH, CNAME 已删; 删除失败时仍 DONE 且可重试 | main.log N1, N1b |
| N2 | 通过 | 只显示一条: 证书 id、存入时间、到期时间、Deploy | main.log N2/N3, ui.log |
| N3 | 通过 | 第二次重签后只显示新证书 | main.log N2/N3 |
| N4 | 通过 | 两台都收到该证书, 0 次供应商请求; 全部验证后才切换当前版本并清理旧版本 | main.log N4 |
| N5 | 通过 | 删掉两个 API 凭据后部署成功 | main.log N5 |
| B1 | 通过 | 无证书时查询返回空, 页面无 Deploy, 直接调用被拒 | main.log B1, ui.log |
| B2 | 通过 | 没有目标也能开始并完成重签 | main.log B2 |
| B3 | 通过 | 被拒并提示添加目标; 版本不变 | main.log B3, ui.log |
| B4 | 通过 | 过期证书显示到期日, 可以部署 | main.log B4 |
| B5 | 通过 | 账号、zone、证书 id 无效不影响 Deploy; 5 种无效目标和无效通配名被拒, 0 连接 | main.log B5 |
| E1 | 通过 | 一台失败另一台照常; 失败的可单独重试; 失败时恢复旧文件; TLS 指纹不符时恢复 | main.log E1, E1b, E1c |
| E2 | 有缺陷 | 同一时刻两次调用只接受一次; 执行中 deploy/retry 被拒。D1 的时序下第三次调用被接受 | main.log E2, E2b; race.log |
| E3 | 通过 | 新证书存入后旧结果不显示, Deploy 发新证书, 旧版本号被拒 | main.log E3, E9b |
| E4 | 通过 | 重试和强制重部署使用同一证书 | main.log E4/E5 |
| E5 | 通过 | 再次 Deploy 处理全部目标并替换旧结果 | main.log E4/E5, E5b |
| E6 | 通过 | 重启并解锁后 0 连接; Deploy 重新处理全部目标。真实 Electron 中杀进程再启动结果相同 | main.log E6; electron/electron.log |
| E7 | 通过 | 执行中锁定时密钥保留到部署结束, 之后清除; 有失败主机时也释放 | main.log E7, E7b |
| E8 | 有缺陷 | 执行中和有失败目标时拒删; 取消勾选并保存后、或有更新证书后可删。D1 的时序下执行中的保护丢失 | main.log E8, E8b; race.log |
| E9 | 通过 | 重签等待签发时可部署; 部署中或有失败主机时可开始重签 | main.log E9, E9b |
| E10 | 通过 | 未确认主机 0 连接, 记为失败并给出原因 | main.log E10 |
| U1 | 通过 | 用改动前代码写出的"部署中"记录读作 DONE, 0 连接, 记录文件未改, Deploy 可用。DCV_CLEANED 记录是在其上手工改写的 | oldgen-oldcode.log, upgrade-reset-new.log |
| R1 | 通过 | 旧的分发、恢复、TLS、跳板机、命令确认、打码测试改接 Deploy 后运行, 见"回归" | evidence/regr/, extra.log |
| R2 | 通过 | 当前版本只在全部验证后切换, 提醒和保留规则不变; `npm test` 893 通过 | main.log R2, gates/npm-test.log |

另外执行: 两个供应商密钥、主机密码、PEM 私钥在回复、事件、日志、文件中未出现 (main.log S1; D2 除外)。格式错误的请求被拒 (X2)。没有 meta.json 的新目录被跳过; meta.json 不可读时报错且不退回旧版本 (X1)。跳板机、改命令、改名、首次部署 (extra.log, 5 项通过)。

页面: jsdom 接真实后端 9 项通过 (ui.log)。真实 Electron (临时 userData, 钥匙串换成字节掩码) 49 项检查 0 失败, 56 张截图, 深浅两色, 900x600 与 1280x800, 看图后布局无问题 (`evidence/electron/`)。

变异对照: 25 个故意改坏的版本全部被 QA 测试发现 (`evidence/mut/mutations.log`)。

## 缺陷

### D1 (S1, 丢失保护; 很难触发) 部署结束时的清理会抹掉紧接着开始的下一次部署
- 复现: `tests/LCD-race.test.ts` 的 LCD-C1。人为让"最后一次进度事件之后的那次证书读取"变慢, 在这段时间内再调用 Deploy。
- 预期: 第二次部署执行期间, Deploy 被拒, 目标主机不可删。
- 实际: `{"executing":false,"protectedIds":[],"holds":2,"third":"accepted"}`。第二次部署在跑, 但显示未执行、主机可删、第三次 Deploy 被接受。
- 原因: `src/tools/cert/workflow.ts` 中, 部署任务先移除"执行中"登记, 再读取证书发事件。这段时间可接受新部署。随后第一次任务的收尾代码无条件按同一个键再删一次, 删掉了新登记。
- 可达性: 不注入延迟连续 200 次, 0 次丢失。页面上的按钮在收到结束事件前是禁用的。
- 建议: 收尾时只删除属于自己的登记。
- 证据: `evidence/cases/race.log`。

### D2 (S2, 改动前就存在) SSH 错误文本中的长 base64 没有打码
- 复现: main.log 的 LCD-S1。假主机的 nginx 预检错误输出里放一行 200 多个 base64 字符。
- 预期: `cert-renew` 打码要求, 64 个以上连续 base64 字符被替换。
- 实际: 原样出现在回复、事件和日志里。
- 改动前代码结果相同 (`evidence/cases/oldgen-oldcode.log`, `contains base64: true`), 不是本次回归。
- 严重度说明: 测试串是假数据。如果远端命令打印出私钥内容, 后果是 S1 泄漏。是否在本次修由 PM 决定。

### D3 (S3) README 工具表过时
- `README.md` 中文工具表的 `cert` 行写"一键重签，并分发到所有设备 / 设计完成，待实现"; 英文表同样写 "One-click ... deployed to every device / Designed, not implemented"。
- 预期: 重签和部署是两个动作, 功能已实现。流程章节本身是正确的。
- 这两行改动前就是这样, 本次改动后"一键分发"也不成立了。

## 开发提出的观察: 密码重置提示
- 真实的密码重置会删除全部数据文件。重置后下一次运行在新旧代码上的提示结果相同 (upgrade-reset-new.log, reset-oldcode.log)。
- "密钥不可读且没有当前版本"只能人为构造, 新旧代码都不出提示。
- 判定: 不违反 spec, 也不是回归。

## 回归
基线是改动前代码跑同一批旧测试 (`evidence/regr/base-*`)。改动后用适配副本 (`tests/adapted/`, 标记 `[LCD 2026-12-26]`)。
`tests/adapted/lcd-emul.ts` 在每次重签结束后自动按一次 Deploy, 让旧的按主机断言跑在新部署路径上。

| 组 | 结果 |
|---|---|
| 自有项目旧套件 (own) | 182 通过, 32 跳过, 与基线相同 |
| extra | 377 通过, 1 跳过, 无新增失败; 有 1 个文件因缺环境变量加载不了, 基线相同 |
| ui-adjustments-6 | 398 通过, 1 个预期失败 |
| old | 1123 通过, 5 跳过, 42 失败: 30 个与基线同, 12 个新增 (下表) |

| 新增失败 (12) | 判定 |
|---|---|
| A-chain UA2-A-201: 动作清单多了 `getCertificate`、`deploy` | 预期改动 (design 第 4 节) |
| B-ui-behavior 主机卡片 2 项: 重签页不再有主机列表 | 预期改动 (spec "Reissue ends at local storage") |
| crB-workflow CR-TC-083, 096 两项: 重签在存储后已结束, 不能再放弃, 也没有部署阶段的中断点 | 预期改动 (同上) |
| crB-workflow CR-TC-085: 会话占用次数为 2 | 适配层所致 (重签加自动 Deploy 各一次)。占用与释放由 E7 验证。该测试此后的断言未执行到 |
| crC-secrets CR-TC-113 两项 | 适配层所致: 去掉适配层后两项通过 (`evidence/regr/secrets-keyspy-unadapted.log`, 同一日志里的 CR-TC-112 失败是因为不部署) |
| crD-tool CR-TC-174/175/176: 进行中的重签不再保护主机 | 预期改动 (spec 删主机保护, design 3.3) |

适配中改动的预期值: 主机失败时运行状态为 DONE; 步骤清单去掉 deploy; `retryHost` 参数改为 `{version, hostId}`; Deploy 和 retry 只校验通配名和目标 (spec "Deploy SHALL validate only...")。
跳过 1 项: crB-ui CR-TC-092 (重签页已无主机卡片, 由 ui.log 覆盖)。
开发删改的项目测试: 对照旧版本检查, 仍适用的行为没有丢失覆盖。

截图: `docs/qa/ui-redesign/screens/` 中 `cert-run-{abandon,deploy-failed,finished,running,timeout}-{light,dark}.png` 共 10 张已更新 (部署步骤移除, 出现证书卡片)。`CAPTURE.txt` 无变化。

## 未执行
- SKIPPED (manual): 真实主机上的部署; 真实 Namecheap 与 Cloudflare。
- SKIPPED (manual): 系统钥匙串; 打包后的应用上的人工操作。

## 未断言 (spec 没有规定, 不算缺陷)
- 保存了无效通配名或换了另一个通配名后, 原证书上失败的目标可以删除 (main.log X3)。
- 最新 meta.json 不可读时, 删除主机也被拒 (X1)。
- 取消勾选失败目标后, 卡片仍列出它并带 "Retry host"; 点击会被拒。旧页面行为相同 (ui.log P9)。
- 重签后, 页面上"将对证书 id ... 重签"的文字要重新进入页面才更新。旧代码相同。
- `architecture.md` 仍描述"一键重签并部署"。它不在本次提案的影响范围内。

## 裁定 (2026-12-26, 产品)

- D2: 本变更不修 (非回归, 超出本次范围), 记为遗留风险, 由产品告知负责人。按通过项记录。
- D1、D3: 已派开发, 待复核。结论仍为不通过。

## 复核 (2026-12-26): 通过

快照 src `0bf39692a38cad86`, test `2593e024be1563aa`, scripts `71c4fabc8938ac50`, 合并 `759ece73f72fd353`, snap id `4573f13a90fa`, 开始与结束一致。脚本 `tests/LCD-retest-r1.sh`, 日志 `evidence/r1/`。

- D1 关闭: LCD-C1 通过 (2/2)。在临时副本里改回无条件删除后 LCD-C1 失败, 说明该用例能发现此缺陷。E2、E8 通过。
- D2: 按产品裁定记为通过项, 遗留风险。
- D3 关闭: README 第 31、210 行已改为两个单独的操作、已实现。
- 回归: `npm test` 56 个文件 894 个测试通过; lint、typecheck、build、scan 退出 0; LCD-main 38/38, LCD-extra 2/2, LCD-ui 9/9。
- 本轮未重跑: smoke、package、capture、真实 Electron、旧 QA 套件、变异全集。
