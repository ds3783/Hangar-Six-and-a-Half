# Run 2 results part 2: AS-TC-081 .. AS-TC-160 (change `architecture-scaffold`)

Run date: 2026-12-18. Scratch workspace `/tmp/qa-hangar-uOxQGC` (fresh copy, Node v22.23.2, gitleaks 8.30.1). QA tests copied from `docs/qa/architecture-scaffold/tests/part2-*` to `test/qa/` unchanged (no QA test was edited in this run; byte-identical to the repo copies).

Commands (from `/tmp/qa-hangar-uOxQGC`):
- CORE: `npx vitest run test/qa/part2-core.test.ts test/qa/part2-index.test.ts --reporter=verbose` -> `evidence/run2/part2-core-index.log` (52 tests: 51 pass, 1 fail = AS-TC-149)
- SSH: `npx vitest run test/qa/part2-ssh.test.ts --reporter=verbose` -> `evidence/run2/part2-ssh.log` (16 pass)
- HYG: `npx vitest run test/qa/part2-hygiene.test.ts --reporter=verbose --testTimeout=300000 --hookTimeout=60000` -> `evidence/run2/part2-hygiene.log` (12 tests: 11 pass, 1 fail = AS-TC-157)
- GL093: gitleaks on a temp copy of `src/` + `.gitleaks.toml` before/after adding a fixture -> `evidence/run2/part2-gitleaks-093.log`
- `gitleaks detect --source docs/qa --no-git --redact` -> no leaks (run on the scratch copy and on the repo).

IMPORTANT finding about the fixes: the developer reported D1-D11 fixed, but the code in the scratch copy is byte-identical to the workspace `src/` (checked with `diff -rq`), and in the workspace `src/main/core/logs.ts` `listOperations` still contains `const all = [...byId.values()].reverse()` (no sort by `startedAt`), and neither `.gitleaks.toml` nor `test/repo-hygiene.test.ts` contains any `version` exemption (grep for "version" finds only `spawnSync('gitleaks', ['version'])`). The only difference between workspace and scratch copy is `'''dist/'''` added to the `.gitleaks.toml` allowlist in the workspace, which is unrelated to AS-TC-157. The fixes for AS-TC-149 and AS-TC-157 are therefore not present in the code that was tested. Both cases still FAIL with the same symptoms as run 1.

