# 11 · Owner Review: Recommended Decisions and Activation Prerequisites

Status: **RECOMMENDATIONS PENDING FINAL OWNER APPROVAL.** These are recorded on 2026-12-06 from the owner's review of this proposal. None of them is an approved live price, offer or product. Nothing here creates a product, changes a price, migrates data, or changes anyone's access.

## 1. Recorded product decisions (pending final approval)

| # | Decision | Recorded recommendation | Supersedes |
|---|---|---|---|
| D1 | Plus monthly price | **$14.99 / month** | Unchanged from the directive |
| D1 | Plus annual price | **$149.99 / year** (about 17% below twelve monthly payments, roughly two months free) | The earlier $119.99 planning assumption |
| D6 | Introductory price | **$119.99 / year reserved as a *potential* introductory promotional price.** Not an approved offer. It needs its own approval of the terms: eligibility, duration and whether it renews at $149.99. | "No introductory offer at launch" stays the default until that approval |
| D3 | Existing Checkride Prep customers | **Preserve purchased and legacy Checkride Prep entitlements for life, exactly as they are today. They do not automatically receive lifetime access to future Plus features.** | The earlier wording "keep lifetime Prep access" is kept and now made explicit about Plus |
| D5 | Billing architecture | **Stripe Billing on the web, Apple in-app purchase on iOS, both verified by Apex's own existing server-side verification**, feeding one entitlement ledger | Confirms Option A (06) |
| D10 | RevenueCat and Android billing | **Deferred.** Revisit on the triggers in 06 §2 | — |
| D8 | Native Systems Lab | **Native lab hub plus a shared WebView simulation runtime** is the preferred direction for the feasibility prototype (M3) | Confirms 03 |
| D9 | Systems Lab monetisation | **Foundational labs stay free.** The option to monetise future advanced labs and diagnostic experiences is retained, **only through properly protected content delivery** (02 §3), never through a client-side gate | Clarifies 02 §3 |
| D2 | Instructor-led services | **Kept separately priced.** Private Instruction and mock orals are never part of Plus | Confirms 02 §1 |
| D11 | Apple Small Business Program | **Verify enrolment before any financial assumption is finalised.** The 06 net figures assume 15%. At 30% in year one, Apple-rail net for the annual plan falls from $127.49 to $104.99 | — |

What a Checkride Prep owner sees, under D3:

- Everything Checkride Prep unlocks today stays unlocked, for life, with or without Plus.
- New features added to Plus later are Plus features. A Prep owner gets them by subscribing.
- An optional loyalty offer for Prep owners is still open (part of D6).

## 2. Existing customer access preservation

These are requirements, not options:

1. **No existing grant is reduced, revoked or converted.** That covers the 24 Stripe Prep purchases, the ≈7 legacy flags, Ground School pack owners and study-pack holders (05 §4).
2. **The backfill only adds rows** and never writes `plus` for a legacy or Prep owner (05 §4).
3. **`checkride_prep_unlocked` is never cleared** by the migration. It stays as a compatibility mirror.
4. **Before/after access matrix.** Every premium endpoint is run for every account type before and after each change (05 §3). Any difference for an existing user blocks the release.
5. **Expiry and refund of Plus never touch Prep, packs, or learning history** (05 §6, §8).

## 3. Mandatory prerequisite to membership activation: reconcile direct `checkride_prep_unlocked` checks

**The existing direct `checkride_prep_unlocked` checks are not safe for subscription users.** A Plus member has no flag and no `portal_access_purchases` row, so every path below would treat them as unentitled. **Membership activation (M9) must not happen until every item below is reconciled and the matrix test passes.**

Inventory from `origin/main` 5a31c84 (read-only scan of `portal/supabase/functions`, `site/` and `mobile-expo/`):

### 3.1 Access enforcement (server). These deny paying members.

| Path | Current check | Required change |
|---|---|---|
| `_shared/premiumAccess.ts` `hasPremiumAccess` / `requirePremiumAccess` | Flag OR purchase row | Re-implement on `get_member_capabilities` (capability `private_checkride_pack`). Same signature. |
| Callers of `requirePremiumAccess`: `get-premium-content`, `dpe-chat`, `mobile-dpe`, `mobile-dpe-library`, `mobile-practice`, `mobile-daily-drill`, `mobile-readiness`, `mobile-review-queue`, `mobile-training-report` | Inherit the helper | Fixed by the helper change. Each is covered by the matrix test. `dpe-chat` also needs a D2 decision, because AI features have variable cost. |
| `get-checkride-binder-content` | **Its own local copy** of `requirePremiumAccess` that reads the flag | Replace it with the shared helper. This one would be missed by fixing the helper alone. |
| `mobile-bootstrap` `entitlements.checkride_prep` | Reads the flag | Derive it from capabilities. Add `entitlements.plus` and `capabilities` (05 §3). |

