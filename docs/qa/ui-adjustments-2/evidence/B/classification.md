# Baseline diff classification (baseline 10a561b6ea84 vs current ad80615bdbe6), UA2-B
Diff file: baseline-diff.txt (`diff -r baseline/snapshots /tmp/ua2-after`). Determinism: two runs, `diff -r` empty (determinism-diff.txt).
Dumps: baseline 93 + manifest; after 90 + manifest. 3 dumps disappear (chain-check). No new dump files.

| # | Differing lines | Count | Spec item | Verdict |
|---|-----------------|-------|-----------|---------|
| 1 | `Hangar6` -> `Hangar 6½` (sidebar header text line) | 40 dumps | Product name | decided |
| 2 | new `button | "Show password" |` after each password input (set-password 2x6 dumps, lock 1x6, security 3x7 = 39) | 39 | Show password | decided; no `Hide password` line in any dump (no dump has a shown field) |
| 3 | `Choose 10 to 128 characters.` -> `Choose 6 to 20 characters.` (set-password helper) | 6 | Length 6 to 20 | decided |
| 4 | `The password must have 10 to 128 characters` -> `6 to 20` (set-password and change-password error) | 2 | Length 6 to 20 | decided |
| 5 | Removed lines in 10 cert-config dumps: heading "Check a certificate chain", text "Check a certificate chain", help text "Paste the chain...", textbox "Certificate chain", button "Check chain", text "Check chain" (6 lines x 10 dumps) | 60 | Chain check removed | decided |
| 6 | Dumps `cert-config__chain-check-{trusted,untrusted,error}.txt` no longer produced (their states cannot exist) | 3 files | Chain check removed | decided |
| 7 | `value=<N chars masked>` of typed password fixtures (25->20, 21->20) | 22 lines (11 pairs) | NONE: caused by my adaptation of the typed fixture values to fit the 6-20 rule (B-baseline-text.test.tsx header) | fixture only, not a UI change |
| - | Hidden username input line | 0 | The dump filter skips aria-hidden elements, so this input never appears in dumps; asserted in B-ui.test.tsx UA2-B-020 | n/a |
| - | Any other differing line | 0 | - | no unexpected difference |
