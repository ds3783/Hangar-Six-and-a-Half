# Tasks

## 1. Host entries on the Run tab

- [x] 1.1 Collapse the steps of each host behind its summary line, with the error and the action button outside the collapsed part; page tests cover every scenario of `specs/host-results/spec.md`, and the existing page tests pass
- [x] 1.2 Add the state `RunHostExpanded` (web-1 and web-2 opened) to `scripts/capture/fixtures.cjs`; compare the captures of `RunHostExpanded`, `RunDeployFailed`, `RunDeploying`, `RunPaused`, `RunFinished` and `RunCleanupFailed` with their mockups in light and dark, correct visual differences, and list the result in `review.md`
- [x] 1.3 Update the "Hosts" item of the Stored certificate card in `docs/design-prompt.md` and remove "Not in the app yet" from the section in `docs/design/README.md`; both describe the implemented behaviour

## 2. Integration check

- [x] 2.1 `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`, `npm run package` and `npm run smoke` pass
