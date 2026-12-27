## 1. Configuration tab
- [x] 1.1 Regroup `ConfigPanel` in `src/tools/cert/ui/Page.tsx` into Certificate, Namecheap and Cloudflare sections (spec "Provider sections")
- [x] 1.2 Namecheap section: fields, labels, mapping, checkbox behaviour, validation, help texts and status lines exactly as in "Rulings on QA review"; keep the stored shape
- [x] 1.3 Check against Namecheap's official documentation, or against the sandbox with dummy values only (no account, no key, no owner involvement), that ApiUser, UserName and ClientIp are required request parameters; record the result in `review.md`, and record anything not confirmed as unverified. The change keeps sending them either way
## 2. Verification
- [x] 2.1 Tests (update `test/ui/cert-tabs.test.tsx`, which asserts the old heading "Namecheap and Cloudflare" and the old combined secrets sentence): sections and field placement, one-username save stores equal values, differing stored values turn the checkbox on, invalid IPv4 refused; run lint, typecheck, tests, build, smoke, scan; refresh screenshots of the Configuration tab (the Configuration scene in `scripts/capture/fixtures.cjs`)
