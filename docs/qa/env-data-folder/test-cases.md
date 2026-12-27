# env-data-folder 测试用例

| 编号 | 类别 | spec 场景 | 检查内容 |
|---|---|---|---|
| EDF-01/02,项目测试 test/window-security.test.ts | 正常 | Development run / Packaged app | 未打包用 hangar6-dev,打包用 hangar6;主进程实际设置的目录(假 Electron) |
| EDF-03 | 正常 | Older data | 旧数据解锁后完成转换,记录版本 1 |
| EDF-04 | 正常 | Current data | 不运行任何转换 |
| EDF-05 | 异常 | Upgrade not completed(转换失败) | 能解锁,不记录;下次重试成功后记录 |
| EDF-06 | 异常 | Upgrade not completed(检查报错) | 配置文件无读权限:同上 |
| EDF-07 | 异常 | Upgrade not completed(目录无法列出) | 不记录 |
| EDF-08 | 边界 | Upgrade not completed(步骤被跳过) | 密钥被占用时解锁:不记录;释放后记录 |
| EDF-09 | 边界 | Older data(首次设置密码) | 未加密旧数据在设置密码时升级并记录 |
| EDF-10 | 边界 | Unexpected recorded value(无效) | 0、-1、1.5、"1"、null、{}、[] 均能解锁,按未记录处理 |
| EDF-11 | 边界 | Unexpected recorded value(更高) | 9 保持不变 |

脚本:tests/EDF-scenarios.test.ts
