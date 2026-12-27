# Results part 2: AS-TC-081 .. AS-TC-160 (change `architecture-scaffold`)

Run date: 2026-12-18. Scratch workspace: `/tmp/qa-hangar-uOxQGC` (Node 22, vitest 5.1.2, gitleaks 8.30.1). Tests were copied to `test/qa/` there; sources of truth are in `docs/qa/architecture-scaffold/tests/`.

Run commands (all from `/tmp/qa-hangar-uOxQGC`):
- CORE: `npx vitest run test/qa/part2-core.test.ts test/qa/part2-index.test.ts --reporter=verbose` -> `evidence/part2-core-index.log` (52 tests: 51 pass, 1 fail = AS-TC-149)
- SSH: `npx vitest run test/qa/part2-ssh.test.ts --reporter=verbose` -> `evidence/part2-ssh.log` (16 pass)
- HYG: `npx vitest run test/qa/part2-hygiene.test.ts --reporter=verbose --testTimeout=300000 --hookTimeout=60000` -> `evidence/part2-hygiene.log` (12 tests: 11 pass, 1 fail = AS-TC-157)
- GL093: `gitleaks detect --source . --config .gitleaks.toml --no-git --redact --exit-code 2 -v` in a temp copy of `src/` + `.gitleaks.toml`, before and after adding a fixture -> `evidence/part2-gitleaks-093.log`

