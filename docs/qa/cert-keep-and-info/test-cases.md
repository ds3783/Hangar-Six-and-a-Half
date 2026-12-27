# cert-keep-and-info 测试用例

| 编号 | 类别 | spec 场景 | 检查内容 |
|---|---|---|---|
| CK-01 | 正常 | New certificate | 存入新证书后该域名只剩 1 个文件,其他域名文件字节不变 |
| CK-02 | 异常 | Reissue fails before storage | 重签在保存前失败,原文件字节不变 |
| CK-03 | 边界 | Stored during a deployment | 部署中连续两次重签;两台主机照常完成,结束后只剩最新;提醒仍按旧到期日 |
| CK-04 | 正常 | Deploy again | 全部部署成功后再部署:重新发到主机,无 Namecheap/Cloudflare 请求,文件保留 |
| CK-05 | 边界 | Reissued, not yet deployed / Partly deployed | 未部署、部分部署:按旧到期日并提示部署;全部部署后按新到期日 |
| CK-06 | 异常 | Stored file deleted | 手工删文件后不提醒(删除过旧版本前后各一次) |
| CK-07 | 异常 | Removal fails | 文件系统拒绝删除(chflags uchg):运行成功、只列最新、记警告,下次保存时删掉 |
| CK-08 | 异常(唯一一次中断) | An older version that cannot be removed(应用提前退出) | 删除未执行后重启:只列最新,下次保存时删掉。用"删除步骤不执行"模拟 |
| 项目测试 test/ui/cert.test.tsx | 正常 | Details | 页面显示域名、签发日、到期日、保存日、证书 id |
| npm test | 回归 | 全部 | 项目测试 |

脚本:tests/CK-scenarios.test.ts
