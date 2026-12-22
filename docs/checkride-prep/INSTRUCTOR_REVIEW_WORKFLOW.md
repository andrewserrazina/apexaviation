# Instructor content-review workflow

All new and revised aviation content is a draft until Andrew Serrazina approves it. Nothing is
approved automatically, including content that passes every automated check: the checks confirm
that citations exist and ACS codes are real, not that the statement is correct.

## Order of review

1. The audit findings for current Private Pilot questions
   (`docs/checkride-prep/ppl-audit-part1.md`, `part2.md`): anything marked incorrect or
   outdated affects paying students today.
2. The "verify first" lists in `QA_REPORT.md`.
3. Instrument questions rated `regulatory`, then the rest, then scenarios and flows.
4. Commercial, in the same order.

## In the portal

Training Records → Checkride Review (admin only; works after V195 and seeding).

1. Choose product, type and status.
2. Open an item. You see exactly what a student will read, with sources.
3. **Start review**, then **Approve** or **Request changes** (notes required).
4. For a change, edit the JSON in `content/checkride-prep/`, run the validator, re-seed. The
   edit arrives as a new draft version; the approved version stays live until you approve it.

## Reviewer checklist per item

- The cited passage actually says this.
- Regulation, recommendation and aircraft-specific procedure are not blurred.
- Numbers, times and distances are right and current.
- The question asks for understanding, and the answer is what you would accept orally.
- Nothing implies an FAA endorsement or what a particular examiner will do.

## Before reviewing outside the portal

Until V195 is applied, review the JSON files or the pull request diffs directly.

## Publishing Private Pilot revisions to the current product

Approving a Private Pilot revision does not change the live question bank.
`portal/checkride-publish-ppl-revisions.sql` copies approved revisions onto the existing
question ids (so student progress is kept), after saving the previous text in
`dpe_question_revision_backup`. It is run deliberately, by the owner. New Private Pilot gap
questions stay in the new experience until you decide to add them to the live bank.
