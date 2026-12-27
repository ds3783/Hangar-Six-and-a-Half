# deploy-sudo-v2ray 测试用例 [DSV 2026-12-27]

依据 `openspec/changes/deploy-sudo-v2ray/specs/deploy-targets/spec.md`。范围按 `docs/qa/qa-scope.md`。
方式:真实的 SshService 连本机进程内 SSH 服务,命令由本机 `/bin/sh` 执行;`sudo`、`id`、`systemctl`、`nginx` 是假脚本;"只有 root 可写"用目录权限 500 加假 sudo 临时放开来模拟。不连真实主机。

| 编号 | 场景 | 类别 | 预期 | 实现 |
|---|---|---|---|---|
| S1 | 开关打开,证书目录只有 root 可写,首次部署和再次部署 | 正常 | 证书写入(644),服务命令执行;每条远程操作都经 sudo,不用 SFTP | DSV-shell |
| S2 | 带引号和 && 的服务命令 | 边界 | 整条以 root 原样执行 | DSV-shell |
| S3 | 状态命令失败、TLS 指纹不符 | 异常 | 恢复旧证书;恢复和重载也经 sudo;首次部署则删除新文件 | DSV-shell |
| S4 | 证书路径文件含私钥 | 异常 | 以 root 检查,拒绝,文件不变 | DSV-shell |
| S5 | sudo 要密码、未安装(含 root 登录)、不允许 | 异常 | 部署失败并给出原因,主机上无任何改动,只发一条命令 | DSV-shell |
| S6 | 开关关闭 | 回归 | 命令不经 sudo,SFTP 上传;只有 root 可写的目录照旧失败 | DSV-shell |
| S7 | nginx 加 v2ray | 正常 | 证书只写一次,两个服务的命令都执行 | DSV-shell |
| C1 | 新主机、旧数据主机默认关 | 正常/回归 | 关;原确认仍有效 | DSV-ipc |
| C2 | 开关与上次确认值不同 | 正常 | 需重新确认,确认文字写明 root;未确认时部署不连主机;旧摘要确认被拒 | DSV-ipc |
| C3 | 拨动后未确认又拨回 | 边界 | 不需重新确认 | DSV-ipc |
| C4 | 一台开一台关 | 边界 | 互不影响 | DSV-ipc |
| V1 | 添加 v2ray | 正常 | 默认命令、无预检、三项可改、用目标的证书路径 | 项目测试 test/ui/cert-tabs、test/cert/config |
