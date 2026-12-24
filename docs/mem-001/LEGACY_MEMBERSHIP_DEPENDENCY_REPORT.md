# APEX-MEM-001 Phase 4 legacy membership dependency report

**Scope:** repository and test evidence only. No production queries, hosted reads, migrations, or provider operations were used.

## Findings

The retired inline membership checkout has no remaining executable fulfillment path in the Phase 3 branch:

- `portal/supabase/functions/create-checkout-session/index.ts` returns HTTP 410 for `purpose === 'join-membership'` and directs new membership traffic to the dedicated test-mode function.
- `portal/supabase/functions/stripe-webhook/index.ts` remains the legacy/standalone webhook. The membership path is isolated in `portal/supabase/functions/membership-stripe-webhook/index.ts` and `_shared/membershipBilling.ts`.
- `portal/supabase/functions/create-billing-portal-session/index.ts` still reads `member_subscriptions` for legacy compatibility. It is not a membership fulfillment writer.
- `portal/supabase/functions/delete-account/index.ts` still deletes a user's `member_subscriptions` rows as part of account deletion. This dependency must remain accounted for before any table retirement claim.
- `portal/src/pages/Analytics.jsx` contains historical explanatory text naming `stripe-webhook` and old membership-era purchase flows; this is reporting/documentation context, not a live subscription dependency.
- The active membership UI and backend use `membership`, `membershipBilling`, `membershipStore`, `loadResolvedAccess`, and `member_subscriptions`.

## Test evidence

- `portal/test/membershipBilling.test.js` exercises the dedicated membership path over real v51/v197 SQL in PGlite with a stand-in Stripe client: activation, renewal, cancellation, payment failure/recovery, full refund, partial refund, disputes, idempotency, reconciliation, standalone retention, and unrelated subscriptions.
- `portal/test/allAccessMembership.pglite.test.js` exercises the unapplied v197 schema, RLS, service-role-only event recording, catalog access, idempotence, and rollback in an isolated PGlite database.
- `portal/test/allAccessEntitlements.test.js` and `portal/src/lib/membership/membership.test.js` verify resolver/UI behavior and standalone access after membership cancellation, expiry, refund, and dispute.
- No test or repository search is evidence that production subscriber rows are empty today. Therefore this report does **not** authorize retirement of `member_subscriptions`, the billing-portal compatibility read, or account-deletion cleanup.

## Retirement gate

Before retiring any legacy subscriber dependency, obtain a separately authorized, read-only production inventory and an owner-approved migration/rollback plan. This phase deliberately stops at repository/test evidence.

## ACS boundaries

No APEX-ACS-002 or APEX-ACS-003 files were edited. `checkride-prep/index.ts` remains outside this Phase 4 change set; the membership resolver boundary is tested without taking ownership of ACS implementation or publication decisions.
