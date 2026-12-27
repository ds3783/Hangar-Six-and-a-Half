# safestorage-async test report [SSA 2026-12-27]

## 结论:不通过

三个缺陷,都是 S2。都违反这一条:钥匙串调用未返回时发起的操作,结果要和改动前相同。

## Defects

All three need a user action while a key store call has not returned (for example during a Keychain prompt). The key store in every run was an in-memory fake behind the real `safeStorageBackend`.

### D-SSA-1 (S2): a later save or removal of a certificate credential is undone by the earlier save

- Repro: save both the Namecheap key and the Cloudflare token. While the first key store call is pending, save the Cloudflare token again with another value, or remove it. Let the call return.
- Expected: the second value is stored, or the token is removed.
- Actual: the first value is stored. After a removal the token is stored again, although the second reply says "removed".
- Reachable from the page: yes. In real Electron (save, open the Run tab, return, clear the token, save) the token is still set. The same steps with no key store delay remove it.
- Where to look: the `setConfig` handler queues the second credential only after the first one has returned (`for (const change of changes) await applyCredential(...)` in `src/tools/cert/index.ts`), so a later request gets into the queue first.
- Old code: correct (`evidence/oldcode.log`).
- Evidence: `evidence/cases.log` (SSA-ipc, 6 failing), `evidence/electron.log`, `evidence/electron-control.log`, `evidence/electron-2-after-second-save.png`.

### D-SSA-2 (S2): a host password is written back after the host was removed or switched to key authentication

- Repro: while any other save is waiting for the key store, save a password for a host. Then remove that host, or change it to key authentication. Let the call return.
- Expected: no `host.<id>.password` entry.
- Actual: the entry exists. For a removed host nothing in the app can delete it (only a reset).
- Where to look: `saveHostSecret` in `src/main/core-channels.ts` waits for the delete of the other secret (which is now stuck behind the pending save) before it queues the new secret, so the later delete runs first.
- Old code: correct with the same actions (`evidence/oldcode.log`).
- Evidence: `evidence/cases.log` (SSA-ipc, 2 failing).

### D-SSA-3 (S2): a delete asked for during a pending save fails if the app then locks

- Repro A: a value is stored. Start saving a new value. Delete it. Lock. Let the key store call return.
- Repro B: while a save is pending, remove a host that has a password. Lock. Let the call return.
- Expected: the delete happens, as before the change, where it completed at once.
- Actual: A: the delete fails with LOCKED and the old value stays. B: the host record is removed, the reply is LOCKED, and its password stays with no way to remove it from the app.
- Cause: the delete waits in the same file queue behind the key store call, and reads the file only after the app has locked.
- Old code: correct (`evidence/oldcode.log`).
- Evidence: `evidence/cases.log` (SSA-main 3 failing, SSA-ipc 3 failing).

## Cases

Own cases: 89, of which 75 pass and 14 fail (all 14 are the three defects). Old code: 18 of 18 pass.

| ID | Result | Note |
|---|---|---|
| N1 no deprecated calls | PASS | No deprecated name in `src`, `scripts` or `out` (`evidence/deprecated-scan.log`); all cases run on a key store object without synchronous methods; the declared interface has none. |
| N2 save and read | PASS | |
| N3 data from the previous version | NOT EXECUTED | Needs the real Keychain (agreed with PM). |
| N4 no deprecation warnings | NOT EXECUTED | Needs the real Keychain. Covered only by N1. |
| E1 key store unavailable | PASS | resolves false, rejects, basic_text, encrypt refused: ENCRYPTION_UNAVAILABLE for any length, nothing written; bad name still first. |
| E2 delete during a pending save | FAIL | Plain delete and prefix delete pass at each of the 3 calls. Fails with a lock (D-SSA-3) and through IPC (D-SSA-2, D-SSA-1). |
| E3 reset during a pending save | PASS | At each call, and through `setConfig`; no secrets file afterwards. |
| E4 two saves | FAIL | Direct saves and host saves pass; certificate configuration save fails (D-SSA-1). |
| E5 unavailable and file unreadable | PASS | Locked app. |
| B1 lock during a save | PASS | LOCKED, stored bytes unchanged, at each call. |
| B2 lock during a read | PASS | |
| B3 lock while a session holds | PASS | Also a holder queued behind a non-holder; run start reads the key at each call while locked. |
| Password change during save or read | PASS | |
| Rejected key store call | PASS | Nothing written, queue keeps working. |
| R1 full suite and earlier suites | PASS | See below. |

Deploy reads no credential (cert-renew rule, not re-tested here beyond the LCD suite).

## Developer's deviation

"Status after a save returns not set instead of NOT_FOUND when the item was deleted meanwhile": acceptable, not a spec violation. Only the `apiKey` status path reads the value back; its only caller (the data upgrade) ignores the answer, so no channel shows it. The answer matches the stored state.

