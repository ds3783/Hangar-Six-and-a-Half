# collapse-host-steps 测试报告（实施后审核）

**结论：通过（功能场景）。** 缺陷 0 个。日期 2026-12-27。

**本结论不包含设计稿对比。** 任务 1.2 的截图对比没有做（截图命令被拦截，等负责人决定）。spec 中“Layout SHALL be that of RunDeployFailed / RunHostExpanded”这一条**未验证**。QA 没有运行截图脚本，也没有用别的办法代替。

## 快照

与开发交付一致，测试后复算未变：src `f73062735e3c3b50`，test `b1bfd8c5b8ce262f`，src + test + scripts `eba83b0c5af7843a`。在副本目录中执行，使用临时数据目录、假 safeStorage、假 SSH。

## 执行结果

| 项目 | 结果 | 证据 |
|---|---|---|
| 项目测试 `TZ=UTC npm test` | 66 个文件 1302 个测试通过，退出码 0 | evidence/npm-test.log |
| `npm run typecheck`、`npm run lint` | 退出码 0 | evidence/gates.log |
| QA 场景 `tests/CHS.test.tsx` | 12 个测试通过，退出码 0 | evidence/scenarios.log |
| 任务 1.3 文档 | `docs/design/README.md` 已无 “Not in the app yet”；`docs/design-prompt.md` 的 “Hosts” 条目描述了收起行为 | 文本检索 |

## specs 场景对应

| 场景 | 用例 | 结果 |
|---|---|---|
| Default | CHS-01 | 通过 |
| Open and close | CHS-02 | 通过 |
| Progress arrives | CHS-03 | 通过 |
| Host deployed again | CHS-04 | 通过 |
| Tab opened again | CHS-05 | 通过 |
| Failed host | CHS-06 | 通过 |
| Button pressed | CHS-07 | 通过 |
| Not deployed | CHS-08 | 通过 |
| Failed before the first step | CHS-09 | 通过 |
| Keyboard | CHS-10 | **部分验证**，见下 |

附加：CHS-11，打开的主机在换了新版本证书后仍保持打开，通过。

## 限制（未验证）

- 设计稿对比（见上）。
- Keyboard：确认了摘要行是原生按钮、可获得焦点、报告展开状态、点击后焦点不动、名称含主机名和结果。没有真实按 Enter、空格。
- 按负责人定的范围，没有启动真实应用；构建、打包、启动检查沿用开发的结果。
- 没有连接真实主机，没有访问系统钥匙串。
