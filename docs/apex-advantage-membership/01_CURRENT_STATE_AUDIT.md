# 01 · Current-State Audit

Audited 2026-12-06. The audit used three sources, and none of it relied on earlier handoff documents:

- **Repository:** `origin/main` 5a31c84, plus the PR #362 branch `claude/systems-lab-v0.2` at 17bf076.
- **Production metadata:** Supabase project `ApexAdvantage`, read-only, aggregate counts only.
- **Deployed edge function list:** versions as listed by the Supabase management API.

## 1. Release-candidate status

| Item | Status found | Note |
|---|---|---|
| **PR #360** (Project Takeoff Stage 2, `claude/content-quality-organic-growth`) | **Already merged to main** (5a31c84, 2026-12-06 14:23 -05:00). Branch head 1898dc2, "Record Stage 2 (PR #360) deployment". | The directive treats #360 as a frozen candidate, but it has shipped. This proposal makes no changes to anything #360 touched. |
| **PR #362** (Systems Lab v0.2, draft) | Open and not merged. Code 9cd2ca6, head 17bf076. | Owner instructor approval was recorded 2026-12-06. The release packager is built but not wired into Cloudflare. Migration v172 is not applied. Untouched by this proposal. |
| Pitot Diagnose promotion | Branch `claude/systems-lab-v0.2-promote-pitot-diagnose` (a328ba1), no PR. | Awaiting owner authorisation. |
| O-360 engine lab | `candidate`. Release is blocked on TCDS E-286 current revision and the R7 source check. | Must not be exposed natively (see 03 §6). |

## 2. Native app (`mobile-expo/`)

| Aspect | Finding |
|---|---|
| Stack | Expo SDK 57, React Native 0.86, expo-router 57, React 19.2, TypeScript 6. |
| Identity | Name "Apex Advantage", bundle and package `com.apexaviationtx.advantage`, EAS project `fb3ad0c5-…`, owner `apex-aviation`. |
| Platforms | iOS is the shipping target (`supportsTablet: false`, deployment target 16.4). An Android package id is configured, but the purchase code is iOS-only. |
| Orientation | `"orientation": "portrait"`, locked app-wide. This matters for the lab, which has a landscape layout (03 §3). |
| Navigation | Bottom tabs: Home, Practice, ACS, Oral, Library. Hidden stack routes: profile, review, ground-school, training-report, delete-account. |
| Auth | `@supabase/supabase-js` with `lib/largeSecureStore.ts`: an AES key in SecureStore and the encrypted session in AsyncStorage, following Supabase's documented Expo pattern. Deep links go through `auth-callback`. |
| Data access | Mostly `mobile-*` edge functions, plus some `*Direct.ts` RLS reads. `mobile-bootstrap` returns the entitlements: `checkride_prep`, `ground_school_pack` and `study_pack_entitlements`. |
| Purchases | `expo-iap` ^6 with one non-consumable, `com.apexaviationtx.advantage.checkride_prep`. Server verification runs in `mobile-iap-verify-purchase`, and `appAccountToken` = profile id. Restore Purchases is implemented. `CheckridePrepPaywall.tsx` reads its price from StoreKit and never hardcodes it. |
| WebView | **Not installed.** There is no `react-native-webview` dependency, so adding it requires a new native build. |
| Offline | `useOfflineContentCache` / `lib/offlineContent.ts` handle content packs, and NetInfo is present. |
| Release | The TestFlight start-up crash fix (caf209f) is merged. A Guideline 2.1 response was drafted, which means the app has been through App Review at least once. **Production has 0 production-environment Apple transactions; the 2 recorded transactions are Sandbox.** The current App Store Connect status (live, rejected or in review) cannot be checked from the repository. **The owner must confirm it.** |
| Obsolete | Top-level `mobile/` (Capacitor) was not read or modified, as instructed. |

## 3. Web portal and Systems Lab delivery

- Students use the static `site/portal.html` / `site/portal-stable.js`. The React `portal/` app is staff/CRM only.
- Systems Lab lives at `site/systems-lab/` as vanilla ES modules with three.js r170 vendored in. It is about 2.5 MB on the branch, served by Cloudflare Pages from the **public** GitHub repository.
- The lab gate is **client-side**. `lib/release.js` states it plainly: "This is navigation gating, not access control: every file under site/ is static and public."
- Lab progress (`lib/progress.js`) writes best-effort through `window.apexSupabase` with the browser session, and keeps a localStorage copy as a fallback.
- `labs.json` is the release registry:
  - Pitot-static is `released` (Explore, Learn and Check released; Diagnose draft).
  - O-360 is `candidate`.
  - Labs 003–005 are `planned`.
- The v0.2 packager (`scripts/systems-lab/package-site.mjs`) builds production output from an allowlist of released content. It fails closed when `CF_PAGES_BRANCH` is missing. It is **not wired** into Cloudflare.

## 4. Production entitlement and purchase data (aggregate counts, 2026-12-06)

| Measure | Count |
|---|---|
| Profiles | 312 |
| `profiles.checkride_prep_unlocked = true` | 31 |
| `portal_access_purchases` (Stripe Checkride Prep) | 24 |
| `profiles.private_pilot_ground_school_pack_unlocked = true` | 5 |
| `study_pack_entitlements` (active) | 4 |
| `member_subscriptions` | **0** |
| `apple_iap_transactions` | 2 (Sandbox only) |
| `verified_purchases` (v153 revenue view over invoices) | 30 |
| `systems_lab_attempts` (v168) | 1 |

There are 31 unlocked profiles but only 24 Stripe Prep purchases. The other 7 or so unlocks are admin, comp or legacy grants, or founding-era unlocks with no purchase row. **These are "legacy access" and must be preserved exactly** (05 §4).

