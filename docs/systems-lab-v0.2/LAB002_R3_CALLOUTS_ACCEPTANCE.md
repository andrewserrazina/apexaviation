# LAB002 "Why it matters" callouts: instructor acceptance record

**Status: PENDING INSTRUCTOR ACCEPTANCE.** These callouts are not part of the owner approval of 2026-12-06 (`instructor-approval-record.json`). That approval covers different files, and this file was not in it.

| | |
|---|---|
| File | `site/systems-lab/content/o360-four-stroke-callouts.json` |
| Version | **0.2.0** (revised wording), `status: "draft"` |
| Content digest | `5796e0a5c2b1aaa7a5881e306cb374d14a9d7d81ed5e0d32addcc5411fbc3440` (`test/systems-lab/tools/approval-digest.mjs`, which ignores `status` and `review`) |
| Git blob at recording | `16015a51bb4bf2895cc287225718404f9cf8b81e` |
| Origin | Owner response to LAB002-R4 (2026-12-11): revised wording supplied by the owner and entered verbatim by Claude. It replaces the R3 text (version 0.1.0, digest `c3b73815…25c44c1`, blob `00b0ca80…`). Claude did not write, edit or technically review the text. |
| Where students see it | **Preview hosts only** (localhost and Cloudflare branch previews), via the same preview gate as other draft content. It is not in the release packager's allowlist, so a production build never contains it. Each callout shows a "Draft · pending instructor review" chip. |

## Text submitted for acceptance (version 0.2.0)

| Placement | Text |
|---|---|
| Stroke card, Intake | The cylinder draws in a fuel-air mixture. Restrictions in the induction system can reduce airflow and available engine power. |
| Stroke card, Compression | The piston compresses the fuel-air mixture before ignition. Poor cylinder compression can reduce engine power and efficiency. |
| Stroke card, Power | Expanding combustion gases drive the piston, turning the crankshaft and ultimately the propeller. |
| Stroke card, Exhaust | The piston expels burned gases, preparing the cylinder for the next intake stroke. |
| Cycle timeline card | Staggered power strokes across the four cylinders help deliver smoother, more continuous torque to the crankshaft. |

The stroke card shows the callout for the followed cylinder's current stroke, under the short description. The callouts are hidden in the Learn tab's compact stroke strip, so the guided step stays the focus.

## Points for the reviewer

These are observations, not proposed edits. The text has not been changed.

1. **Intake:** the revision names the induction system, which resolves the R3 note that "Restrictions" was unspecified.
2. **Compression:** consistent with the approved Diagnose scenario on leaking compression ("Lower compression, so a weaker power stroke from that cylinder").
3. **Power:** consistent with the approved lesson ("the only stroke that produces power"). The crankshaft-to-propeller link matches direct drive on the O-360-A4M (TCDS E-286, already in Sources).
4. **Timeline:** consistent with the approved guided step 8 (power strokes 180° apart, firing order 1-3-2-4).

## Revision history

| Version | Date | Change |
|---|---|---|
| 0.1.0 | 2026-12-10 | Owner wording, LAB002-R3 brief §3 |
| 0.2.0 | 2026-12-11 | Owner's revised wording, LAB002-R4 owner response. Supersedes 0.1.0; neither version was accepted |

## To accept for release

1. The instructor confirms the text, or supplies edits. Any edit changes the digest and needs a new record.
2. Record the acceptance in `instructor-approval-record.json`: add an entry for this file with its version, blob and `content_sha256`, plus the approver, credentials and date.
3. Change the file's `status` from `draft` to `candidate`.
4. Remove the preview-host gate in `o360-app.js` (`CALLOUTS_URL`).
5. Add `content/o360-four-stroke-callouts.json` to the lab's `assets` in `content/labs.json`.
6. Remove the "Draft · pending instructor review" chip.
7. Update `o360-r3.test.mjs` and `release-package.test.mjs` to match.

Release of LAB 002 itself still depends on its existing gates (TCDS E-286 current revision and instructor technical review).

| Decision | Name / credentials | Date | Notes |
|---|---|---|---|
| _pending_ | | | |
