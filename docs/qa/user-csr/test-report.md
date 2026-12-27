# user-csr 测试报告 [CSR 2026-12-27]

## 结论:通过(复测 r1)

D-CSR-1、D-CSR-2 已关闭。下面"首轮结果"之后是修复前的记录。

### 复测 r1

快照:src 93e7776ef52964e5,test 0405fa3ef7cebca6,scripts 1528368a86e94c43,src+test+scripts d7ac3aecef8d83ad,snap 619c7883f4eb。开始与结束一致。证据在 `evidence/r1/`。

| 项 | 结果 |
|---|---|
| D-CSR-1 | 关闭。三种 base64 结尾的 CSR,块内追加任何内容均拒绝;openssl 生成的常见排版仍原样接受(retest.log、main.log E2/E2b) |
| D-CSR-2 | 关闭。部署命令在 /bin/sh 和 /bin/dash 上对临时文件实跑:合并文件、备份含私钥、软链接、不可读、目录、无退出码、命令缺失、会话失败均拒绝且两个文件不变;正常与首次部署通过(retest.log、retest-dash.log) |
| 本变更用例 | main、old、ui、retest 共 159 通过(all-qa.log) |
| 门禁 | npm test 949 通过;lint、typecheck、build、scan、gitleaks docs/qa 通过。首次 npm test 在三组任务并行时仓库卫生用例超时 1 个(gate-test-first-loaded.log),单独重跑通过 |
| 真实 Electron(假钥匙串、临时 userData) | 18 项 0 失败,含页面上的拒绝提示(electron.log、screens/) |
| 变异对照 | 23 个全部被发现(mutation.log)。基线有 1 个页面用例 P2 失败,全量与单独连跑 3 次均通过 |
| 旧套件 | old 组比上轮多 10 个失败,原因是旧假主机对检查命令返回 0;让它按文件内容回答后,crB-adapter、crD-* 无比上轮多出的失败(regr/checkfake.log)。其余组失败清单与上轮相同 |

改动过的 QA 用例:N2-odd 改用真实 PEM 私钥作种子;N2 命令白名单加入固定检查命令;新增 CSR-retest-r1.test.ts;CSR-electron.cjs 回答检查命令并加拒绝步骤。

未执行:package、smoke、capture(scripts 未变,沿用首轮结果);真实主机部署;Namecheap 是否接受 EC 请求。

残留限制(design 4.1 已写明,不计缺陷):证书路径上是 DER 等非 PEM 私钥时检测不到。实跑:文件被新证书覆盖,原内容只在 .hangar-bak。

---

# 首轮结果(修复前)

## 结论:不通过

两个缺陷未关闭(D-CSR-1、D-CSR-2,均为 S2)。其余用例通过,门禁全部通过。

## 缺陷

### D-CSR-1(S2):CSR 块内 base64 填充符 `=` 之后的任何内容被接受、发送、保存

- 违反:spec "Input holds only a CSR":含私钥或除一个 CSR 外还有别的内容必须拒绝,不发送、不保存。
- 复现:取一个 base64 正文以 `=` 结尾的 CSR(EC P-256 常见)。在 END 行之前,紧接 `=` 后面粘贴私钥的 base64 正文(不带它自己的 BEGIN/END 行),点 Start reissue。
- 预期:拒绝,没有请求,没有 run。
- 实际:接受。Namecheap 假服务收到的 CSR 文本里含那段私钥,run 文件里也保存了(加密保存)。RSA 私钥、EC 私钥、任意文字都一样。
- 触发条件:需要手工把内容拼进 PEM 块里面;整段粘贴第二个 PEM 块会被正确拒绝。按类型属于私钥外发,定 S2 是因为触发需要手工拼接,产品可上调。
- 原因(读代码,供开发参考):解码 base64 时遇到 `=` 就停止,后面的字符不被检查,而发送的是原始文本。
- 证据:`evidence/main-e2b.log`(4 个用例,`accepted=true … sentContainsExtra=true`),`evidence/main.log`(E2 "EC: key body appended");用例 `tests/CSR-main.test.ts` E2b。

### D-CSR-2(S2):旧配置里私钥路径等于证书路径时,部署覆盖含私钥的文件

- 违反:spec "Deploy leaves the private key alone";同时是相对改动前的退步。
- 复现:旧版本里给目标保存 `certPath` 与 `keyPath` 同为 `/etc/ssl/site/combined.pem`(证书和私钥在一个文件)。升级,确认命令,重签,Deploy。
- 预期:不改动含私钥的文件(例如拒绝并说明)。
- 实际:部署成功,该文件被只含证书链的内容替换。原文件只剩 `combined.pem.hangar-bak`;按代码,下一次部署会用新的证书文件覆盖这个备份(第二次部署未实跑)。确认文本里看不出这个风险。
- 改动前:保存时给出 "The key and certificate paths must differ",确认和启动都被拒绝,主机连接数 0。
- 范围:只影响曾经填过两个相同路径的配置;旧版本下该配置从未能部署。
- 证据:`evidence/main.log`(N2-odd),`evidence/old.log`(R-KEYPATH)。

## 用例结果(docs/qa/user-csr/test-cases.md)

