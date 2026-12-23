# APEX-MEM-001: Stripe test-mode integration

**Status: built and tested offline. Not yet run against Stripe. Not deployed. Not release-ready.**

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
- While in test mode only admins and `MEMBERSHIP_TEST_PROFILE_IDS` can subscribe or be granted
  access, so a test card cannot unlock a real student account.
- The price must be test-mode, USD 19.99, monthly, no trial.
- Events are recorded once (`membership_events`); a redelivery is a no-op.
- Full refund or dispute removes member access and sets the subscription to cancel at period
  end, so a member without access is not billed again. Standalone purchases are untouched.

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

1. **Members lose access for about an hour at each renewal.** Stripe finalizes a renewal invoice
   roughly an hour after the period ends, and both the resolver and `v197` treat `active` past
   `current_period_end` as expired. Proposed: a 24-hour tolerance for `active` rows that are not
   canceling, in `membershipState` and `member_has_active_membership`. Needs agreement because it
   changes the access rule.
2. **The real Stripe run has not happened.**
3. **Old checkout still offers $19 and $190 annual** (`create-checkout-session`, `join-membership`,
   admin-only) and `stripe-webhook` still writes memberships directly. Remove both paths before
   any live use.
4. **Access checks not yet on the resolver:** `checkride-prep`, `mobile-bootstrap` and direct
   `checkride_prep_unlocked` reads.
5. `capability_catalog` is empty and has no title or description columns, so the library shows keys.
6. Concurrent events for one subscription are computed outside the row lock. A revocation can no
   longer be erased; other fields can lag until the next event or a reconciliation run.
7. Reconciliation is manual (header `x-reconcile-secret`), not scheduled, and does not find missed
   refunds or disputes.

## Owner decisions

- Confirm that a full refund of any membership invoice ends the whole membership.
- After a won dispute, access returns but the subscription stays set to cancel. Keep or resume?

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
