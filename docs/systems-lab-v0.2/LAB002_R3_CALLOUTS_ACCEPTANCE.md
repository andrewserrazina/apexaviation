# LAB002-R3: "Why it matters" callouts, instructor acceptance record

**Status: PENDING INSTRUCTOR ACCEPTANCE.** These callouts are not part of the owner approval of 2026-12-06 (`instructor-approval-record.json`). That approval covers different files, and this file was not in it.

| | |
|---|---|
| File | `site/systems-lab/content/o360-four-stroke-callouts.json` |
| Version | 0.1.0, `status: "draft"` |
| Content digest | `c3b73815c04f22cef57db57ac8614de04e1c41793d502bbf0a540361c25c44c1` (`test/systems-lab/tools/approval-digest.mjs`, which ignores `status` and `review`) |
| Git blob at recording | `00b0ca809a57284eff16fc08b8a674bbf39e06aa` |
| Origin | Owner brief LAB002-R3, section 3 (2026-12-10). The wording was supplied by the owner and entered verbatim by Claude. Claude did not write, edit or technically review the text. |
| Where students see it | **Preview hosts only** (localhost and Cloudflare branch previews), via the same preview gate as other draft content. It is not in the release packager's allowlist, so a production build never contains it. Each callout shows a "Draft · pending instructor review" chip. |

## Text submitted for acceptance

| Placement | Text |
|---|---|
| Stroke card, Intake | The cylinder draws in the fuel-air mixture needed for combustion. Restrictions can reduce available engine power. |
| Stroke card, Compression | Compressing the mixture prepares it for efficient combustion. Poor compression can reduce engine performance. |
| Stroke card, Power | Combustion drives the piston, producing torque that ultimately turns the propeller. |
| Stroke card, Exhaust | Removing burned gases prepares the cylinder for its next intake stroke. |
| Cycle timeline card | Staggered power strokes across the four cylinders help maintain continuous engine rotation. |

The stroke card shows the callout for the followed cylinder's current stroke, under the short description. The callouts are hidden in the Learn tab's compact stroke strip, so the guided step stays the focus.

## Points for the reviewer

These are observations, not proposed edits. The text has not been changed.

1. **Intake:** "Restrictions" is not specified. A student may read it as induction-system restrictions in general, such as a blocked air filter or carburetor ice. If that is the intent, the wording stands.
2. **Compression:** consistent with the approved Diagnose scenario on leaking compression ("Lower compression, so a weaker power stroke from that cylinder").
3. **Power:** consistent with the approved lesson ("the only stroke that produces power"). It adds the torque-to-propeller link. The O-360-A4M is direct drive (TCDS E-286, already in Sources).
4. **Timeline:** consistent with the approved guided step 8 (power strokes 180° apart, firing order 1-3-2-4).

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
