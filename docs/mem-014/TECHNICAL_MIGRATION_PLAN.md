# APEX-MEM-014 technical migration plan, rollback and recovery

## What this branch changes (all default off)

| Piece | File | Effect while off |
|---|---|---|
| Purpose classification, gate, CTA resolver (pure) | `portal/supabase/functions/_shared/commercialModel.ts` | none |
| Server guard before any purpose branch | `portal/supabase/functions/create-checkout-session/index.ts` | none; returns 409 for new **digital** checkouts only when **both** `MEMBERSHIP_ALL_ACCESS_ENABLED=true` and `MEMBERSHIP_ONLY_COMMERCIAL_ENABLED=true` |
| Client gate (needs `VITE_MEMBERSHIP_ALL_ACCESS_ENABLED` too) | `portal/src/lib/membership/commercial.js` | none |
| Reusable CTA replacement | `portal/src/components/membership/ProductAccessNotice.jsx` | renders the caller's existing CTA unchanged |
| Comparison table wording | `PlanComparison.jsx` | unchanged rows |
| Tests | `portal/test/membershipOnlyCommercial.test.js`, additions to `membership.test.jsx` | |

**No database migration.** The decision needs no schema: ownership already lives in `profiles.checkride_prep_unlocked` and `portal_access_purchases`; membership in v197 tables. v196/v197/v198 are reserved by others; if one is ever needed use v199 after re-checking live history. No file was added under `supabase/migrations/`.

## Safeguards (Phase 4 of the spec)

- Ownership is never read or written by the new code; the resolver union is untouched (a test asserts `entitlements.ts` does not import the new module).
- Legacy owners: `resolveProductCta` returns `owned` before any membership logic, so they are never asked to join or rebuy.
- No automatic conversion: nothing creates a subscription; checkout still requires the customer to start it in the membership function.
- No Stripe object, product or price is created, changed or deleted by this work.
- Services (mock oral, private instruction), invoices and retired purposes are classified and pass through untouched; a test fails if a new checkout purpose is added without classification.
- Fail-safe: membership-only is inert unless membership itself is enabled, so standalone sales never close while there is nothing to buy instead.

## Release sequence (owner-gated, not performed)

1. Reconcile membership branches: #432 base, then #454/MEM-010 (ownership hardening, checkout reservations), then DASH-002. Resolve which carries v198.
2. Confirm production state: `MEMBERSHIP_ALL_ACCESS_ENABLED` unset/false; function versions match reviewed source; live migration history; backup/PITR point (see `docs/mem-001/MIGRATION_RESERVATION_AND_RECOVERY.md`).
3. Apply v197 (and v198) after isolated rehearsal. Seed `capability_catalog` per the approved feature matrix.
4. Move `checkride-prep` and `mobile-bootstrap` onto the resolver so catalog-driven access is real.
5. Stripe: confirm the single $19.99 price; run an owner-authorised pilot (no real-money tests were done here).
6. Enable `MEMBERSHIP_ALL_ACCESS_ENABLED` for a pilot allowlist; verify.
7. Only then set `MEMBERSHIP_ONLY_COMMERCIAL_ENABLED=true` and the matching `VITE_` flags together; swap static-site CTAs in the same release.

## Rollback and recovery

- **Instant rollback of the commercial change:** set `MEMBERSHIP_ONLY_COMMERCIAL_ENABLED` to anything but `true` (or unset) and redeploy the `VITE_` flag. Standalone checkout resumes immediately; no data was changed, so nothing to restore.
- **Customer already paying a membership when rolled back:** unaffected; membership tables are independent. Do not cancel subscriptions as part of rollback.
- **Code rollback:** revert the PR; no schema dependency.
- **Membership layer rollback (if v197 is applied):** use `portal/supabase-portal-schema-v197-all-access-membership-foundation.rollback.sql` per MEM-001 runbook (stop writes, owner approval, re-run entitlement/RLS checks).
- **Support recovery:** a customer who lost a purchase CTA mid-checkout gets a 409 with `redirect_to: /membership`; in-flight Stripe sessions created before the flip still complete via `stripe-webhook`.

## Known gaps

- Static `site/*.html` purchase CTAs and `site/portal-stable.js` unlock modals are not gated. With the server guard on, they would show an error instead of a membership prompt, so **they must be updated in the release PR**, not before.
- `checkride-prep` still uses its own `decideAccess`; member access to Checkride Prep is not live until it moves to the resolver.
- Webhook handling for paid renewals is covered by synthetic tests only; no provider lifecycle test ran.
