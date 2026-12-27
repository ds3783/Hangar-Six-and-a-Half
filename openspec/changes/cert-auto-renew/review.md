# Review log: cert-auto-renew

| # | Raised by | Content | Status |
|---|---|---|---|
| CR-1..12 | QA | chain/domain/validity checks, pair atomicity, permissions, polling values, CNAME cleanup, resume, reload check, reminders, step visibility, leakage | Spec revised by PM; CR-5 and the "issued" status value and reload command wait for design.md; QA to confirm |
| C1-C12 | 开发 | persisted state, cert store, key/CSR tool, getInfo param constant, Cloudflare details, verification tests, permissions, reload command, VPS tunnel, UI/reminder split, questions.md, change size | C1,C2,C4,C5 added to spec/tasks; C9 out of scope (user setup); C12 not adopted (kept as one change, tasks grouped) — 开发 to confirm; C3,C8 design.md |
| 开发复读 | 开发 | 修订项已核对到位;C9、C12 接受(不拆分,按任务分组自测);同意与否等 design.md(依赖清单、scrypt 参数、密钥/CSR 方案、getInfo 取证书、重载命令与判定、PW-4) | 不同意(仅因 design.md 缺失) |
| 复审 | QA | AS-8~10, UI-7~8, PW-10~14, CR-13~18 (QA 复审:上轮多数已关闭;剩余见前述) | PM 已修订:夹具串、仓库卫生检查、主机必填字段、节流表、首次运行判定、reset app、补回原场景、两文件回滚、取消、unit 名、.bak 每次生成、本地时区;待 QA 复核,PW-4 与 CR-5/6/9 待 design.md |
| 三轮复核 | QA | basic-ui QA 侧同意进入开发(UI-9 S3 不阻塞);AS-11、PW-15、PW-16、CR-19、CR-20、CR-21 | PM 已修订(secret 最短8位且全部精确脱敏;首次运行=不存在或为空;锁定放行单一清单;CNAME 清理后从创建 DNS 步恢复;私钥 .bak 0600;状态集含 cancelled);待 QA 复核 |
| 评审 | 架构师 | 同意,前提 C1(CNAME 取自 reissue)、C2(沙盒抓取为第一个任务)落入 specs/tasks;C3 reissue 不重发需人工确认点;C4 shadowsocks/trojan 需重启,nginx 先检查,失败自动恢复;C5 旧证书吊销时间(U8)上线前确认;C6 依赖 fast-xml-parser、node-forge;C7 Cloudflare zone id 配置、不覆盖他人记录;C9 出口主机可选 | PM 已重写 spec/tasks 采用 design,并把 U8、U6 写入 questions.md(非阻塞);待架构师/QA/开发复核 |
| 四轮 | QA | design 之前 CR-5/6/9 阻塞 | design 已出:getInfo 带 Returncertificate+Returntype,reissue 响应取 HostName/Target,issued 状态值待沙盒确认(U3),重载命令按主机配置;待 QA 复核 |
| 五轮 | QA | AS-14,15;UI-14,15;PW-25~30;CR-22~27 | PM 已改 spec:probe 例外;secret≥6;jumpHost/tags 规则;迁移 vs 清空(passwordEverSet);放行四通道;auth.json 损坏;证书私钥 reset 后重新生成;信任根校验;夹具降级;等待/重发动作;命令确认;复用记录不删;PW-25 以 spec 为准(n=4→1s)请架构师同步 design;PW-29 记入 questions.md 作已接受风险;待 QA 复核 |
| 开发复读 | 开发 | 11 项阻塞:通道名 core:auth:*;节流以 spec;迁移删除统一清空;放行四通道;core 通道归属(scaffold 只做服务,basic-ui/password 注册);listTools 加 status/error;ToolContext 加 session/cipher;提醒含30天;裸域改为警告;夹具无凭据时按文档手写标 unverified;出口主机出范围 | PM 已改 spec/tasks;design 需架构师同步(见信);待开发复核 |
| 六轮 | QA | architecture-scaffold QA 侧同意进入开发;UI-16(6位 vs 8位)、PW-31(迁移绕过,迁移已删除故不再适用)、PW-32、CR-28~30 | PM 已改:basic-ui 统一为6位;迁移已删除;夹具两分支场景;过期/锁定/重发/复用记录场景;裸域警告记入 questions.md(CR-29);待 QA 复核 |
| 八轮 | QA | basic-ui QA 侧同意进入开发(UI-16 关闭);scaffold 同意不变;password 剩 PW-33(已记 questions.md,仓库无代码故无已存密钥)、PW-34(design 通道名);cert 剩 CR-31(design 裸域/U10) | 等架构师同步 design |
| 九轮 | QA | password-protection QA 侧同意进入开发(PW-33/34 关闭);scaffold、basic-ui 同意不变;cert 剩 CR-31(design 裸域/U10) | QA:scaffold/basic-ui/password 同意,cert 待 design |
| 架构师准入 | 架构师 | 四个 change 全部「同意进入开发」;R1-R9 非阻塞意见(信任根用 Node 内置列表、名称补全、解析严格、U11、tasks 对齐、hold 只在执行时、reset 后场景、scaffold 断言改 describe、password tasks) | 同意;R1-R9 PM 已写入 spec/tasks |
| 开发最终 | 开发 | 同意进入开发;条件:gitleaks 需安装;scaffold 4.1 改 architecture.md;cert 6.1 前只能称按假设格式实现;不碰真实服务 | 同意;cert 待 QA 最终表态 |
| 准入 | PM | QA(最终表态)、架构师、开发均同意;S3 已吸收(信任根判定、命令摘要、hold 场景、removal guard) | 准入开发 |
| 最终 | QA | 四个 change 同意进入开发(QA 侧) | 同意 |
| 提测 | 开发 | cert-auto-renew 17/19 任务完成(6.0、6.1 需真实凭据/主机,跳过);453 测试通过,tsc/eslint/build/scan/package/smoke 通过;按假设的 Namecheap 响应格式实现(U1-U11 未验证,夹具手写标 unverified);偏离:新增 config.zoneName;ToolContext.dataDir;额外 IPC retryCleanup、precheckChain;参数走 POST 表单(U7 假设);运行密钥加密存放;ui/types.ts 复制类型 | 待 QA 与架构师审核 |
| 架构师审核 | 架构师 | cert-auto-renew 不通过。8 个点名项均符合(C1 阻塞除外);偏离全部接受;阻塞 C1 入口并发(两次 start/retry/sendReissue 可发两次 reissue,须串行队列并在返回前登记执行中);C2 pendingCertificateId 只写不读(PM 确认:有待定 ID 时新运行对其 reissue);C3 re-trigger 写记录失败后不再写;C4 恢复轮询突发查询;C5 运行中保存配置覆盖 ID;C6 TLS 指纹检查不重试;C7 中间证书需排序;C8 先 hold 再存状态;C9 放弃时按名字查 creating 记录;C10 日志回调未接线;C11 提醒文字(<24h 非过期);C12 旧版本清理保留错误目录 | spec 已补(C1-C7 及提醒文字);派开发修复 C1-C12 |
| 修复 | 开发 | C1-C12 已修;482 测试 481 通过,1 失败为 QA 文件 docs/qa/cert-auto-renew/tests/crC-secrets.test.ts 第72行私钥字面量被 gitleaks 扫出;变异检查各自让对应测试失败 | 待架构师复核 C1;QA 需改字面量 |
| 架构师复核 | 架构师 | C1-C3、C5-C7、C8-C10 关闭,通过;C4 剩 R1(窗口中途恢复仍连发查询,应跳过已过去的时间点只立即查一次)、R2(运行结束后旧表单保存会回退证书 ID,保存应带加载时的证书 ID 并拒绝不一致);C11/C12 未复核;"通过"指代码符合 design,真实响应替换夹具前不得生产运行 | 架构师通过;R1/R2 非阻塞派开发 |
| 修复 | 开发 | R1(窗口中途恢复只立即查一次)、R2(STALE_CONFIG,保存带加载时证书ID)已修;C11/C12 已有测试;486 测试通过,scan 无泄漏 | 待 QA 最终执行(在含 R1/R2 的最新工作区) |
| QA 执行(第4部分) | QA | CR-TC-158..226:通过58,失败3,人工6,待定2;PW 阻塞5条:170/172/173 通过,141 失败。D-CR-crD1(S3,PM 裁定:同名同主机名且 Target 变化→冲突报错,新记录仅在 HostName 变化时创建,spec 已改);D-CR-crD2(S2,轮询窗口应锚定首次轮询并持久化,重启后到 P+3600s);D-CR-crD3/D-PW-D1(S3,重置后启动运行应显示旧密钥不可读提示)。裁定:"expires today"(<24h 未过期)优先;完成后无动作把当前版本推到新增主机,属 v1 范围外(PW-TC-171 按此记通过) | D-CR-crD1(仅 spec 改)、crD2、crD3 派开发 |
| 修复 | 开发 | crD2(轮询窗口锚定首次轮询并持久化)、crD3(重置后新运行 notices)已修;crD1 无需改代码;489 测试通过,scan 无泄漏;QA 全部 9 个文件 167 条在副本通过 | 待 QA 最终 |
| QA 执行(1-3 部分) | QA | 新缺陷 D-CR-crC1(S3,脱敏标记应为 [REDACTED] 而非小写,CR-TC-110/111);D-CR-crC2(S2,无 BEGIN/END 的 base64 私钥文本未被清除,CR-TC-113b);裁定:私钥 .bak 恒 0600;超时轮询步骤显示 waiting 非 failed(spec 增 waiting 状态);URL 编码形式的密钥也要脱敏;spec 增 Redaction details | 派开发 |
| 修复 | 开发 | crC1(标记统一 [REDACTED])、crC2(≥64 位 base64 清除)及三项裁定(.bak 0600、timeout→waiting、URL 编码脱敏)已修;497 测试通过,scan 无泄漏;QA 的 13 文件 229 条在副本通过 | 待 QA 统一快照全量重跑 |
| 终审 | QA | cert-auto-renew 与 password-protection 通过(统一快照 ffb8fc0c2a3d;531 条 QA 用例、497 条产品测试全过,0 失败,无未关闭缺陷);人工项见 docs/qa/*/test-report.md | QA 通过 |
| 汇总 | PM | 四个 change 均 QA+架构师通过,无未关闭意见;通知负责人进入本地测试 | 完成审核 |
