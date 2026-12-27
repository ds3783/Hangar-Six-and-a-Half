# Review log: ui-adjustments-4

| # | Raised by | Content | Status |
|---|---|---|---|
| 起草 | PM | 负责人:hosts 管理放到 Deployment targets 页面,不在 Settings 单独一页 | 待架构师 design.md、QA、开发评审;实现排在 ui-adjustments-3 通过之后 |
| 开发评审 | 开发 | 同意进入开发(待 ui-adjustments-3 验收与指令);4 点:共享位置、状态栏消息、删主机时草稿、无工具兜底;受影响测试与截图清单 | PM 已写入 spec(Rulings on developer review);位置待架构师确认 |
| QA 评审 | QA | 阻塞 1 无工具兜底、2 删主机后的草稿与存储配置、3 增改主机后草稿/确认状态/即时写入;4-10 细则;旧用例清单(12 个 QA 文件) | PM 已写入 spec(Rulings on QA review)、tasks 1.4 补文档更新;待 QA 复核 |
| 架构师评审 | 架构师 | design.md 已写,可行;J1 删主机后部署卡消失并提示;J2 状态栏回调(壳与工具页约定);J3 共享位置与新规则;J4 主机表单仅在该标签存在 | PM 已写入 spec(Rulings on architect review)、tasks 1.1、proposal 范围;待架构师准入表态 |
| 架构师准入 | 架构师 | 同意进入开发,J1-J4 关闭;提示场景条件收窄为已存储配置里有部署设置的主机 | PM 已改场景 |
| QA 同意 | QA | 同意进入开发;新基线在开发开始前采集并告知 | 同意;待基线确认后下开始指令 |
| 基线与准入 | QA/PM | 基线 docs/qa/ui-adjustments-4/baseline/(102 份,源码哈希 c23732fa13af);补充裁定:仅在未保存草稿里有部署输入的主机,删除后不显示提示 | 准入开发(2026-12-19) |
| 开发完成 | 开发 | 1.1-1.4 完成;摘要不含主机名/地址已核实;vitest 583 通过,tsc/eslint/build/smoke/scan 正常,56 张截图;未验证 900x600 新标签版面 | 待 QA 与架构师审核 |
| K1 | 架构师 | 重新加载配置后,已删除主机的部署目标回到草稿,提示语不实(Page.tsx ConfigPanel 的加载函数不做去除);建议把去除做成函数,主机区回调与加载函数后都用,并补测试(删主机后保存被过期拒绝,重新加载再保存,请求不含该主机且提示消失) | 一般,非阻塞;分派开发 |
| 架构师审核 | 架构师 | 其余项符合 design.md | 通过(K1 修复后无需复核,由 QA 回归覆盖) |
| K1 修复 | 开发 | 新增 withoutGoneHosts,主机回调与 load 都用;新测试(STALE 后 Reload 再保存,请求无该主机,提示消失);vitest 584 通过,tsc/eslint/build/smoke/scan/capture 正常 | 待 QA 在最终快照复核 |
| QA 最终 | QA | 通过,快照 c2bc85cf1d3f,缺陷 0;K1 专项通过;未断言:主机文件读不出时两条同因横幅、状态栏文本带引号、900px 宽主机名断行 | 通过;PM 裁定 3 项均接受(状态栏文本沿用现有带引号写法) |
| 最终 | PM | QA 与架构师均通过,无未关闭意见 | 通知负责人 |
