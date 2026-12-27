# deploy-host-selection test cases (run 2026-12-27: all passed, see test-report.md)

Expected results come from `openspec/changes/deploy-host-selection/specs/certificate-deployment/spec.md`. Temporary data folders, fake safeStorage, fake SSH.

| Case | Scenario | Category |
|---|---|---|
| DHS-01 | Open: dialog lists each target with name, address, port, last result; no connection, results unchanged | normal |
| DHS-02 | Cancel and Escape | normal |
| DHS-03 | Host that is not a target is not listed | boundary |
| DHS-04 | No deployment target | boundary |
| DHS-05 | Hosts or settings cannot be read (each) | error |
| DHS-06 | All ready; opened again | normal |
| DHS-07 | Some not ready: disabled, warnings, "1 of 3 hosts selected" | boundary |
| DHS-08 | Select all, Deselect all | normal |
| DHS-09 | None selected; none ready | boundary |
| DHS-10 | One of three: only that host is connected to; the others keep results and steps during and after | normal |
| DHS-11 | Pressed twice; all controls disabled and Escape ignored while waiting | boundary |
| DHS-12 | Request with one confirmed and one unconfirmed target | error |
| DHS-13 | Request with no host, a host that is not a target, or both kinds: refused, nothing changes | error |
| DHS-14 | App ended during a deployment (the one interruption) | error |
| DHS-15 | Earlier result of an unselected host still counts | boundary |
| DHS-16 | Completed in two deployments; a target left out | normal |
| DHS-17 | Another host incomplete: deploy, retry, forced redeploy of web-1 accepted | regression |
| DHS-18 | A processed host incomplete: refused, nothing cleared | error |
| DHS-19 | Newer certificate: error in the dialog, card updated after Cancel | error |
| DHS-20 | Retry host and Force redeploy open no dialog | regression |
| DHS-21 | 20 hosts at 900 x 600: developer's capture, viewed only | boundary |
| DHS-22 | Six mockup states, light and dark: developer's captures, viewed only | regression |
| DHS-23 | Host no longer a target: its result is removed by Deploy from the dialog; kept by Retry host, Force redeploy and a refused request; unselected targets keep theirs | boundary |
| DHS-24 | Not a spec scenario: focus after the dialog closes (developer change in shared Dialog.tsx) | regression |
