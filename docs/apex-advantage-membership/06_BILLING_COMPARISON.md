# 06 · Billing Integration Comparison and Operating Costs

All fees are as published on the dates below. **Re-verify them before activation (milestone M9).** Sources are listed at the end.

## 1. Options

| | **A. Direct: Stripe Billing (web) + StoreKit 2 with our own server verification (iOS)** | B. RevenueCat on top of StoreKit, with Stripe synced into RevenueCat | C. Web-only Stripe; the app honours web purchases and does not sell |
|---|---|---|---|
| **Already built** | Stripe subscription checkout, webhooks and portal. Apple verification and notifications for a non-consumable. Tables are live. | Nothing. A new SDK (`react-native-purchases`) replaces the `expo-iap` purchase code. | Stripe side only |
| **Development effort** | **Medium.** Extend verification to auto-renewables, extend the notifications receiver to the full set of subscription notification types, add the ledger and a reconciliation job, add 3 Stripe handlers. Roughly 2–3 engineer-weeks, plus testing. | **Medium.** SDK integration, a RevenueCat webhook into the ledger, Stripe-to-RevenueCat linkage, then removing or keeping the existing Apple path. Roughly 1.5–2.5 weeks, plus testing. The existing Apple path becomes dead or duplicate code. | **Low.** Ledger plus Stripe handlers only. |
| **Ongoing cost** | Stripe processing and Billing fees, plus the Apple commission. **No per-revenue middleware fee.** | Same, **plus 1% of monthly tracked revenue above $2,500 MTR** (free below that). | Stripe only |
| **Security** | Full control. JWS chain verification is already implemented and tested. | RevenueCat holds the App Store keys and becomes a trusted third party for entitlement state. Our server must still validate RevenueCat webhooks. | Simplest |
| **Lifecycle complexity** | **Ours to own:** grace, billing retry, refunds, renewal-status changes, out-of-order events, reconciliation. That is the main cost of this option. | Largely handled by RevenueCat, which normalises Apple and Stripe into one entitlement state. | Stripe's only |
| **Web↔mobile sync** | Through our ledger (05). | RevenueCat entitlements, mirrored into our ledger. That creates two sources of truth unless the ledger is treated as a cache. | Ledger |
| **Refunds and cancellation** | Apple REFUND notifications (already handled for one product), plus new Stripe `charge.refunded` and dispute handlers. | Normalised by RevenueCat | Stripe handlers |
| **Webhook reliability** | Both vendors retry, and we add a daily reconciliation job (05 §5). | RevenueCat retries, plus its REST API for reconciliation. | Stripe retries plus reconciliation |
| **App Store review** | Standard IAP. Meets 3.1.1 and 3.1.2. | Standard IAP | **High risk.** An iOS app that unlocks paid digital content without offering IAP for it depends on 3.1.3(b) Multiplatform Services, and App Review has reportedly read 3.1.3(b) as also requiring IAP to be offered (forum reports, not official guidance). Outside the US it cannot link to the web purchase. |
| **Vendor dependency** | Stripe and Apple, both already in use. | Adds RevenueCat, whose outage, pricing change or acquisition would affect us. | Stripe |
| **Android later** | Needs Google Play Billing verification plus RTDN handling, a parallel build of the Apple work (about 2 weeks). | Built in. | n/a |

## 2. Recommendation: Option A

1. **About 70% of A already exists and is in production.** That includes JWS chain verification, App Store Server API credentials, idempotent notification logging, `appAccountToken` binding and restore. Option B would discard tested code to add a vendor.
2. **Scale:** at the planning price, $2,500 MTR is roughly 170 monthly members. At current volume (24 Stripe Prep sales to date), RevenueCat would be free for a long time. That makes B cheap, but A costs nothing at any scale.
3. **One source of truth:** A keeps entitlement state in our own database, where RLS, readiness isolation and account deletion already work.
4. **The cost of A is lifecycle code.** This is mitigated by a single state machine (05 §5), daily reconciliation, and Apple's sandbox accelerated renewal timelines for testing.

**Status (2026-12-06):** Option A is the owner's recommended direction, pending final approval. RevenueCat and Android billing are **deferred**, not rejected.

**Switch to B if any of these happen:** Android billing is committed to (D10); the lifecycle work in M6 exceeds about 4 engineer-weeks; or reconciliation drift appears in more than 1% of subscriptions during sandbox or early production.

Do **not** choose C as the primary architecture. It is acceptable as a temporary state, with web-only selling while the app sells nothing new, **only if** the app does not present Plus-only features in a way App Review reads as unlocking web-bought digital content. That is an App Review risk to discuss with the owner. It is not the recommendation.