Method notes:
- No developer test was used as evidence for any case; every result below comes from my own QA tests (names start with the case ID).
- "The check" in the repo-data cases (087-092, 155-160) is defined by the spec as gitleaks custom rules PLUS a test that enumerates tracked files. For every fixture I ran both for real (gitleaks on a bare temp dir holding only the fixture; the developer's `test/repo-hygiene.test.ts` case "code, tests and fixtures hold only..." in a git-initialised temp copy of the repo where the fixture is an untracked, non-ignored file) and treated the check as FAILING if either fails. Per-mechanism exit codes are in `evidence/part2-hygiene.log` (lines starting `CHECK`).
- Expected results were taken only from the Expected column of `test-cases.md`.

| ID | Result | How verified | Evidence | Notes |
|---|---|---|---|---|
| AS-TC-081 | PASS | CORE: part2-core "AS-TC-081": set 'ab123' rejects with SecretsError, secrets file not created, describe = {isSet:false} | evidence/part2-core-index.log | |
| AS-TC-082 | PASS | CORE: "AS-TC-082": 'a' and '' both rejected, no file | evidence/part2-core-index.log | |
| AS-TC-083 | PASS | CORE: "AS-TC-083": 6 chars accepted; logged value replaced by [REDACTED] | evidence/part2-core-index.log | |
| AS-TC-084 | PASS | CORE: "AS-TC-084": 7 chars accepted | evidence/part2-core-index.log | |
| AS-TC-085 | PASS | CORE: "AS-TC-085": apiKey lengths 6/11 -> {isSet:true} with no last4 key; 12/13 -> last4 = last four chars | evidence/part2-core-index.log | |
| AS-TC-086 | PASS | CORE: "AS-TC-086": values of length 6, 12, 40 all redacted | evidence/part2-core-index.log | |
| AS-TC-087 | PASS | HYG: "AS-TC-087": 198.51.100.7 -> gitleaks exit 2 and tracked-file test exit 1 | evidence/part2-hygiene.log | |
| AS-TC-088 | PASS | HYG: "AS-TC-088": 192.0.2.0 / .1 / .255 -> both mechanisms exit 0 | evidence/part2-hygiene.log | |
| AS-TC-089 | PASS | HYG: "AS-TC-089": 192.0.1.255 and 192.0.3.0 -> both mechanisms fail | evidence/part2-hygiene.log | |
| AS-TC-090 | PASS | HYG: "AS-TC-090": corp.realcompany.org URL | evidence/part2-hygiene.log | Caught only by the tracked-file test (exit 1); gitleaks exit 0 (the .gitleaks.toml has no domain rule, only the IPv4 rule). Check as a whole fails, as expected. Spec text says "gitleaks custom rules plus a test"; the domain half is test-only. |
| AS-TC-091 | PASS | HYG: "AS-TC-091": example.com + 192.0.2.10 -> both exit 0 | evidence/part2-hygiene.log | |
| AS-TC-092 | PASS | HYG: "AS-TC-092": clean copy of repo -> gitleaks 0 and tracked-file test 0; same copy plus bad fixture -> check fails | evidence/part2-hygiene.log | Negative control proves the check can fail. |
| AS-TC-093 | PASS | GL093: gitleaks 8.30.1 on temp copy of src + .gitleaks.toml: no leaks before; after adding fixture with 198.51.100.7 -> 1 finding, RuleID non-documentation-ipv4, exit 2 | evidence/part2-gitleaks-093.log | Ran the real binary (case was marked manual). |
| AS-TC-094 | PASS | CORE: "AS-TC-094": dispatcher.list() = ['tool:cert:start'] | evidence/part2-core-index.log | |
| AS-TC-095 | PASS | CORE: "AS-TC-095": registerCore('core:hosts:list') listed as core:hosts:list | evidence/part2-core-index.log | |
| AS-TC-096 | PASS | CORE: "AS-TC-096": tool registers 'start' twice -> registerAll throws, message contains tool:cert:start | evidence/part2-core-index.log | |
| AS-TC-097 | PASS | CORE: "AS-TC-097": tools cert and dns both register start -> no throw, both channels exist | evidence/part2-core-index.log | |
| AS-TC-098 | PASS | CORE: "AS-TC-098/136" (2 tests) | evidence/part2-core-index.log | A tool cannot build a core:* name through the public API (prefix is always tool:). I used the Dispatcher private add (the single entry used for both core and tool channels) via a cast to force core:hosts:list a second time: throws DuplicateChannelError naming core:hosts:list, original handler stays and the colliding handler is never called. Also registerCore twice throws naming it. |
| AS-TC-099 | PASS | CORE: "AS-TC-099": passphrase 20 chars -> Object.keys = ['isSet'] | evidence/part2-core-index.log | |
| AS-TC-100 | PASS | CORE: "AS-TC-100" | evidence/part2-core-index.log | |
| AS-TC-101 | PASS | CORE: "AS-TC-101" | evidence/part2-core-index.log | |
| AS-TC-102 | PASS | CORE: "AS-TC-102" | evidence/part2-core-index.log | |
| AS-TC-103 | PASS | CORE: "AS-TC-103": 100-char passphrase and password -> no last4 | evidence/part2-core-index.log | |
| AS-TC-104 | PASS | SSH: part2-ssh "AS-TC-104": exec rejects; QA ssh2 server saw 0 auth attempts, 0 exec, 0 sftp | evidence/part2-ssh.log | Own server helper records auth attempts (the developer's helper does not). |
| AS-TC-105 | PASS | SSH: "AS-TC-105": upload rejects; no auth, no sftp session | evidence/part2-ssh.log | |
| AS-TC-106 | PASS | SSH: "AS-TC-106": different fingerprint -> exec rejects, 0 auth/exec/sftp | evidence/part2-ssh.log | |
| AS-TC-107 | PASS | SSH: "AS-TC-107" | evidence/part2-ssh.log | |
| AS-TC-108 | PASS | SSH: "AS-TC-108": last char changed -> refused | evidence/part2-ssh.log | |
| AS-TC-109 | PASS | SSH: "AS-TC-109": '' -> refused | evidence/part2-ssh.log | |
| AS-TC-110 | PASS | SSH: "AS-TC-110": matching SHA256:<base64> -> exec ok, server recorded the command | evidence/part2-ssh.log | Control. |
| AS-TC-111 | PASS | CORE: "AS-TC-111": registry.slots() returns the 3 slots with names and kinds | evidence/part2-core-index.log | |
| AS-TC-112 | SKIPPED (manual) | Not run | - | The channel is registered by basic-ui, not by this change (case's own skip reason, Q7). Observed: scaffold registers only core:tools:list (see AS-TC-132). |
| AS-TC-113 | PASS | CORE: "AS-TC-113" | evidence/part2-core-index.log | |
| AS-TC-114 | PASS | CORE: "AS-TC-114" | evidence/part2-core-index.log | |
| AS-TC-115 | PASS | SSH: "AS-TC-115": probe returns SHA256:<base64> equal to a fingerprint computed independently in the test from the server host key; server saw 0 auth/exec/sftp; server has 0 open connections afterwards | evidence/part2-ssh.log | |
| AS-TC-116 | PASS | SSH: "AS-TC-116": exec and upload rejected after probe | evidence/part2-ssh.log | |
| AS-TC-117 | PASS | SSH: "AS-TC-117" | evidence/part2-ssh.log | |
| AS-TC-118 | PASS | SSH: "AS-TC-118": host record unchanged (fingerprint still ''); exec still refused | evidence/part2-ssh.log | |
| AS-TC-119 | PASS | SSH: "AS-TC-119": ECONNREFUSED SshError in 1 ms, host record unchanged | evidence/part2-ssh.log | The explicit-timeout path (silent, non-answering server) was not exercised; only connection refused. |
| AS-TC-120 | PASS | CORE: "AS-TC-120" | evidence/part2-core-index.log | |
| AS-TC-121 | PASS | CORE: "AS-TC-121": keys of ok entry = id,status,title; error only on failed | evidence/part2-core-index.log | |
| AS-TC-122 | PASS | CORE (part2-index.test.ts): real src/main/index.ts run against a fake electron module; captured ToolContext.session.hold('renew') returns a function, calling it does not throw, returns undefined | evidence/part2-core-index.log | ToolContext is built inline in index.ts main(). |
| AS-TC-123 | PASS | CORE (part2-index): hold twice, release in reverse order and twice each, no throw | evidence/part2-core-index.log | |
| AS-TC-124 | PASS | CORE (part2-index): cipher.encrypt output byte-equals input; decrypt round trip returns the same bytes | evidence/part2-core-index.log | |
| AS-TC-125 | PASS | CORE: "AS-TC-125": registered secret in load error text replaced by [REDACTED] | evidence/part2-core-index.log | |
| AS-TC-126 | PASS | CORE: "AS-TC-126": remove rejects with HostRemovalError 'in active run'; host still listed | evidence/part2-core-index.log | |
| AS-TC-127 | PASS | CORE: "AS-TC-127" | evidence/part2-core-index.log | |
| AS-TC-128 | PASS | CORE: "AS-TC-128" | evidence/part2-core-index.log | |
| AS-TC-129 | PASS | CORE: "AS-TC-129" | evidence/part2-core-index.log | |
| AS-TC-130 | PASS | CORE: "AS-TC-130" | evidence/part2-core-index.log | |
| AS-TC-131 | PASS | CORE: "AS-TC-131": import specifiers of src/main/core/hosts.ts (non-empty list) contain nothing matching 'tools' | evidence/part2-core-index.log | |
| AS-TC-132 | PASS | CORE (part2-index): real index.ts with fake electron; secret stored via the shared SecretsService; every dispatcher channel invoked through the real hangar:invoke handler with 9 payload shapes; responses and events serialized; none contains the secret | evidence/part2-core-index.log | Only one channel exists in the scaffold (core:tools:list), so coverage is limited to it; control asserts the secret is really stored. |
| AS-TC-133 | PASS | SSH: "AS-TC-133": exec against server printing a held secret; returned stdout has [REDACTED] and not the value; log file written through LogsService also has no raw value. Control test shows output is raw when the secret is not registered | evidence/part2-ssh.log | SshService itself does not write logs; the log-file part is checked by logging the result through the real LogsService. |
| AS-TC-134 | PASS | CORE: "AS-TC-134" | evidence/part2-core-index.log | |
| AS-TC-135 | PASS | CORE: "AS-TC-135": new service + new redactor on same dir; control shows value NOT redacted before get(); redacted after get() | evidence/part2-core-index.log | |
| AS-TC-136 | PASS | CORE: "AS-TC-098/136" and "AS-TC-136 can a tool channel ever resolve to core:*" | evidence/part2-core-index.log | Same method and caveat as AS-TC-098. Additionally tool id 'core' with action 'hosts:list' does not create core:hosts:list. |
| AS-TC-137 | PASS | CORE: "AS-TC-137": {isSet:false}, no last4 key | evidence/part2-core-index.log | |
| AS-TC-138 | PASS | SSH: "AS-TC-138": stored fingerprint with one letter's case flipped (equal ignoring case, not equal exactly) -> refused, no auth/exec | evidence/part2-ssh.log | |
| AS-TC-139 | PASS | SSH: "AS-TC-139": hex digest, base64 without SHA256: prefix, and padded (trailing '=') variants -> each refused with 0 auth/exec | evidence/part2-ssh.log | The padded variant is an extra of mine. |
| AS-TC-140 | PASS | CORE: "AS-TC-140" | evidence/part2-core-index.log | |
| AS-TC-141 | PASS | CORE: "AS-TC-141": output toBe 'Authorization: [REDACTED]' | evidence/part2-core-index.log | |
| AS-TC-142 | PASS | CORE: "AS-TC-142": same module twice -> registerAll throws | evidence/part2-core-index.log | Message naming the id is TBD (NOT ASSERTED). Observed message: "IPC channel registered twice: tool:cert:*" (names the id inside a channel wildcard). |
| AS-TC-143 | PASS | CORE: "AS-TC-143": two modules id cert with actions a and b -> registerAll throws | evidence/part2-core-index.log | |
| AS-TC-144 | PASS | CORE: "AS-TC-144": four case variants; no h1h1h1..h4h4h4 and no Bearer; 4 x [REDACTED] | evidence/part2-core-index.log | |
| AS-TC-145 | PASS | CORE: "AS-TC-145" | evidence/part2-core-index.log | |
| AS-TC-146 | PASS | CORE: "AS-TC-146" | evidence/part2-core-index.log | |
| AS-TC-147 | PASS | CORE: "AS-TC-147": action a:b -> dispatcher has no channel at all, dispatch('tool:cert:a:b') = UNKNOWN_CHANNEL | evidence/part2-core-index.log | How rejection surfaces is TBD (NOT ASSERTED). Observed: registerAll does not throw; tool cert is listed as failed with error "invalid action name: a:b". |
| AS-TC-148 | PASS | CORE: "AS-TC-148": ':a', 'a:', ':' each through a fresh registry -> no channel; also scoped().handle() throws for each (and a:b) | evidence/part2-core-index.log | |
| AS-TC-149 | FAIL | CORE: "AS-TC-149": 3 operations created in order 2026-12-10, 12, 11; listOperations limit 3 | evidence/part2-core-index.log | See defect D1. |
| AS-TC-150 | PASS | CORE: "AS-TC-150": cursor (next=4) from a 5-op service passed to a 1-op service -> items [] and no error | evidence/part2-core-index.log | |
| AS-TC-151 | PASS | CORE: "AS-TC-151": zero-op service + foreign cursor -> empty page, no error | evidence/part2-core-index.log | Malformed cursor is TBD, NOT ASSERTED. Observed: 'garbage' and NaN -> empty page; -5 -> all 5 items; 1.5 -> items from index 1 (fractional start accepted). Raw output in the log. |
| AS-TC-152 | PASS | CORE: "AS-TC-152": error has no tk55tk55, has [REDACTED], keeps 'load failed for' and 'at stage 2' | evidence/part2-core-index.log | |
| AS-TC-153 | PASS | CORE: "AS-TC-153": dispatch tool:bad:a = UNKNOWN_CHANNEL, handler spy not called | evidence/part2-core-index.log | |
| AS-TC-154 | PASS | CORE: "AS-TC-154": no tool:bad:* channels; channel list is exactly the two good tools; both callable | evidence/part2-core-index.log | |
| AS-TC-155 | PASS | HYG: "AS-TC-155": host.example.com and a.b.example.com -> both mechanisms exit 0 | evidence/part2-hygiene.log | |
| AS-TC-156 | PASS | HYG: "AS-TC-156": notexample.com, example.com.evil.org, example.org -> check fails each | evidence/part2-hygiene.log | Caught by the tracked-file test only; gitleaks has no domain rule. |
| AS-TC-157 | FAIL | HYG: "AS-TC-157": fixture A { "version": "10.20.30.40" }, fixture B host=10.20.30.40 | evidence/part2-hygiene.log | See defect D2. B fails as expected. |
| AS-TC-158 | PASS | HYG: "AS-TC-158": three 2001:db8::/32 addresses -> both exit 0 | evidence/part2-hygiene.log | Neither mechanism looks at IPv6 at all (see 159), so this passes trivially; it cannot fail for the right reason. |
| AS-TC-159 | NOT ASSERTED (TBD) | HYG: "AS-TC-159" (records only) | evidence/part2-hygiene.log | Observed: 2001:db9::1, 2001:db7:ffff::1, 2001:4860:4860::8888 all PASS (gitleaks 0, tracked-file test 0): IPv6 outside 2001:db8::/32 is not checked. |
| AS-TC-160 | PASS | HYG: "AS-TC-160": 198.51.100.7 in src/main/x.ts, src/tools/cert/y.test.ts, docs/z.md -> check fails for each | evidence/part2-hygiene.log | docs/z.md is caught by gitleaks only (tracked-file test exit 0; it only reads src, test, scripts, .githooks, hosts.example.json). docs/qa, openspec, architecture.md, README.md are exempt from the IP rule in .gitleaks.toml (declared deviation). |

## Defects

### D1 (AS-TC-149): operations are listed in reverse creation order, not newest start time first
- Severity: S3 (wrong ordering only when operation start times are not monotonic in creation order, e.g. clock change; no data loss).
- Repro: `cd /tmp/qa-hangar-uOxQGC && npx vitest run test/qa/part2-core.test.ts -t "AS-TC-149"` (test creates 3 operations with `LogsService` clock returning 2026-12-10, 2026-12-12, 2026-12-11 in that order, then `listOperations({month:'2026-12', limit:3})`).
- Expected (case): "Operations come back as 2026-12-12, 2026-12-11, 2026-12-10 (newest first)".
- Actual: `expected [ '2026-12-11', '2026-12-12', ...(1) ] to deeply equal [ '2026-12-12', '2026-12-11', ...(1) ]` (received order 12-11, 12-12, 12-10). Cause visible in `src/main/core/logs.ts`: `listOperations` does `[...byId.values()].reverse()` (insertion order reversed), with no sort by `startedAt`.
- Evidence: evidence/part2-core-index.log

### D2 (AS-TC-157): a version string is flagged as a foreign IP by both mechanisms
- Severity: S3 (false positive: blocks commit/test run for a legitimate `"version": "10.20.30.40"`; workaround is to change the string or add an allowlist entry).
- Repro: create `src/qa-fixture/fixture.json` containing `{ "version": "10.20.30.40" }` in a git-initialised copy; run `gitleaks detect --source <dir> --config .gitleaks.toml --no-git --redact --exit-code 2` and `vitest run test/repo-hygiene.test.ts -t "code, tests and fixtures hold only"`. (Automated: `npx vitest run test/qa/part2-hygiene.test.ts -t "AS-TC-157"`.)
- Expected (case): "A passes (version string); B fails (foreign IP)".
- Actual: `gitleaks exit=2 (leaks found: 1); tracked-file test exit=1 => check FAILS` for fixture A; test assertion `A (version string) must pass: expected true to be false`. The `.gitleaks.toml` allowlist and the hygiene test have no version-string exemption.
- Evidence: evidence/part2-hygiene.log (lines `CHECK src/qa-fixture-15/fixture.json`)

## Observations (not pass/fail)
- Developer-declared deviations (core:tools:list channel, `SHA256:` + unpadded base64 fingerprint, `describe(name, kind)`, gitleaks path exemptions and hygiene test scope) are consistent with what I ran; the unpadded fingerprint format was used as the "matching" value in AS-TC-110/115.
- The domain check exists only in the tracked-file test (src, test, scripts, .githooks, hosts.example.json); gitleaks does not check domains, and nothing checks IPv6.
