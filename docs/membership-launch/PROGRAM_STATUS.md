# Membership launch — program status

As of 2026-12-28. Systems Lab entitlement branch `feature/apex-mem-036-systems-lab-entitlement`, stacked on `feature/apex-mem-036-conversion-foundation`.

**Membership is not launched.** The foundation and Systems Lab changes are draft review candidates. Nothing was deployed, merged, sent, published, billed or mutated in production.

## Status vocabulary

| Status | Meaning |
|---|---|
| completed/verified | Done and checked in this repository |
| implemented-awaiting-deployment | Code is in a branch and tested locally; not live |
| prepared-awaiting-activation | Draft, plan or default-off capability; needs approval to switch on |
| blocked | Cannot proceed until a named dependency is resolved |
| not-started | No work product exists |

## Summary

| Item | Status |
|---|---|
| MEM-036 website-wide membership conversion | implemented-awaiting-deployment |
| MEM-036 Systems Lab premium eligibility | implemented-awaiting-deployment (draft PR #482; v200 not applied) |
| MEM-037 onboarding / first-use audit | completed/verified (audit only) |
| MEM-037/042 training-plan row dispatch fix | not-started (patch recorded, not applied) |
| MEM-038 lifecycle email audit | completed/verified (audit only) |
| MEM-038 membership lifecycle emails | not-started |
| MEM-039 analytics contract | completed/verified (document only) |
| MEM-039 membership dashboard | not-started |
| MEM-040 ManyChat / social funnel | prepared-awaiting-activation (draft, unpublished) |
| MEM-041 existing-customer upgrade campaign | prepared-awaiting-activation (draft, unpublished) |
| MEM-042 retention audit | completed/verified (audit only) |
| Live checkout and self-service billing | blocked |
| Production launch | blocked |

## Current blockers

The first four are as reported by the owner for this work; they were **not re-verified** here.

1. The deployed `create-checkout-session` and `create-billing-portal-session` functions have drifted from the repository. A read-only probe of `membership-stripe-webhook` returned HTTP 400 `Bad signature` for unsigned GET/POST requests, so the endpoint is present; signed test-mode processing remains unverified.
2. Production subscriptions and membership events are zero: no end-to-end purchase has been observed.
3. Browser acceptance testing is unavailable.
4. AO-OPS-004 recovery / migration is pending. This branch does not touch it.

Found during this work:

5. Read-only production metadata shows v197 membership objects and v198 checkout reservations already exist, although the repository migration files still carry NOT APPLIED labels. Do not reapply v197. Reconcile the canonical migration ledger/checksums and verify the effective membership flag and deployed resolver functions before activating the v200 Systems Lab gate.
6. `site/terms.html` has no auto-renewal or membership cancellation terms. Needs owner / legal review.

See [RELEASE_SEQUENCE.md](RELEASE_SEQUENCE.md) for ordering and [FINAL_LAUNCH_REPORT.md](FINAL_LAUNCH_REPORT.md) for test evidence.
