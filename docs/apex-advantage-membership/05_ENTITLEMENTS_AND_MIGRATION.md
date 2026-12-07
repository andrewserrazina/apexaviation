# 05 · Unified Entitlements and Existing-Customer Migration

## 1. Design goals

1. One **ledger** of grants, where each grant comes from exactly one source event.
2. One **function** derives capabilities from the ledger. That function already exists: `get_member_capabilities()`.
3. **Additive migration.** No existing column or table is dropped or repurposed, and every current check keeps working until it is moved over.
4. **Access is the union of grants.** No grant ever reduces another grant.
5. **Expiry removes access. It never removes data.**

## 2. Proposed ledger (illustrative DDL; NOT a migration)

```sql
create table public.entitlement_grants (
  id                 uuid primary key default gen_random_uuid(),
  profile_id         uuid not null references public.profiles(id),
  entitlement        text not null check (entitlement in
                       ('plus', 'checkride_prep', 'ground_school_pack', 'study_pack')),
  scope              text,                       -- e.g. study pack id; null for account-wide
  source             text not null check (source in
                       ('stripe_subscription', 'stripe_payment', 'apple_subscription',
                        'apple_purchase', 'legacy', 'admin_comp')),
  source_ref         text not null,              -- stripe sub id / session id / apple originalTransactionId / 'backfill:v1'
  plan               text check (plan in ('monthly', 'annual')),
  status             text not null check (status in
                       ('active', 'grace', 'billing_retry', 'canceled_pending_expiry',
                        'expired', 'refunded', 'revoked')),
  starts_at          timestamptz not null,
  expires_at         timestamptz,                -- null = lifetime (one-time purchases, legacy)
  grace_until        timestamptz,
  auto_renew         boolean,
  environment        text not null default 'production' check (environment in ('production', 'sandbox')),
  last_event_at      timestamptz not null,       -- ordering guard: ignore out-of-order older events
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  unique (source, source_ref, entitlement, scope)
);
-- RLS: member SELECT own rows; admin SELECT all; NO client insert/update/delete.
-- Writers: stripe-webhook, mobile-iap-verify-purchase, apple-app-store-notifications,
--          reconciliation job, admin comp tool — all service role.
```

### Rule for an active grant

An entitlement is **active** when both of these hold:

- `status in ('active','grace','billing_retry','canceled_pending_expiry')`
- `coalesce(grace_until, expires_at, 'infinity') > now()`
- `environment = 'production'`, or the profile is an admin or reviewer

There is one exception to the rule above: `billing_retry` without grace counts as active only for the short retry window recommended in §5, subject to owner approval.

### Capability function (redefined additively)

`get_member_capabilities(p)` adds two things:

- `has_plus := exists(active 'plus' grant)`
- `has_prep := checkride_prep_unlocked OR exists(portal_access_purchases) OR exists(active 'checkride_prep' grant)`

It then returns the same capability sets it returns today, with `v_member := has_plus OR member_has_active_membership(p)`. Two more rules apply:

- The old `member_subscriptions` path stays in the OR clause until it has been backfilled and verified.
- Plus maps to the "Prep Pack or Member" set **and** the "Member only" set, filtered by decision D2.

## 3. Enforcement boundary changes (finding F2)

| Current check | Change |
|---|---|
| `hasPremiumAccess` / `requirePremiumAccess` (reads the flag or a purchase row) | Re-implement on top of `get_member_capabilities` and require the capability `private_checkride_pack`. Same signature, so callers do not change. |
| `mobile-bootstrap` `entitlements.checkride_prep` | Derive it from capabilities. Add `entitlements.plus { active, plan, source, expires_at, will_renew, in_grace }`, plus `capabilities: string[]`. Keep the old fields for older app builds. |
| `has_study_pack_entitlement()` | Unchanged at first. Add `OR has_capability(p,'study_packs_all')` only if D2 puts packs in Plus. |
| `requireModuleAccess` | Unchanged. The Ground School pack is a separate product. |
| Client `portal-stable.js` gating | UX only. Reads `get_member_capabilities` the same way it does today. |
| Systems Lab (static) | No enforcement possible (02 §3). It stays free. |

