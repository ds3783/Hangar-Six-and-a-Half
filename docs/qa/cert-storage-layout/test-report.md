# 复审 r1 [CSL 2026-12-27]

结论:**不通过**。D-CSL-1 到 5 全部关闭;修复带来 1 个新缺陷 D-CSL-6(S3)。范围按 docs/qa/qa-scope.md。快照 src 60b7e2ec3450c871,test 1f087cf3dd29a641,src+test+scripts 78e8b80b9c4a833a,开始与结束一致。证据 `evidence/r1/`。

| 项 | 结果 | 证据 |
|---|---|---|
| D-CSL-1 | 关闭:配置、各层目录不可读时报该路径,其余转换,修复权限后重试完成 | fail.log R-D1 |
| D-CSL-2 | 关闭:只有凭据失败时发提醒(产品裁定 item 不含凭据名) | remind-temp.log |
| D-CSL-3 | 关闭:失败项 cert 显示在状态栏 | fail.log E3、rd3.log |
| D-CSL-4 | 关闭:报 privkey.enc | fail.log E1(16 种通过) |
| D-CSL-5 | 关闭:中断一次后无临时副本残留 | remind-temp.log L1 |
| 相关项目测试 | 10 个文件 179 通过 | project-related.log、project-ui.log |

## D-CSL-6(S3):只有旧目录删不掉时,到期提醒照发,主机可删除

- 违反:"A file cannot be converted":any item cannot be converted → no certificate action, no expiry reminder, no host removal;spec 写明 item 指旧布局的文件或文件夹。
- 复现:旧数据里建 `cert/locked/empty/`,`cert/locked` 权限 500,证书快到期,解锁;新建一台无部署记录的主机并删除。
- 预期:不发提醒,删除被拒。
- 实际:失败项 `cert`,证书动作返回 NOT_CONVERTED,但发了到期提醒,主机删除成功。
- 原因:design 5.1 改为"旧布局还有源文件"时才停提醒和删除,与 spec 不一致。
- 用户影响:触发条件少见;此时数据已全部转换。改 spec 或改代码均可关闭。
- 证据:`evidence/r1/rd3.log`。

---

# 首轮(修复前)

# cert-storage-layout 测试报告 [CSL 2026-12-27]

## 结论:不通过

正常升级、中断后续做、恢复备份、删除或损坏证书文件、重置都符合 spec。有 5 个未关闭缺陷(S2 2 个,S3 3 个)。

快照(开始与结束一致):src da5ef2e4630ddd5a,test db482ecdea91ccf1,scripts 1528368a86e94c43,src+test+scripts c1d4d8007e9903cc,snap 639d60da227f。旧代码 src 93e7776ef52964e5。

## 缺陷

### D-CSL-1(S2):配置文件读不了,或 cert/ 下某个目录列不出来时,什么都不转换,状态栏也不报路径

- 违反:"any item cannot be converted → … the status bar reports its relative path"。
- 复现:旧数据里对 `cert/config.json` 执行 chmod 000(对 `cert/runs`、`cert/certs`、域目录、版本目录也一样),解锁。
- 预期:状态栏列出该相对路径,其他项照常转换。
- 实际:`upgradeFailedItems` 为空,状态栏无提示,所有项都没转换,证书工具一直提示 "not converted yet"。原因只写在进程控制台输出里。文件本身没有改动。
- 证据:`evidence/qa-all.log`(E1 "configuration unreadable"、E2 五种)。

### D-CSL-2(S2):只有一个凭据转换失败时,到期提醒也停了

- 违反:tool-secrets "Expiry reminders while not converted"(Scenario: Reminder during failed conversion → the expiry reminder is still shown)。cert-storage 的 "no expiry reminder" 写在 "A file cannot be converted" 下,凭据不是文件。
- 复现:证书 5 天后到期,旧密钥名 `namecheapApiKey` 转换时钥匙串写入失败,解锁。
- 预期:发到期提醒。
- 实际:不发。改动前的代码同一场景发 "Certificate expires in 4 days"。开发把对应的项目测试改成了相反的断言。
- 证据:`evidence/reminder-credential.log`。
- 需产品确认:如果本意是 "any item" 也包括凭据,应改 spec 写明取代 tool-secrets 那一条,本条随之关闭。

### D-CSL-3(S3):相对路径不含 "/" 的失败项不出现在状态栏

- 违反:"the status bar reports its relative path"。这是开发记录的第 1 处偏离,确实会漏。
- 复现:`cert/locked/empty/` 空目录,`cert/locked` 权限 500,解锁。旧目录删不掉,失败项是 `cert`。
- 预期:状态栏含 `cert`。
- 实际:只有通用句子,没有路径。触发条件少见。
- 证据:`evidence/qa-all.log`(E3 `failed=["cert"] shown=[]`,S4)。

