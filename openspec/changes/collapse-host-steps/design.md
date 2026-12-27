# Design

## Context

The Stored certificate card on the Run tab (`CertificateCard` in `src/tools/cert/ui/Page.tsx`) draws one entry per host from the certificate view: summary, error, steps and button in one block. The view already carries everything needed, so only the page changes.

## Goals / Non-Goals

**Goals:** less height by default without hiding a failure or an action.

**Non-Goals:** no new data, no stored preference.

## Decisions

- **The summary line is a real button** that reports its expanded state (`aria-expanded`). The steps are not rendered while collapsed. Rejected: the native `details` element, because "Retry host" / "Force redeploy" would have to sit inside its summary, a control within a control.
- **The action button is beside the summary button**, not inside it, so pressing it cannot open or close the steps.
- **Which hosts are open is state of the card, by host id.** It therefore survives progress events and a result that is replaced, and is gone when the tab is left, because the Run panel is then unmounted.
- **The error is outside the collapsed part.** It no longer follows the badge after a dash; it has its own line.
- **A host without steps** uses the same line without a button; the space of the arrow is kept so that all names align.
- The arrow is the existing "down" icon, turned to the right while collapsed. No new icon.

## Risks / Trade-offs

- [A long error text still takes height while collapsed] → Accepted: it appears only for failed hosts.
- [Text in the badge and the note is separate elements, so the accessible name can lose its spaces] → The page test checks the full name, for example "h2: verified (TLS not checked)".

## Migration Plan

None: no stored data and no request changes.
