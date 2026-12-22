# Product packaging and pricing recommendation

**For owner decision. Nothing here is activated.** These are judgment-based recommendations;
no price research, demand data or conversion testing supports them.

## Current

Private Pilot Checkride Prep: $29, one time, sold on web (Stripe) and iOS (one non-consumable
in-app purchase). Also included with the Private Pilot Ground School Pack.

## Recommendation

| Product | Price | Form |
|---|---|---|
| Private Pilot Checkride Prep | $29 (unchanged) | existing |
| Instrument Rating Checkride Prep | $39 | one-time, separate |
| Commercial Pilot Checkride Prep (ASEL) | $39 | one-time, separate |

- No bundle at launch. Non-consumables cannot be upgraded or pro-rated cleanly on iOS, and a
  bundle adds a third entitlement path to test. Revisit after both products have sold.
- No subscription. The current product is one-time and students buy for a checkride.
- Existing purchasers keep exactly what they bought. They get reviewed improvements to Private
  Pilot; they do not receive Instrument or Commercial.
- Ground School Pack buyers: Private Pilot only, as today.
- Courtesy access (students, instructors) is an `admin_grant` entitlement.
- Sell a product only when its content is fully reviewed. Do not advertise a question count
  until it reflects approved items.

## Decisions needed

1. Prices above, or others.
2. Whether any existing customers get a launch discount (web only; needs code).
3. Whether the simulated oral is included (it has a per-session API cost) and whether to cap
   sessions per day. There is no cap in the new function today.
4. Refund policy for the new products.

## Commerce work still to build (after approval)

1. Stripe: new price ids; a product type in `create-checkout-session`; a webhook branch that
   writes `checkride_entitlements` (`source='stripe'`) and an invoice, and **not**
   `portal_access_purchases` or `checkride_prep_unlocked`; refund handling.
2. Apple: two new non-consumable product ids; `mobile-iap-verify-purchase` maps product id to
   certificate (it currently rejects any other id); `apple-app-store-notifications` sets
   `revoked_at` on refund; restore purchases returns every owned product; App Review submission.
3. Tests for each path, including that a new purchase leaves Private Pilot access unchanged.
