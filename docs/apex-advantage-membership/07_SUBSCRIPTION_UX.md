# 07 · Subscription Customer Experience (conceptual)

These are wireframes for review. None of them is built.

## Design rules (non-manipulative)

- Show the price, the billing period, automatic renewal and how to cancel **on the purchase screen itself, before the buy button.** Never hide them behind a link only.
- Show the monthly and annual plans with equal visual weight. If the annual plan is pre-selected, say so plainly. Do not use fake strike-through prices.
- No countdown timers, no "only N left" claims, no confirmshaming dismiss text (such as "No, I don't want to pass").
- The close or dismiss control is visible and labelled "Not now".
- Cancelling is one step away from Account and never requires contacting support.
- In iOS, the price is always the StoreKit-localised `displayPrice`, never hardcoded. The existing `CheckridePrepPaywall` already follows this rule.

## 1. Membership comparison (web pricing page and app Account → Membership)

```
┌─────────────────────────────── Apex Advantage ───────────────────────────────┐
│                     Free                         Plus                         │
│  Daily Question & Drill         ✓                 ✓                           │
│  Systems Labs (released)        ✓                 ✓                           │
│  Readiness score                ✓                 ✓ + detailed breakdown      │
│  DPE question banks             sample            full (Private, Instrument)  │
│  Checkride Prep & Binder        preview           ✓                           │
│  Scenario library               sample            full                        │
│                                                                               │
│  Instructor-led sessions (Private Instruction, mock orals) are booked         │
│  separately and are not part of Plus.                                         │
│                                                                               │
│  Already bought Checkride Prep? You keep it for life, with or without Plus.  │
└───────────────────────────────────────────────────────────────────────────────┘
```

## 2. Premium indicators

- A small "Plus" chip on locked items. Tapping it opens the comparison sheet. It never fires a purchase directly.
- Locked content shows its title and a short description, so the student knows what they would get. This is honest preview, not a tease.
- Items the student owns through a one-time purchase show **no** Plus chip.

## 3. Purchase screen (iOS)

```
┌──────────────────────── Apex Advantage Plus ────────────────────────┐
│  ○ Monthly      {displayPrice}/month                                 │
│  ○ Annual       {displayPrice}/year   (equals {perMonth}/month)      │
│                                                                      │
│  [ Subscribe ]                                                       │
│                                                                      │
│  Payment is charged to your Apple ID. Your subscription renews       │
│  automatically at the same price each {month|year} unless you turn  │
│  off auto-renew at least 24 hours before the end of the current     │
│  period. Manage or cancel anytime in Settings › Apple ID ›           │
│  Subscriptions.                                                      │
│  Terms of Use · Privacy Policy                Restore Purchases      │
└──────────────────────────────────────────────────────────────────────┘
```

The web version is the same screen with Stripe Checkout. Its renewal text reads "Cancel anytime from Account › Membership". `create-billing-portal-session` already exists for this.

## 4. Restore purchases

- Shown on the purchase screen and in Account → Membership.
- The flow is `getAvailablePurchases()` → server verify for each subscription and non-consumable → re-fetch bootstrap.
- Outcomes use plain language:
  - restored
  - "No purchases found for this Apple ID"
  - "This subscription belongs to a different Apex account" (the existing `claimed_by_another_account` rule)

## 5. Subscription management (Account → Membership)

| State | Shown |
|---|---|
| Free | The comparison and a Subscribe button |
| Active, will renew | "Plus · Annual · renews {date} via {Apple \| card ending 4242}" and a Manage button (Apple: `showManageSubscriptions` / the App Store deep link; web: Stripe portal) |
| Auto-renew off | "Plus ends on {date}. You keep access until then." and a Resubscribe button |
| Grace or billing issue | A neutral banner: "We couldn't renew your Plus membership. Update your payment method to keep access after {grace_until}." with a link to the right store |
| Expired | "Your Plus membership ended on {date}. Your progress and history are saved." and a Rejoin button |
| Refunded or revoked | "Plus is no longer active on this account." with no blame and a support link |
| Bought on the other platform | "Managed on the web" or "Managed through Apple", with the right management link. **There is no in-app purchase button for a second subscription.** |

## 6. Existing-purchase preservation

- Checkride Prep owners see "Checkride Prep · Owned" permanently under Account → Purchases. This is independent of Plus.
- If Prep owners are offered Plus (decision D3), the copy says what is *added*. It never implies that something they own is being taken away.

## 7. Account settings

Account settings group three things:
- **Membership** (§5)
- **Purchases** (one-time items)
- **Delete account**, which already exists

When an Apple subscription is active, the delete flow adds one line: "Deleting your account doesn't cancel your Apple subscription. Cancel it in Settings › Apple ID › Subscriptions first." The deep link button is included. A Stripe subscription is cancelled automatically, as today.

## 8. Web-to-app access synchronisation

- Access is read from `mobile-bootstrap` capabilities on launch, on foreground, and after any purchase or restore. The pull-to-refresh pattern already exists.
- Web purchase → app: the next bootstrap shows Plus active. The app shows a one-time "Welcome to Plus" toast, triggered by a local seen-flag.
- App purchase → web: the portal reads the same capabilities and shows "Managed through Apple".
