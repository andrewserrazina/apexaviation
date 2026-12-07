# Apex Advantage Unified Membership & Native Systems Lab: Architecture Proposal v1.0

Status: **PROPOSAL, AT THE ARCHITECTURE REVIEW GATE.** Nothing in this folder has been built, deployed, migrated, purchased or activated.
Prepared: 2026-12-06 against `origin/main` 5a31c84 (PR #360 merge) and draft PR #362 head 17bf076.
Directive: *Apex Advantage Unified Membership & Native Systems Lab Initiative, Product Architecture Directive v1.0*.

## The short version

Most of the foundation this directive asks for **already exists in the codebase**, and some of it is already in production:

| Directive asks for | What already exists | Where |
|---|---|---|
| Monthly and annual membership | `member_subscriptions` table, `join-membership` Stripe subscription checkout ($19/mo, $190/yr), subscription webhooks, Stripe billing portal. **Admin-only, never sold. 0 rows in production.** | v51 schema, `create-checkout-session`, `stripe-webhook`, `create-billing-portal-session` |
| Capability-based entitlements | `get_member_capabilities()` (membership is a superset of the Prep Pack) and `requireCapability()` server-side enforcement | v51 schema, `_shared/premiumAccess.ts` |
| Apple in-app purchase with server verification | `expo-iap` in the app, `mobile-iap-verify-purchase` (App Store Server API + JWS chain verification, deployed v17), `apple-app-store-notifications` (deployed v13), `apple_iap_transactions` (live, 2 sandbox rows) | v157, `mobile-expo/hooks/useCheckridePrepPurchase.ts` |
| Restore purchases | Implemented for the Checkride Prep non-consumable | same hook |
| Account deletion | `delete-account` (anonymise + soft delete; cancels Stripe subscriptions) | deployed v16 |

The gaps are concentrated in four places:

1. **Entitlements are spread across flags.** They live in `profiles.checkride_prep_unlocked`, `profiles.private_pilot_ground_school_pack_unlocked`, `study_pack_entitlements`, `member_subscriptions` and `apple_iap_transactions`. Each is checked by a different code path.
2. **Apple IAP handles only one non-consumable.** No subscription lifecycle exists on the Apple side.
3. **The native app has no Systems Lab and no WebView.**
4. **Systems Lab files are static, public and in a public repository.** They cannot be paywalled as they are delivered today.

## Recommendation (smallest viable foundation)

1. **Billing: keep two first-party payment rails and add one server-side entitlement ledger.** Stripe Billing on the web and StoreKit 2 in iOS both feed the ledger, and it is the only thing that grants access. Extend the existing direct Apple verification rather than adopting RevenueCat now. Revisit RevenueCat only if Android billing is committed to. See [06](06_BILLING_COMPARISON.md).
2. **Entitlements: add one additive table, `entitlement_grants`, and teach `get_member_capabilities()` to read it.** Existing flags stay in place, keep working and are backfilled as grants. Nobody loses anything. See [05](05_ENTITLEMENTS_AND_MIGRATION.md).
3. **Native Systems Lab: use a WebView over the production-packaged runtime, with no tokens inside the WebView.** The lab runs in an "embedded" mode. It posts progress events to native code over the message bridge, and native code writes them with its own Supabase session. There is one simulation codebase, and APOS stays authoritative. See [03](03_NATIVE_SYSTEMS_LAB.md) and [04](04_AUTH_AND_PROGRESS_SYNC.md).
4. **Keep foundational Systems Labs free.** This matches the owner decision of 2026-11-30. Put the membership premium on content that is already server-gated: DPE banks, scenarios, checkride prep and readiness insights. Premium labs need a private, entitlement-checked delivery path first. See [02](02_PRODUCT_ARCHITECTURE.md) §3.
5. **Release order: ship Systems Lab v0.2 and the native lab before any billing work.** Membership activation comes last, behind sandbox lifecycle testing on both rails. See [10](10_ROADMAP_RISKS_COSTS.md).

## Documents

| # | Document | Covers directive § |
|---|---|---|
| 01 | [Current-state audit](01_CURRENT_STATE_AUDIT.md) | 2 |
| 02 | [Recommended product architecture](02_PRODUCT_ARCHITECTURE.md) | 1, 5 (monetisation implications) |
| 03 | [Native Systems Lab integration design](03_NATIVE_SYSTEMS_LAB.md) | 3 |
| 04 | [Authentication and progress synchronisation](04_AUTH_AND_PROGRESS_SYNC.md) | 4 |
| 05 | [Entitlement design and existing-customer migration](05_ENTITLEMENTS_AND_MIGRATION.md) | 5, migration |
| 06 | [Billing integration comparison and operating costs](06_BILLING_COMPARISON.md) | 6, costs |
| 07 | [Subscription customer experience](07_SUBSCRIPTION_UX.md) | 7 |
| 08 | [App Store compliance requirements](08_APP_STORE_COMPLIANCE.md) | 6, 7 |
| 09 | [Security and privacy assessment](09_SECURITY_PRIVACY.md) | 4, 5 |
| 10 | [Implementation milestones, risks and costs](10_ROADMAP_RISKS_COSTS.md) | 8, risks |

## Required owner decisions

These are listed in order of how much they block. Each has a recommended default.

| # | Decision | Recommended default | Blocks |
|---|---|---|---|
| D1 | **Membership price.** The directive proposes $14.99/$119.99. The built (unsold) Stripe product is $19/$190. | $14.99/$119.99, if Checkride Prep ($29 one-time) stays on sale beside it. Confirm the annual price (33% off monthly) is intentional. | M5 |
| D2 | **What Plus includes.** | DPE banks, scenario library, Checkride Prep, Checkride Binder, advanced readiness insights. Foundational labs stay free. AI features (Ask Andrew, AI CFI) are a separate decision because of their variable cost. | M5 |
| D3 | **Existing Checkride Prep buyers (31 accounts).** | Keep their lifetime Prep access permanently. Do not convert them to a subscription. Optionally offer a loyalty discount on Plus. | M5 |
| D4 | **Does Checkride Prep ($29 one-time) stay on sale once Plus launches?** | Yes for 90 days, then review the data. | M5 |
| D5 | **Billing architecture.** | Direct Stripe + StoreKit 2 with a server ledger (no RevenueCat). | M6 |
| D6 | **Free trial or introductory offer?** | None at launch. Simpler and lower review risk. Add one later if the data supports it. | M6 |
| D7 | **US-storefront external purchase link (Stripe checkout from inside iOS).** | Not at launch. The commission is under remand (see 08 §4). Revisit when it is settled. | — |
| D8 | **Native lab delivery: remote production URL or bundled assets.** | Remote production URL with offline fallback text (see 03 §4). | M3 |
| D9 | **Premium Systems Labs (any lab behind Plus).** | Not until private content delivery exists (02 §3). | future |
| D10 | **Android.** | Out of scope. Ledger and product IDs are designed so it can be added. | — |
| D11 | **Small Business Program enrollment** (Apple 15% rate). | Confirm it is enrolled before M6. | M6 |
| D12 | **Legal copy.** Terms of Service and privacy policy updates for auto-renewing subscriptions. | Owner or counsel drafts. This proposal only lists the required elements. | M8 |

## Authorisation boundary observed

This proposal was produced with read-only access, as authorised:

- Read-only repository inspection.
- Read-only production metadata queries: table names, edge function versions and **aggregate counts only**. No student rows were read.
- Official documentation research.

Nothing else was done. No migrations, deploys, products, purchases, paywalls or entitlement changes were made, and PRs #360 and #362 were not touched.

*Train Beyond the Checkride.*