## Redaction and availability probe

- A saved value is masked while the save is pending and after a failed save. A read value is masked. No loss of coverage found.
- The probe gives the same errors as before for the four unavailable variants. "A refusal lasts until restart" is Electron behaviour and was not verified (no real Keychain).

## Observations (not defects)

- Lock during a host create: reply LOCKED, the host record stays without a secret. The spec says the call "writes nothing"; whether that covers the host record is for PM to say.
- Lock during the second credential of a configuration save: by reading the code, the configuration and the first credential are already stored. Not executed.

## Gates

| Gate | Result |
|---|---|
| `npm test` | 929/929 |
| lint, typecheck, build, scan | pass |
| smoke | pass, scratch build with the fake key store |
| package | builds (scratch build); the app was not launched |
| gitleaks on `docs/qa` | no leaks |

capture was not run.

## Regression

Baseline: `docs/qa/cert-download-parse/evidence/regr/`. Script `tests/SSA-regr.sh`, logs `evidence/regr/`.

- Adapted copies in `tests/adapted/`: 14 files whose key store mocks were synchronous, plus the crA copy.
- New failures and their class:
  - `part2-157-boundary-r3` probe: 20 s timeout under load; passes with a longer timeout.
  - `W-run` UA6-W-035 a, b, d: real-time timeouts under load; pass alone (`evidence/rerun/new-wrun.log`).
  - LCD-P2 (LCD suite rerun alone, `evidence/rerun/new-lcd.log`): teardown error ENOTEMPTY while the second run still writes its log. New code 3 of 15 runs, old code 0 of 15. The test does not wait for the run to end. Classified as a test race, not a product defect.
  - Unadapted run also showed `AS-TC-132` (synchronous mock, fixed by the adapted copy) and `DE-E-230` (did not recur in the adapted run).
- The LCD part of the full regression script was cut off by the tool time limit; the LCD suite was run alone instead.
- Developer's test changes: `fake-crypto.ts` made asynchronous, one `await` in `auth.test.ts`, one new file. No coverage removed.

## Mutation controls

14 of 14 detected (`evidence/mutations.log`).

## Safety

- No real Keychain: every Electron run used a scratch build without the `safeStorage` import in the wiring, with `use-mock-keychain` and a temporary userData.
- The smoke script prints the default userData path as a string before it switches to a temporary folder. I did not open, list or write `~/Library/Application Support/hangar6`.
- The first smoke attempt failed because my patch was incomplete (`qaStore is not defined`); real `safeStorage` was not wired in that build.

## NOT ASSERTED

- Result of a read when the item is deleted or saved again while it waits.
- Error code when a key store call rejects while the app is locked.
- Behaviour of a key store call that never returns.
- Whether a reset must wait for a pending save (it does).

## Snapshot

Start and end: src `42fd9e28a36b4257`, test `752b8c60a25c87ed`, scripts `71c4fabc8938ac50`, merged `e86530fc89bd3016`, snap id `f9156e1659ea`.

"Old code" is `/private/tmp/ssa-orig/src` (src `c21ae6ece551ada5`, equal to the passed cert-download-parse re-test snapshot; only `crypto-backend.ts` and `secrets.ts` differ from the current source).

## 裁定 (2026-12-27, 产品)

- 新建主机时锁定、记录保留无密码: 不算缺陷。
- D-SSA-1/2/3: 已派开发, 待复核。结论仍为不通过。

## 复核 (2026-12-27): 通过

快照 src `3ddca91e6180538a`, test `052412140e82bede`, scripts `71c4fabc8938ac50`, 合并 `165c6221449475da`, snap id `a8f863555ad7`, 开始与结束一致。脚本 `tests/SSA-retest-r1.sh`, 证据 `evidence/r1/`。全程假钥匙串。

- D-SSA-1 关闭: IPC 用例通过; 真实 Electron 里删掉的 Cloudflare token 保持删除。
- D-SSA-2 关闭: 主机删除或改认证后不留密码。
- D-SSA-3 关闭: 保存未返回时删除, 之后锁定, 删除生效。
- 开发对 3 条用例的意见成立: 改动前代码在同一调用栈里 delete 后立即 lock 同样返回 LOCKED; 晚一个定时器周期则删除成功 (`oldcode-lockorder.log`)。原用例时机写错, 已改为稍等后锁定。
- spec 删掉了"密钥文件读不了"的例外: 应用锁定和文件损坏两种情况都返回 ENCRYPTION_UNAVAILABLE, 不写入。
- 用例 90/90; `npm test` 936 通过; lint、typecheck、build、scan 退出 0。
- 旧套件: 相对上一轮无新增失败, LCD 54/54。
- 本轮未重跑: smoke、package、capture、变异对照。
- 仍未执行: N3 (旧版本数据)、N4 (弃用警告), 需要真实钥匙串。
