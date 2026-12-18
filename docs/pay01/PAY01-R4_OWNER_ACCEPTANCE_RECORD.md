# PAY01-R4 — Owner Interface Acceptance Record

## Approval

**Owner:** Andrew Serrazina
**Date:** December 13, 2026
**Scope of approval:** the PAY01 operational interfaces —
- Dispatch Center
- Invoicing
- Instructor compensation / Payroll
- Financial Dashboard

**Reviewed implementation:** PR #381 (`andrewserrazina/apexaviation`), branch
`claude/pay01-ops-invoicing-payments`, commit
`8c89dfee667d2c6019bbc97bf1ab6c65df297231`.

**Owner's own words (verbatim), opening the PAY01-R4 directive:**
> "Owner decision: Andrew Serrazina has approved the PAY01 operational interfaces as of
> December 13, 2026. This approval covers: Dispatch Center. Invoicing. Instructor
> compensation / Payroll. Financial Dashboard. Record this acceptance against PR #381 and
> its reviewed implementation at commit `8c89dfee667d2c6019bbc97bf1ab6c65df297231`. Do not
> request additional interface approval unless a material change is introduced."

## What this approval does and does not authorize

**Does:** confirms the four interfaces above, as implemented at the cited commit, are
accepted for the controlled operational deployment prepared under PAY01-R4 (see
`PAY01-R4_PRODUCTION_RUNBOOK.md`) — i.e., the UI/UX and the operational logic behind them
(dispatch, custom invoicing lifecycle, instructor compensation, financial reporting) do
not require another owner review cycle before that deployment, so long as nothing material
changes between now and then.

**Does not:**
- Authorize merging PR #381.
- Authorize applying any of the v176–v185 production migrations.
- Authorize deploying any production Edge Function.
- Authorize activating live payment collection, live Stripe credentials, or any
  production Stripe configuration change.
- Authorize activating any TAX01/live tax rate.
- Cover #121 (student payment-method UI) — not part of this approval's named scope, and
  its own underlying Stripe test-mode validation remains separately deferred per the
  owner's earlier, explicit "Skip that for now."

Each of those remains a distinct, separate authorization boundary, as stated explicitly
in the PAY01-R4 directive itself and unchanged by this interface approval.

## Commits since the approved commit

As of this document, `8c89dfee667d2c6019bbc97bf1ab6c65df297231` remains the HEAD commit
the owner's approval was recorded against — no commits have been added to the four
approved interfaces since. PAY01-R4's own work (this release-preparation pass) adds
commits for release-readiness artifacts (migration/deployment runbook, security/
TAX01-enforcement re-verification, this record) — per the directive, these do not
constitute a material change to the four approved interfaces themselves and do not
require re-approval; if any future commit does materially change Dispatch Center,
Invoicing, Payroll, or the Financial Dashboard, fresh approval should be sought for that
change specifically, not assumed to be covered by this record.

## Where this is also recorded

- PR #381's own description (`andrewserrazina/apexaviation`) links to this document and
  states the approved commit and scope.
- `docs/pay01/PAY01-R4_RELEASE_READINESS_REPORT.md` cites this record as part of its
  GO/NO-GO determination for operational deployment.