## 5. Entitlement logic: every place access is decided

| Product | Source of truth | Granted by | Enforced at (server) | Revocation |
|---|---|---|---|---|
| Checkride Prep (one-time, $29) | `profiles.checkride_prep_unlocked` **or** any `portal_access_purchases` row | `stripe-webhook` (`checkout.session.completed`) and `mobile-iap-verify-purchase` | `hasPremiumAccess` / `requirePremiumAccess` (get-premium-content, mobile-dpe-library, get-checkride-binder-content, and others) | Apple refund/revoke through `apple-app-store-notifications`, which never revokes if a Stripe purchase exists. **Stripe refunds never revoke**: there is no `charge.refunded` handler. |
| Ground School pack | `profiles.private_pilot_ground_school_pack_unlocked`, or a paid per-module enrollment | stripe-webhook (purchases now retired and returning 410) | `requireModuleAccess` | none |
| Study packs | `study_pack_entitlements` (`revoked_at is null`) | stripe-webhook (`unlock-study-pack`) | `has_study_pack_entitlement()`, mobile-library, get-study-pack-content | `revoked_at` column |
| Membership | `member_subscriptions.status in (active, trialing, past_due)` | stripe-webhook (`customer.subscription.*`, `invoice.payment_failed`) | `get_member_capabilities()` → `requireCapability()` (ai-cfi-chat, dpe-chat) | status flips to `canceled` |
| Mock oral / Private Instruction | Bookings, not entitlements | stripe-webhook | booking tables | n/a |
| Systems Lab | Signed-in check only, client-side | n/a | **none** (static files) | n/a |

`get_member_capabilities()` (v51) already treats membership as a **strict superset** of the Prep Pack:

- **Free:** `daily_dispatch`, `basic_practice`.
- **Prep Pack or Member:** `full_private_question_bank`, `private_checkride_pack`, `premium_missions`, `advanced_analytics`.
- **Member only:** `ask_andrew`, `ai_cfi_unlimited`, `live_ground_school`, `replay_library`, and others.

However, much of the code still checks `checkride_prep_unlocked` directly instead of capabilities. For example, `hasPremiumAccess` and the mobile bootstrap flags do. Under the current code, **an active member would not unlock Checkride Prep content on mobile.** This has to be fixed before membership can be sold (05 §3).

## 6. Stripe integration

- `create-checkout-session` (v74) uses inline `price_data` and no dashboard Price IDs. `join-membership` uses `mode: 'subscription'`, is **admin-only** (403 for everyone else), and blocks a second active subscription.
- `stripe-webhook` (v70) is idempotent through `stripe_webhook_events`. It handles `checkout.session.completed`, `customer.subscription.updated` / `.deleted` and `invoice.payment_failed`. It has **no handler for `charge.refunded`, `charge.dispute.*` or `invoice.paid`.** Renewals are tracked through `subscription.updated`.
- `create-billing-portal-session` (v19) exists for self-service management.
- `delete-account` cancels active Stripe subscriptions immediately. It cannot cancel Apple subscriptions, and that limitation needs user-facing copy (08 §3).

## 7. Apple integration

- `_shared/appleIap/` provides App Store Server API calls (`getTransactionInfo`) and JWS verification chained to Apple Root CA G3.
- `mobile-iap-verify-purchase` (deployed v17) checks `bundleId`, `productId` and `type === 'Non-Consumable'`, plus environment agreement and revocation. Its ownership rule is that the first account to claim a transaction owns it permanently.
- `apple-app-store-notifications` (deployed v13, `verify_jwt: false`) is a V2 receiver that acts only on REFUND/REVOKE for the single product. Its file header still says "NOT YET DEPLOYED", which is stale. **Whether the App Store Connect notification URL points at it is not verifiable here. The owner should confirm.**
- The reconciliation job the code describes ("periodic GetTransactionInfo sweep") is **not built**.

## 8. APOS simulation packages

- APOS is the authoritative model source. Web packages are exported by `web_export.py` (APOS PR #8, merged via #11).
- The browser port `lib/pitot-static-sim.js` is checked by a parity test against APOS fixtures (4e-11).
- `labs.json` pins package versions (`pitot-static/0.1.0`, `o360-engine/0.1.1`).
- The native design reuses this exact runtime and does not port physics to React Native (03 §1).

## 9. Findings that matter for this initiative

1. **F1, existing infrastructure.** Membership, IAP verification, restore, notifications and deletion already exist. Reuse them; do not rebuild them.
2. **F2, entitlement checks bypass membership.** Several premium checks read `checkride_prep_unlocked` directly. A paying member would be wrongly denied on those paths.
3. **F3, Stripe refunds never revoke access.** That is acceptable as a deliberate policy, but it is undocumented. A policy is needed before subscriptions launch.
4. **F4, Apple handles one product only.** The verify path hard-rejects any type other than `Non-Consumable`, and the notifications receiver handles only REFUND/REVOKE. Subscriptions need new handling: SUBSCRIBED, DID_RENEW, DID_FAIL_TO_RENEW (with GRACE_PERIOD), EXPIRED, DID_CHANGE_RENEWAL_STATUS, REFUND and REVOKE.
5. **F5, Systems Lab assets cannot be monetised as delivered.** The source is public on GitHub and the files are public on Cloudflare.
6. **F6, no WebView.** The app is portrait-locked and has no WebView yet, so the native lab needs a new binary.
7. **F7, stale comments.** Membership price constants ($19/$190) do not match the current proposal ($14.99/$149.99; see 11 §1), and the code comments describing deployment status are out of date.
