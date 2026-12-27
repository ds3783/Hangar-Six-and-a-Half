# Review log: ui-adjustments-3

| # | Raised by | Content | Status |
|---|---|---|---|
| 起草 | PM | 负责人:Deployment targets 作为 Certificates 页的独立 tab | 待架构师 design.md、QA、开发评审 |
| 开发评审 | 开发 | 同意进入开发(待指令);建议共享草稿(同一组件实例按 prop 显示不同区块);保存/stale 等在两标签都出现;受影响测试与截图清单;QA 用例需 QA 更新 | PM 已写入 spec(Rulings on developer review);待架构师确认机制、QA |
| 架构师评审 | 架构师 | design.md 已写,可行,仅改 Page.tsx;H1 保存整份草稿(改场景);H2 跨标签错误提示措辞;H3 切到 Run 丢弃未保存修改(现状) | PM 已写入 spec(Rulings on architect review、改 Save from either tab 场景);待架构师准入表态 |
| 架构师准入 | 架构师 | 同意进入开发,H1-H3 关闭,design.md 与 spec 一致 | 同意 |
| QA 评审 | QA | 基线已采(docs/qa/ui-adjustments-3/baseline/ 91 份);阻塞 1 保存与错误归属、2 切换草稿机制;3-8 细则;旧用例清单 | 1、2 已由架构师评审裁定写入 spec;3-8 PM 已写入 spec(Rulings on QA review);待 QA 复核 |
| QA 同意 | QA | 同意进入开发;基线 docs/qa/ui-adjustments-3/baseline/ | 同意 |
| 准入 | PM | QA、架构师、开发三方均明确同意并记录,无未关闭意见,questions.md 无待答,基线已采集 | 准入开发(2026-12-19) |
| 开发完成 | 开发 | 三标签实现(共享 ConfigPanel);vitest 572 通过,tsc/eslint/build/smoke/scan 正常;54 张截图;未验证 900x600 标签是否换行 | 待 QA 与架构师审核 |
| 架构师审核 | 架构师 | 通过,无缺陷(只读代码) | 通过 |
| QA 最终 | QA | 通过,快照 c23732fa13af,缺陷 0;未断言:键盘行为只与前两标签比较、提示/横幅相对位置、保存按钮位置;人工:观感 | 通过 |
| 最终 | PM | QA 与架构师均通过,无未关闭意见 | 通过(与 ui-adjustments-4 完成后一并通知负责人) |
