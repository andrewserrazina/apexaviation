# Release and Rollback Plan

## Current state

Everything in this Project Takeoff pass lives on branch `claude/project-takeoff`, committed locally, **not pushed, not merged, not deployed.** Per directive §11, PR merging and production deployment both require separate explicit approval beyond this audit pass.

## What's on the branch today

One commit (`8639e2c`): adds `landing_page_viewed` analytics instrumentation to 12 static marketing pages (`ANALYTICS-01` in `EXECUTION_BACKLOG.md`). Purely additive inline `<script>` tags and, where missing, a CDN/library `<script src>` include. No database migration, no Edge Function change, no removal of any existing functionality.

## Release gate for this commit, once approved

1. Push branch, open PR against `main`.
2. Confirm CI (lint/test/build) passes — expected clean, since the portal test suite is untouched by a `site/`-only change.
3. Screenshot/console-error spot-check in the PR description (already have 4-page Playwright verification from this pass; recommend re-confirming the remaining 8 pages before merge for completeness).
4. Merge → Cloudflare Pages auto-deploys per existing CI/CD wiring (confirmed working pattern from prior sprints in this repo).
5. Post-merge: re-pull a GSC/analytics export after ~1 week of traffic and confirm the "unclassified" share of landing-page events has dropped materially from the 164/413 November baseline (an exact target number isn't meaningful here — the fix should show up as a visible shift, not a precise percentage, since traffic mix changes week to week).

## Rollback procedure, if needed

Trivial: revert commit `8639e2c` (or redeploy the prior Cloudflare Pages build). No data was written anywhere — this is a client-side instrumentation change only, so a rollback has zero data-integrity concerns. No migration to reverse.

## Release gates for future, not-yet-implemented items

Each `needs-approval` item in `EXECUTION_BACKLOG.md` that includes a database migration (`LEADS-05`, `CRM-01`, `SCHED-01`) must, before merge:
1. Be reviewed and approved as its own migration, per directive §7 ("no production migrations without explicit approval").
2. Be additive-only (new columns/tables, no renames, no drops) — consistent with every schema change already made across this repo's 168+ migrations.
3. Include the specific missing test coverage called out for that item in `TEST_AND_VERIFICATION_REPORT.md`.
4. Have an explicit, written rollback note (for an additive migration, typically: the new column/table can simply go unused; only drop it if genuinely abandoning the feature, and only after confirming no code path still reads it).

No item in this pass has reached that stage yet — this plan is a template for when one does, not a record of a completed release.

## What "done" looks like for Phase A

Per directive §12: an evidence-grounded audit (delivered — this directory), plus any isolated P0 corrections clearly supported by it (one delivered — `ANALYTICS-01`). Phase A is not "every backlog item implemented" — per the directive's own instruction not to implement every proposed feature immediately. The remaining `EXECUTION_BACKLOG.md` items are Phase B/C/D work, pending the approvals listed in `CURRENT_STATE_AUDIT.md` §13.
