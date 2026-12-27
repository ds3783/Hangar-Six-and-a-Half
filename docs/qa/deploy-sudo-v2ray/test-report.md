# deploy-sudo-v2ray 测试报告 [DSV 2026-12-27]

## 结论:通过

无缺陷。快照 src 4a263b26293fc4c1,test b4390865262bb251,src+test+scripts ef6a857796abe116,开始与结束一致。范围按 docs/qa/qa-scope.md。

| 项 | 结果 | 证据 |
|---|---|---|
| S1-S7:root 写入、复合命令、回滚、私钥检查、拿不到 root(要密码、未安装、不允许)、开关关闭、nginx 加 v2ray | 通过 | evidence/scenarios.log |
| C1-C4:默认关、按上次确认值重新确认、两台主机互不影响 | 通过 | evidence/scenarios.log |
| V1:添加 v2ray 的默认命令 | 通过(项目测试) | evidence/npm-test-2.log |
| npm test | 1226 通过(第 2、3 次);第 1 次 1 个失败 | evidence/npm-test*.log |

第 1 次 npm test 失败的是 test/ui/password-field.test.tsx "spell checking and automatic correction are off while text is shown"(spellcheck 属性读到 null)。单独跑 3 次、全量再跑 2 次都通过。与本次改动的场景无关;是间歇失败,请开发留意。

未验证:真实主机上的 sudo 和 v2ray(含单元名);root 下写出的文件实际属主(本机用目录权限加假 sudo 模拟,不是真 root)。
