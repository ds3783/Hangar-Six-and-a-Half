# Review log: architecture-scaffold

| # | Raised by | Content | Status |
|---|---|---|---|
| AS-1..7 | QA | AS-1 short-secret leak; AS-2 redaction forms; AS-3 safeStorage unavailable; AS-4 core services; AS-5 registry failures; AS-6 scan negative test; AS-7 toolchain pin | Spec revised by PM; QA to confirm |
| AS-D | 架构师 | design + approval pending | Open |
| X1-X4,S1-S6 | 开发 | dependency list, single IPC dispatcher, channel ownership, Host fields, crypto backend, pure whitelist, gitleaks wiring, task split, redaction rules, scoped IPC | Spec/tasks revised; X1 deps list goes in design.md (架构师); 开发 to confirm |
| 开发复读 | 开发 | 修订项已核对到位;C9、C12 接受(不拆分,按任务分组自测);同意与否等 design.md(依赖清单、scrypt 参数、密钥/CSR 方案、getInfo 取证书、重载命令与判定、PW-4) | 不同意(仅因 design.md 缺失) |
| 复审 | QA | AS-8~10, UI-7~8, PW-10~14, CR-13~18 (QA 复审:上轮多数已关闭;剩余见前述) | PM 已修订:夹具串、仓库卫生检查、主机必填字段、节流表、首次运行判定、reset app、补回原场景、两文件回滚、取消、unit 名、.bak 每次生成、本地时区;待 QA 复核,PW-4 与 CR-5/6/9 待 design.md |
| 三轮复核 | QA | basic-ui QA 侧同意进入开发(UI-9 S3 不阻塞);AS-11、PW-15、PW-16、CR-19、CR-20、CR-21 | PM 已修订(secret 最短8位且全部精确脱敏;首次运行=不存在或为空;锁定放行单一清单;CNAME 清理后从创建 DNS 步恢复;私钥 .bak 0600;状态集含 cancelled);待 QA 复核 |
| 评审 | 架构师 | 同意(A1 文档同步已加 tasks 4.1;A3 指纹检查已写入 spec;A4 分发器已覆盖;A5 secretSlots 已写入 spec) | 同意(需对定稿 spec 再确认) |
| 四轮 | QA | AS-12 重复通道 spec 与 design 冲突;AS-13 通道命名冲突 | PM 已改 spec 采用 design(重复注册启动失败,tool:<id>:<action>);待 QA 复核 |
| 五轮 | QA | AS-14,15;UI-14,15;PW-25~30;CR-22~27 | PM 已改 spec:probe 例外;secret≥6;jumpHost/tags 规则;迁移 vs 清空(passwordEverSet);放行四通道;auth.json 损坏;证书私钥 reset 后重新生成;信任根校验;夹具降级;等待/重发动作;命令确认;复用记录不删;PW-25 以 spec 为准(n=4→1s)请架构师同步 design;PW-29 记入 questions.md 作已接受风险;待 QA 复核 |
| 开发复读 | 开发 | 11 项阻塞:通道名 core:auth:*;节流以 spec;迁移删除统一清空;放行四通道;core 通道归属(scaffold 只做服务,basic-ui/password 注册);listTools 加 status/error;ToolContext 加 session/cipher;提醒含30天;裸域改为警告;夹具无凭据时按文档手写标 unverified;出口主机出范围 | PM 已改 spec/tasks;design 需架构师同步(见信);待开发复核 |
| 六轮 | QA | architecture-scaffold QA 侧同意进入开发;UI-16(6位 vs 8位)、PW-31(迁移绕过,迁移已删除故不再适用)、PW-32、CR-28~30 | PM 已改:basic-ui 统一为6位;迁移已删除;夹具两分支场景;过期/锁定/重发/复用记录场景;裸域警告记入 questions.md(CR-29);待 QA 复核 |
| 八轮 | QA | basic-ui QA 侧同意进入开发(UI-16 关闭);scaffold 同意不变;password 剩 PW-33(已记 questions.md,仓库无代码故无已存密钥)、PW-34(design 通道名);cert 剩 CR-31(design 裸域/U10) | 等架构师同步 design |
| 九轮 | QA | password-protection QA 侧同意进入开发(PW-33/34 关闭);scaffold、basic-ui 同意不变;cert 剩 CR-31(design 裸域/U10) | QA:scaffold/basic-ui/password 同意,cert 待 design |
| 架构师准入 | 架构师 | 四个 change 全部「同意进入开发」;R1-R9 非阻塞意见(信任根用 Node 内置列表、名称补全、解析严格、U11、tasks 对齐、hold 只在执行时、reset 后场景、scaffold 断言改 describe、password tasks) | 同意;R1-R9 PM 已写入 spec/tasks |
| 准入 | PM | QA、架构师、开发三方均已明确同意,无未关闭意见,questions.md 仅余非阻塞项 | 准入开发(2026-12-18) |
| 最终 | QA | 四个 change 同意进入开发(QA 侧) | 同意 |
| 提测 | 开发 | scaffold 提测:96 测试通过、lint/typecheck/build/scan/smoke 通过;偏离:多注册 core:tools:list;指纹无尾 =;describe 带 kind;user 小写模式;gitleaks 豁免文档目录;遗留:1.3 依赖清单待架构师补 design;托盘颜色/打包未验证 | 待 QA 与架构师审核 |
| 架构师审核 | 架构师 | 不通过。偏离四项接受(core:tools:list、指纹无尾=、describe kind、gitleaks 文档豁免);阻塞 D1 并发写丢数据(JsonStore 需读改写合一并串行,加并发测试)、D2 日志 fields 逐值脱敏(含引号/反斜杠的密钥)、D3 跳板机变更需清指纹(spec 已同步)、D4 electron 移到 devDependencies;非阻塞 D5 形状检查、D6 clearAll 强制覆盖(password 阶段)、D7 session/cipher 转发对象、D8 SSH 常驻 error 监听、D9 上传超时、D10 keyPath 绝对路径、D11 npm run dev 实测 CSP;依赖清单已补 design,1.3 可勾 | 开放,已派开发修复,提出人复核关闭 |
| 修复 | 开发 | D1-D11 已修:modify 串行+并发测试;fields 递归脱敏;跳板机变更清指纹;electron 移 devDependencies,npmRebuild=false 后 npm run package 成功且打包版冒烟通过;D5-D11 完成(D6 forceWrite 待 password 使用);134 测试通过 1 失败(gitleaks 扫到 QA 文件 docs/qa/architecture-scaffold/tests/part2-ssh.test.ts 的假密钥字面量);eslint 忽略 dist 与 docs/qa | 待架构师复核 D1-D4;QA 需改字面量 |
| 架构师复核 | 架构师 | D1-D4 复核通过,关闭;登记:Clean repo 需 QA 改字面量后才算验收完成;npmRebuild=false 需在 cert 手工测试加一项“打包版真实 SSH 连接” | 架构师通过;待 QA 执行 |
| QA 执行 | QA | 不通过。160 条:通过149、失败5、跳过4、待定2;标准命令全过(npm test 142、lint、typecheck、build、scan、smoke)。缺陷 D-AS-1(S2) 工具 import 时抛错导致应用无法启动,spec 要求跳过该工具;D-AS-2(S2) 工具直接 import ipcMain 无任何检查拦截(需 lint/边界规则);D-AS-3(S3) listOperations 未按开始时间倒序;D-AS-4(S3) 夹具版本号 10.20.30.40 被当境外 IP,spec 豁免版本号。Q-AS-1:core 通道由 basic-ui 的 registerCoreChannels 注册(符合 spec 归属,scaffold 阶段只有 core:tools:list),不计缺陷 | 已派开发修复;提出人 QA 复核 |
| 修复 | 开发 | D-AS-1..4 已修(工具懒加载捕获导入错误;eslint 禁止 src/tools 导入 electron;listOperations 倒序;版本号豁免);AS-TC-049 夹具需改用 toolLoaders | 待 QA 复核 AS-TC-049/065/149/157 与回归 |
| QA 最终 | QA | architecture-scaffold 通过;160 条:通过153,失败0,n/a 1,人工4(AS-TC-020/021/048/112),待定2;npm test 336/336,lint/typecheck/build/scan/smoke 通过 | QA、架构师均通过 → 完成 |
| 汇总 | PM | 四个 change 均 QA+架构师通过,无未关闭意见;通知负责人进入本地测试 | 完成审核 |
