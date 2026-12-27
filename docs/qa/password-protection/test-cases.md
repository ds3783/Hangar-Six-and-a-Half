# Test cases: password-protection

- Change: `password-protection`
- Spec files read: `openspec/changes/password-protection/specs/app-lock/spec.md` (only source of expected results); also read `proposal.md`, `tasks.md`, `design.md`, `questions.md` (how to test only)
- Spec revision read: `specs/app-lock/spec.md` as on disk on 2026-12-18 (re-read in full for Rev2), including the requirements "Clarifications" (scenarios "Reset during lockout" and "Lowercase phrase") and "Clarifications 2" (scenario "Normalization"), the unified wording of "Corrupt credential file" (state treated as locked; status, setup, unlock and reset reachable; unlock always fails; setup rejected) and the unified hold boundary (scenario "Hold timeout": "2 hours or more"). No revision id or hash is recorded in the file itself.
- Date: 2026-12-18
- Status: designed, not executed (no application code exists yet)

Conventions:
- Automation: `auto` = unit/integration test with injectable fake clock, fake system idle time, fake/low-cost crypto (scrypt N small, as allowed by the "Test-tunable scrypt parameters" requirement), fake `powerMonitor`, handler spies. `manual-skipped` = needs the real OS; not automated.
- "Wrong password" = any string other than the set one. A valid password has 10 to 128 Unicode code points after NFC normalization (requirement "Clarifications").
- n = number of consecutive failed unlock or change-password attempts (one shared counter, requirement "Clarifications").
- Hold times are measured from the start of the hold (requirement "Clarifications"); T0 = hold start.
- Cases marked "(changed 2026-12-18)" or "(new 2026-12-18)" in the Maps to column were edited or added in the previous revision. Cases marked "[Rev2 2026-12-18]" in the Expected result column were added or changed in this revision (Rev2, against "Clarifications 2" and the unified wording). IDs are never renumbered; new IDs are appended (PW-TC-206 to 215).

## Requirement: Password bound to secrets

| ID | Type | Maps to | Preconditions | Steps | Expected result | Automation | Skip reason |
|---|---|---|---|---|---|---|---|
| PW-TC-001 | normal | Password bound to secrets / No plaintext | Fresh userData; low-cost scrypt | 1. Set password P (known marker string). 2. Store secret S (known marker string). 3. Lock. 4. Scan every file in userData as raw bytes for P, the data key bytes (hex and base64), and S. | None of P, the data key or S appears in plaintext in any file. | auto | |
| PW-TC-002 | error | Password bound to secrets / Wrong password | Password set, secret S stored, app locked | 1. Unlock with a wrong password. 2. Try to read S. | Unlock fails; S remains unreadable (read throws / "locked"). | auto | |
| PW-TC-003 | normal | Password bound to secrets (no password hash stored; data key zeroed on lock) (changed 2026-12-18) | Password set, unlocked | 1. Inspect `auth.json` contents. 2. Lock. 3. Inspect the data key buffer held by the fake session. | `auth.json` contains no password hash and no plaintext password or data key; after lock the data key buffer is all zero bytes. | auto | |
| PW-TC-004 | regression | Password bound to secrets (wrong password detected by failed unwrap) | Password set | 1. Unlock with correct password. 2. Flip one byte of the wrapped key in `auth.json`. 3. Lock and unlock with the correct password. | Unlock fails (authentication of the unwrap fails); no secret readable. | auto | |
| PW-TC-005 | regression | Password bound to secrets / No plaintext (secrets at rest) (changed 2026-12-18) | Password set, unlocked, secret S stored | Read the secrets file raw. | S not present in plaintext. (The earlier second step, swapping ciphertext between entry names, is a design.md test, not a spec statement, and was removed from this case.) [DE 2026-12-20] Test now opens the sealed file with the data key to inspect the inner (keychain) layer; the sealed bytes are scanned for S too. was: the file was plain JSON with the keychain layer inside. | auto | |

## Requirement: First-run password setup

| ID | Type | Maps to | Preconditions | Steps | Expected result | Automation | Skip reason |
|---|---|---|---|---|---|---|---|
| PW-TC-010 | normal | First-run password setup / First run | `auth.json` does not exist | 1. Start app. 2. Call `core:auth:status`. 3. Render shell. | State is "no password"; the UI requires setting a password before showing any tool. | auto (UI test with fake main) | |
| PW-TC-011 | normal | First-run password setup (10 to 128) | No `auth.json` | Set a 20-character password. | Accepted; `auth.json` is created; app is unlocked or can be unlocked with that password. | auto | |
| PW-TC-012 | boundary | First-run password setup / Wrong lengths | No `auth.json` | Submit a 9-character ASCII password. | Rejected; `auth.json` still absent. | auto | [UA2 2026-12-19] Now: submit a 5-character ASCII password; rejected (spec: Password length 6 to 20). Was: 9 characters (rule 10 to 128). |
| PW-TC-013 | boundary | First-run password setup (lower bound) | No `auth.json` | Submit a 10-character ASCII password. | Accepted. | auto | |
| PW-TC-013b | boundary | Password length 6 to 20 (lower bound) [UA2 2026-12-19] | No `auth.json` | Submit a 6-character ASCII password. | Accepted. | auto | New case; PW-TC-013 (10 characters) stays valid inside the range. |
| PW-TC-014 | boundary | First-run password setup (upper bound) | No `auth.json` | Submit a 128-character ASCII password. | Accepted. | auto | [UA2 2026-12-19] Now: submit a 20-character ASCII password; accepted. Was: 128 characters accepted (rule 10 to 128). |
| PW-TC-014b | boundary | Password length 6 to 20 (upper bound) [UA2 2026-12-19] | No `auth.json` | Submit a 21-character ASCII password. | Rejected; `auth.json` still absent. | auto | New case. PW-TC-015 (129 characters rejected) stays valid. |
| PW-TC-015 | boundary | First-run password setup / Wrong lengths | No `auth.json` | Submit a 129-character ASCII password. | Rejected; `auth.json` still absent. | auto | |
| PW-TC-016 | boundary | First-run password setup (Unicode characters) / Clarifications (changed 2026-12-18) | No `auth.json` | Submit 10 non-ASCII characters from the Basic Multilingual Plane (for example CJK, each 1 code point). | Accepted (10 code points). | auto | [UA2 2026-12-19] Now: 6 CJK characters accepted, 5 rejected. Was: 10 accepted (and 9 rejected). |
| PW-TC-017 | boundary | First-run password setup (empty) | No `auth.json` | Submit an empty string. | Rejected ("other lengths are rejected"). | auto | |
| PW-TC-018 | normal | First-run password setup / Credential file deleted | Password set, secret S stored, app closed | 1. Delete `auth.json`. 2. Start app (state "no password"). 3. Set a new valid password. 4. Try to read S. | S is not retrievable; secrets store contains no entries. | auto | |
| PW-TC-019 | normal | First-run password setup (secrets erased first; hosts and cert metadata kept) | Password set; hosts and certificate metadata exist; secrets exist; `auth.json` deleted | Set a new valid password. | All previously stored secrets erased; hosts and certificate metadata unchanged. | auto | |
| PW-TC-020 | error | First-run password setup / Setup after set | Password set (unlocked) | Call `core:auth:setup` with a new valid password. | Rejected; `auth.json` byte-identical to before; secrets still readable; old password still unlocks. | auto | |
| PW-TC-021 | error | First-run password setup / Setup after set | Password set, app locked | Call `core:auth:setup`. | Rejected; nothing changes. | auto | |
| PW-TC-022 | error | First-run password setup / Forged credential file | Password A set, secret S stored; a second `auth.json` made with password B (same format, wrapped key made from B) | 1. Replace the wrapped key in `auth.json` with the one made from B. 2. Unlock with B. 3. Read S. | S is not retrievable. | auto | |
| PW-TC-023 | error | First-run password setup / Forged credential file | As PW-TC-022 | Unlock with A after replacement. | Unlock fails; S not retrievable. | auto | |

