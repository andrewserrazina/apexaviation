# 08 · App Store Compliance Requirements

Checked against Apple's published App Review Guidelines and developer pages as of 2026-12-06. **Re-read the live guidelines before submission (M8).** They change, and US link-out rules are still being litigated.

## 1. Selling Plus in iOS (3.1.1, 3.1.2)

| Requirement | Plan |
|---|---|
| Digital content and features unlocked in the app must be sold through IAP (3.1.1) | Plus is sold as auto-renewable subscriptions in **one subscription group**, "Apex Advantage Plus", with two levels: monthly and annual. |
| Auto-renewing subscriptions must give ongoing value (3.1.2(a)) | Ongoing value: question banks that are updated, new scenarios, new labs and readiness insights. Write it clearly in review notes. Reviewers have rejected subscriptions that only unlock static features. |
| Subscription information disclosed before purchase (3.1.2(c)) | The purchase screen in 07 §3 shows title, length, price per period, auto-renewal, how to cancel, and links to Terms of Use (EULA) and the Privacy Policy. The same links go in the App Store description and metadata. |
| Restore mechanism | Restore Purchases on the purchase screen and in Account (07 §4). It already exists for Checkride Prep. |
| Upgrades and downgrades (3.1.2(b)) | Both plans are in one group, so Apple handles proration and crossgrade timing. |
| Price shown from StoreKit | Already enforced in code. Do not hardcode it. |
| Existing non-consumable (Checkride Prep IAP) | Keep it unchanged and still restorable. |

## 2. Multiplatform access (3.1.3(b))

- A user who bought Plus or Checkride Prep on the web may use it in the app, because the same items are **also** offered through IAP in the app. That is the condition App Review has reportedly applied to 3.1.3(b).
- The app must not tell users to buy on the web, and must not show web prices, unless they use the US link-out entitlement in §4.

## 3. Account deletion (5.1.1(v))

- In-app deletion already exists (`delete-account`).
- Add the subscription notice in 07 §7. Apple expects apps to tell users that an IAP subscription keeps billing until they cancel it through Apple.

## 4. US-storefront external purchase links (decision D7)

Status as of these sources:
- The April 2025 injunction let US-storefront apps include purchase buttons and links to the web.
- On 2025-12-11 the Ninth Circuit upheld the contempt finding but **vacated the zero-commission ban**. It sent the case back to the district court to set a commission tied to Apple's actual costs.
- In August 2026 Apple proposed 15% for standard developers and 5% for Small Business Program developers. **No rate has been set yet.** Until it is, linked purchases carry no commission.

Recommendation: **do not build around this at launch.**
- The economics may change within months.
- The feature applies only to the US storefront.
- It adds a second iOS purchase path to test and support.

Revisit it once the rate is final. The Stripe rail and the ledger would already support it.

## 5. Systems Lab WebView (4.2, 2.5.2)

- **4.2, Minimum Functionality.** The app is substantially native: practice, review, readiness, oral, library and notifications. The lab hub, text version and progress are native too, so the WebView is one feature, not a wrapper.
- **2.5.2.** Web content runs inside WebKit, and no native code is downloaded, so it is permitted. The lab must not open purchase flows or external commerce links. Embed mode hides the site navigation (03 §5).

## 6. Sandbox and review preparation

1. Create the subscription group and products in App Store Connect only at M6, and only in the **sandbox** test context. Product IDs are proposed in 10 §3.
2. Point the App Store Server Notifications V2 **sandbox** URL at the receiver. Confirm the production URL setting separately (01 §7).
3. Test with the sandbox accelerated renewal timeline: purchase, renew, cancel, expire, billing retry, grace period, refund (through the Sandbox refund request), and restore on a second device.
4. Reviewer account: `admin-provision-review-account` already exists. The review notes must explain web purchases, restore, and where the subscription terms appear.
5. Turn on Billing Grace Period in App Store Connect (recommended: 16 days for annual, 6 for monthly). This matches the ledger's `grace` state.

## 7. Google Play (future, D10)

If Android ships with Plus, Play Billing is required for in-app digital sales. The fee is 10% on auto-renewing subscriptions, from 2026-06-30 in the US, UK and EEA, plus a separate billing fee where Play Billing is used. Under Option A this needs Play Developer API verification and RTDN handling. Option B (RevenueCat) covers it natively. See 06 §2 for the condition that would trigger switching.

## Sources

- App Review Guidelines: https://developer.apple.com/app-store/review/guidelines/
- Small Business Program: https://developer.apple.com/app-store/small-business-program/
- Ninth Circuit decision summary: https://www.fenwick.com/insights/publications/ninth-circuit-largely-upholds-ruling-in-epic-v-apple and https://scl-llp.com/ninth-circuit-upholds-apple-contempt-finding-but-narrows-scope-of-remedial-relief/
- Apple's proposed US link-out commission (2026-08): https://appleinsider.com/articles/26/08/13/apples-latest-commission-rates-for-external-app-store-purchases-havent-satisfied-epic
- 3.1.3(b) App Review interpretation (forum, anecdotal): https://developer.apple.com/forums/thread/825551
- Google Play 2026 fees: https://android-developers.googleblog.com/2026/03/a-new-era-for-choice-and-openness.html
