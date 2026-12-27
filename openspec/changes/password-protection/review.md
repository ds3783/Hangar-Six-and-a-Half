# Review log: password-protection

| # | Raised by | Content | Status |
|---|---|---|---|
| PW-1..9 | QA | throttle numbers, lockout semantics, set-password lock-down, credential file loss, idle rules, password policy, missing scenarios, no-log | Spec revised by PM (8 chars min; 3 free failures then 2^(n-3) s capped 60 s; 10 min idle); QA to confirm |
| PW-4 | PM -> 架构师 | Confirm: credential file missing/corrupt keeps app locked in error state; recovery = reset app wiping secrets | Open |
| P1-P6 | 开发 | allowed-channel list, throttle numbers/persist, scrypt in design, idle in main process, running ops, task split | Spec/tasks revised; scrypt parameters in design.md (架构师); 开发 to confirm |
| 开发复读 | 开发 | 修订项已核对到位;C9、C12 接受(不拆分,按任务分组自测);同意与否等 design.md(依赖清单、scrypt 参数、密钥/CSR 方案、getInfo 取证书、重载命令与判定、PW-4) | 不同意(仅因 design.md 缺失) |
| 复审 | QA | AS-8~10, UI-7~8, PW-10~14, CR-13~18 (QA 复审:上轮多数已关闭;剩余见前述) | PM 已修订:夹具串、仓库卫生检查、主机必填字段、节流表、首次运行判定、reset app、补回原场景、两文件回滚、取消、unit 名、.bak 每次生成、本地时区;待 QA 复核,PW-4 与 CR-5/6/9 待 design.md |
| 三轮复核 | QA | basic-ui QA 侧同意进入开发(UI-9 S3 不阻塞);AS-11、PW-15、PW-16、CR-19、CR-20、CR-21 | PM 已修订(secret 最短8位且全部精确脱敏;首次运行=不存在或为空;锁定放行单一清单;CNAME 清理后从创建 DNS 步恢复;私钥 .bak 0600;状态集含 cancelled);待 QA 复核 |
| 评审 | 架构师 | P1 阻塞:仅哈希可被绕过,须用口令派生密钥加密 secrets;P2 忘记口令无法找回,reset 清空 secrets;P3 运行中锁定延迟清钥最长2小时;P4 scrypt;P5 系统空闲时间;P6 密码≥10 | PM 已重写 spec 采用 design;架构师在定稿后确认 |
| 四轮 | QA | PW-17~24 spec 与 design 冲突 | PM 已采用 design:节流上限300s(n>=4 → min(2^(n-4),300));系统空闲 1-60 分钟+锁屏/休眠;凭据文件丢失→无密码态且 setup 先清空 secrets(解决 PW-4);reset 仅清 secrets+删 auth.json 且锁定时可用;存包装密钥而非哈希;放行清单=auth 通道;密码10-128;hold 最长2小时。待 QA 复核 |
| 五轮 | QA | AS-14,15;UI-14,15;PW-25~30;CR-22~27 | PM 已改 spec:probe 例外;secret≥6;jumpHost/tags 规则;迁移 vs 清空(passwordEverSet);放行四通道;auth.json 损坏;证书私钥 reset 后重新生成;信任根校验;夹具降级;等待/重发动作;命令确认;复用记录不删;PW-25 以 spec 为准(n=4→1s)请架构师同步 design;PW-29 记入 questions.md 作已接受风险;待 QA 复核 |
| 开发复读 | 开发 | 11 项阻塞:通道名 core:auth:*;节流以 spec;迁移删除统一清空;放行四通道;core 通道归属(scaffold 只做服务,basic-ui/password 注册);listTools 加 status/error;ToolContext 加 session/cipher;提醒含30天;裸域改为警告;夹具无凭据时按文档手写标 unverified;出口主机出范围 | PM 已改 spec/tasks;design 需架构师同步(见信);待开发复核 |
| 六轮 | QA | architecture-scaffold QA 侧同意进入开发;UI-16(6位 vs 8位)、PW-31(迁移绕过,迁移已删除故不再适用)、PW-32、CR-28~30 | PM 已改:basic-ui 统一为6位;迁移已删除;夹具两分支场景;过期/锁定/重发/复用记录场景;裸域警告记入 questions.md(CR-29);待 QA 复核 |
| 八轮 | QA | basic-ui QA 侧同意进入开发(UI-16 关闭);scaffold 同意不变;password 剩 PW-33(已记 questions.md,仓库无代码故无已存密钥)、PW-34(design 通道名);cert 剩 CR-31(design 裸域/U10) | 等架构师同步 design |
| 九轮 | QA | password-protection QA 侧同意进入开发(PW-33/34 关闭);scaffold、basic-ui 同意不变;cert 剩 CR-31(design 裸域/U10) | QA:scaffold/basic-ui/password 同意,cert 待 design |
| 架构师准入 | 架构师 | 四个 change 全部「同意进入开发」;R1-R9 非阻塞意见(信任根用 Node 内置列表、名称补全、解析严格、U11、tasks 对齐、hold 只在执行时、reset 后场景、scaffold 断言改 describe、password tasks) | 同意;R1-R9 PM 已写入 spec/tasks |
| 准入 | PM | QA、架构师、开发三方均已明确同意,无未关闭意见,questions.md 仅余非阻塞项 | 准入开发(2026-12-18) |
| 最终 | QA | 四个 change 同意进入开发(QA 侧) | 同意 |
| 提测 | 开发 | password-protection 12 项任务完成;271 测试通过,lint/typecheck/scan 通过;scrypt 解锁实测 <1s(557/469/567ms);偏离:hold 持有者识别用 AsyncLocalStorage 近似(严格形式需 token API,待架构师定);idle 设置存 auth.json;status 多返回字段;reset 在无密码态也可用;registry.startAll 在锁定态跑 onAppStart,cert 不得在 onAppStart 读 secret;密码在进程内一直登记脱敏;lock-screen/suspend 真实事件需人工 | 待 QA 与架构师审核 |
| 架构师审核 | 架构师 | password-protection 不通过:P1 阻塞(密码与每次输错内容被永久登记进脱敏器,应仅在调用期间登记并在成功/失败后移除,已存密钥同值用引用计数不移除);P2 status 重读文件可把已解锁改回 LOCKED 而密钥仍在内存;P3 hold 超过2小时在已解锁时不清;P4 时钟回调等待上限300秒;P5 启动时 core:status 事件被丢弃。偏离全部接受(hold 的 AsyncLocalStorage 近似接受,不要求 token;idle 存 auth.json;status 多字段;reset 无密码态可用;onAppStart 不得读密钥)。给 cert 的规则:必须先 hold 再建连接/定时器 | spec 已补;P1-P5 派开发 |
| 修复 | 开发 | P1-P5 已修(脱敏器引用计数 unregister;status 入串行队列且读后复查;hold 任意状态过期;等待上限300s;删除启动 core:status 事件);319 测试通过 | 待架构师复核 P1/P2;QA 执行进行中,需重跑受影响用例 |
| 架构师复核 | 架构师 | password-protection P1-P5 全部关闭,通过;人工清单保留锁屏/休眠真实事件 | 架构师通过;待 QA 最终 |
| QA 执行 | QA | 不通过(仅一个 S3):D-PW-C1 空闲正好等于超时即锁,应严格大于(AuthService.tick 的 >= 应为 >,PW-TC-331);其余:A 44 全过、B 48 中 46 通过 2 人工、C 35 通过 1 失败 7 跳过 2 待定;npm test 336/336;阻塞5条(PW-TC-141、170-173 依赖 cert 实现)、人工4条(070、071 锁屏/挂起、152、183);待定:PW-TC-122、161、068 部分 | D-PW-C1 派开发;5 条待 cert 落地后补测 |
| 修复 | 开发 | D-PW-C1 已修(>=→>),PW-TC-331 通过 | 待 QA 复测 |
| QA 复测 | QA | D-PW-C1 关闭,已执行用例 0 失败(npm test 353,smoke 解锁 458ms);终局通过待 cert 落地后补测 PW-TC-141、170-173;人工 070/071/152/183 | QA 有条件通过(5 条待补测) |
| 终审 | QA | cert-auto-renew 与 password-protection 通过(统一快照 ffb8fc0c2a3d;531 条 QA 用例、497 条产品测试全过,0 失败,无未关闭缺陷);人工项见 docs/qa/*/test-report.md | QA 通过 |
| 汇总 | PM | 四个 change 均 QA+架构师通过,无未关闭意见;通知负责人进入本地测试 | 完成审核 |
