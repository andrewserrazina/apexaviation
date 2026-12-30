# Standalone products and All-Access membership

**Nothing here is activated.** No Stripe product, Apple product, charge, migration or
entitlement change has been made.

## Owner decisions (2026-12-23)

| Product | Price | Form | State |
|---|---|---|---|
| Private Pilot Checkride Prep | $29 | one-time | Live, unchanged |
| Instrument Rating Checkride Prep | $39 (proposed) | one-time | Not for sale |
| Commercial Pilot Checkride Prep (ASEL) | $39 (proposed) | one-time | Not for sale |
| Apex Advantage All-Access | $19.99 / month | subscription | Not for sale |

All-Access includes every released Checkride Prep pack, Systems Lab, premium ACS Explorer
functions, the ACS Mastery Guide and other eligible digital resources. This replaces the
"No subscription" recommendation in `PACKAGING_AND_PRICING.md`.

### Conflicts to resolve before activation

| Item | $19.99 decision | Elsewhere |
|---|---|---|
| Monthly price | $19.99 | Built checkout charges $19; the membership proposal (branch `claude/apex-advantage-membership-architecture`, 2026-12-06) records $14.99 pending approval |
| Annual plan | Not stated | Built: $190. Proposal: $149.99 |
| Systems Lab | Included with All-Access at $19.99/month | Current owner decision: active, canceling, and grace members; historical purchases/admin preview remain separate |
| AI features (Ask Andrew, AI CFI, oral) | Not stated | Proposal: separate decision, because each use costs money |
| ACS Mastery Guide | Included | No in-repo product or entitlement for it was found |

## Architecture

Follow `docs/apex-advantage-membership/05` (on the branch above): one additive
`entitlement_grants` ledger, and `get_member_capabilities()` as the one derivation.
Do not add a second membership store.

| Access | Source of truth now | Under the ledger |
|---|---|---|
| Private Pilot (existing buyers) | `profiles.checkride_prep_unlocked` or any `portal_access_purchases` row | Unchanged, mirrored as lifetime `checkride_prep` grants |
| Instrument, Commercial standalone | `checkride_entitlements` | Keep this table; do not duplicate these rows in the ledger |
| All-Access | `member_has_active_membership()` over `member_subscriptions` (0 rows) | Same function reads the `plus` grant |

In this branch, the `checkride-prep` function and the study screens already treat an active
member as entitled to **released** products only. The matching database rule is
`portal/proposals/checkride-membership-access.sql` (tested, not numbered, not applied).
Both are no-ops today: there are no members and no released new products.

Rules that must hold:

1. A standalone purchase is lifetime and survives membership expiry or refund.
2. Membership never writes `checkride_prep_unlocked` or `portal_access_purchases`.
3. An unreleased product stays closed to everyone but admins, members included.
4. New-product purchases never unlock Private Pilot.

One open point: `member_has_active_membership()` counts `past_due` with no time limit. The
proposal limits billing retry to 7 days; settle that before selling.

## Work needed before anything can be sold

| Area | Change |
|---|---|
| Web one-time | Stripe prices for Instrument and Commercial; new purpose in `create-checkout-session`; `stripe-webhook` writes `checkride_entitlements` (`source='stripe'`) and an invoice; refund sets `revoked_at` |
| Web membership | Price in `create-checkout-session` ($19 to $19.99); remove the admin-only gate last; add `charge.refunded` and dispute handling |
| iOS | Two non-consumables and one auto-renewable subscription (proposed ids: `checkride_instrument`, `checkride_commercial`, `allaccess_monthly` under the app's existing prefix); `mobile-iap-verify-purchase` and `apple-app-store-notifications` accept them; restore returns all; subscription terms on the paywall |
| Access checks | Every item in the proposal's section 11.3 that still reads `checkride_prep_unlocked` directly (**mandatory**: a member would otherwise be refused existing Private Pilot features) |
| Legal | Terms and privacy wording for auto-renewal |

Gate for release: an access matrix (free, Stripe buyer, Apple buyer, legacy flag, each new
standalone, member, expired member, refunded) showing identical results for every existing
account before and after.

## Coordination

- `APEX-ACS-002` owns ACS Explorer and the canonical ACS model. This work edits neither. The
  study screens take ACS titles from `_shared/acsOutline.ts`, which should be replaced by the
  canonical model when it lands. Premium ACS Explorer gating should use
  `get_member_capabilities()`.
- No `APEX-MEM-001` register was found. Reconcile this document with it when it exists.
- No migration number is reserved by this work. Applied through v195; v172 and v193 are held
  by other work; `APEX-ACS-002` should claim the next number it needs.