| 用例 | 结果 | 证据 |
|---|---|---|
| N1 粘贴/载入 CSR 原样发送(RSA、EC、NEW 标签、大小写、首尾空白、CRLF) | 通过 | main.log N1;ui.log P2、P3;electron.log |
| N2 部署及每一步失败、回滚路径只涉及证书文件 | 通过(旧 keyPath 等于 certPath 除外,见 D-CSR-2) | main.log N2(8 组,每条命令单次与持续失败、TLS 不符) |
| N3 目标表单无私钥路径和权限,旧值不报错,需重新确认 | 通过 | old.log E4+N3、N3;ui.log P6;screens/CSR-1-* |
| E1 无法使用的 CSR(18 种) | 通过 | main.log E1 |
| E2 私钥或多余内容 | **不通过**(D-CSR-1);其余 15 种通过 | main.log E2、main-e2b.log |
| E3 证书与 CSR 不匹配(RSA/EC 四种组合);EC 匹配成功 | 通过 | main.log E3、N1 EC |
| E4 旧版本证书:部署、重试、强制重试拒绝,连接数 0 | 通过 | old.log E4 |
| U1 旧运行未受理:只能放弃,直接调用也拒绝 | 通过 | old.log U1;ui.log P7 |
| U2 旧运行已受理:下载并提示私钥未保存 | 通过 | old.log U2;ui.log P9 |
| U3/U4 结果未知:已替换则继续,未替换则只能放弃,不重发 | 通过 | old.log U3/U4;ui.log P8 |
| U5 私钥读不出:只能放弃 | 通过(状态由旧运行手工构造) | old.log U5;ui.log P10 |
| B1 边界 | 已执行 | main.log |
| R1 全套与旧套件 | 通过;差异见下 | gate-test.log、regr-adapted/ |

旧数据由改动前的证书工具代码(`/private/tmp/ssa-orig` 的 `src/tools/cert`,配当前 core)在同一数据目录生成。

开发提请注意的"发起前读一次证书元数据":元数据损坏、current.json 损坏时,改动前后都拒绝且请求数 0;当前版本缺 meta.json 时前后都放行;privkey.enc 缺失时旧代码拒绝、新代码放行。没有发现错误阻止或改变重签(old.log R-META)。

## 页面与真机壳

真实 Electron(临时 userData,假钥匙串,已核对构建产物只接假实现):16 项检查 0 失败,28 张截图,已抽看空表单、拒绝提示、载入文件、目标页、部署结果。证据 `evidence/electron.log`、`evidence/screens/`。

## 门禁

| 项 | 结果 |
|---|---|
| npm test | 60 文件,942 通过 |
| lint、typecheck、build、scan | 通过 |
| package(--dir) | 通过 |
| smoke(假钥匙串的 scratch 副本) | 通过 |
| capture(输出到 evidence/capture,未覆盖 ui-redesign/screens) | 第二次 66 张无失败;第一次中途结束且退出码 0、无 CAPTURE.txt,原因未查 |
| gitleaks docs/qa | 退出码 0 |

## 变异对照

18 个源码变异全部被本次用例发现(`evidence/mutation.log`;脚本 `tests/CSR-mutate.mjs`)。

## 旧套件回归

不改动直接跑:614 失败,主要因为启动重签现在必须带 CSR。用 `tests/adapted/CSR-shim.sh`(只改 scratch 副本:补 CSR、补回供造数据用的旧方法)后,相对改动前基线(`safestorage-async/evidence/r1/regr`)新增失败 107 个:

| 组 | 数量 | 分类 |
|---|---|---|
| W-run、W-save、crB-config、LCD-B5 | 48 | 私钥路径、权限规则已删 |
| crB-adapter、crD-deploy、CR-TC-065/081、LCD-R1/E2/E4/E6、PW-TC-173 | 24 | 旧用例断言写私钥文件或每台两次上传 |
| PW-TC-141/170/171/172(含页面) | 5 | 保存私钥和"旧私钥读不出"提示已删 |
| CR-TC-038、UA2-A-203 | 2 | 提示文字变化;搜索词 "pasted" 命中注释 |
| U-ui、U3-ui、P-ui | 28 | 依赖已删字段;改写副本后 155 个中 150 通过,剩 5 个是基线原有失败(`evidence/adapted-ui.log`) |

没有发现属于缺陷的新增失败。逐个清单见 `cleanup-candidates.md` 和 `evidence/regr-adapted/new-only-*.fail`。

开发删掉的项目测试:逐条对比标题,仍适用的行为(无服务主机、后续服务失败回滚、属主属组、首次部署、服务未起回滚、通配名校验、控制字符)在现有项目测试中都有对应。

## 未执行

- SKIPPED (manual):真实主机部署;Namecheap 是否接受 EC 请求;真实 Namecheap 对 D-CSR-1 内容的反应。
- 旧版 Electron 脚本(SSA、LCD 等)未重跑。

## 未断言(spec 未写)

- 载入的文件内容在点 Start 之前显示在输入框里,私钥文件也一样;点 Start 被拒后清空。
- 启动因其他原因失败(如缺 API key)时输入框也清空。
- CSR 自身签名不校验。
- 旧运行停在"已下载、待清理"时完成后没有"私钥未保存"提示(此时旧代码已存过 privkey.enc,部署会被拒绝并提示重签)。

## 快照

开始与结束一致:src `8624324c5c6def2e`,test `ce402ddebdeccff5`,scripts `1528368a86e94c43`,合并 `226d3d251a53ce68`,snap `a46ef257234c`。