**Test gate:** a matrix test runs every premium edge function against the following accounts:

- free
- prep-only (Stripe)
- prep-only (Apple)
- legacy-flag-only
- plus-monthly (Stripe)
- plus-annual (Apple)
- plus-expired
- plus-in-grace
- refunded

Expected outcome: **identical results for all existing users before and after the change.**

## 4. Existing-customer migration

| Cohort (production 2026-12-06) | Count | Treatment |
|---|---|---|
| Checkride Prep via Stripe | 24 purchase rows | Backfill a `checkride_prep` grant with source `stripe_payment`, `source_ref = stripe_session_id`, `expires_at = null`. **Lifetime, unchanged.** |
| Checkride Prep flag with no purchase row | ≈7 | Backfill `checkride_prep` with source `legacy` and `source_ref = 'backfill:v1'`. Lifetime. Do not try to reclassify. Admins can annotate later. |
| Ground School pack | 5 | Backfill `ground_school_pack` legacy or stripe_payment grants. Lifetime. |
| Study packs | 4 | Leave `study_pack_entitlements` authoritative. Mirror it into the ledger only if useful. |
| Apple Checkride Prep | 0 production (2 sandbox) | Backfill sandbox rows with `environment='sandbox'` so they can never grant production access to non-reviewers. |
| Members (`member_subscriptions`) | 0 | Nothing to migrate. Point new subscriptions at the ledger from day one. |

Migration principles:

- **Backfill is idempotent** because of the unique `(source, source_ref, entitlement, scope)` key. It is re-runnable, and it is checked by count reconciliation (31 prep-capable profiles before = 31 after).
- **The flags are never cleared.** `checkride_prep_unlocked` stays as a compatibility mirror: the writers keep setting it, and the reader ORs it in. It can be retired later behind a separate owner decision.
- **Communication:** "You already own Checkride Prep. That doesn't change. Plus adds X, Y, Z." An optional loyalty offer for Prep owners is decision D3.
- **No implied Plus.** Backfilled Prep and legacy grants carry `entitlement = 'checkride_prep'` only. They are never written as `plus`, so they never pick up features added to Plus later.

## 5. Lifecycle state machine (the same states for both rails)

| Situation | Stripe signal | Apple signal (Server Notifications V2) | Ledger status | Access |
|---|---|---|---|---|
| Purchased | `checkout.session.completed` + `customer.subscription.created` | `SUBSCRIBED` (INITIAL_BUY) | active, `expires_at = period end` | ✓ |
| Renewed | `invoice.paid` (**add a handler**) / `subscription.updated` | `DID_RENEW` | active, `expires_at` advanced | ✓ |
| Auto-renew turned off | `subscription.updated` with `cancel_at_period_end=true` | `DID_CHANGE_RENEWAL_STATUS` (AUTO_RENEW_DISABLED) | canceled_pending_expiry | ✓ until `expires_at` |
| Payment failed, retrying | `invoice.payment_failed` → past_due | `DID_FAIL_TO_RENEW` (subtype GRACE_PERIOD, or none) | grace (with `grace_until`) or billing_retry | ✓ during grace. Billing retry without grace: **recommend ✓ for 7 days, matching the Stripe Smart Retries window**, then ✗ |
| Recovered | `invoice.paid` | `DID_RENEW` (BILLING_RECOVERY) | active | ✓ |
| Expired | `customer.subscription.deleted` | `EXPIRED` / `GRACE_PERIOD_EXPIRED` | expired | ✗ |
| Plan change | `subscription.updated` (price change) | `DID_CHANGE_RENEWAL_PREF` | plan updated at next renewal (Apple) or immediately with proration (Stripe) | ✓ |
| Refund | `charge.refunded` (**add**) | `REFUND` | refunded, `expires_at = now()` | ✗ for that grant only |
| Chargeback / dispute | `charge.dispute.created` (**add**) | n/a | revoked | ✗ for that grant only |
| Family Sharing revoked | n/a | `REVOKE` | revoked | ✗. Recommend Family Sharing **off** for Plus. |
| Restore | n/a | client `getAvailablePurchases` → verify | upsert by originalTransactionId | per Apple state |

