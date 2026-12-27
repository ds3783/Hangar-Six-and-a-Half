# Change: ui-adjustments-3

## Why
Item 5 of the owner's second list said Deployment targets should be configured in the Certificates tool, not in Settings. I found the section already inside Certificates > Configuration and made no change. The owner replied (2026-12-19): "这部分你没有实现,可以作为一个单独的tab设置" — it should be its own tab. Depends on `ui-adjustments-2`.

## What
- The Certificates page gets a third tab, "Deployment targets", next to "Run" and "Configuration".
- The deployment-target settings (per-host paths, owner, group, mode, services and their commands, and the command confirmation) move from the Configuration tab to the new tab.
- The Configuration tab keeps the certificate section and the Namecheap and Cloudflare section.

## Out of scope
Any change of what is saved, validated or confirmed; Settings; other tools.

## Acceptance
Both tabs save and confirm exactly as before; no data is lost when switching tabs; existing tests pass except those tied to the location.
