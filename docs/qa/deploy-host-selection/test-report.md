# deploy-host-selection 测试报告（实施后审核）

**结论：通过。** 缺陷 0 个。日期 2026-12-27。

## 快照

与开发交付一致，审核结束前复算未变。src `ae64c8ce5e4dc911`，test `522cdc2223fcfb2a`，src + test + scripts `3a5f8984558cceda`。在副本目录中执行，使用临时数据目录、假 safeStorage、假 SSH。

## 执行结果

| 项目 | 结果 | 证据 |
|---|---|---|
| 项目测试 `TZ=UTC npm test` | 65 个文件 1296 个测试通过，退出码 0 | evidence/npm-test.log |
| `npm run typecheck`、`npm run lint` | 退出码 0 | evidence/gates.log |
| QA 场景 `tests/DHS.test.tsx` | 20 个测试通过，退出码 0 | evidence/scenarios.log |
| 截图对比（看图） | 6 个状态 × 明暗 12 张与设计稿一致；20 台主机 4 张按钮可见 | evidence/screens/ |

## specs 场景对应

| 场景 | 用例 | 结果 |
|---|---|---|
| Open | DHS-01 | 通过 |
| Cancel | DHS-02 | 通过 |
| Host that is not a target | DHS-03 | 通过 |
| No deployment target | DHS-04 | 通过 |
| Hosts or settings cannot be read | DHS-05（两个文件各一次） | 通过 |
| All ready / Opened again | DHS-06 | 通过 |
| Some not ready | DHS-07、07b | 通过 |
| Select all / Deselect all | DHS-08、07b | 通过 |
| None selected | DHS-07/08 | 通过 |
| None ready | DHS-09 | 通过 |
| One of three / Result kept | DHS-10 | 通过 |
| Pressed twice / Waiting for the answer | DHS-11 | 通过 |
| Many hosts | DHS-21（看开发截图） | 通过，见下方限制 |
| Request names a host with unconfirmed commands | DHS-12 | 通过 |
| Request that names no valid host | DHS-13 | 通过 |
| App quits during a deployment | DHS-14（一次中断） | 通过 |
| An earlier result of an unselected host | DHS-15 | 通过 |
| Completed in two deployments / A target left out | DHS-16 | 通过 |
| Another host is incomplete | DHS-17 | 通过 |
| A processed host is incomplete | DHS-18 | 通过 |
| Newer certificate | DHS-19 | 通过 |
| Retry | DHS-20 | 通过 |
| Host that is no longer a target | DHS-23 | 通过 |

附加（不是 specs 场景）：DHS-24，取消后焦点回到卡片的 Deploy 按钮；部署受理后该按钮为禁用状态，焦点落到内容区。通过。

## 设计稿对比

弹窗的布局、文字、状态与 `docs/design/run/RunDeploySelect*.html` 导出的图一致（Select、Some、None、Warnings、NotReady、Refused，各明暗两张）。弹窗在 1100x720 下的位置和尺寸与设计稿相同。

剩余差异，不算缺陷：
- 示例主机地址不同。
- 弹窗后面的页面没有滚动到 Stored certificate 卡片的位置（开发已在 review.md 列出）。
- 弹窗后面的文件选择按钮是系统控件，截图机器上显示中文。

## 限制（未验证）

- 按负责人定的范围，没有启动真实应用，打包、启动检查、截图沿用开发的结果。
- 20 台主机：截图中“Cancel”“Deploy”可见，列表在弹窗内被截断，样式里列表设置了 `overflow: auto`；QA 没有实际滚动操作过。
- 没有连接真实主机，没有访问系统钥匙串。
- 按范围没有做变异检查，没有重跑旧的 QA 用例。