## Requirement: Channels allowed while locked

| ID | Type | Maps to | Preconditions | Steps | Expected result | Automation | Skip reason |
|---|---|---|---|---|---|---|---|
| PW-TC-030 | error | Channels allowed while locked / Enumerate | State locked (password set, not unlocked); handler spy on every channel | 1. Take the dispatcher's runtime channel list (not hand-written). 2. For every channel outside `core:auth:status`, `core:auth:setup`, `core:auth:unlock`, `core:auth:reset`, invoke it. | Each returns a "locked" error and its handler spy was not called. | auto | |
| PW-TC-031 | error | Channels allowed while locked (lock and changePassword) | Locked | Invoke `core:auth:lock` and `core:auth:changePassword`. | Both rejected with "locked"; handlers not run. | auto | |
| PW-TC-032 | boundary | Channels allowed while locked (allowed set equals exactly four) | App with all channels registered | Collect channels registered as always-allowed. | The set equals exactly {`core:auth:status`, `core:auth:setup`, `core:auth:unlock`, `core:auth:reset`}; test fails if any other channel is added or one is missing. | auto | |
| PW-TC-033 | normal | Channels allowed while locked (`core:auth:setup` only in no-password state) | Locked (password set) | Invoke `core:auth:setup`. | Rejected (see PW-TC-021). `core:auth:status`, `core:auth:unlock`, `core:auth:reset` are reachable (handler runs). | auto | |
| PW-TC-034 | regression | Channels allowed while locked (new channel coverage) | Register an extra test channel with default access | Run the enumeration of PW-TC-030. | The new channel is rejected with "locked" automatically without editing the test list. | auto | |

## Requirement: Unlock throttling

Lockout after the nth failure: n=1,2,3 -> 0 s; n=4 -> 1 s; n=5 -> 2 s; n=12 -> 256 s; n>=13 -> 300 s.

| ID | Type | Maps to | Preconditions | Steps | Expected result | Automation | Skip reason |
|---|---|---|---|---|---|---|---|
| PW-TC-040 | boundary | Unlock throttling / Delay table (n=1) | Password set, locked, fake clock, counter 0 | Fail once; immediately attempt again. | No lockout; second attempt is processed (not rejected for delay). | auto | |
| PW-TC-041 | boundary | Unlock throttling / Delay table (n=2) | As above | Fail twice; attempt again immediately. | No lockout (0 s). | auto | |
| PW-TC-042 | boundary | Unlock throttling / Delay table (n=3, immediately followed by next attempt) | As above | Fail 3 times with no clock advance; attempt a 4th immediately. | The 4th attempt is not rejected for delay (0 s) and runs the key derivation. | auto | |
| PW-TC-043 | boundary | Unlock throttling / Delay table (n=4) | Counter 3 | Fail the 4th time; at +0.9 s attempt; at +1 s attempt. | Attempt at +0.9 s rejected with remaining delay and no key derivation; attempt at +1 s is processed. | auto | |
| PW-TC-044 | boundary | Unlock throttling / Delay table (n=5) | Counter 4, delay elapsed | Fail the 5th time; attempt at +1.9 s; at +2 s. | +1.9 s rejected; +2 s processed. | auto | |
| PW-TC-045 | boundary | Unlock throttling (n=12) | Counter 11, delay elapsed | Fail the 12th time; attempt at +255 s; at +256 s. | +255 s rejected; +256 s processed. | auto | |
| PW-TC-046 | boundary | Unlock throttling / Delay table (n=13) | Counter 12, delay elapsed | Fail the 13th time; attempt at +299 s; at +300 s. | +299 s rejected; +300 s processed. | auto | |
| PW-TC-047 | boundary | Unlock throttling (n>=13 capped) | Counter 13 | Fail the 14th time (and 20th); check delay. | Delay is 300 s, not 512 s or more. | auto | |
| PW-TC-048 | error | Unlock throttling / Correct password during lockout | Counter 4 and in lockout (fake clock inside the 1 s) | Submit the correct password. | Rejected with the remaining delay; key derivation spy not called; still locked. | auto | |
| PW-TC-049 | error | Unlock throttling (attempts during lockout do not increase n) | Counter 5, in lockout | 1. Submit wrong password 3 times during lockout. 2. Read counter in `auth.json`. | All rejected without key derivation; counter still 5; lockout end time unchanged. | auto | |
| PW-TC-050 | error | Unlock throttling / Restart | Counter 4, in lockout | Simulate restart (new service instance, same `auth.json`, clock unchanged). Submit correct password inside the lockout. | Lockout still applies: rejected with remaining delay. | auto | |
| PW-TC-051 | error | Unlock throttling / Restart (counter persists) | Counter 3 | Restart; fail once more. | Counter becomes 4 (not 1) and a 1 s lockout applies. | auto | |
| PW-TC-052 | normal | Unlock throttling (resets on success) | Counter 3 (no lockout) | Unlock with the correct password; lock; fail once; attempt immediately. | After success counter is 0; after the next failure n=1 and no lockout. | auto | |
| PW-TC-053 | normal | Unlock throttling (applies to change-password; shared counter) / Clarifications (changed 2026-12-18) | Unlocked, counter 0 | Call change-password with a wrong old password 4 times with no clock advance, then a 5th time. | The 4th failure (n=4) triggers a 1 s lockout; the 5th attempt is rejected without key derivation and does not increase n. | auto | |
| PW-TC-200 | normal | Clarifications (shared failure counter) (new 2026-12-18) | Password set, unlocked, counter 0, fake clock | 1. Fail change-password twice (wrong old password). 2. Lock. 3. Fail unlock twice. 4. Attempt unlock with the correct password at +0.9 s, then at +1 s. | After step 3 n=4 (2 change failures plus 2 unlock failures). The attempt at +0.9 s is rejected with remaining delay and no key derivation; the attempt at +1 s is processed and succeeds. | auto | |
| PW-TC-201 | normal | Clarifications (shared failure counter) / Unlock throttling (resets on success) (new 2026-12-18) | Unlocked, counter 0 | 1. Fail change-password 3 times (n=3). 2. Lock. 3. Unlock with the correct password. 4. Lock. 5. Fail unlock once and immediately attempt again. | After step 3 the counter is 0; after step 5 n=1, so no lockout and the second attempt is processed. | auto | |
| PW-TC-202 | error | Clarifications (shared failure counter) / Unlock throttling / Correct password during lockout (new 2026-12-18) | Unlocked, counter 0, fake clock | 1. Fail change-password 4 times (n=4, 1 s lockout). 2. Lock. 3. At +0.5 s submit the correct unlock password. | Unlock is rejected with the remaining delay; key derivation spy not called; app stays locked. | auto | |

