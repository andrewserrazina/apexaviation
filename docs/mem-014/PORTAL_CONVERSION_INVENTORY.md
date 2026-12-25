# APEX-MEM-014 portal conversion inventory

Branch: `feat/apex-mem-014-portal-conversion`
Base: `origin/main` at `a719ce5a974003a9e388ab658671f31ccec42e52`

## Scope and decision

The approved membership offer is **Apex Advantage All-Access — $19.99/month recurring**. Membership billing remains default-off. This change adds a strict, two-flag commercial gate and makes the existing membership upgrade prompts use the approved name and recurring price. It does not create Stripe products/prices, enable flags, transact, revoke access, or migrate entitlements.

## Primary membership/upgrade prompts changed

| Surface | Classification | Change |
|---|---|---|
| `portal/src/components/membership/UpgradePrompt.jsx` | Membership upgrade prompt | CTA now reads `Join Apex Advantage All-Access — $19.99/month`; existing web-only release gate remains in force. |
| `portal/src/lib/membership/model.js` | Membership account upgrade prompt | Non-member action uses the same approved CTA wording. |
| `portal/supabase/functions/create-checkout-session/index.ts` | Authoritative checkout entry point | When both commercial flags are exactly `true`, new digital-learning checkout purposes return `409` with `redirect_to: /membership`; instructor services, invoices, retired paths, and membership are not intercepted. Default-off behavior is unchanged. |

The checkout guard is server-side. It does not grant access and does not alter the entitlement resolver.

## Legacy `$29` / one-time / lifetime inventory

The repository-wide source sweep (`git grep -n -I -F '$29' -- site portal`) found `$29` in 35 files / 111 lines. Classification:

### Intentional standalone-product references (retained)

- `site/checkride-prep.html` — standalone Checkride Prep marketing, FAQ, pricing, and one-time/lifetime access copy.
- `site/apex-advantage-checkride-binder.html` — included with the standalone Checkride Prep unlock.
- `site/checkride-guide-download.html`, `site/dpe-questions.html`, `site/flight-training-austin.html`, `site/index.html`, `site/pricing.html`, `site/programs.html` — public standalone product references.
- `site/radio-calls.html`, `site/spin-awareness.html`, `site/weight-balance.html` — free-resource pages explicitly describing the separately sold Checkride Prep product.
- `site/portal.html`, `site/portal-login.html`, `site/portal-stable.js` — existing Checkride Prep access state, standalone product modal, guest instant-access path, and legacy analytics/compatibility copy. These are not rewritten because they intentionally sell or describe the standalone product, and this task does not migrate existing purchasers.
- `site/apex-advantage.html` and `site/analytics-events.js` — ecosystem/analytics references to the standalone product.
- `portal/supabase/functions/create-checkout-session/index.ts`, `create-free-account/index.ts`, `send-lifecycle-emails/index.ts`, `send-referral-nudge/index.ts`, and `stripe-webhook/index.ts` — server fulfillment, lifecycle, referral, and email compatibility for standalone Checkride Prep. The new guard is additive and default-off.
- Historical SQL files under `portal/supabase-portal-schema-v*.sql` — migration/history comments and old standalone pricing logic; not edited.

### Other intentionally retained lifetime references

- Airspace Mastery Study Pack marketing and checkout describe a distinct one-time lifetime product (`site/apex-advantage-airspace-mastery.html`, `portal/supabase/functions/create-checkout-session/index.ts`).
- Study-pack entitlement tests and schema use lifetime as the standalone access type.
- Generic training/content language using “lifetime” or “one-time” is not a membership CTA.

### Not membership benefits / not added

Current catalog/docs do not support a promise that Ask Andrew includes real-CFI escalation with a 24-hour response. No such benefit wording was added.

## Remaining legacy flows

- Standalone Checkride Prep remains purchasable while `MEMBERSHIP_ONLY_COMMERCIAL_ENABLED` is unset/false; this preserves the existing product and existing purchaser path.
- Standalone Study Packs remain separate.
- Instructor-delivered Mock Oral and Private Instruction remain separate.
- Flight-school invoice checkout remains separate.
- Existing lifetime/standalone entitlements remain authoritative and are never revoked by this change.

## Evidence limits

No hosted checks, production configuration reads, Stripe reads, real transactions, deployments, or screenshots were performed. Screenshot evidence is therefore not claimed.

## Complete active-pathway audit

The active checkout entry points were classified by the server `purpose` (and
the native App Store product was audited separately):

| Pathway | Surface | Classification | Gate behavior |
|---|---|---|---|
| `unlock-checkride-prep` | Authenticated portal modal (`site/portal-stable.js`) | New standalone digital learning | Redirects with structured `409` only when both flags are exactly `true`; otherwise unchanged. |
| `signup-and-unlock-checkride-prep` | Guest/referral portal login (`site/portal-login.html`) | New guest standalone digital learning | Same server gate; guest consumer follows `/membership` instead of surfacing a dead error. |
| `unlock-study-pack` | Portal study-pack flow | New standalone digital learning | Classified and blocked by the same server gate; existing study-pack ownership is untouched. |
| `mobile-checkride-prep` | iOS StoreKit verification (`mobile-expo`) | New standalone digital learning | New verified transactions return `membership_redirect`/`409`; an already-recorded transaction for the same owner remains restorable. |
| `book-mock-oral-v2`, `signup-and-book-mock-oral-v2` | Public mock-oral page | Instructor-delivered service | Not intercepted. Slot claim and duplicate protection remain in the existing webhook path. |
| `book-private-instruction`, `signup-and-book-private-instruction` | Public private-instruction page | Instructor-delivered service | Not intercepted. |
| `pay-invoice` | Operations Billing page | Operational invoice | Not intercepted; invoice ownership and server-side amount resolution remain in force. |

The `ground-school-registration`, retired mock-oral, and retired ground-school
pack purposes remain historical/closed paths and are not reclassified as
membership benefits. Historical SQL, webhook fulfillment, standalone/lifetime
entitlement records, and owner/admin paths remain in place for compatibility.

## Coordinated design

`MEMBERSHIP_ONLY_COMMERCIAL_ENABLED` is a separately controlled, exact-string
`true` flag. The existing `MEMBERSHIP_ALL_ACCESS_ENABLED` flag must also be
exactly `true`; both are default-off. The gate runs before any Stripe session,
reservation, or entitlement write and returns `{ error, code:
"membership_only", redirect_to: "/membership" }` with HTTP 409. Unknown and
service/invoice purposes fail open to their existing handlers. The commercial
model does not import the entitlement resolver, so access ownership wins over
upgrade messaging and existing standalone access cannot be revoked.

The website and guest login inspect the structured response and navigate to
the membership destination. The native app displays the same route and opens
the web membership page; it does not create a transaction. No Ask Andrew/CFI
escalation or 24-hour response promise was added.
