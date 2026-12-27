# zone-id-editable 测试报告 (2026-12-26)

## 结论: 不通过 (NOT PASSED)

主要场景都成立。负责人的场景 (zone id 填错, 步骤失败, 改对, 保存, 重试) 在真实页面上走通。

有 3 个未关闭缺陷。
- D1 (S3, 本次改动相关): 旧版本留下的"创建未确认"运行, 换 zone id 后继续, 旧 zone 可能留下记录, 没有任何提示。这一条取决于对 spec 的读法。
- D2 (S3, 本次改动引入): 900x600 窗口下, 清理失败提示变长, "Retry cleanup" 按钮被挤出窗口。
- D3 (S2, 改动前就存在, 不是本次引入): 步骤停下后页面仍显示 "Running…", 没有 "Retry step" 按钮, 要切换一次标签页才出现。

## 快照
开始与结束一致 (`evidence/snapshot-start.txt`, `evidence/snapshot-end.txt`)。
src `21a06baa80d9d626`, test `adb27a98d15108d6`, scripts `71c4fabc8938ac50`, 合并 `7ab1159866e19d13`, snap id `efd2820d15e6`。

## 门禁 (不含新 QA 文件改动的临时副本)
`npm test` 57 个文件 904 个测试通过。lint、typecheck、build、scan、smoke、package、capture 退出码都是 0 (`evidence/gates/`)。
`gitleaks detect --source docs/qa --no-git --redact` 结果见 `evidence/gitleaks.log`。

## 用例
供应商是本机假服务 (Cloudflare 按 zone id 分开记录)。旧版本运行文件由改动前源码实际写出 (源码哈希 `0bf39692a38cad86`), 不是手工构造。

| 用例 | 结果 | 执行内容 | 证据 (`evidence/`) |
|---|---|---|---|
| N1 改对 zone id 后重试 | 通过 | 后端、jsdom 页面、真实 Electron 三处; 重试请求全部发往新 zone | main.log, ui.log, electron.log |
| N2 记录在旧 zone | 通过 | keep waiting、re-trigger (记录未变和已变)、retry step、resume (重启后): 旧 zone 删除, 新 zone 写入, 清理发往新 zone | main.log |
| N3 说明文字 | 通过 | 与 spec 原文一致, 旧文字不再出现 | ui.log, electron.log |
| B1 改写前已签发 | 通过 | 等待中保存另一个 id、空值、格式错误值, 各配删除成功与失败共 6 组: 等待不中断, 新 zone 无写入, 删除发往旧 zone | main.log |
| B2 步骤执行中保存 | 通过 | 查询请求和创建请求挂起时保存: 该步仍用旧值, 下一步用新值 | main.log |
| B3 保存空值或格式错误 | 通过 | abandon 和 retry cleanup 发往记录所在 zone; 改写被拒且旧记录不动 | main.log |
| B4 id 未变 | 通过 | 无删除, 无二次创建 | main.log |
| B5 复用的记录 | 通过 | 旧 zone 中复用的记录不删除, 新 zone 写入 | main.log |
| E1 旧记录删不掉 | 通过 | 改写前、下载后、abandon、retry cleanup 四条路径: 运行或放弃继续, 提示含记录名和旧 zone id; 重启后和已结束的运行上仍可见 | main.log, ui.log, electron.log |
| E2 创建未确认 | 通过 (新版本写的运行) | 请求被拒、响应丢失两种; 旧 zone 查不到时提示, 查得到时删除 | main.log |
| E3 re-trigger 且 id 未变 | 通过 | 删除失败停在该步; id 已变时改为提示并继续 | main.log, upgrade.log |
| U1 旧运行, 找到同一记录 | 通过 | 保留, 不创建 | upgrade.log |
| U2 旧运行, 找不到 | 通过 | 在保存的 zone 写入并提示; 首次查询失败时什么都不改; 下一步失败时提示不丢 | upgrade.log |
| U3 旧运行, 查找前删除 | 通过 | 发往保存的 zone id; 为空时提示 "an unknown zone" | upgrade.log |
| U4 旧运行, 创建未确认 | 见 D1 | | upgrade.log |
| 多次修改 | 通过 | A→B→C, A→B→A (有无中间步骤) | main.log |
| 释放旧记录后、新记录前中断 | 通过 | 查询失败和创建失败两种, 重启后重试: 提示保留, 旧 zone 不再被访问, 新记录只写一次 | main.log |
| R1 其他保留字段 | 通过 | 运行中改 zone 名、通配名、证书 id、两个账号引用: 只有 zone id 变 | main.log |
| 凭据不出现在提示中 | 通过 | 假 Cloudflare 在错误文字里回显 token: 回复、事件、数据目录文件中都没有 | main.log C1 |
| R2 全量与旧 QA 套件 | 通过 | 见"回归" | gates/, regr/ |