Method: same as run 1 (own QA tests only; the repo-data cases run both gitleaks and the developer's tracked-file test and treat the check as failing if either fails). Expected results only from `test-cases.md`; AS-TC-159 case text is unchanged (still TBD, "record the outcome; do not assert") so it stays NOT ASSERTED (TBD).

Summary (80 cases): 76 PASS, 2 FAIL (AS-TC-149, AS-TC-157), 1 SKIPPED (manual) (AS-TC-112), 1 NOT ASSERTED (TBD) (AS-TC-159). No case changed result vs run 1.

| ID | Result | Change vs run 1 | How verified | Evidence | Notes |
|---|---|---|---|---|---|
| AS-TC-081 | PASS | unchanged | CORE: part2-core "AS-TC-081": set 'ab123' rejects with SecretsError, secrets file not created, describe = {isSet:false} | evidence/run2/part2-core-index.log | |
| AS-TC-082 | PASS | unchanged | CORE: "AS-TC-082": 'a' and '' both rejected, no file | evidence/run2/part2-core-index.log | |
| AS-TC-083 | PASS | unchanged | CORE: "AS-TC-083": 6 chars accepted; logged value replaced by [REDACTED] | evidence/run2/part2-core-index.log | |
| AS-TC-084 | PASS | unchanged | CORE: "AS-TC-084": 7 chars accepted | evidence/run2/part2-core-index.log | |
| AS-TC-085 | PASS | unchanged | CORE: "AS-TC-085": apiKey lengths 6/11 -> {isSet:true} with no last4 key; 12/13 -> last4 = last four chars | evidence/run2/part2-core-index.log | |
| AS-TC-086 | PASS | unchanged | CORE: "AS-TC-086": values of length 6, 12, 40 all redacted | evidence/run2/part2-core-index.log | |
| AS-TC-087 | PASS | unchanged | HYG: "AS-TC-087": 198.51.100.7 -> gitleaks exit 2 and tracked-file test exit 1 | evidence/run2/part2-hygiene.log | |
| AS-TC-088 | PASS | unchanged | HYG: "AS-TC-088": 192.0.2.0 / .1 / .255 -> both mechanisms exit 0 | evidence/run2/part2-hygiene.log | |
| AS-TC-089 | PASS | unchanged | HYG: "AS-TC-089": 192.0.1.255 and 192.0.3.0 -> both mechanisms fail | evidence/run2/part2-hygiene.log | |
| AS-TC-090 | PASS | unchanged | HYG: "AS-TC-090": corp.realcompany.org URL | evidence/run2/part2-hygiene.log | Caught only by the tracked-file test (exit 1); gitleaks exit 0 (the .gitleaks.toml has no domain rule, only the IPv4 rule). Check as a whole fails, as expected. Spec text says "gitleaks custom rules plus a test"; the domain half is test-only. |
| AS-TC-091 | PASS | unchanged | HYG: "AS-TC-091": example.com + 192.0.2.10 -> both exit 0 | evidence/run2/part2-hygiene.log | |
| AS-TC-092 | PASS | unchanged | HYG: "AS-TC-092": clean copy of repo -> gitleaks 0 and tracked-file test 0; same copy plus bad fixture -> check fails | evidence/run2/part2-hygiene.log | Negative control proves the check can fail. |
| AS-TC-093 | PASS | unchanged | GL093: gitleaks 8.30.1 on temp copy of src + .gitleaks.toml: no leaks before; after adding fixture with 198.51.100.7 -> 1 finding, RuleID non-documentation-ipv4, exit 2 | evidence/run2/part2-gitleaks-093.log | Ran the real binary (case was marked manual). |
| AS-TC-094 | PASS | unchanged | CORE: "AS-TC-094": dispatcher.list() = ['tool:cert:start'] | evidence/run2/part2-core-index.log | |
| AS-TC-095 | PASS | unchanged | CORE: "AS-TC-095": registerCore('core:hosts:list') listed as core:hosts:list | evidence/run2/part2-core-index.log | |
| AS-TC-096 | PASS | unchanged | CORE: "AS-TC-096": tool registers 'start' twice -> registerAll throws, message contains tool:cert:start | evidence/run2/part2-core-index.log | |
| AS-TC-097 | PASS | unchanged | CORE: "AS-TC-097": tools cert and dns both register start -> no throw, both channels exist | evidence/run2/part2-core-index.log | |
| AS-TC-098 | PASS | unchanged | CORE: "AS-TC-098/136" (2 tests) | evidence/run2/part2-core-index.log | A tool cannot build a core:* name through the public API (prefix is always tool:). I used the Dispatcher private add (the single entry used for both core and tool channels) via a cast to force core:hosts:list a second time: throws DuplicateChannelError naming core:hosts:list, original handler stays and the colliding handler is never called. Also registerCore twice throws naming it. |
| AS-TC-099 | PASS | unchanged | CORE: "AS-TC-099": passphrase 20 chars -> Object.keys = ['isSet'] | evidence/run2/part2-core-index.log | |
| AS-TC-100 | PASS | unchanged | CORE: "AS-TC-100" | evidence/run2/part2-core-index.log | |
| AS-TC-101 | PASS | unchanged | CORE: "AS-TC-101" | evidence/run2/part2-core-index.log | |
| AS-TC-102 | PASS | unchanged | CORE: "AS-TC-102" | evidence/run2/part2-core-index.log | |
| AS-TC-103 | PASS | unchanged | CORE: "AS-TC-103": 100-char passphrase and password -> no last4 | evidence/run2/part2-core-index.log | |
| AS-TC-104 | PASS | unchanged | SSH: part2-ssh "AS-TC-104": exec rejects; QA ssh2 server saw 0 auth attempts, 0 exec, 0 sftp | evidence/run2/part2-ssh.log | Own server helper records auth attempts (the developer's helper does not). |
| AS-TC-105 | PASS | unchanged | SSH: "AS-TC-105": upload rejects; no auth, no sftp session | evidence/run2/part2-ssh.log | |
| AS-TC-106 | PASS | unchanged | SSH: "AS-TC-106": different fingerprint -> exec rejects, 0 auth/exec/sftp | evidence/run2/part2-ssh.log | |
| AS-TC-107 | PASS | unchanged | SSH: "AS-TC-107" | evidence/run2/part2-ssh.log | |
| AS-TC-108 | PASS | unchanged | SSH: "AS-TC-108": last char changed -> refused | evidence/run2/part2-ssh.log | |
| AS-TC-109 | PASS | unchanged | SSH: "AS-TC-109": '' -> refused | evidence/run2/part2-ssh.log | |
| AS-TC-110 | PASS | unchanged | SSH: "AS-TC-110": matching SHA256:<base64> -> exec ok, server recorded the command | evidence/run2/part2-ssh.log | Control. |
| AS-TC-111 | PASS | unchanged | CORE: "AS-TC-111": registry.slots() returns the 3 slots with names and kinds | evidence/run2/part2-core-index.log | |
| AS-TC-112 | SKIPPED (manual) | unchanged | Not run | - | The channel is registered by basic-ui, not by this change (case's own skip reason, Q7). Observed: scaffold registers only core:tools:list (see AS-TC-132). |
| AS-TC-113 | PASS | unchanged | CORE: "AS-TC-113" | evidence/run2/part2-core-index.log | |
| AS-TC-114 | PASS | unchanged | CORE: "AS-TC-114" | evidence/run2/part2-core-index.log | |
| AS-TC-115 | PASS | unchanged | SSH: "AS-TC-115": probe returns SHA256:<base64> equal to a fingerprint computed independently in the test from the server host key; server saw 0 auth/exec/sftp; server has 0 open connections afterwards | evidence/run2/part2-ssh.log | |
| AS-TC-116 | PASS | unchanged | SSH: "AS-TC-116": exec and upload rejected after probe | evidence/run2/part2-ssh.log | |
| AS-TC-117 | PASS | unchanged | SSH: "AS-TC-117" | evidence/run2/part2-ssh.log | |
| AS-TC-118 | PASS | unchanged | SSH: "AS-TC-118": host record unchanged (fingerprint still ''); exec still refused | evidence/run2/part2-ssh.log | |
| AS-TC-119 | PASS | unchanged | SSH: "AS-TC-119": ECONNREFUSED SshError in 1 ms, host record unchanged | evidence/run2/part2-ssh.log | The explicit-timeout path (silent, non-answering server) was not exercised; only connection refused. |
| AS-TC-120 | PASS | unchanged | CORE: "AS-TC-120" | evidence/run2/part2-core-index.log | |
| AS-TC-121 | PASS | unchanged | CORE: "AS-TC-121": keys of ok entry = id,status,title; error only on failed | evidence/run2/part2-core-index.log | |
| AS-TC-122 | PASS | unchanged | CORE (part2-index.test.ts): real src/main/index.ts run against a fake electron module; captured ToolContext.session.hold('renew') returns a function, calling it does not throw, returns undefined | evidence/run2/part2-core-index.log | ToolContext is built inline in index.ts main(). |
| AS-TC-123 | PASS | unchanged | CORE (part2-index): hold twice, release in reverse order and twice each, no throw | evidence/run2/part2-core-index.log | |
| AS-TC-124 | PASS | unchanged | CORE (part2-index): cipher.encrypt output byte-equals input; decrypt round trip returns the same bytes | evidence/run2/part2-core-index.log | |
| AS-TC-125 | PASS | unchanged | CORE: "AS-TC-125": registered secret in load error text replaced by [REDACTED] | evidence/run2/part2-core-index.log | |
| AS-TC-126 | PASS | unchanged | CORE: "AS-TC-126": remove rejects with HostRemovalError 'in active run'; host still listed | evidence/run2/part2-core-index.log | |
| AS-TC-127 | PASS | unchanged | CORE: "AS-TC-127" | evidence/run2/part2-core-index.log | |
| AS-TC-128 | PASS | unchanged | CORE: "AS-TC-128" | evidence/run2/part2-core-index.log | |
| AS-TC-129 | PASS | unchanged | CORE: "AS-TC-129" | evidence/run2/part2-core-index.log | |
| AS-TC-130 | PASS | unchanged | CORE: "AS-TC-130" | evidence/run2/part2-core-index.log | |
| AS-TC-131 | PASS | unchanged | CORE: "AS-TC-131": import specifiers of src/main/core/hosts.ts (non-empty list) contain nothing matching 'tools' | evidence/run2/part2-core-index.log | |
| AS-TC-132 | PASS | unchanged | CORE (part2-index): real index.ts with fake electron; secret stored via the shared SecretsService; every dispatcher channel invoked through the real hangar:invoke handler with 9 payload shapes; responses and events serialized; none contains the secret | evidence/run2/part2-core-index.log | Only one channel exists in the scaffold (core:tools:list), so coverage is limited to it; control asserts the secret is really stored. |
| AS-TC-133 | PASS | unchanged | SSH: "AS-TC-133": exec against server printing a held secret; returned stdout has [REDACTED] and not the value; log file written through LogsService also has no raw value. Control test shows output is raw when the secret is not registered | evidence/run2/part2-ssh.log | SshService itself does not write logs; the log-file part is checked by logging the result through the real LogsService. |
| AS-TC-134 | PASS | unchanged | CORE: "AS-TC-134" | evidence/run2/part2-core-index.log | |
| AS-TC-135 | PASS | unchanged | CORE: "AS-TC-135": new service + new redactor on same dir; control shows value NOT redacted before get(); redacted after get() | evidence/run2/part2-core-index.log | |
| AS-TC-136 | PASS | unchanged | CORE: "AS-TC-098/136" and "AS-TC-136 can a tool channel ever resolve to core:*" | evidence/run2/part2-core-index.log | Same method and caveat as AS-TC-098. Additionally tool id 'core' with action 'hosts:list' does not create core:hosts:list. |
| AS-TC-137 | PASS | unchanged | CORE: "AS-TC-137": {isSet:false}, no last4 key | evidence/run2/part2-core-index.log | |
| AS-TC-138 | PASS | unchanged | SSH: "AS-TC-138": stored fingerprint with one letter's case flipped (equal ignoring case, not equal exactly) -> refused, no auth/exec | evidence/run2/part2-ssh.log | |
| AS-TC-139 | PASS | unchanged | SSH: "AS-TC-139": hex digest, base64 without SHA256: prefix, and padded (trailing '=') variants -> each refused with 0 auth/exec | evidence/run2/part2-ssh.log | The padded variant is an extra of mine. |
| AS-TC-140 | PASS | unchanged | CORE: "AS-TC-140" | evidence/run2/part2-core-index.log | |
| AS-TC-141 | PASS | unchanged | CORE: "AS-TC-141": output toBe 'Authorization: [REDACTED]' | evidence/run2/part2-core-index.log | |
| AS-TC-142 | PASS | unchanged | CORE: "AS-TC-142": same module twice -> registerAll throws | evidence/run2/part2-core-index.log | Message naming the id is TBD (NOT ASSERTED). Observed message: "IPC channel registered twice: tool:cert:*" (names the id inside a channel wildcard). |
| AS-TC-143 | PASS | unchanged | CORE: "AS-TC-143": two modules id cert with actions a and b -> registerAll throws | evidence/run2/part2-core-index.log | |
| AS-TC-144 | PASS | unchanged | CORE: "AS-TC-144": four case variants; no h1h1h1..h4h4h4 and no Bearer; 4 x [REDACTED] | evidence/run2/part2-core-index.log | |
| AS-TC-145 | PASS | unchanged | CORE: "AS-TC-145" | evidence/run2/part2-core-index.log | |
| AS-TC-146 | PASS | unchanged | CORE: "AS-TC-146" | evidence/run2/part2-core-index.log | |
| AS-TC-147 | PASS | unchanged | CORE: "AS-TC-147": action a:b -> dispatcher has no channel at all, dispatch('tool:cert:a:b') = UNKNOWN_CHANNEL | evidence/run2/part2-core-index.log | How rejection surfaces is TBD (NOT ASSERTED). Observed: registerAll does not throw; tool cert is listed as failed with error "invalid action name: a:b". |
| AS-TC-148 | PASS | unchanged | CORE: "AS-TC-148": ':a', 'a:', ':' each through a fresh registry -> no channel; also scoped().handle() throws for each (and a:b) | evidence/run2/part2-core-index.log | |
| AS-TC-149 | FAIL | unchanged | CORE: "AS-TC-149": 3 operations created in order 2026-12-10, 12, 11; listOperations limit 3 | evidence/run2/part2-core-index.log | See defect D1. |
| AS-TC-150 | PASS | unchanged | CORE: "AS-TC-150": cursor (next=4) from a 5-op service passed to a 1-op service -> items [] and no error | evidence/run2/part2-core-index.log | |
| AS-TC-151 | PASS | unchanged | CORE: "AS-TC-151": zero-op service + foreign cursor -> empty page, no error | evidence/run2/part2-core-index.log | Malformed cursor is TBD, NOT ASSERTED. Observed: 'garbage' and NaN -> empty page; -5 -> all 5 items; 1.5 -> items from index 1 (fractional start accepted). Raw output in the log. |
| AS-TC-152 | PASS | unchanged | CORE: "AS-TC-152": error has no tk55tk55, has [REDACTED], keeps 'load failed for' and 'at stage 2' | evidence/run2/part2-core-index.log | |
| AS-TC-153 | PASS | unchanged | CORE: "AS-TC-153": dispatch tool:bad:a = UNKNOWN_CHANNEL, handler spy not called | evidence/run2/part2-core-index.log | |
| AS-TC-154 | PASS | unchanged | CORE: "AS-TC-154": no tool:bad:* channels; channel list is exactly the two good tools; both callable | evidence/run2/part2-core-index.log | |
| AS-TC-155 | PASS | unchanged | HYG: "AS-TC-155": host.example.com and a.b.example.com -> both mechanisms exit 0 | evidence/run2/part2-hygiene.log | |
| AS-TC-156 | PASS | unchanged | HYG: "AS-TC-156": notexample.com, example.com.evil.org, example.org -> check fails each | evidence/run2/part2-hygiene.log | Caught by the tracked-file test only; gitleaks has no domain rule. |
| AS-TC-157 | FAIL | unchanged | HYG: "AS-TC-157": fixture A { "version": "10.20.30.40" }, fixture B host=10.20.30.40 | evidence/run2/part2-hygiene.log | See defect D2. B fails as expected. |
| AS-TC-158 | PASS | unchanged | HYG: "AS-TC-158": three 2001:db8::/32 addresses -> both exit 0 | evidence/run2/part2-hygiene.log | Neither mechanism looks at IPv6 at all (see 159), so this passes trivially; it cannot fail for the right reason. |
| AS-TC-159 | NOT ASSERTED (TBD) | unchanged | HYG: "AS-TC-159" (records only) | evidence/run2/part2-hygiene.log | Observed: 2001:db9::1, 2001:db7:ffff::1, 2001:4860:4860::8888 all PASS (gitleaks 0, tracked-file test 0): IPv6 outside 2001:db8::/32 is not checked. |
| AS-TC-160 | PASS | unchanged | HYG: "AS-TC-160": 198.51.100.7 in src/main/x.ts, src/tools/cert/y.test.ts, docs/z.md -> check fails for each | evidence/run2/part2-hygiene.log | docs/z.md is caught by gitleaks only (tracked-file test exit 0; it only reads src, test, scripts, .githooks, hosts.example.json). docs/qa, openspec, architecture.md, README.md are exempt from the IP rule in .gitleaks.toml (declared deviation). |

## Defects (both still open, same as run 1 D1 and D2)

### D1 (AS-TC-149): operations listed in reverse creation order, not newest start time first
- Severity: S3 (wrong order only when start times are not monotonic in creation order, e.g. after a clock change; no data loss).
- Repro: `cd /tmp/qa-hangar-uOxQGC && npx vitest run test/qa/part2-core.test.ts -t "AS-TC-149"` (three operations started with a clock returning 2026-12-10, 2026-12-12, 2026-12-11 in that order, then `listOperations({month:'2026-12', limit:3})`).
- Expected (case): "Operations come back as 2026-12-12, 2026-12-11, 2026-12-10 (newest first)".
- Actual: `expected [ '2026-12-11', '2026-12-12', …(1) ] to deeply equal [ '2026-12-12', '2026-12-11', …(1) ]` (received 12-11, 12-12, 12-10). `src/main/core/logs.ts` `listOperations` still does `const all = [...byId.values()].reverse()` with no sort by `startedAt`; that file in the workspace is identical to the tested copy.
- Evidence: evidence/run2/part2-core-index.log

### D2 (AS-TC-157): `"version": "10.20.30.40"` flagged as foreign IP by both mechanisms
- Severity: S3 (false positive that blocks the check for a legitimate version string; workaround: change the string).
- Repro: `cd /tmp/qa-hangar-uOxQGC && npx vitest run test/qa/part2-hygiene.test.ts -t "AS-TC-157" --testTimeout=300000` (fixture `src/qa-fixture-N/fixture.json` holding `{ "version": "10.20.30.40" }`, checked with `gitleaks detect --no-git --config .gitleaks.toml --exit-code 2` and `test/repo-hygiene.test.ts` "code, tests and fixtures hold only...").
- Expected (case): "A passes (version string); B fails (foreign IP)".
- Actual: `gitleaks exit=2 (leaks found: 1); tracked-file test exit=1 => check FAILS` for A; `A (version string) must pass: expected true to be false`. B (`host=10.20.30.40`) fails as expected.
- Evidence: evidence/run2/part2-hygiene.log (lines `CHECK src/qa-fixture-15/fixture.json`)

## Observations
- AS-TC-159 outcome re-recorded: IPv6 outside 2001:db8::/32 (2001:db9::1, 2001:db7:ffff::1, 2001:4860:4860::8888) passes both mechanisms; nothing checks IPv6. Not asserted (TBD in the case).
- AS-TC-158 passes trivially for the same reason (nothing looks at IPv6).
- AS-TC-160: `docs/z.md` is caught by gitleaks only; the tracked-file test (exit 0) reads only src, test, scripts, .githooks, hosts.example.json.
- AS-TC-112 stays SKIPPED (manual): the case itself says the channel belongs to `basic-ui`.
- Test infrastructure: `test/qa/` in the scratch copy also holds part1 files (not touched). QA files were checked with gitleaks: no findings.