## 3. Unit economics per subscription (US, planning prices)

Formulas:
- **Stripe:** 2.9% + $0.30 card processing, plus 0.7% Billing (pay-as-you-go). The tax product is excluded.
- **Apple:** 15% under the Small Business Program (decision D11). Without the program, the standard rate is 30% in year one and 15% after the first year of a subscription.

| Plan | Gross | Stripe fees | **Net via Stripe** | Apple 15% | **Net via Apple (SBP)** | Apple 30% yr 1 (no SBP) |
|---|---|---|---|---|---|---|
| Monthly $14.99 | $14.99 | $0.73 + $0.10 = $0.83 | **$14.16 (94.5%)** | $2.25 | **$12.74 (85%)** | $10.49 |
| Annual $149.99 | $149.99 | $4.65 + $1.05 = $5.70 | **$144.29 (96.2%)** | $22.50 | **$127.49 (85%)** | $104.99 |
| Annual ÷ 12 | $12.50 | | $12.02 | | $10.62 | $8.75 |
| *Intro annual $119.99 (not approved)* | $119.99 | $3.78 + $0.84 = $4.62 | $115.37 | $18.00 | $101.99 | $83.99 |

Two things stand out:
- The revised annual plan is priced **about 17% below** twelve monthly payments ($179.88), roughly two months free. The earlier $119.99 assumption (33% off) is now reserved as a possible introductory offer (D6), not the standard price.
- An introductory price is configured differently on each rail: an Apple introductory offer on the subscription, and a Stripe coupon or a separate Price. Neither is created in this pass.
- Apple prices must use App Store price points. $14.99, $119.99 and $149.99 are all standard US price points. Store prices for other countries are generated by Apple unless set by hand.

## 4. Fixed and variable operating costs (incremental to today)

| Item | Cost | Note |
|---|---|---|
| Apple Developer Program | $99 / year | Already paid (the app is on TestFlight) |
| Stripe Billing | 0.7% of recurring volume | Pay-as-you-go. No monthly minimum. |
| Stripe processing | 2.9% + $0.30 per charge | Already paid on one-time sales |
| Stripe Tax (optional, if sales tax collection on digital goods is required) | 0.5% per transaction | **Owner and accountant decision.** Texas taxes some digital services. Not modelled. |
| Apple commission | 15% (SBP) | Apple handles sales tax and VAT on App Store sales |
| RevenueCat | $0 under Option A | Would be 1% of MTR above $2,500 under B |
| Supabase | No change expected | A few new tables and one daily cron job |
| Cloudflare Pages | No change | Lab traffic from the app is the same static assets |
| EAS builds | Existing plan | One or two extra production builds per milestone |

### Illustrative monthly scenarios at the planning price

Assumptions: 60% of members pay monthly and 40% pay annually; 70% are web (Stripe) and 30% iOS (Apple at SBP). Net figures are after processing, Billing and commission fees; tax is excluded.

| Members | Gross / month | Net / month (A) | RevenueCat fee if B |
|---|---|---|---|
| 50 | ≈ $700 | ≈ $640 | $0 |
| 200 | ≈ $2,800 | ≈ $2,580 | ≈ $28 |
| 500 | ≈ $7,000 | ≈ $6,440 | ≈ $70 |

Annual plans are spread evenly across months. These are **planning numbers, not forecasts.**

## Sources

- Apple Small Business Program: https://developer.apple.com/app-store/small-business-program/
- Apple App Review Guidelines (3.1.1, 3.1.2, 3.1.3(b)): https://developer.apple.com/app-store/review/guidelines/
- Apple EU terms announcement (2026-08): https://www.apple.com/newsroom/2026/08/apple-announces-changes-for-apps-in-the-european-union/
- Stripe Billing pricing: https://stripe.com/en-us/billing/pricing (0.7% pay-as-you-go confirmed on Stripe regional pages; re-confirm the US page at activation)
- RevenueCat pricing: https://www.revenuecat.com/pricing ($2,500 MTR free tier, then 1%; the plans page shows $1,000, a discrepancy to confirm with RevenueCat if B is chosen)
- Google Play service fees (2026 changes, 10% on auto-renewing subscriptions from 2026-06-30 in the US): https://android-developers.googleblog.com/2026/03/a-new-era-for-choice-and-openness.html and https://support.google.com/googleplay/android-developer/answer/112622
- Forum report on how App Review reads 3.1.3(b) (anecdotal): https://developer.apple.com/forums/thread/825551