### D-CSL-4(S3):旧私钥文件读不了时,状态栏报的是 meta.json

- 违反:"its old file is kept, the status bar reports its relative path"。
- 复现:版本目录里 `privkey.enc` chmod 000,解锁。
- 实际:报 `cert/certs/<id>/<版本>/meta.json`,这个文件是好的。修好权限后重试能完成(E7)。
- 证据:`evidence/qa-all.log`(E1 "version key unreadable")。

### D-CSL-5(S3):移动旧私钥时中断,`old-private-keys/` 留下一份临时副本,之后不会删除

- 违反:"Afterwards they are deleted in the same cases as before"。
- 复现:在把 `<run>.runkey.enc` 临时文件改名前中断;再解锁,放弃该运行,锁定再解锁。
- 实际:`old-private-keys/.<12位十六进制>.tmp` 仍在(内容是加密的私钥)。只有重置能删掉。解锁时只清理 `certificates/` 和 `reissue-runs/` 的临时文件。版本私钥同样如此。
- 证据:`evidence/temp-key.log`,`evidence/crash-single.log`(leftover temp files)。

## 用例结果(`test-cases.md`)

| 用例 | 结果 | 证据 |
|---|---|---|
| N1-N6 升级、未知文件、certificates/ 只有证书 | 通过 | qa-all.log |
| N7-N9 明文旧数据;每一次写、改名、删除处中断(54 处和 32 处) | 通过(临时副本见 D-CSL-5) | qa-all.log |
| N10 连续两次中断,1486 组;N11 带重名版本,单次 33 处、两次 537 组 | 通过 | crash-pairs.log |
| E1 各类源文件损坏或读不了(16 种) | **不通过** 2 种(D-CSL-1、D-CSL-4),14 种通过 | qa-all.log |
| E2、E3 | **不通过**(D-CSL-1、D-CSL-3) | qa-all.log |
| E4-E7 超过 5 个失败、提醒与删主机、重试 | 通过 | qa-all.log |
| R1-R8 恢复备份 | 通过 | qa-all.log |
| D1-D4 证书目录删除、最新文件删除、损坏 | 通过 | qa-all.log |
| Z 重置(旧、新、半转换 4 处、失败、恢复后)、W1 | 通过 | qa-all.log |
| S1-S5 状态栏文字 | S4 **不通过**(D-CSL-3) | qa-all.log |
| M 只有凭据失败时的提醒 | **不通过**(D-CSL-2) | reminder-credential.log |
| L1 临时副本 | **不通过**(D-CSL-5) | temp-key.log |
| EL 真实 Electron:旧版本写数据、新版本升级、失败状态栏、重置、删除 certificates/(假钥匙串、临时 userData) | 14 项 0 失败,18 张截图,看过其中 4 张 | electron.log、screens/ |
| 变异对照 23 个 | 全部被发现(M14 由补充的 W1 发现) | mutation.log |
| user-csr 用例(按新布局改路径的副本) | 通过:main 62、old 26,其余在首次合跑中通过 | csr-adapted.log、csr-main-adapted.log、csr-old-adapted.log |
| 门禁 | npm test 964 通过;lint、typecheck、build、scan、gitleaks docs/qa 通过 | gate-*.log |

## 开发的两处偏离和改过的测试

- 状态栏只列含 "/" 的项:不通过,见 D-CSL-3。
- 旧目录有未知文件时删除 index.json:通过,未知文件原样保留(N5)。
- 改过的项目测试:删掉的 index.json 两条、无 meta.json 目录、旧配置损坏、两个旧目录合并,对应行为已取消或有新测试。"未转换时仍发提醒" 被反转,见 D-CSL-2。

## NOT ASSERTED(spec 未规定)

- 没有存证书时页面只是不显示证书卡片,没有 "未存证书" 的文字(与改动前一致)。
- 最新证书损坏时,删任何主机(含非部署目标)和开始重签都报错。改动前代码删主机同样报错。
- 恢复出的不同内容版本改名为 `<时间>x`,按文件名排在原版本之后。如果它与最新版本同一秒,页面和 Deploy 用的是恢复出的那份(current 标记不变)。实际很难出现。
- 升级后做过一次重签,再恢复旧备份,配置一定不同(当前证书 id 变了),工具会停到删掉一份配置为止。符合 spec,但主人应知道。
- 中断后 userData 根目录可能留下加密的临时文件。

## 未执行

- 除 user-csr 以外的更早 QA 套件:依赖旧目录布局,未改写、未运行。
- smoke、package、capture:scripts 未改。
- 真实主机、真实钥匙串、真实数据目录:按要求不碰。