## Requirement: Locking

| ID | Type | Maps to | Preconditions | Steps | Expected result | Automation | Skip reason |
|---|---|---|---|---|---|---|---|
| PW-TC-060 | normal | Locking (manual lock) | Unlocked | Call `core:auth:lock`. | App locks; lock screen replaces the whole shell UI; data key zeroed (no holds). | auto | |
| PW-TC-061 | normal | Locking / Idle | Unlocked, timeout 10 min (default), fake idle time | Set fake system idle time to 10 min + 1 s; advance poll. | App locks. | auto | |
| PW-TC-062 | boundary | Locking / Idle (below timeout) | Unlocked, timeout 10 min | Set fake idle time to 9 min 59 s. | App stays unlocked. | auto | |
| PW-TC-063 | normal | Locking (default timeout) | Fresh settings | Read the configured timeout. | 10 minutes. | auto | |
| PW-TC-064 | boundary | Locking (timeout 1 accepted) | Unlocked | Set timeout to 1; set fake idle to 61 s. | Value accepted; app locks. | auto | |
| PW-TC-065 | boundary | Locking (timeout 60 accepted) | Unlocked | Set timeout to 60. | Accepted; value 60 stored. | auto | |
| PW-TC-066 | boundary | Locking / Timeout out of range (0) | Unlocked, timeout 10 | Submit 0. | Rejected; timeout remains 10. | auto | |
| PW-TC-067 | boundary | Locking / Timeout out of range (61) | Unlocked, timeout 10 | Submit 61. | Rejected; timeout remains 10. | auto | |
| PW-TC-068 | boundary | Locking (non-integer or non-numeric timeout) | Unlocked, timeout 10 | Submit -1. Separately submit 1.5 and "abc" (see open question Q5). | -1 rejected and old value 10 kept (asserted). For 1.5 and "abc" the spec states nothing: do not assert accept or reject; assert only that the app does not crash and the stored value is either 10 or the submitted valid value. | auto | |
| PW-TC-069 | normal | Locking / Lock-screen and suspend (fake events) | Unlocked, fake `powerMonitor` | Emit fake `lock-screen`; unlock; emit fake `suspend`. | App locks on each event. | auto | |
| PW-TC-070 | normal | Locking / Lock-screen and suspend (real OS) | Real machine, unlocked | Lock the OS screen; unlock OS; suspend and resume. | App is locked after each. | manual-skipped | Needs real OS lock-screen and suspend events. |
| PW-TC-071 | normal | Locking / Idle (real system idle time) | Real machine, timeout 1 min | Leave machine idle > 1 min with the app focused and also not focused. | App locks based on system-wide idle time. | manual-skipped | Needs real `powerMonitor` idle time. |
| PW-TC-072 | normal | Locking (whole shell UI replaced) | Unlocked, a tool page with typed input and open settings | Lock; unlock. | Lock screen replaces the whole shell UI; after unlock no earlier tool or settings state remains (task 3.5). | auto (UI test) | |
| PW-TC-073 | regression | Locking (idle does not depend on renderer) | Unlocked; renderer stubbed as hung | Raise fake idle time above timeout. | Main process locks anyway. | auto | |

## Requirement: Running operations while locked

Hold timeout is 2 hours (7200 s) on a fake clock, measured from the hold's start T0; the key is wiped when elapsed time since T0 is 2 hours or more (requirement "Clarifications").

