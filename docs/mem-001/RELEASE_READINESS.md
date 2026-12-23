# APEX-MEM-001 Phase 3 release readiness

**As of 2026-12-23 · branch `feature/apex-mem-001-all-access` · test-mode only**

## Outcome

Phase 3 implementation blockers that are independently executable offline are addressed in the isolated worktree. No production migration, deployment, live billing, merge, publication, or production entitlement change was performed.

### Implemented

- **Renewal tolerance:** active/trialing, non-canceling memberships remain accessible for no more than 24 hours after `current_period_end` while Stripe finalizes a renewal. Cancellation, refund, dispute, and failed-payment grace protections remain separate.
- **Pricing path reconciliation:** the legacy `$19` monthly / `$190` annual inline membership checkout is retired with HTTP 410. The old webhook fulfillment branch is retired. Standalone checkout purposes and their webhook handlers remain unchanged. The dedicated membership path enforces exactly `$19.99/month`, USD, no trial, and test-mode keys/events.
- **Centralized entitlement boundaries:** checkride-prep, binder content, mobile bootstrap, and shared premium access load the centralized resolver. Standalone flag/purchase access is additive and survives membership end/refund/dispute.
- **Catalog:** v197 adds catalog title/description fields and seeds only the verified released Private Pilot Checkride Prep resource. Instrument and Commercial ACS resources are explicitly unreleased/ineligible in the fixture and are not claimed as published.
- **Concurrent event integrity:** the unapplied v197 RPC updates only fields owned by each lifecycle event while holding the subscription row lock; a stale renewal cannot erase a refund, dispute, or cancellation state. Provider event idempotency and ordering remain enforced.
- **Reconciliation:** offline reconciliation can discover full refunds and disputes through subscription invoice/charge list APIs when exposed by the Stripe client, then applies the same reducer and cancellation protection. Scheduling remains manual.

## Verification

- Focused portal tests: `npm test -- --run test/entitlementsLoader.test.js test/checkrideBinderGating.test.js test/allAccessEntitlements.test.js test/membershipBilling.test.js` — **72 passed**.
- Test coverage includes union access, standalone retention, renewal tolerance boundary, cancellation exclusion, lifecycle transitions, duplicate/stale events, refund/dispute isolation, and missed-refund reconciliation.
- `git diff --check` passed.
- Portal lint: passed with pre-existing warnings; no new warning from the changed files.
- Portal build: passed (`vite build`).
- Mobile focused tests/typecheck: unavailable because `mobile-expo/node_modules` is absent (`jest` and `tsc` not found).
- Stripe objects/lifecycle runner: **not run**.
- Deno/Supabase deployed functions: **not run**.
- Portal lint/build: independently rerun and passed. Mobile tests/lint/build remain unavailable because `mobile-expo/node_modules` is absent.

## Hard blockers / approvals remaining

1. **No authorized test-mode Stripe account or credential.** The reconnected Stripe connector exposes only Apex Aviation with `livemode=true`. No Stripe read/write operation was used, no provider objects were created, and `scripts/membership/stripe_test_lifecycle.mjs` cannot run until an owner supplies a verified test-only account/key through the approved secret path.
2. **v197 is unapplied.** Production migration execution is out of scope and requires migration-history/reservation/recovery checks. v196 remains reserved by APEX-ACS-002.
3. **No deployed-function verification.** Deno runtime, Supabase service-role behavior, RLS behavior, and hosted Checkout completion remain unverified.
4. **Reconciliation scheduling is not implemented.** Current reconciliation remains manual and must be scheduled/operated separately.
5. **ACS release remains gated.** Instrument and Commercial resources are not marked released; ACS Explorer work must complete its own review/publication path before catalog eligibility changes.
6. **Owner refund/dispute decisions are resolved in Phase 4.** Provider validation and hosted verification remain blocked until the authorized test-mode account and release gates are available.

## Release boundary

Default-off membership gate remains required. Do not merge, deploy, apply v197, create Stripe objects, charge customers, publish ACS content, or change production entitlements from this branch without the separate approval and recovery gates.
