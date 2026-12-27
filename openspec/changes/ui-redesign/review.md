# Review log: ui-redesign

| # | Raised by | Content | Status |
|---|---|---|---|
| 起草 | PM | proposal/spec/tasks drafted from docs/design and current renderer code | 待架构师 design.md、QA、开发评审 |
| QA 评审 | QA | UI-R1..R12: 现有测试白名单、截图对照方法、主题测试法、图标校验、命名清单、颜色字面量定义、Reset/复制/主机名/Escape 细节、回归 | PM 已写入 spec(Existing tests are guarded 等 8 个新 requirement);Cloudflare 记录注释为数据,不改;待 QA 复核,待架构师/开发 |
| 开发评审 | 开发 | 14 项:reset 测试需改、图标进 out/ 与 build 副本且哈希一致、窗口选项抽纯模块、CSP 限制(无内联样式串)、共享组件放 src/shared/ui、对话框改 aria-modal 覆盖层、主题仅 CSS、主机名需新增 hosts 列表调用、截图脚本归开发 | PM 已写入 tasks/spec(托盘提示改 Hangar6,Cloudflare 注释不改);待开发复核 |
| QA 复核 | QA | A: spec 内 Existing tests 与 Regression guard 矛盾;B: 基线先于实现;小项:最小尺寸测法 | PM 已改 spec(QA 调整受决定影响的 docs/qa 用例、Baseline snapshot requirement、tasks 0.1、窗口选项测试);待 QA 同意 |
| 开发复核 | 开发 | 同意准入(待 design.md 才开 2.1);要求:基线步骤、放弃确认形式、hosts 桩放共享 setup | PM 已定:放弃确认保持行内两步框(设计稿为同一页内的方框,不是弹层);hosts 桩属 Run 页主机卡片例外;基线为 tasks 0.1;design.md 待架构师 |
| 架构师评审 | 架构师 | design.md 已写;可行;A1 阻塞(设计稿含非文档段 IP,gitleaks 规则与卫生测试会失败)、A2 文字以代码为准、A3 测试范围、A4 图标单份、A5 复制按钮、A6 弹窗范围、A7 托盘、A8 扫描范围 | PM 已写 spec "Rulings on architect review"、tasks 0.2、2.1;待架构师准入表态 |
| 架构师准入 | 架构师 | 同意进入开发;B1 样式检查不得因样式缺失而通过;B2 lint/边界检查扩展到 src/shared/ui | 同意;B1/B2 PM 已写入 spec(Verification method)与 tasks 1.2;design.md 已同步 |
| QA 同意 | QA | 同意进入开发;基线已采集:docs/qa/ui-redesign/baseline/ 94 个快照,两次采集逐字节相同,src 哈希 368d8a65…,早于任何重设计修改 | 同意 |
| 准入 | PM | QA、架构师、开发三方均已明确同意并记录,无未关闭意见,questions.md 无未答问题,基线已确认 | 准入开发(2026-12-19) |
| 开发完成 | 开发 | 0.2-3.5、4.2、4.3 完成;tsc/eslint/vitest 538 通过/scan/build/smoke/package 正常;52 张截图;未验证:真实窗口剪贴板、打包应用启动、系统主题切换、900x600、Dock 图标观感。提出 A-F 六个裁定 | PM 已裁定并写入 spec(png 跳过、探测 Esc、步骤序号、按钮顺序;配置页由 QA 对照);待 QA 审核和架构师审核 |
| D1 | 架构师 | 主机密钥弹窗确认失败后焦点落到 body,Tab/Esc 失效(Dialog 每次渲染后只在焦点在容器上时才补救);建议:焦点不在弹窗内就移入第一个控件,并补测试 | 阻塞;已分派开发 |
| D2 | 架构师 | 指纹已变更警告条用 warning 色,设计稿为 error 色 | 非阻塞;分派开发改为 error 色,QA 对照确认 |
| 架构师审核 | 架构师 | 其余项符合 design.md;同意卫生测试跳过 png;图标打包 CFBundleIconFile 已核对,关闭"未验证" | D1 修复后复核 |
| D1/D2 修复 | 开发 | Dialog 焦点补救改为焦点不在弹窗内即移入;变更警告改 error 色;vitest 540 通过、tsc/eslint/build/scan 通过;smoke/package/capture 未重跑 | 待架构师复核 D1/D2;已请开发重跑 smoke/package/capture |
| 架构师复核 | 架构师 | D1、D2 已关闭,无遗留缺陷(读代码) | 通过 |
| QA 审核(第一轮) | QA | 无 S1/S2;D-UIR-B1 配置页与设计稿差异(两列、等宽值、未确认卡片强调与按钮位置、添加服务按钮间距) S3;D-UIR-B2 锁屏 Forgot 链接应居中 S3;D-UIR-A1 import-boundary.ts 不在允许清单 S3;O1 复制名 Copy stored fingerprint;O2 QA 假对象与 CR-TC-092 调整;O3 UI-TC-049 在新代码 5 次中 2 次失败(测量中) | 已登记;B1/B2 分派开发;A1/O1/O2 PM 已写入 spec(Rulings on QA review);O3 待 QA 结论 |
| B1/B2 修复 | 开发 | 配置页两列/等宽/命令卡片头部主按钮与强调/按钮间距;锁屏链接居中;全套命令通过(vitest 540);UI-TC-049:探测中本就没有 Reject,测试需等待 findByRole | 待 QA 在最终代码上复核;O3 判定为测试时序,待 QA 确认 |
| QA 审核(第二轮) | QA | 快照 75e97105b3e1:B1/B2 关闭;D-UIR-B3 服务卡片三个命令字段应单列(S3);O3 判为测试时序(QA 已让两用例等待 Reject);O4 命令卡片内按钮在命令块之前,问是否接受 | O4 PM 接受(写入 spec 第二轮裁定);B3 分派开发;待 QA 复核 |
| B3 修复 | 开发 | 服务卡片三个命令字段改单列;全套命令通过(vitest 540) | 待 QA 复核 |
| QA 最终 | QA | 通过,快照 10a561b6ea84;B1/B2/B3 已在真实窗口复核;无未关闭缺陷。未做:人工项与未采集状态(见 docs/qa/ui-redesign/test-report.md) | 通过 |
| 最终 | PM | QA 与架构师均通过(架构师最后一次复核在 D1/D2;之后仅有 B1-B3 版式修改,未再请架构师复核),无未关闭意见;questions.md 无待答 | 通知负责人 |