| ID | Type | Maps to | Preconditions | Steps | Expected result | Automation | Skip reason |
|---|---|---|---|---|---|---|---|
| PW-TC-080 | normal | Running operations / Hold | Unlocked, secret S, operation holds session | Lock (manual). Inside the holder read S. Call another channel from the renderer. | Read of S still succeeds; UI locked; IPC gate closed (other channel returns "locked"). | auto | |
| PW-TC-081 | normal | Running operations / After release | As PW-TC-080, locked with one hold | Release the hold. Read S. | Data key wiped (zero filled); read fails. | auto | |
| PW-TC-082 | normal | Running operations (all holds released) | Locked with two holds | Release the first; read S; release the second; read S. | After the first release S still readable; after the last release the key is wiped and the read fails. | auto | |
| PW-TC-083 | boundary | Running operations / Hold timeout (just under 2 h) / Clarifications (changed 2026-12-18) | Hold starts at T0; lock at T0 + 30 min | Advance fake clock to T0 + 1 h 59 min 59 s. Read S inside the holder. | Key not wiped; read succeeds. | auto | |
| PW-TC-084 | boundary | Running operations / Hold timeout (exactly 2 h) / Clarifications (changed 2026-12-18) | Hold starts at T0; lock at T0 + 30 min | Advance clock to exactly T0 + 2 h (1 h 30 min after the lock). Read S. | Key wiped (elapsed is 2 hours or more, per scenario "Hold timeout" and requirement "Clarifications"); read fails with "locked". An implementation measuring from the lock moment, or wiping only strictly after 2 hours, fails this case. [Rev2 2026-12-18] | auto | |
| PW-TC-085 | boundary | Running operations / Hold timeout (over 2 h) | Hold starts at T0; lock at T0 + 30 min; never released | Advance clock to T0 + 2 h + 1 s. Read S. | Key wiped; read fails with "locked". [Rev2 2026-12-18: wording unified with "2 hours or more"; same assertion] | auto | |
| PW-TC-086 | error | Running operations (after forced wipe, retryable after unlock) | As PW-TC-085 | Unlock with correct password; retry the failed step. | Step can be retried and S reads succeed. | auto | |
| PW-TC-087 | error | Running operations (no new operation while locked) | Locked with a hold active | Try to start a new operation (invoke an operation channel). | Rejected with "locked"; handler not run; no new hold created. | auto | |
| PW-TC-088 | normal | Running operations (no hold) | Unlocked, no holds | Lock. | Key wiped immediately. | auto | |
| PW-TC-089 | boundary | Running operations (whichever is first: release before timeout) | Hold starts at T0; locked | Release at T0 + 1 h; advance to T0 + 2 h + 1 s. | Key wiped at release (T0 + 1 h), not delayed; reads fail afterwards. | auto | |
| PW-TC-090 | regression | Running operations (no key use outside hold) | Locked, hold active, clock < T0 + 2 h | Call secret read from outside the holder through the gate. | Reads by the holder's own calls succeed. A secret read from outside the holder (through the IPC gate, and also a direct main-process call that is not the holder's) receives "locked" and returns no secret. [Rev2 2026-12-18, requirement "Clarifications 2": only the holding operation's own calls may read secrets; others receive "locked"] | auto | |
| PW-TC-204 | boundary | Clarifications (hold measured from hold start) / Hold timeout (new 2026-12-18) | Hold starts at T0; lock at T0 + 1 h 59 min | Advance clock to T0 + 1 h 59 min 59 s (59 s after the lock); read S. Advance to T0 + 2 h (1 min after the lock); read S. | First read succeeds; second read fails with "locked" (key wiped at 2 h from hold start, although only 1 min has passed since the lock). | auto | |
| PW-TC-205 | boundary | Clarifications (hold measured from hold start) / After release (new 2026-12-18) | Hold starts at T0; lock at T0 + 10 min | Release the hold at T0 + 1 h 59 min 59 s (before the limit). Read S. | Key wiped at release; read fails; there is no second wipe or error when the clock later passes T0 + 2 h (clock advanced to T0 + 3 h, state unchanged). | auto | |
| PW-TC-206 | normal | Clarifications 2 (only the holder reads during a hold) / Hold (new Rev2) | Secret S stored; operation A holds the session; operation B is a second caller without a hold (renderer call through the gate, and a direct main-process call) | Lock. 1. A reads S. 2. B reads S through the gate. 3. B reads S by a direct main-process call. | Step 1 succeeds and returns S. Steps 2 and 3 each receive "locked" and no secret. [Rev2 2026-12-18] | auto | |
| PW-TC-207 | boundary | Clarifications 2 (several holds, earliest start) / Hold timeout (new Rev2) | Hold A starts at T0, hold B starts at T0 + 1 h; both still held; lock at T0 + 1 h 10 min | 1. At T0 + 1 h 59 min 59 s, A reads S and B reads S. 2. At T0 + 2 h, A reads S and B reads S. | Step 1: both reads succeed. Step 2: both reads fail with "locked" (key wiped 2 h after the earliest start T0, although B has held for only 1 h and is still held; wiping at B's start + 2 h fails this case). [Rev2 2026-12-18] | auto | |
| PW-TC-208 | boundary | Clarifications 2 (several holds, earliest start) / After release (new Rev2) | Same as PW-TC-207 (A at T0, B at T0 + 1 h, locked) | Release B (the later hold) at T0 + 1 h 30 min; A reads S at T0 + 1 h 59 min 59 s; A reads S at T0 + 2 h. | Read at T0 + 1 h 59 min 59 s succeeds (A still holds, key not wiped by B's release); read at T0 + 2 h fails with "locked" (earliest hold A decides). [Rev2 2026-12-18] | auto | |

## Requirement: Change password

| ID | Type | Maps to | Preconditions | Steps | Expected result | Automation | Skip reason |
|---|---|---|---|---|---|---|---|
| PW-TC-100 | normal | Change password / Success | Unlocked with password A, secret S | Change A to valid B. Lock. Unlock with A; unlock with B; read S. | A does not unlock; B unlocks; S readable. | auto | |
| PW-TC-101 | regression | Change password (same data key; secrets not rewritten) | As above | Snapshot `secrets.json` before and after change. | `secrets.json` byte-identical; only `auth.json` changes. | auto | |
| PW-TC-102 | error | Change password / Wrong old password | Unlocked, counter 0 | Submit wrong old password with valid new one. | Rejected; password unchanged (A still unlocks); counter becomes 1. | auto | |
| PW-TC-103 | error | Change password (requires unlocked state) | Locked | Invoke `core:auth:changePassword`. | Rejected with "locked". | auto | |
| PW-TC-104 | boundary | Change password (new password length 9) | Unlocked | Change with correct old and 9-character new. | Rejected; old password still works. | auto | [UA2 2026-12-19] Now: new password of 5 (and 21) characters rejected, old password still works. Was: 9 characters. |
| PW-TC-105 | boundary | Change password (new length 10 and 128 accepted; 129 rejected) | Unlocked | Change with 10, 128 characters (accepted), then 129 (rejected). | 10 and 128 accepted; 129 rejected and password unchanged. | auto | [UA2 2026-12-19] Now: 6 and 20 accepted, 21 rejected and password unchanged. Was: 10 and 128 accepted, 129 rejected. |
| PW-TC-106 | error | Change password / Unlock throttling (lockout) / Clarifications (changed 2026-12-18) | Unlocked; counter 4 reached by 4 failed change-password attempts (1 s lockout active) | Submit the correct old password and a valid new one at +0.5 s. | Rejected with remaining delay, no key derivation, counter not increased (still 4), password unchanged. | auto | |

## Requirement: Reset

| ID | Type | Maps to | Preconditions | Steps | Expected result | Automation | Skip reason |
|---|---|---|---|---|---|---|---|
| PW-TC-110 | normal | Reset / Reset | Locked, secrets, hosts and cert metadata exist | Reset with phrase `RESET`. | [DE 2026-12-20] All secrets erased (the file is deleted); `auth.json` deleted; state is "no password" and setup is offered; hosts and certificate data are erased too (spec: Reset erases all data). was: hosts and certificate metadata kept. | auto | |
| PW-TC-111 | error | Reset / Wrong phrase / Clarifications (changed 2026-12-18) | Locked, secrets exist | Reset with each of: `reset`, `Reset`, `rEsEt`, ` RESET` (leading space), `RESET ` (trailing space), `RESET` followed by newline, empty string. | Each attempt: nothing erased (`auth.json` and secrets byte-identical), state still locked. Matching is case-sensitive and not trimmed. | auto | |
| PW-TC-112 | normal | Reset (available while locked, no password needed) | Locked | Reset with `RESET` without supplying the password. | Succeeds. | auto | |
| PW-TC-113 | normal | Reset (after reset, setup works) | After PW-TC-110 | Set a new valid password. | Accepted; old secrets still not retrievable. | auto | |
| PW-TC-114 | normal | Clarifications / Reset during lockout (changed 2026-12-18) | Counter 5 in lockout (2 s, fake clock inside it), secrets, hosts and cert metadata exist | Reset with `RESET` inside the lockout, without the password. | Reset proceeds: secrets erased, `auth.json` deleted, state "no password", hosts and cert data erased [DE 2026-12-20] was: hosts and cert metadata kept. [Rev2 2026-12-18] The failure count is zero after the reset (requirement "Clarifications 2"); see PW-TC-209 to 211 for the observable checks. | auto | |
| PW-TC-115 | error | Clarifications / Lowercase phrase (new 2026-12-18) | Locked, secrets exist | User types `reset` in the reset confirmation. | Nothing erased; `auth.json` and secrets unchanged. | auto | |
| PW-TC-116 | error | Clarifications (phrase not trimmed) (new 2026-12-18) | Locked, secrets exist | Type `RESET ` (trailing space), then ` RESET` (leading space), in separate attempts. | Both rejected; nothing erased. A control attempt with exactly `RESET` afterwards succeeds. | auto | |
| PW-TC-117 | error | Clarifications / Reset during lockout (wrong phrase) (new 2026-12-18) | Counter 5 in lockout, secrets exist | Reset with `reset` inside the lockout; then submit the correct password still inside the lockout. | Reset: nothing erased. Unlock: rejected with remaining delay. | auto | |
| PW-TC-209 | normal | Clarifications 2 (reset during a lockout zeroes the failure count) (new Rev2) | Counter 5, in lockout (2 s), secrets exist | 1. Reset with `RESET` inside the lockout. 2. Set a new valid password P2. 3. Lock. 4. Fail unlock three times in a row with no clock advance, then a fourth attempt with wrong password. 5. Read the counter. | After step 4's first three failures each next attempt is processed (no delay): n counts 1, 2, 3 from zero. The fourth failure gives n=4 and a 1 s lockout (not the 4 s of n=6 that a retained counter 5 would give, and not a lockout after the first failure). [Rev2 2026-12-18] | auto | |
| PW-TC-210 | normal | Clarifications 2 (reset during a lockout zeroes the failure count) / Reset during lockout (new Rev2) | Counter 5, in lockout (2 s, fake clock still inside it) | Reset with `RESET`; set new password P2; lock; immediately (no clock advance) unlock with P2. | The unlock with P2 is not rejected for delay and succeeds (count zero, so no lockout applies). [Rev2 2026-12-18] | auto | |
| PW-TC-211 | boundary | Clarifications 2 (reset during a lockout zeroes the failure count) (new Rev2) | Counter 13 in a 300 s lockout (fake clock 10 s into it) | Reset with `RESET`; set P2; lock; fail once, then attempt again immediately. | After the reset the first failure gives n=1 and the next attempt is processed without delay (not a 300 s lockout). [Rev2 2026-12-18] | auto | |

## Requirement: Password never leaked

| ID | Type | Maps to | Preconditions | Steps | Expected result | Automation | Skip reason |
|---|---|---|---|---|---|---|---|
| PW-TC-120 | regression | Password never leaked / Log scan | Known test password string P, fresh userData and log directory | Run setup, a failed unlock, a successful unlock and a change-password (new password N also known). | P and N appear in no log line, log file, or any file in userData. | auto | |
| PW-TC-121 | regression | Password never leaked (error messages) | As above | Trigger failures (wrong password, bad length, lockout). Capture returned error messages. | No error message contains the submitted password. (Spec binds logs and disk only; error messages are design.md, see Q8. Kept as a regression check, not a spec-derived requirement.) | auto | [UA2 2026-12-19] The "bad length" submission is now a 5-character password (was 9 characters, which is valid under 6 to 20). Expectation unchanged. |
| PW-TC-122 | regression | Password never leaked (IPC tracing) | IPC tracing enabled | Run setup and unlock. | `core:auth:*` payloads are not in trace output (from design.md; see Q8 whether spec binds this). Not a spec-derived requirement. | auto | |

## Requirement: Corrupt credential file

| ID | Type | Maps to | Preconditions | Steps | Expected result | Automation | Skip reason |
|---|---|---|---|---|---|---|---|
| PW-TC-130 | error | Corrupt credential file / Corrupt file (changed 2026-12-18) | `auth.json` truncated to half its bytes | Start app; call unlock with a password; call setup with a valid password. | An error is shown; state treated as locked; unlock fails with an error; setup is rejected; `auth.json` not overwritten (byte-identical). [Rev2 2026-12-18: single unified wording in requirement "Corrupt credential file": status and reset accepted, unlock and setup reachable, unlock always fails, setup rejected] | auto | |
| PW-TC-131 | error | Corrupt credential file / Clarifications (changed 2026-12-18) | As above | Invoke status, reset (with a wrong phrase so nothing is erased), unlock and setup; then every other channel from the dispatcher's runtime list. | Status, reset, unlock and setup are reachable (handlers run; not answered by the "locked" gate). Unlock fails and setup is rejected. Every other channel, including `core:auth:lock` and `core:auth:changePassword`, returns "locked" and its handler is not run (the corrupt state is treated as locked, and the allowed set stays exactly the four channels). [Rev2 2026-12-18: no spec conflict remains between "Corrupt credential file" and "Channels allowed while locked"] | auto | |
| PW-TC-132 | normal | Corrupt credential file / Corrupt file (reset remains available) | As above | Reset with `RESET`. | `auth.json` removed; state "no password"; setup now offered. | auto | |
| PW-TC-133 | error | Corrupt credential file (missing required fields) (changed 2026-12-18) | `auth.json` valid JSON but missing a required field (for example the wrapped key) | Start app; unlock; setup. | Same as PW-TC-130. | auto | |
| PW-TC-134 | error | Corrupt credential file (not valid JSON / empty file) | `auth.json` is empty (0 bytes) and separately contains `not json` | Start app; setup. | Treated as corrupt (locked, setup rejected), not as "no password". | auto | |
| PW-TC-135 | error | Clarifications (corrupt file: unlock always fails) (new 2026-12-18) | Password P was set, then `auth.json` truncated | Unlock with P (the originally correct password), then with another string, then with P again (3 attempts, advancing the fake clock past any lockout between attempts). | Every attempt fails with an error; app never becomes unlocked; no secret readable. | auto | |

## Requirement: Cert private keys after reset

| ID | Type | Maps to | Preconditions | Steps | Expected result | Automation | Skip reason |
|---|---|---|---|---|---|---|---|
| PW-TC-140 | regression | Cert private keys after reset (unreadable) | Password set; cert private key stored; reset done; new password set | Read the old private key. | Read fails (unreadable). [DE 2026-12-20] After a real reset the certificate folder is erased, so there is no old key to read; this case runs on a harness whose reset only changes the key (no erase hook) and checks the unreadable-key path (still reachable when a stale copy of a key file is restored from the owner's backup). was: reset kept the certificate files. | auto | |
| PW-TC-141 | normal | Cert private keys after reset / Run after reset | As above | Start a cert run. | A new key is generated and a notice says old keys are unreadable. [DE 2026-12-20] Same limit as PW-TC-140 (harness reset keeps the files). | auto (integration with cert tool stub) | |

## Requirement: Test-tunable scrypt parameters

| ID | Type | Maps to | Preconditions | Steps | Expected result | Automation | Skip reason |
|---|---|---|---|---|---|---|---|
| PW-TC-150 | normal | Test-tunable scrypt parameters / Low-cost | Auth service constructed with N=16 (small) | Set password; lock; unlock correct; unlock wrong. | Correct unlocks; wrong fails. | auto | |
| PW-TC-151 | regression | Test-tunable scrypt parameters (stored in `auth.json`) | As above | Read `auth.json`; restart with default (production) parameters in the constructor; unlock. | Stored scrypt parameters present; unlock uses the stored parameters and succeeds. | auto | |
| PW-TC-152 | normal | Test-tunable scrypt parameters (production defaults) | Default constructor | Read parameters written to `auth.json`. | Equal the production defaults in design.md (the spec defers to design.md). Real unlock time on the owner's machine to be measured. | manual-skipped | Timing/memory on real hardware. |

## Requirement: Erase warning

| ID | Type | Maps to | Preconditions | Steps | Expected result | Automation | Skip reason |
|---|---|---|---|---|---|---|---|
| PW-TC-160 | normal | Erase warning / Warning shown | Secrets exist in store, no `auth.json` | Open set-password screen. | Screen displays the erase warning (existing stored secrets will be erased). | auto (UI test) | |
| PW-TC-161 | boundary | Erase warning (only when any exist) | No secrets, no `auth.json` | Open set-password screen. | Not asserted: the spec does not say whether the warning must be absent (Q9). Assert only that setup works. | auto (UI test) | |
| PW-TC-162 | regression | Erase warning (shown after `auth.json` deleted) | Secrets exist, `auth.json` deleted | Open set-password screen. | Warning shown. | auto | |

## Requirement: Runs in progress at reset

| ID | Type | Maps to | Preconditions | Steps | Expected result | Automation | Skip reason |
|---|---|---|---|---|---|---|---|
| PW-TC-170 | normal | Runs in progress at reset / Resume after reset | A cert run in progress with key already generated; reset performed | Resume the run. | Only "abandon" is offered. [DE 2026-12-20] Same limit as PW-TC-140: with the real reset the run files are erased, so there is no run left to resume. | auto (cert tool stub) | |
| PW-TC-171 | normal | Runs in progress at reset / Push after reset | After reset; a current certificate version exists; a new host added | Deploy current version to the new host. | Refused until the next reissue. [DE 2026-12-20] Same limit as PW-TC-140 (the real reset erases the current version). | auto | |
| PW-TC-172 | normal | Runs in progress at reset (failed host) | After reset; a host whose deployment failed | Retry deploying current version to the failed host. | Refused until the next reissue. [DE 2026-12-20] Same limit as PW-TC-140. | auto | |
| PW-TC-173 | normal | Runs in progress at reset (after reissue) | After PW-TC-171, run a reissue | Deploy the new version to the new host. | Allowed (spec says "until the next reissue"). [DE 2026-12-20] Same limit as PW-TC-140. | auto | |

## Requirement: Clarifications (Unicode length, NFC code points)

Password length counts Unicode code points after NFC normalization. Test strings: E = U+1F600 (1 code point, 2 UTF-16 units); D = "e" + U+0301 (2 code points, NFC composes to U+00E9, 1 code point); F = U+1F468 U+200D U+1F469 U+200D U+1F467 (5 code points, NFC unchanged).

| ID | Type | Maps to | Preconditions | Steps | Expected result | Automation | Skip reason |
|---|---|---|---|---|---|---|---|
| PW-TC-190 | boundary | Clarifications (code points) / First-run password setup (new 2026-12-18) | No `auth.json` | Submit E x 10 (10 code points, 20 UTF-16 units). | Accepted. | auto | [UA2 2026-12-19] Now: E x 6 accepted. Was: E x 10. |
| PW-TC-191 | boundary | Clarifications (code points) / Wrong lengths (new 2026-12-18) | No `auth.json` | Submit E x 9 (9 code points, 18 UTF-16 units). | Rejected; `auth.json` still absent. | auto | [UA2 2026-12-19] Now: E x 5 rejected. Was: E x 9. |
| PW-TC-192 | boundary | Clarifications (code points) (new 2026-12-18) | No `auth.json` | Submit E x 128 (256 UTF-16 units). | Accepted. | auto | [UA2 2026-12-19] Now: E x 20 accepted. Was: E x 128. |
| PW-TC-193 | boundary | Clarifications (code points) / Wrong lengths (new 2026-12-18) | No `auth.json` | Submit E x 129. | Rejected; `auth.json` still absent. | auto | [UA2 2026-12-19] Now: E x 21 rejected. Was: E x 129. |
| PW-TC-194 | boundary | Clarifications (NFC before counting) (new 2026-12-18) | No `auth.json` | Submit D x 10 (20 code points before NFC, 10 after). | Accepted. | auto | [UA2 2026-12-19] Now: D x 6 accepted (counted after NFC). Was: D x 10. |
| PW-TC-195 | boundary | Clarifications (NFC before counting) / Wrong lengths (new 2026-12-18) | No `auth.json` | Submit D x 9 (18 code points before NFC, 9 after). | Rejected (a count before NFC would wrongly accept it); `auth.json` still absent. | auto | [UA2 2026-12-19] Now: D x 5 rejected (a count before NFC would wrongly accept it). Was: D x 9. |
| PW-TC-196 | boundary | Clarifications (NFC before counting) (new 2026-12-18) | No `auth.json` | 1. Submit D x 128 (256 code points before NFC). 2. In a fresh state submit D x 129. | Step 1 accepted; step 2 rejected. | auto | [UA2 2026-12-19] Now: D x 20 accepted, D x 21 rejected. Was: D x 128 and D x 129. |
| PW-TC-197 | boundary | Clarifications (code points, not grapheme clusters) (new 2026-12-18) | No `auth.json` | 1. Submit F followed by 5 ASCII letters (5 + 5 = 10 code points, 6 grapheme clusters). 2. In a fresh state submit F followed by 4 ASCII letters (9 code points). | Step 1 accepted; step 2 rejected. | auto | [UA2 2026-12-19] Now: 1. F followed by 1 ASCII letter (5 + 1 = 6 code points) accepted; 2. F alone (5 code points) rejected. Was: F + 5 and F + 4 ASCII letters. Whether a family emoji (ZWJ sequence) should count as one character is NOT ASSERTED (TBD): the spec ruling says "one emoji counts as 1", code points are counted. |
| PW-TC-198 | boundary | Clarifications (code points) / Change password (new password length rule) (new 2026-12-18) | Unlocked with password A | 1. Change A to E x 9 (correct old password). 2. Change A to E x 10. | Step 1 rejected, A still unlocks. Step 2 accepted, E x 10 unlocks and A does not. | auto | [UA2 2026-12-19] Now: 1. change A to E x 5 rejected, A still unlocks; 2. change A to E x 6 accepted, E x 6 unlocks and A does not. Was: E x 9 and E x 10. |

## Requirement: Clarifications 2 (NFC equivalence of passwords)

Test strings: C = "cafe-au-lait-" followed by U+00E9 (composed form); N = "cafe-au-lait-" followed by "e" + U+0301 (decomposed form). Both are 14 code points after NFC, so the length rule is met.

| ID | Type | Maps to | Preconditions | Steps | Expected result | Automation | Skip reason |
|---|---|---|---|---|---|---|---|
| PW-TC-212 | normal | Clarifications 2 / Normalization (decomposed set, composed unlock) | No `auth.json` | Set password N (decomposed). Lock. Unlock with C (composed). Read secret S stored before the lock. | Unlock succeeds; S readable. [Rev2 2026-12-18] | auto | |
| PW-TC-213 | normal | Clarifications 2 (composed set, decomposed unlock) (new Rev2) | No `auth.json` | Set password C (composed). Lock. Unlock with N (decomposed). | Unlock succeeds ("composed and decomposed forms are equivalent"). [Rev2 2026-12-18] | auto | |
| PW-TC-214 | error | Clarifications 2 (only NFC-equivalent strings match) / Wrong password (new Rev2) | Password N set, locked | 1. Unlock with C with the accent removed (plain "e" at the end). 2. In a separate run set a password containing the letters "fi" (for example "ofﬁce-door-1" with U+FB01 replaced by "fi" when unlocking): set it with the U+FB01 ligature, then unlock with the letters "fi". | Both unlocks fail and secrets remain unreadable; each counts as a failed attempt. (NFC is the stated normalization; the ligature and "fi" are not NFC-equivalent.) [Rev2 2026-12-18] | auto | |
| PW-TC-215 | normal | Clarifications 2 / Change password (old password compared after NFC) (new Rev2) | Unlocked with password N (decomposed) | 1. Change password giving the old password as C (composed) and a valid new password. 2. Lock; unlock with the new password. | Step 1 accepted (old password matches after NFC; no failure counted); step 2 succeeds. [Rev2 2026-12-18] | auto | |

## Cross-cutting regression cases

| ID | Type | Maps to | Preconditions | Steps | Expected result | Automation | Skip reason |
|---|---|---|---|---|---|---|---|
| PW-TC-180 | regression | Password bound to secrets; Change password | Password A, secrets S1, S2; change to B | Lock; unlock with B; read S1, S2. | Both secrets readable and equal to the originals. | auto | |
| PW-TC-181 | regression | Reset; Cert private keys after reset | Hosts H1..Hn, cert metadata, secrets | Reset; list hosts and cert metadata. | [DE 2026-12-20] After reset the hosts file and the certificate folder are gone, no secrets remain, a file that is not on the app's delete list (stand-in `certs-metadata.json`) is untouched; after a new password the host list is empty. was: Hosts and certificate metadata identical to before; no secrets. | auto | |
| PW-TC-182 | regression | Password never leaked; Password bound to secrets | Full flow (setup, lock, unlock, change, reset) | Raw-scan all files in userData after each step for each password used. | No password string appears in any file. | auto | |
| PW-TC-183 | regression | Password bound to secrets (real keychain layer) | Real machine, safeStorage available | Store a secret; inspect `secrets.json`; restart app; unlock; read. | Secret readable after unlock; no plaintext on disk; real keychain used. | manual-skipped | Needs the real OS keychain. |

## Traceability

Every Requirement heading and every Scenario heading of the spec (rebuilt in Rev2 from the spec headings) maps to at least one case.

| Requirement / Scenario | Covering cases |
|---|---|
| Password bound to secrets | PW-TC-001..005, 180, 182, 183 |
| - No plaintext | PW-TC-001, 003, 005, 182, 183 |
| - Wrong password | PW-TC-002, 004, 214 |
| First-run password setup | PW-TC-010..023, 190..198 |
| - First run | PW-TC-010, 011 |
| - Credential file deleted | PW-TC-018, 019 |
| - Wrong lengths | PW-TC-012, 013, 014, 015, 017, 191, 193, 195 |
| - Setup after set | PW-TC-020, 021 |
| - Forged credential file | PW-TC-022, 023 |
| Channels allowed while locked | PW-TC-030..034 |
| - Enumerate | PW-TC-030, 031, 032, 034 |
| Unlock throttling | PW-TC-040..053, 200..202 |
| - Delay table | PW-TC-040..047 |
| - Correct password during lockout | PW-TC-048, 049, 202 |
| - Restart | PW-TC-050, 051 |
| Locking | PW-TC-060..073 |
| - Idle | PW-TC-061, 062, 064, 071, 073 |
| - Lock-screen and suspend | PW-TC-069, 070 (070 manual-skipped) |
| - Timeout out of range | PW-TC-066, 067, 068 |
| Running operations while locked | PW-TC-080..090, 204..208 |
| - Hold | PW-TC-080, 087, 090, 206 |
| - After release | PW-TC-081, 082, 089, 205, 208 |
| - Hold timeout | PW-TC-083, 084, 085, 086, 204, 207, 208 |
| Change password | PW-TC-100..106, 198, 200..202, 215 |
| - Success | PW-TC-100, 101, 180 |
| - Wrong old password | PW-TC-102, 106 |
| Reset | PW-TC-110..117, 209..211 |
| - Reset | PW-TC-110, 112, 113, 181 |
| - Wrong phrase | PW-TC-111, 115, 116, 117 |
| Password never leaked | PW-TC-120..122, 182 |
| - Log scan | PW-TC-120, 121 |
| Corrupt credential file | PW-TC-130..135 |
| - Corrupt file | PW-TC-130, 131, 132, 133, 134, 135 |
| Cert private keys after reset | PW-TC-140, 141 |
| - Run after reset | PW-TC-141 |
| Test-tunable scrypt parameters | PW-TC-150..152 |
| - Low-cost test parameters | PW-TC-150, 151 |
| Erase warning | PW-TC-160..162 |
| - Warning shown | PW-TC-160, 162 |
| Runs in progress at reset | PW-TC-170..173 |
| - Resume after reset | PW-TC-170 |
| - Push after reset | PW-TC-171, 172, 173 |
| Clarifications | PW-TC-016, 053, 083, 084, 106, 111, 114..117, 131, 135, 190..198, 200..202, 204, 205 |
| - Reset during lockout | PW-TC-114, 117, 209, 210, 211 |
| - Lowercase phrase | PW-TC-115 (also 111) |
| Clarifications 2 | PW-TC-090, 114, 206..215 |
| - Normalization | PW-TC-212, 213, 214, 215 |

Gaps and limits:
- No Requirement or Scenario heading is without a case.
- Clarifications 2 sentences without their own Scenario heading (holder-only reads, earliest hold start, reset zeroes the count) are covered by PW-TC-090, 206 (holder-only), PW-TC-207, 208 (earliest hold) and PW-TC-114, 209..211 (count zero).
- Real-OS coverage is manual-skipped (not executed): "Lock-screen and suspend" real events (PW-TC-070), idle with real system clock (PW-TC-071), production scrypt parameters and timing (PW-TC-152), real keychain (PW-TC-183). Fake-event automation exists for lock-screen/suspend (PW-TC-069) and idle (PW-TC-061, 062, 064).
- Sentences of the spec with no assertion because the spec leaves the detail open: see open questions (PW-TC-068, 161 assert only the stated part; Q15 and Q16 have no case).
- PW-TC-121 and PW-TC-122 check behavior that comes from design.md only; they have no spec scenario.

## Resolved by spec

These questions are answered by the spec text. Each is covered by assertions above.

- Q1 (length unit): requirement "Clarifications" - length counts Unicode code points after NFC normalization. Cases PW-TC-016, 190..198.
- Q2 (hold timeout wording and start): requirement "Clarifications" - the 2-hour limit is measured from the hold's start; wiping happens when elapsed time is 2 hours or more. Scenario "Hold timeout" now also says "2 hours or more", so the earlier wording difference is gone. Cases PW-TC-083, 084, 085, 089, 204, 205.
- Q3 (who may read secrets during a hold) [Rev2]: requirement "Clarifications 2" - during a hold only the holding operation's own calls may read secrets; others receive "locked". Cases PW-TC-090, 206.
- Q4 (shared counter): requirement "Clarifications" - unlock and change-password share one failure counter. Cases PW-TC-053, 106, 200, 201, 202.
- Q6 (reset phrase matching): requirement "Clarifications" - the phrase is case-sensitive and not trimmed. Cases PW-TC-111, 115, 116. (The form of the error or response for a wrong phrase is still not stated; see open question 6.)
- Q7 (counter after reset during lockout) [Rev2]: requirement "Clarifications 2" - a reset during a lockout sets the failure count to zero. Cases PW-TC-114, 209, 210, 211.
- Q11 (corrupt file and channels) [Rev2]: requirement "Corrupt credential file" (unified wording) with requirement "Clarifications" - state treated as locked, status and reset accepted, unlock and setup reachable, unlock always fails, setup rejected. The earlier "spec conflict" note (body text said only status and reset are accepted) no longer applies and is removed. Cases PW-TC-130, 131, 135.
- Q12 (design/spec differences on NFC and code points): resolved together with Q1; the spec states both.
- Q13 (NFC and password equality) [Rev2]: requirement "Clarifications 2" and scenario "Normalization" - passwords are compared after NFC normalization; composed and decomposed forms are equivalent. Cases PW-TC-212, 213, 214, 215.
- Q14 (several simultaneous holds) [Rev2]: requirement "Clarifications 2" - the 2-hour limit counts from the earliest hold's start. Cases PW-TC-207, 208.

## Open questions for product

All are non-blocking; affected cases assert only the stated part. Anything not stated in the spec is TBD.

5. TBD: Timeout validation. The spec says "1-60" and rejects outside; it does not say whether non-integers (1.5) or non-numeric input are accepted. (PW-TC-068)
6. TBD: Reset with a wrong phrase. The spec says "nothing is erased" but not what the response or error looks like. (PW-TC-111, 115, 116, 117 assert only that nothing is erased)
8. TBD: "Password never leaked" mentions logs and disk only. design.md also says `core:auth:*` payloads are excluded from IPC tracing and the password is not in error messages. Is that required behavior? (PW-TC-121, 122)
9. TBD: Erase warning. The spec says the screen states the warning "when any exist"; it does not say whether the warning must be absent when no secrets exist. (PW-TC-161)
10. TBD: Idle comparison. "exceeds the configured timeout" implies strictly greater; the polling period is not in the spec, so the maximum lock latency after exceeding the timeout is unspecified. (PW-TC-061, 062)
15. TBD [Rev2]: Failure count after a reset that happens when no lockout is active (for example counter 1 to 3). The spec states zero only for a reset during a lockout. No case asserts this.
16. TBD [Rev2]: Several holds when the earliest hold is released while a later one remains: does the 2-hour limit then count from the earliest remaining hold's start, or from the original earliest start? And may a released operation's own later calls still read secrets while another hold keeps the key alive? The spec states only "the earliest hold's start" and "the holding operation's own calls". No case asserts this (PW-TC-208 releases the later hold only).

## [UA2 2026-12-19] Harness and fixture notes (change ui-adjustments-2)
- Passwords generated by the QA harnesses (`rnd()` in partA-harness.ts, `pw()` in partC-harness.ts, the wiring constants in partB-wiring and partC-wiring) were shortened to 6 to 20 characters so that setup is accepted under the new rule. No case expectation changed because of this.
- PW-TC-324 (partC-redact) has no row in this document; its "bad length" submission was changed from 9 to 5 characters for the same reason.

## [DE 2026-12-20] Notes (change data-encryption)
- Reset now erases every data file (hosts, secrets, certificate folder, logs, reminder state) and `auth.json` last. Rows marked with `was:` above state the old behavior. Harnesses `partB-harness.ts` and `partC-harness.ts` now pass an erase hook, so PW-TC-110, 114, 181 test the real behavior; `partD-harness.ts` still performs a key-only reset (documented limit on PW-TC-140, 141, 170 to 173).
- The old tests read data files directly; they now go through `docs/qa/data-encryption/tests/de-read.ts` or `test/helpers/data.ts` (sealed with the memory cipher of the test stores, fixed test key).
