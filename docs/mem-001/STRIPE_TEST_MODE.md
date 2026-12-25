# APEX-MEM-001: Stripe test-mode integration

**Status: Phase 3 blockers implemented offline. Not run against Stripe. Not deployed. Not release-ready.**

## What exists

| Piece | File |
|---|---|
| Checkout, billing portal, cancel, event mapping, reconciliation | `portal/supabase/functions/_shared/membershipBilling.ts` |
| Store over `member_subscriptions` and `record_membership_event` | `_shared/membershipStore.ts` |
| Member actions (`overview`, `checkout`, `portal`, `cancel`) | `functions/membership/` |
| Signed test-mode webhook and reconciliation | `functions/membership-stripe-webhook/` |
| Live UI adapter | `portal/src/lib/membership/client.js` |
| Real Stripe lifecycle runner | `scripts/membership/stripe_test_lifecycle.mjs` |

The existing `stripe-webhook`, `create-checkout-session` and billing portal function are unchanged.

## Guards

- Off unless `MEMBERSHIP_ALL_ACCESS_ENABLED=true` **and** the key starts `sk_test_` or `rk_test_`.
- Live events (`livemode` not false) are rejected.
- While `MEMBERSHIP_CONTROLLED_TEST_MODE=true`, only explicit immutable profile IDs in `MEMBERSHIP_TEST_PROFILE_IDS` can subscribe or be granted access; admins and client emails do not bypass the allowlist. Missing or malformed allowlist configuration fails closed.
- Set `MEMBERSHIP_CONTROLLED_TEST_MODE=false` only for an approved public launch; this is a reversible configuration gate, not a permanent code lock. `MEMBERSHIP_BILLING_EMERGENCY_DISABLED=true` independently disables the path.
- The only membership checkout is the dedicated test-mode path: USD 19.99/month, no trial. The legacy `$19`/`$190 annual` inline checkout now returns 410; standalone checkout purposes remain supported.
- Events are recorded once (`membership_events`); a redelivery is a no-op.
- Full refund or dispute removes member access and sets the subscription to cancel at period
  end, so a member without access is not billed again. Standalone purchases are untouched.

## Tax handling and launch gate

The approved USD 19.99 price is tax-exclusive. This integration does **not** calculate or
collect tax: checkout has automatic tax and tax-ID collection disabled, and webhook invoice
validation rejects tax-involved transactions. Taxability, registrations, and collection
obligations must be reviewed for every launch jurisdiction. Tax-involved transactions are
unsupported, and tax configuration is a launch blocker. Do not enable Stripe Tax or change
the approved price as part of this work; activation remains disabled until the tax decision
and compliant operating process are approved.

## Verification

| Check | Result |
|---|---|
| `membershipBilling.test.js` (real `v51`/`v197` SQL on pglite, stand-in Stripe) | 19 passed |
| Portal suite | 2,251 passed; build passed |
| `stripe@14` offline | Signature accepted; tampered payload and wrong secret rejected; SDK methods used all exist |
| Real Stripe test mode | **Not run: no test key was provided** |
| Deno runtime / deployed functions | **Not run** |
| Hosted Checkout page completed by a person | **Not run** |

To run the real pass (from `portal/`):

```
npm i --no-save stripe@14
STRIPE_MEMBERSHIP_SECRET_KEY=sk_test_... node --experimental-strip-types ../scripts/membership/stripe_test_lifecycle.mjs
```

It creates one labeled test product and price (reused by lookup key `apex_all_access_test_monthly`),
a test clock and synthetic customers, and deletes the clock afterwards. It has only been
syntax-checked, so expect to adjust timings or steps on the first run.

## Release blockers

1. **Resolved in code, pending migration/release approval.** Active, non-canceling rows retain access
   for a bounded 24-hour renewal-finalization tolerance. The tolerance does not apply to cancellation,
   refund, dispute, or failed-payment grace. Covered by resolver tests and encoded in unapplied `v197`.
2. **The real Stripe run has not happened.**
3. **Resolved in code.** `create-checkout-session` rejects `join-membership` with 410, and the
   legacy `stripe-webhook` fulfillment branch is retired. Standalone checkout/webhook purposes are
   unchanged. The dedicated membership function remains test-mode only.