Event-handling rules:

- **Ordering:** every handler compares the event's own timestamp with `last_event_at` and ignores older events. Stripe events and Apple notifications can arrive out of order.
- **Idempotency:** the existing `stripe_webhook_events` and `apple_server_notifications_log` tables continue to guard against duplicates.
- **Reconciliation:** a scheduled job runs daily (pg_cron or a scheduled edge function), so the system does not depend on webhook delivery alone. It:
  - re-reads every `active` / `grace` / `billing_retry` / `canceled_pending_expiry` Apple grant through `Get All Subscription Statuses`;
  - re-reads every such Stripe grant through `subscriptions.retrieve`;
  - corrects any drift and logs each correction.

## 6. Expiry never deletes learning history

Plus expiry changes **only** `entitlement_grants.status`. These are never touched by any lifecycle handler:

- `portal_lesson_progress`, `systems_lab_attempts`, practice, review and DPE histories
- readiness evidence and training records

Expired users see their history in summary form, with premium detail views behind a re-subscribe prompt, and **they get it all back immediately on renewal.** Account deletion stays the only path that removes learning data, through the existing `delete-account` function.

## 7. Cross-account rules

- **Apple:** `appAccountToken = profile_id`, as the current hook already does for Checkride Prep. The rule is that **the first verified claimant owns an `originalTransactionId`.** A second Apex account on the same Apple ID gets `claimed_by_another_account`, which matches today's policy.
- **Stripe:** `client_reference_id` / `metadata.profile_id`, with the Stripe customer stored on the grant.
- **One Plus per account:** a second purchase on the other rail is blocked before checkout. The web checks the ledger. iOS checks `bootstrap.entitlements.plus.active` and shows "You're already a member via the web — manage it there" instead of the purchase sheet.
- **Double-pay edge case:** if both rails do end up active, the support playbook says to refund the newer one. The ledger tolerates it either way, because access is a union.

## 8. Overlapping grants

One account can hold several grants at once. The rules are:

| Overlap | Rule |
|---|---|
| Checkride Prep (lifetime) + Plus | Union. Prep capabilities stay on when Plus expires, is refunded or is revoked. Plus capabilities come only from the Plus grant. |
| Plus on Stripe + Plus on Apple | Union; access lasts until the later of the two ends. Support refunds the newer one (§7). Reconciliation flags the account for follow-up. |
| Plus monthly → annual (same rail) | One grant per subscription; the plan field changes. Apple: one `originalTransactionId` across the group. Stripe: one subscription id. No duplicate grant. |
| Plus expired, later re-subscribed | A new grant row (new `source_ref`) on Stripe; the same row reactivated on Apple (same `originalTransactionId`). History is untouched either way (§6). |
| Admin comp + paid Plus | Union. Revoking the comp never affects the paid grant, and the reverse. |
| Refund of one grant | Changes only that grant's row. Other grants, including legacy and Prep, are never touched (§5). |

**Rule:** no handler ever reads one grant to decide the status of a different grant. Every lifecycle event is keyed by `(source, source_ref)`.

## 9. Coverage checklist

| Concern | Where it is handled |
|---|---|
| Refunds | §5 (Stripe `charge.refunded`, Apple `REFUND`), 09 §2; policy decision D13 |
| Revocations and chargebacks | §5 (`REVOKE`, `charge.dispute.created`) |
| Overlapping grants | §8 |
| Subscription expiry | §5, §6 (history kept) |
| Purchase restoration | §5 (Restore row), 07 §4 |
| Secure WebView message validation | 04 §2, "Bridge message validation" |
| Existing customer access preservation | §4, the matrix test in §3, 11 §2 |
| Direct `checkride_prep_unlocked` checks | §3 and 11 §3: **mandatory before activation** |