计数: `tests/ZID-main.test.ts` 36/36, `ZID-upgrade.test.ts` 15/15, `ZID-ui.test.tsx` 3/4 (失败的是 D3)。真实 Electron 34 项检查, 2 项失败 (D2), 截图已看过 (`evidence/electron/`)。

变异对照 19 个故意改坏的版本 (`evidence/mutations.log`)。第一轮 18 个被发现。漏掉的 1 个 (旧运行的提示没有先写盘) 在补用例 U2d 后被发现。

## 缺陷

### D1 (S3) 旧版本的"创建未确认"运行换 zone id 后没有提示
- 复现: `tests/ZID-oldgen.test.ts` "create unconfirmed" (改动前代码, 创建成功但响应丢失), 再用当前代码保存 zone B, retry step (`ZID-upgrade.test.ts` U4)。
- 预期: spec 场景 "Creating the record was never confirmed" 要求运行继续, 并提示记录可能留在之前的 zone。
- 实际: 运行 DONE, `notices` 为空, zone A 里仍有该记录 (`leftA:1`)。
- 原因: 旧运行文件没有 zone id, 也没有记录 id, `writeCname` (`src/tools/cert/workflow.ts`) 直接在新 zone 查找并创建。
- 读法问题: "Runs started by the previous version" 写的是 "has a record"。如果"未确认"不算有记录, 且该场景只针对新版本的运行, 那么这不是缺陷。请产品裁定。
- 影响: 旧 zone 多一条无害的验证 CNAME, 用户不知道。

### D2 (S3) 900x600 下 "Retry cleanup" 在窗口外
- 复现: `tests/ZID-electron-layout.cjs`, 让删除失败, 窗口 900x600。
- 预期: 提示和按钮在窗口内 (改动前同一画面按钮在窗口内)。
- 实际 (窗口宽 900): 短值时按钮右边缘 937。接近真实长度 (32 位 zone id, 32 位记录名) 时按钮位于 1041 到 1153, 完全在窗口外, 提示里的 zone id 也被截断。改动前两种情况右边缘都是 890。
- 原因: 提示文字现在含记录名和 zone id 这两个不能换行的长串。
- 绕过: 在内容区横向滚动, 或放大窗口。1280x800 正常。
- 证据: `evidence/electron-layout.log`, `evidence/electron/ZID-new-real-900x600-light.png`, 对照 `ZID-old-real-900x600-light.png`。

### D3 (S2, 改动前就存在) 步骤停下后页面停在 "Running…"
- 复现: zone id 填错, 点 Start reissue, 等 cname 步骤失败, 不离开页面。`ZID-ui.test.tsx` ZID-P0, 以及真实 Electron。
- 预期: cert-renew 要求失败的步骤有重试按钮。
- 实际: 后端 `executing:false`, 页面仍是 "Running…", 只有 "Abandon run"。切到别的标签页再回来后出现 "Retry step"。等待决定的状态 (Keep waiting) 同样如此。
- 改动前代码结果相同 (`evidence/ui-p0-oldcode.log`)。
- 原因: 最后一次进度事件在运行仍登记为执行中时发出, 之后不再发事件 (`workflow.ts`)。
- 证据: `evidence/ui.log`, `evidence/electron/ZID-1-failed-as-seen-1280x800-light.png`。

