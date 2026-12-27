# startup-icon-and-layout-fixes 测试报告（实施后审核）

**结论：通过，带遗留项。** 缺陷 0 个。日期 2026-12-27。

## 遗留项（未验证，不计为通过；由负责人在本地测试时确认，任务 2.3）

1. `npm run dev` 启动时，Dock 里没有出现 Electron 图标（macOS 缓存图标，可能要先重启 Dock）。
2. 打包应用启动时，Dock 里只出现应用图标。
3. 触控板滚到底后回弹时，状态栏下方没有空白。
4. 同时留意：开发运行时是否弹出钥匙串授权提示（`review.md` 第 10 条记录为未验证）。

## 快照

src `ffe9bdb08f914098`，test `f91a9e4c8d08b653`，scripts `45c1775698fe2e6b`，合计 `6bea854b8ad750c5`。与第一次审核相比只有 `scripts/capture/` 变化。在副本目录中执行。

## 执行结果

| 项目 | 结果 | 证据 |
|---|---|---|
| 项目测试 `TZ=UTC npm test`（新快照重跑） | 67 个文件 1305 个测试通过，退出码 0 | evidence/recheck.log |
| `npm run typecheck`、`npm run lint`（新快照重跑） | 退出码 0 | evidence/recheck.log |
| QA 场景 `tests/SIL.test.tsx`（src 未变，未重跑） | 2 个通过，退出码 0 | evidence/scenarios.log |
| 副本中执行 `npm run predev` 两次（首个快照） | 占位图标被换成应用图标；第二次不写入；`iconutil` 能解出 1024x1024 图片 | evidence/predev.log |
| 核对尺寸记录 | `review.md` 的数字与测量输出一致 | evidence/developer-measure.txt |

## specs 场景对应

| 场景 | 用例 | 结果 |
|---|---|---|
| Development run | SIL-01、SIL-03 | 图标替换脚本通过；Dock 显示为遗留项 1 |
| Packaged app | SIL-02 | 开发核对了打包图标文件；Dock 显示为遗留项 2 |
| Long name and long target at the minimum window width | SIL-04、SIL-05 | 通过（尺寸为开发测量；复制完整值由 QA 执行） |
| Scrolling a long page to its end and beyond | SIL-06 | 滚到底部分通过：Run 和其他 4 页文档 600/600、窗口滚动 0、状态栏底边 600（开发测量）；回弹为遗留项 3 |
| Keyboard focus moves to something below the visible area | SIL-07 | 通过（开发测量）：窗口滚动 0，控件进入可见区域 |
| Minimum window size（无侧边栏页面） | SIL-08 | 通过（开发测量）：设置密码、解锁、重置确认的控件全部可滚到；加载、出错页没有控件 |

## 测量范围的限制

- 焦点用 `focus()` 移动，没有模拟按 Tab 键。
- Settings 只测了 Security 标签页。
- QA 没有启动应用，没有重复打包、启动检查、截图和尺寸测量。
