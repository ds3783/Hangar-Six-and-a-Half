# Review log: basic-ui

| # | Raised by | Content | Status |
|---|---|---|---|
| UI-1..6 | QA | host form fields, secret edge cases, shell extras, log viewer limits, corrupt hosts file, empty sidebar | Spec revised by PM; QA to confirm |
| UI-D | 架构师 | design + approval pending | Open |
| U1-U6 | 开发 | form fields, short secret, status area, cert placeholder, IPC boundary test, logs | Spec/tasks revised; 开发 to confirm |
| 开发复读 | 开发 | 修订项已核对到位;C9、C12 接受(不拆分,按任务分组自测);同意与否等 design.md(依赖清单、scrypt 参数、密钥/CSR 方案、getInfo 取证书、重载命令与判定、PW-4) | 不同意(仅因 design.md 缺失) |
| 复审 | QA | AS-8~10, UI-7~8, PW-10~14, CR-13~18 (QA 复审:上轮多数已关闭;剩余见前述) | PM 已修订:夹具串、仓库卫生检查、主机必填字段、节流表、首次运行判定、reset app、补回原场景、两文件回滚、取消、unit 名、.bak 每次生成、本地时区;待 QA 复核,PW-4 与 CR-5/6/9 待 design.md |
| QA 同意 | QA | QA 侧同意进入开发;S3 UI-9 不阻塞;UI-D 架构师 design/批准待 | QA 同意;架构师待;开发待 |
| 评审 | 架构师 | 同意(B1 last4 仅 API key 且≥12位;B2 写入只接受声明名;B3 指纹确认;B4 日志分页)——已写入 spec | 同意(需对定稿 spec 再确认) |
| 四轮 | QA | QA 撤回同意:UI-10 主机字段、UI-11 日志页、UI-12 last4、UI-13 指纹 与 design 冲突 | PM 已重写 spec 采用 design(主机字段不含证书部署项,部署项属 cert 工具配置);待 QA 复核 |
| 五轮 | QA | AS-14,15;UI-14,15;PW-25~30;CR-22~27 | PM 已改 spec:probe 例外;secret≥6;jumpHost/tags 规则;迁移 vs 清空(passwordEverSet);放行四通道;auth.json 损坏;证书私钥 reset 后重新生成;信任根校验;夹具降级;等待/重发动作;命令确认;复用记录不删;PW-25 以 spec 为准(n=4→1s)请架构师同步 design;PW-29 记入 questions.md 作已接受风险;待 QA 复核 |
| 开发复读 | 开发 | 11 项阻塞:通道名 core:auth:*;节流以 spec;迁移删除统一清空;放行四通道;core 通道归属(scaffold 只做服务,basic-ui/password 注册);listTools 加 status/error;ToolContext 加 session/cipher;提醒含30天;裸域改为警告;夹具无凭据时按文档手写标 unverified;出口主机出范围 | PM 已改 spec/tasks;design 需架构师同步(见信);待开发复核 |
| 六轮 | QA | architecture-scaffold QA 侧同意进入开发;UI-16(6位 vs 8位)、PW-31(迁移绕过,迁移已删除故不再适用)、PW-32、CR-28~30 | PM 已改:basic-ui 统一为6位;迁移已删除;夹具两分支场景;过期/锁定/重发/复用记录场景;裸域警告记入 questions.md(CR-29);待 QA 复核 |
| 八轮 | QA | basic-ui QA 侧同意进入开发(UI-16 关闭);scaffold 同意不变;password 剩 PW-33(已记 questions.md,仓库无代码故无已存密钥)、PW-34(design 通道名);cert 剩 CR-31(design 裸域/U10) | 等架构师同步 design |
| 九轮 | QA | password-protection QA 侧同意进入开发(PW-33/34 关闭);scaffold、basic-ui 同意不变;cert 剩 CR-31(design 裸域/U10) | QA:scaffold/basic-ui/password 同意,cert 待 design |
| 架构师准入 | 架构师 | 四个 change 全部「同意进入开发」;R1-R9 非阻塞意见(信任根用 Node 内置列表、名称补全、解析严格、U11、tasks 对齐、hold 只在执行时、reset 后场景、scaffold 断言改 describe、password tasks) | 同意;R1-R9 PM 已写入 spec/tasks |
| 准入 | PM | QA、架构师、开发三方均已明确同意,无未关闭意见,questions.md 仅余非阻塞项 | 准入开发(2026-12-18) |
| 最终 | QA | 四个 change 同意进入开发(QA 侧) | 同意 |
| 提测 | 开发 | basic-ui 8 项任务完成;168 测试全过(18 文件),lint/typecheck/build/scan/smoke 通过;偏离:hosts:list 返回 HostView(含 secretIsSet)、confirmHostKey 需上次探测的指纹、update 载荷 {id,...}、增 core:logs:listMonths | 待 QA 与架构师审核 |
| 架构师审核 | 架构师 | basic-ui 不通过:U1 阻塞(未确认主机探测后改地址仍可确认旧指纹,每次更新应丢弃探测记忆)、U2 阻塞(重新验证指纹变化无提示);U3 更新主机先校验密钥再改记录;U4 密钥名须匹配当前认证方式;四处偏离已接受;三项重点检查符合 | spec 已同步;已派开发修复 |
| 修复 | 开发 | U1-U4 已修,178 测试通过;遗留:secrets.set 自身失败(加密不可用)时主机记录已改,未做原子 | 待架构师复核 U1/U2 |
| 架构师复核 | 架构师 | U1-U4 复核通过;遗留项(secrets.set 失败主机已改)可接受;新增 U5 重要非阻塞:probe 异步返回晚于 update 时旧探测被记下,需每主机更新计数,返回时计数变则丢弃并报错;小修:保存失败后重新加载主机列表 | 架构师通过;U5 与小修派开发 |
| 修复 | 开发 | U5 与小修完成(STALE_PROBE);235 测试 234 通过,1 失败:gitleaks 扫到 QA 文件 docs/qa/basic-ui/tests/ui3-secrets.test.tsx 第64行字面量 | QA 改字面量;架构师 U5 复核可并入最终审核 |
| QA 执行 | QA | 不通过(仅 S3)。147 条:通过140、失败5、跳过2;标准命令全过(168 测试等),未发现密钥进入渲染进程;变异检查43个均被抓。D-UI-1 空密钥保存按钮禁用无错误提示;D-UI-2 月份存在但 0 条时日志面板空白应显示 No logs;D-UI-3 App 卸载重挂后状态栏回退(PM 裁定:状态仅存于 React 状态,卸载重置可接受,用例按重新渲染理解);D-UI-4 2001:db9::1 非文档 IPv6 未被拦(PM 裁定:必须拦);D-UI-5 裸写 {"address":"example.org"} 未被拦(PM 裁定:fixtures/tests 中 address/host 字段的域名须为 example.com 或其子域);观察:改跳板机清指纹已在 spec 补;>4096 单机密钥先保存主机再拒绝(U3 已要求先校验,请开发核对) | D-UI-1/2/4/5 派开发修复 |
| 修复 | 开发 | D-UI-1/2/4/5 已修,新增 gitleaks 规则 non-documentation-ipv6、non-example-hostname;U3(4097字符)核对:代码已先校验,QA 观察与现码不符,已加测试;271 测试通过,scan 无泄漏 | 待 QA 复核 D-UI-1/2/4/5 |
| QA 最终 | QA | basic-ui 通过;D-UI-1/2/4/5 关闭,D-UI-3 按裁定关闭;271 测试;人工跳过 UI-TC-014、UI-TC-051 | QA 通过;架构师 U1-U4 已通过,U5 与小修(STALE_PROBE)待架构师复核(并入最终) |
| 架构师复核 | 架构师 | U5(STALE_PROBE)与保存失败刷新小修关闭,basic-ui 架构师通过 | 架构师通过;QA 已通过 → basic-ui 双方通过 |
| 汇总 | PM | 四个 change 均 QA+架构师通过,无未关闭意见;通知负责人进入本地测试 | 完成审核 |