### 3.2 Client gating (UX only, but users would see locked screens)

| Path | Required change |
|---|---|
| `mobile-expo`: `contexts/BootstrapContext.tsx`, `lib/api/bootstrap.ts`, `app/(app)/index.tsx`, `library/`, `oral/`, `review/`, `ground-school/`, `hooks/useDailyQuestion.ts`, `useLibraryCatalog.ts`, `useGroundSchoolCatalog.ts`, `lib/api/dailyQuestion.ts`, `contexts/AuthContext.tsx` | Read the capability list from bootstrap rather than `checkride_prep`. Older builds keep working because bootstrap still derives `checkride_prep` for them. |
| `site/portal-stable.js`, `portal.html`, `checkride-prep.html`, `apex-advantage-checkride-binder.html`, `readiness-assessment.html`, `portal-login.html` | Read capabilities, as `portal-stable.js` already does in places. Confirm each one. |

### 3.3 Purchase and messaging logic (wrong offers to members)

| Path | Issue for a Plus member | Required change |
|---|---|---|
| `create-checkout-session` (≈line 442) | Blocks a duplicate Prep purchase only by the flag. A Plus member could buy Prep without being told they already have its content. | Check capabilities. Decide whether Plus members may still buy Prep (D4). |
| `send-lifecycle-emails` (several places) | Treats the flag as "already entitled", so a Plus member would get Checkride Prep upsell and abandoned-checkout emails | Use capabilities for every "already entitled" check |
| `send-referral-nudge` | Same flag test | Same change |

### 3.4 Writers (keep as is, then add ledger writes)

`stripe-webhook`, `mobile-iap-verify-purchase` and `apple-app-store-notifications` set or clear the flag for one-time Prep purchases. They keep doing so. Each one also writes the matching `entitlement_grants` row (M5 and M6). The Apple refund path clears the flag only when no Stripe purchase exists; that rule must also check for a non-Apple grant before clearing it.

### 3.5 Exit criteria for the prerequisite

- Every row in 3.1 to 3.3 is changed or explicitly signed off as not needed.
- A lint-style CI test fails if any function under `functions/` reads `checkride_prep_unlocked` for an access decision outside the shared helper (09 §2).
- The access matrix (05 §3) passes against sandbox data on both rails, and shows identical results for all existing account types.

## 4. Architecture coverage checklist

| Concern | Covered in |
|---|---|
| Refunds | 05 §5, 09 §2; the refund policy is decision D13 below |
| Revocations and chargebacks | 05 §5 |
| Overlapping entitlement grants | 05 §8 |
| Subscription expiry (and history kept) | 05 §5, §6 |
| Purchase restoration | 05 §5, 07 §4, 08 §1 |
| Secure WebView message validation | 04 §2, "Bridge message validation (normative)" |
| Existing customer access preservation | §2 above, 05 §3–4 |
| Direct `checkride_prep_unlocked` checks | §3 above. **Mandatory before M9.** |

## 5. Remaining owner decisions

Still open after this review:

| # | Decision | Needed by |
|---|---|---|
| D1 | **Final approval** of $14.99 / $149.99 | M5 |
| D2 | Exact Plus feature set, including whether AI features (Ask Andrew, AI CFI, `dpe-chat`) are in Plus | M5 |
| D3 | **Final approval** of the Prep preservation rule in §1; whether to offer Prep owners a loyalty price | M5 |
| D4 | Whether Checkride Prep ($29) stays on sale after Plus launches, and whether Plus members may buy it | M5 |
| D5 / D10 | **Final approval** of Option A, with RevenueCat and Android deferred | M6 |
| D6 | Whether to run the $119.99 introductory offer, and on what terms | M6 |
| D7 | US external purchase link: recommended not at launch | — |
| D8 | **Final approval** of the native hub + WebView direction; remote URL vs bundled assets | M3 |
| D9 | When, if ever, to build protected delivery for advanced labs | future |
| D11 | Confirm Small Business Program enrolment | before financials are final; M6 |
| D12 | Terms of Service and privacy policy updates | M8 |
| D13 | Refund policy: recommended that a full refund revokes Plus, while one-time purchases follow today's behaviour | M6 |

## 6. Not authorised in this pass

No billing, database migrations, paywalls, subscription products, entitlement changes, native application functionality or production changes. PRs #360 and #362 are untouched.
