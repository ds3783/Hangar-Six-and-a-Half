# Design: keep the newest certificate per domain and show its details

## Context

- `CertStore.prune` (`src/tools/cert/store.ts`) removes versions older than the current one, except current and previous. It is called only by `settle` in `src/tools/cert/workflow.ts`, after every target is verified.
- A new certificate is stored only by the `download` step in `workflow.ts` (`saveVersion`). The old-layout conversion copies files and does not use it.
- `certificate()` in `workflow.ts` already returns only the newest version of the configured domain.
- Each certificate file holds `names` and `notBefore`. The certificate file format does not change.

## 1. When older versions are removed

Replace `prune` with one store operation: remove every version of a domain except the ones named. `settle` no longer removes anything. For each removed version:

1. In one update of `certificate-state.json`: delete its result entry; if it is marked current, delete that marker (and keep its expiry date, section 3). Version names are timestamps, so a name can occur again and must not inherit a marker.
2. Delete its old key file (`old-private-keys/`), as `prune` does today.
3. Delete the certificate file.

- **After storage.** `download` calls it after the run has been saved as `DOWNLOADED`, keeping the version just stored. "Every other version", not "older by name": a clock that moved backwards must not delete the new certificate.
- **A failure to remove**, or the app quitting before removal, does not fail the run or the deployment. A warning is logged, the other versions are still tried, the page lists only the newest, and the next storage of the domain removes the leftovers.
- **Reissue that does not reach storage:** nothing is removed.
- **Unreadable files** are left: their domain is unknown (as `versions()` does today).
- **No clean-up at update or unlock.** Versions already on disk stay until the next certificate of the domain is stored.
- Other domains are not touched.

## 2. A new certificate is stored while a deployment runs

A reissue and a deployment do not block each other (`local-cert-deploy`), and the deployment reads its certificate file again for every host.

- The workflow records the version being deployed next to the `DEPLOY` execution. A removal skips it and remembers that it is superseded, with the version to keep.
- When the deployment ends, in the `finally` of `enterDeploy` and **before** the session hold is released (removal needs the data key), the superseded version is removed. The deployment itself runs to its end.
- Retry of the older certificate is already refused (`STALE_CERTIFICATE`).

### Lock

Removal must **not** use `enqueue`: `abandonRun` holds that queue while it waits for the run's execution to end, so an execution that waits for the queue deadlocks.

- Add a second serial lock, only for certificate files, built like `enqueue`.
- `enterDeploy` holds it (inside its queued body) from the newest-version check until the execution is launched and the deployed version recorded.
- The removal after storage and the removal after a deployment hold it.
- Order: the queue may take this lock; code holding this lock never takes the queue and never waits for an execution. So there is no cycle.

## 3. Expiry reminder

Until every target has been deployed successfully (`settle` marks the version current), the reminder follows the certificate on the hosts.

- When a removal takes away the version marked current, store `removedCurrent: { notAfter }` in that domain's entry of `certificate-state.json`. `setCurrent` replaces the entry, which drops the field.
- `checkExpiry` takes the expiry date from the current version file; if there is none, from `removedCurrent`, **only when a certificate of the domain is stored**. No stored certificate: no reminder.
- When the newest stored version is not the current one, the notification says to deploy the stored certificate instead of "Start a reissue".
- A certificate file removed by hand records nothing.
- The old-layout conversion (`tools/cert/convert.ts`), which also handles a restored backup, keeps `removedCurrent` and does not set `current` in an entry that has it. Without this a restored older certificate would become the one the reminder follows.
- Restored older version files stay until the next storage, like other leftovers.
- The field is optional; no state format change. An older release ignores it.

## 4. Host removal guard

Unchanged. All targets are protected while a deployment executes; otherwise a configured target that failed for the newest certificate protects them. A newly stored certificate has no results, so it protects nothing.

## 5. Details shown

`CertificateView` (declared in `workflow.ts` and again in `ui/types.ts`) gets two fields copied from the metadata:

| Field | Source | Shown as |
|-------|--------|----------|
| `names` | `meta.names` (subject alternative names) | Domain names, all of them |
| `notBefore` | `meta.notBefore` | Issued |
| `notAfter` (existing) | `meta.notAfter` | Expires |
| `issuedAt` (existing) | time the file was stored | Stored |
| `certificateId` (existing) | | Certificate id |

"Issued" is `notBefore`, the date written in the certificate, not `issuedAt`. `issuedAt` keeps its name and is labelled "Stored". Dates keep the `YYYY-MM-DD` form (UTC). The card (`CertificateCard` in `ui/Page.tsx`) shows the five values as a labelled list instead of one sentence.

## Compatibility and rollback

- No certificate file change. Removed versions cannot be restored.
- `previous` in the state file stays in the format and may point to a removed file, which already counts as absent.
- Rolling back is safe: an older release reads the single stored version.
- There is no local fallback: if the newest certificate is bad, the earlier one is gone. This follows the owner's decision.

## Security

Fewer files are kept; no new kind of data.

## Tests

- Replace the three `prune` cases in `test/cert/store.test.ts`; adapt `test/cert/deploy.test.ts` ("current moves, old versions are removed ..." and the version counts) and `test/data/layout.test.ts`.
- New, each able to fail on the defect it guards:
  - a second reissue without any deployment leaves one file of the domain;
  - a reissue that fails before storage leaves the file;
  - storing during a deployment: all hosts of the running deployment still succeed, and only the new file remains afterwards;
  - abandoning a run while its download is in progress returns (no deadlock); give the test a time limit;
  - after a reissue without deployment, and after a partial deployment, the reminder fires for the old expiry date and asks to deploy;
  - no stored certificate: no reminder, also with `removedCurrent` present;
  - a removal that fails leaves the run `DOWNLOADED` and logs a warning;
  - removing the current version clears the current marker;
  - a certificate of another domain survives;
  - the view and the page show `notBefore` and `names`, with `notBefore` and the stored time on different days.
- A restored old folder after a removal: `current` stays unset and `removedCurrent` is used.
- Also update `scripts/capture/fixtures.cjs` and both `CertificateView` declarations.
- README: the storage section (both languages) no longer says "current and previous".

## Delivered together with `env-data-folder`

Shared files: `tools/cert/convert.ts` (the rule in section 3), the layout tests and README. Neither change adds a data upgrade step: `removedCurrent` is optional and `dataVersion` is unaffected. No order between the two is required.
