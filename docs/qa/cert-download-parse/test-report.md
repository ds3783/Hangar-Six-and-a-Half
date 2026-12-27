# cert-download-parse 测试报告 (2026-12-26)

## 结论: 不通过 (NOT PASSED)

下载解析和链校验的场景都成立。有 1 个未关闭缺陷 (D1, S3, 只影响出错时的提示)。

返回形状和证书链没有用真实的 Namecheap 响应验证过。

## 快照
src `816a89c30e3b08ee`, test `d094179a67c23a43`, scripts `71c4fabc8938ac50`, 合并 `2f61443df9f66c30`, snap id `e866e4d208f1`, 开始与结束一致。

## 缺陷

### D1 (S3) 条目里没有证书时, 提示里的元素名被打码
- 复现: `tests/CDP.test.ts` E1c "entry without a certificate"。响应有 `CaCertificates`, 但条目里没有证书。
- 预期: spec "the step SHALL fail with an error naming the missing element"。
- 实际: `response lacks element [REDACTED] (under CertificateDetails: Certificates; under Certificates: Certificate, CaCertificates)`。
- 原因: 路径 `CertificateDetails/Certificates/CaCertificates/Certificate/Certificate` 有 70 个字符, 全在 base64 字符集内, 被 "64 个以上连续 base64 打码" 规则替换。
- 影响: 如果真实响应的条目是另一种形状, 运行步骤上看不出缺的是什么。
- 其他两种情况 (没有容器, 容器为空) 提示正常。
- 证据: `evidence/cases.log`。

## 用例
| 用例 | 结果 | 执行内容 |
|---|---|---|
| N1 嵌套中间证书 | 通过 | 1 至 3 张中间证书, CRLF |
| N2 下载失败后重试 | 通过 | 失败时无证书入库; retry step 后 DONE; reissue 只发 1 次。旧解析器用缺容器的响应模拟 |
| E1 没有中间证书 | 见 D1 | 无容器、空容器、条目无证书、子元素为空、一好一空: 都失败; 解析器原始错误里无证书内容 |
| N3 末尾交叉签名 | 通过 | 接受, 完整链保留该证书 |
| E2 无锚点 | 通过 | 拒绝, 含内置根列表 |
| E3 断链 | 通过 | 拒绝, 含锚点之后断链 |
| E4 锚点之后过期 | 通过 | 拒绝 |
| B1 锚点位置 / B2 伪造锚点 | 通过 | |
| R1 其他校验与回归 | 通过 | 见下 |
| O1 旧形状 | 观察 | 旧容器、直接文本条目都能读 (spec 未规定) |

结果: 18 个用例 17 通过, 1 失败 (D1)。变异对照 5 个都被发现 (`evidence/mut-*.log`)。

## 门禁与回归
- `npm test` 58 个文件 916 个测试通过; lint、typecheck、build、scan、smoke 退出 0; gitleaks docs/qa 无发现。
- 旧套件相对 zone-id-editable 复核轮的新增失败 3 个, 都是预期改动:
  - crA CR-TC-001: fixture 占位符改名。已适配 (`tests/adapted/crA-fixtures.test.ts`, 6/6 通过)。
  - crA CR-TC-003: fixture 的 XML 注释里写了来源 (`github.com`, `ssl.go`)。判定: 是设计要求的来源标注, 不是 fixture 数据, 不算缺陷; 适配副本扫描前去掉注释。
  - UA5-R-04: 要求 `namecheap.ts` 与旧基线逐字节一致; 本变更就是改它。

## 未执行
- SKIPPED (manual): 真实 Namecheap 响应与证书链; 打包应用上的人工操作。
- 未跑: package、capture、Electron (本变更无界面改动)。

## 复核 (2026-12-26): 通过

快照 src `c21ae6ece551ada5`, test `9318a37dd43e6a33`, scripts `71c4fabc8938ac50`, 合并 `bb47af1ef17ab74b`, snap id `3468d1e4d1ac`, 开始与结束一致。脚本 `tests/CDP-retest-r1.sh`, 日志 `evidence/r1/`。

- D1 关闭: 提示现为 `response lacks element CertificateDetails/Certificates/CaCertificates/Certificate > Certificate (...)`, 步骤上完整可见。CDP 用例 18/18。
- `npm test` 917 通过; lint、typecheck、build、scan 退出 0。
- 本轮未重跑: smoke、旧 QA 套件、变异对照。