## 回归
同一批旧 QA 测试 (最新适配副本) 分别跑改动前源码和当前源码 (`tests/ZID-regr.sh`, `evidence/regr/`)。

| 组 | 改动前 | 当前 | 新增失败 |
|---|---|---|---|
| old | 1123 通过, 42 失败 | 相同 | 0 |
| extra | 377 通过 | 375 通过 | 2 |
| own | 182 通过 | 181 通过 | 1 |
| ui-adjustments-6 | 398 通过, 1 预期失败 | 395 通过 | 3 |
| local-cert-deploy 用例 | 53 通过, 1 失败 (LCD-P2) | 54 通过 | 0 |

6 个新增失败都是 spec 要求的变化: 说明文字改了 (C-04); 运行中 zone id 现在会保存 (C-36, M-525, W-015); 清理失败提示现在含记录名和 zone id (W-033 两项)。适配副本在 `tests/adapted/` (标记 `[ZID 2026-12-26]`), 适配后全部通过 (`evidence/regr/adapted.log`)。extra 组里 `G-baseline-text` 因缺环境变量加载不了, 改动前相同。

开发改动的项目测试: 只把 zone id 的预期值改为"会保存", 并新增了 zone 名仍保留的断言。没有丢失覆盖。

capture 后有 5 张截图与仓库不同 (cert-run-running 两张, cert-targets-light, logs 两张)。没有覆盖仓库里的截图。

## 未执行
- SKIPPED (manual): 真实 Cloudflare 与 Namecheap; 系统钥匙串; 打包应用上的人工操作。
- 进程在两次写盘之间被杀: 用请求失败加重启代替, 没有按指令级注入崩溃。

## 观察与未断言 (不算缺陷)
- A 删除失败 → 换 B → 再换回 A: A 里原记录被当作"已有记录"复用, 运行结束时不删除。之前的提示已让用户手工删除 (main.log S4)。
- 旧版本运行, re-trigger 时记录已变, 且在 Namecheap 请求进行中保存了新 zone id: 删除发往新值, 步骤失败; 再试可恢复 (upgrade.log U7)。spec 两句话在这里指向不同。
- 提示已说"may remain"但记录实际已不存在的情况, spec 没有规定。

## 裁定 (2026-12-26, 产品)

- D1: "创建未确认" 算有记录, 需提示; spec 已改; 本次修。
- D2: 本次修。
- D3: 本次修。
- 结论仍为不通过, 待修复后复核。

## 复核 (2026-12-26): 通过

快照 src `6a11cdda6dbff1cd`, test `9166f48ca300c233`, scripts `71c4fabc8938ac50`, 合并 `1d5fb06f42ef1ae5`, snap id `e6c3e6cb68e5`。证据在 `evidence/r1/`, 脚本 `tests/ZID-retest-r1.sh`。

- D1 关闭: 旧格式的"创建未确认"运行换 zone id 后, 提示旧 zone (id 未知) 可能残留记录; zone 未变时记录被沿用并清理 (upgrade.log U4)。
- D2 关闭: 真实 Electron 900x600, 短值和 32 位长值下 "Retry cleanup" 右边缘 816, 在窗口内。
- D3 关闭: jsdom ZID-P0 通过; 真实 Electron 失败后直接出现 "Retry step"。
- 回归: `npm test` 908 通过; lint、typecheck、build、scan、smoke 退出 0; ZID-main 36/36, upgrade 15/15, ui 4/4; 旧套件与上一轮相比无新增失败。
- LCD-E6 在回归中失败 1 次, 原因是测试结束时删除临时目录报 ENOTEMPTY, 不是断言失败; 单独重跑 5 次全部 38/38。
- 旧运行文件本轮由当前代码写出后去掉 zone id 得到 (改动前源码已无副本)。
- 本轮未重跑: package、capture、变异对照。
- 遗留风险 (产品已裁定, 不算缺陷): 旧运行"创建未确认"直接 abandon 时不提示; 900x600 下验证记录名代码框超出窗口。