4. **Resolved in code, pending deployment.** `checkride-prep`, the binder content read,
   `mobile-bootstrap`, and the shared premium gate use `loadResolvedAccess`; standalone flags and
   purchases remain unioned with membership. The direct mobile bootstrap field now reports the
   resolved entitlement rather than trusting a client-visible flag.
5. **Resolved in the unapplied schema/fixture.** `capability_catalog` now has title/description
   columns and seeds only the verified released Private Pilot Checkride Prep resource. Instrument
   and Commercial ACS resources are explicitly unreleased and ineligible in
   `docs/mem-001/capability_catalog.fixture.json`; no publication is claimed.
6. **Resolved in the unapplied v197 RPC.** Concurrent lifecycle updates hold the subscription row
   lock and update only fields owned by the event, preventing stale renewals from erasing refund,
   dispute, or cancellation state.
7. **Partially resolved in code.** Reconciliation still requires the existing manual secret and
   is not scheduled, but when Stripe list APIs are available it discovers full refunds/disputes
   through subscription invoices and applies the same locked reducer. Scheduling remains a release
   operations blocker.
8. **Tax configuration is unresolved.** The tax-exclusive price does not calculate or collect
   tax, tax-involved transactions are unsupported, and taxability, registrations, and collection
   require review before launch. Do not enable Stripe Tax or change the price until this blocker
   is resolved.

## Phase 4 decision addendum

Owner refund/dispute semantics are resolved and tested in `docs/mem-001/PHASE4_RELEASE_READINESS.md`.
The remaining blockers are provider authorization, hosted verification, migration/recovery approval,
production scheduling approval, and legacy subscriber inventory.


## Phase 3 implementation notes

- No Stripe connector operation was used. The only connected account reports `livemode=true`; no authorized test-mode account or verified `sk_test_` credential is available. Therefore no Stripe objects were created and the real lifecycle runner remains unexecuted.
- No production migration was applied. `portal/supabase-portal-schema-v197-all-access-membership-foundation.sql` remains unapplied and v196 remains reserved by APEX-ACS-002.
- Renewal tolerance is intentionally bounded at 24 hours and only applies to `active`/`trialing` rows that are not canceling and not revoked. Failed payments still use the separate seven-day grace window.
- ACS Explorer integration is limited to the clean resolver boundary. Unreleased Instrument and Commercial resources remain closed until ACS review/publication is complete.

## Owner decisions (resolved for Phase 4)

- A full refund of any membership invoice revokes only the membership-period access and schedules cancellation; standalone purchases and grants remain.
- A partial refund does not revoke membership access.
- An open dispute suspends only the disputed membership access.
- A won dispute restores otherwise-valid access but does not reverse cancellation or restart billing.
- Price remains **$19.99/month**, monthly recurring only.

## Configuration checklist (only after the blockers, with approval)

- [ ] Re-verify `v197` is still free, take a recovery point, apply it
- [ ] Stripe: product and USD 19.99 monthly price; configure the billing portal (cancel at period end)
- [ ] Stripe: webhook endpoint, API version `2023-10-16`, the eight events listed in the function header
- [ ] Secrets: `STRIPE_MEMBERSHIP_SECRET_KEY`, `STRIPE_MEMBERSHIP_PRICE_ID`,
      `STRIPE_MEMBERSHIP_WEBHOOK_SECRET`, `MEMBERSHIP_APP_ORIGIN`, `MEMBERSHIP_RECONCILE_SECRET`,
      `MEMBERSHIP_TEST_PROFILE_IDS`
- [ ] Deploy `membership` and `membership-stripe-webhook` (`verify_jwt=false` for the webhook)
- [ ] Portal build: `VITE_MEMBERSHIP_ALL_ACCESS_ENABLED`
- [ ] Set `MEMBERSHIP_ALL_ACCESS_ENABLED` last; it also changes `hasPremiumAccess`
- [ ] **Live mode needs a code change:** this integration refuses live keys and events on purpose
- [ ] Terms and privacy wording for auto-renewal; refund policy

## Known test-suite note: `v194`

`centralTexasConversionSprint.test.js` fails 1 of 5 on a checkout with CRLF line endings (it
matches text across a line break). It passes with LF, including in CI. Reproduced on `001b526`,
so it predates this work and is not caused by it.
