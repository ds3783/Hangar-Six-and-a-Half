| Who | Content | Status |
|-----|---------|--------|
| 产品 | 按负责人 2026-12-27 的要求起草;questions.md 两个问题待答;请架构师补 design | 待评审 |
| 架构师 | design.md 完成(覆盖 Q2 两种答案);不同意进入开发:Q1、Q2 未答,spec 有缺口 | 待负责人回答 |
| 架构师 | spec 缺口 2、3、4(旧运行、输入含私钥、mode 字段) | 已补 spec、tasks,待架构师确认 |
| 架构师 | spec 缺口 1(按 Q2 答案写) | 待负责人回答后补 |
| 架构师 | Q2 倾向 b | questions.md 建议已改 |
| 负责人 | "删掉把 改好后需要重新签发":删私钥路径字段;改好后重新 reissue | 已写入 questions、spec、tasks |
| 架构师 | 缺口 1(按 a):拒绝部署应用生成私钥的旧证书 | 已补 spec,待架构师确认 |
| 架构师 | 缺口 1-4 全部关闭,design 按 Q2=a 改好,同意进入开发 | 关闭 |
| QA | 不同意。阻塞 1:请求结果未知的旧运行,spec 未写明 | 产品:沿用现有"查是否已替换"规则,已写 spec 和场景;待架构师改 design、QA 确认 |
| QA | 一般 2:输入被拒时不创建 run | 已写 spec,待 QA 确认 |
| QA | 一般 3:key-unreadable 运行 spec 与 design 不一致 | spec 对齐 design(只能放弃),待 QA 确认 |
| 开发 | 同意进入开发 | 已记 |
| 开发 | 1:key-unreadable 运行需在主进程显式拒绝 resume | 按此实现 |
| 开发 | 2:已受理旧运行的提示应写明私钥未保存、需用自己的 CSR 重新 reissue | 已改 spec,架构师知悉 |
| 开发 | 3:test/helpers 非增量修改,docs/qa 旧套件需适配 | 已告知 QA |
| 开发 | 4:README、scripts/capture/fixtures.cjs 缺任务;5:2.5 与 2.3、2.4 重叠 | 已加 2.6;重叠一起实现 |
| 架构师 | design 第 3 节按 spec 改(结果未知的旧运行保留"再次检查",不重发),仍同意进入开发 | 关闭;开发通知时转告 |
| QA | 复审通过,同意进入开发;design 第 3 节已由架构师对齐 | 关闭 |
| 产品 | 准入:三方同意,无未关闭意见,无待答问题。开发通知在 safestorage-async 的 QA 审核结束后发出 | 准入 |
| 架构师 | design 已对齐开发补充,仍同意进入开发 | 关闭 |
| 产品 | 去弃用警告已通过审核,通知开发实施本变更 | 开发中 |
| 开发 | tasks 2.1–2.6 完成,快照 all 226d3d251a53ce68;vitest 942 等通过(开发报告);EC 匹配路径无测试,Namecheap 是否接受 EC 未验证,真实主机部署未验证 | 待 QA、架构师审核 |
| 架构师 | 代码审核通过,无阻塞项 | 关闭 |
| 架构师 | 低:建议补 EC 匹配成功路径测试 | 待 QA 结果回来后与其缺陷一并处理 |
| QA | 代码审核不通过(报告 docs/qa/user-csr/test-report.md) | 待修复 |
| QA | D-CSR-1(S2):CSR 正文里 base64 的 "=" 之后拼入的内容(含私钥正文)被接受、发给 Namecheap 并存进 run 文件 | 派开发修复,QA 复核 |
| QA | D-CSR-2(S2):旧配置 keyPath 与 certPath 相同时,部署用只含证书的内容覆盖含私钥的文件 | spec 已补场景(拒绝部署);请架构师定做法,再派开发 |
| 架构师 | D-CSR-2 做法:上传前检查证书路径和 .hangar-bak 是否含 PRIVATE KEY 标记,含或查不了就拒绝(design 4.1);DER/PKCS#12 私钥检测不到 | 已补 spec、tasks,派开发 |
| 开发 | D-CSR-1、D-CSR-2 已修复(tasks 2.7、2.8),快照 src+test+scripts d7ac3aecef8d83ad;vitest 949 通过(开发报告);真实主机未验证 | 待 QA 复核、架构师复核 |
| 架构师 | 复核 D-CSR-1、D-CSR-2 的实现通过,无阻塞项(只读代码和测试,未运行) | 关闭;两缺陷等 QA 复核 |
| QA | 复核通过,D-CSR-1、D-CSR-2 关闭(快照 d7ac3aecef8d83ad;vitest 949 等,见测试报告) | 关闭 |
| 产品 | 架构师、QA 均通过,无未关闭意见、无待答问题;通知负责人本地测试 | 待负责人测试 |
