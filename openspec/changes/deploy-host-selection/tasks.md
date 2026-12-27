# Tasks

## 1. Deployment to chosen hosts (after `design.md` 1 to 3)

- [x] 1.1 Let the store clear the results of several hosts in one write; a store test shows one write and that other results stay Deploy also removes, in the same write, results of hosts that are no longer targets.
- [x] 1.2 Check only the hosts to be processed, for Deploy, "Retry host" and "Force redeploy"; workflow tests cover an incomplete host that is not processed (accepted) and one that is (refused, nothing cleared, no connection)
- [x] 1.3 Require the host ids in the deploy request and process only those; workflow and channel tests cover subset, kept results, completion in two deployments, a target left out, empty, unknown, duplicate, missing and malformed ids, and no target; also a test that Deploy from the dialog removes results of hosts that are no longer targets, while "Retry host" removes only its own Also a test that Deploy from the dialog removes results of hosts that are no longer targets, while "Retry host" removes only its own.
- [x] 1.4 Pass the ids in the existing main-process tests that call Deploy, without weakening their other assertions (page tests and a fully passing `npm test` belong to group 2)

## 2. Dialog on the Run tab (after `design.md` 4)

- [x] 2.1 Use one function for the deployment state of a host in the Deployment targets tab and the dialog; the existing tests of that tab pass unchanged
- [x] 2.2 Open "Deploy certificate" from "Deploy" with preselection, disabled hosts, "Select all" / "Deselect all", the count and the messages; page tests cover the scenarios of the first four requirements of the spec
- [x] 2.3 Send the selection, block a second press and Escape while waiting, close when accepted, stay open with the error when refused; page tests cover each
- [x] 2.6 Update the existing page tests that press Deploy; `npm test` passes
- [x] 2.4 Add the six states `RunDeploySelect`, `RunDeploySelectSome`, `RunDeploySelectNone`, `RunDeploySelectWarnings`, `RunDeploySelectNotReady` and `RunDeploySelectRefused` to `scripts/capture/fixtures.cjs`; compare each capture with its mockup in light and dark, correct visual differences, and list the result in `review.md` Also capture the dialog with 20 hosts in a 900 x 600 window. `scripts/capture/main.cjs` needs checkbox and second-"Deploy" actions for the states that require them.
- [x] 2.5 Describe the choice of hosts in `README.md` where Deploy is described, in both languages

## 3. Integration check

- [x] 3.1 `npm run typecheck`, `npm run lint`, `npm test`, `npm run build` and `npm run smoke` pass
