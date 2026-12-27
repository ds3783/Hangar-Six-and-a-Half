# Review log: ui-adjustments-2

| # | Raised by | Content | Status |
|---|---|---|---|
| 起草 | PM | 负责人 6 项调整(Dock 圆角、显示密码与 1Password、密码 6-20、去掉链检查、部署目标位置、名称 Hangar 6½) | 待架构师 design.md、QA、开发评审 |
| 开发评审 | 开发 | 9 项:productName 改名会丢数据(userData/钥匙串);无图片库(纯 Node 生成);密码长度常量两份、解锁路径拆分;旧测试清单;链检查移除范围;名字替换范围;显示密码细节;截图重跑 | PM 已裁定写入 spec(Rulings on developer review):productName 不变只改显示名;纯 Node 无新依赖;解锁仅保留 128 上限;范围按开发所列;待开发复核,待架构师/QA |
| 开发复核 | 开发 | 同意进入开发(待我下开始指令;圆角半径/边距/显示名机制按 design.md) | 同意 |
| QA 评审 | QA | 基线已采(94 份,源码哈希 10a561b6ea84);阻塞 1 图标文件冲突、2 圆角数值、3 当前密码不套长度规则;另 4-12 细则 | PM 已写入 spec(Rulings on QA review);cert-auto-renew 的 U11 预检文字已删;待 QA 复核 |
| QA 复核 | QA | 余 1 条:解锁输入上限数值/单位/超限行为;提醒 cert design.md U11/precheckChain 需改记 | PM 裁定:保持现有 4096 UTF-16 单位上限,超限行为与失败计数不变;U11 提醒转架构师 |
| 架构师评审 | 架构师 | design.md 已写;E1 阻塞(显示名改动不得改变运行时名称/数据目录/钥匙串;productName 改为 Hangar 6½ 但 package.json 无顶层 productName、name 保持 hangar6、显式固定 userData);E2 包名含 ½ 需验证,失败回报;E3 图标生成文件路径与像素比对;E4 显示密码细节;E5 改密码也加用户名字段;E6 常量单份;E7 U11 后果 | PM 已写入 spec(Rulings on architect review,取代开发裁定首条);待架构师准入表态 |
| QA 同意 | QA | 同意进入开发;基线 docs/qa/ui-adjustments-2/baseline/ | 同意(在架构师 E1-E7 裁定之前) |
| QA 再确认 | QA | 同意仍有效;3 处冲突:失败后显示状态、用户名值、解锁页是否带用户名 | PM 裁定:值空即复位(含输错、手动删空);用户名值 hangar;三个表单都带;请架构师对齐 design.md |
| 架构师准入 | 架构师 | 同意进入开发,条件 F1-F3 文字修改 | F1 由 Final rulings 关闭;F2(productName、任务 1.1/2.2/3.1 文字)、F3(改动前先记录打包版运行时名称再对比)PM 已改 spec/tasks |
| 准入 | PM | QA、架构师、开发三方均明确同意并记录,无未关闭意见,questions.md 仅非阻塞项,基线已采集 | 准入开发(2026-12-19) |
| 开发完成 | 开发 | 六项全部实现;运行时名称/数据目录对比一致(hangar6,打包版 Hangar 6½.app 正常启动);561 测试通过,build/smoke/package/打包 smoke/capture/scan 正常;未验证:Dock 真实显示、1Password 填充、菜单栏名称、Finder 显示、真实旧 auth.json | 待 QA 审核与架构师审核 |
| 架构师审核 | 架构师 | 通过,无阻塞;G1 改动后冒烟 SMOKE-NAME 两行(未打包与打包版)未存档,需存到 docs/qa/ui-adjustments-2/ 供 QA 对比;G2 splitPem 只剩测试使用 | 通过;G1/G2 分派开发 |
| G1/G2 完成 | 开发 | 改动后冒烟输出已存 docs/qa/ui-adjustments-2/runtime-name-after.txt(未打包与打包版均 hangar6,与基线一致);splitPem 保留并加注释 | 待架构师确认(只读);QA 审核进行中 |
| QA 最终 | QA | 通过,快照 ad80615bdbe6,缺陷 0;未断言 5 项:文档无长度文字、失败后显示保持、锁屏不显示产品名、ZWJ emoji 按码点计 5、CR-TC-121 无入口 | 通过;PM 裁定 5 项均按 spec 现状接受(长度按码点计,ZWJ 复合 emoji 按多个计) |
| 最终 | PM | QA 与架构师均通过,无未关闭意见,questions.md 仅非阻塞项 | 通知负责人 |
