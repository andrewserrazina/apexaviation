## MEM-036 Systems Lab eligibility update

Systems Lab is a premium All-Access benefit at **$19.99/month**, not a free-account feature. The authoritative access contract is in `MEM-Systems-Lab-Eligibility.md`.

MEM-039 dashboard, MEM-040 ManyChat, and MEM-041 existing-customer campaign material must describe Systems Lab as included only for active, canceling, or grace members, while preserving historical standalone purchases and admin preview. Free/expired/revoked accounts must not be represented as entitled. No campaign or dashboard activation is authorized by this documentation update.


**Status:** Review-ready contract; no production writes, billing changes, deployments, customer-row reads, event sends, or external communications.

## Scope and evidence boundary

Audited the current repository checkout on branch `feature/apex-mem-036-conversion-foundation`, including:

- `site/analytics-events.js`, `ANALYTICS_EVENT_DICTIONARY.md`, `ANALYTICS_EVENT_MAP.md`, and `ANALYTICS_MAINTENANCE_NOTES.md`.
- `portal/src/pages/MarketingFunnel.jsx`, `Analytics.jsx`, and `FinancialDashboard.jsx`.
- `portal/supabase-portal-schema-v39.sql`, v153 revenue reporting, v187 analytics ingestion hardening, v197 membership foundation, v51 subscription schema.
- Membership billing/store/reducer/webhook code and existing membership/analytics tests.

No live Supabase, GA4, Meta Ads/Pixel, or Stripe account was accessed. No production rows were queried. Therefore all production counts and platform-console configuration claims are **unavailable**, not zero.

## Verified current architecture

### Tracking destinations

1. `apexTrack(name, props)` is a client-side fan-out to GA4 custom events, Meta Pixel `trackCustom`, and first-party `analytics_events`.
2. `apexTrackStandard()` sends Meta standard events only (`ViewContent`, `InitiateCheckout`, `Lead`, `CompleteRegistration`, `Purchase`); it does not create an `analytics_events` row.
3. GA4 `page_view`, legacy direct `gtag()` events, and Enhanced Measurement are separate from the first-party event stream.
4. Server-side writers insert directly into `analytics_events` using service-role clients. Server-only events are protected by the prepared v187 ingestion policy, but v187 is marked prepared/not applied.
5. Marketing Funnel reads first-party RPCs, not GA4 or Meta APIs. Revenue RPCs use `verified_purchases` (server-written invoices and ground registrations), which is the correct trust boundary for dollars.

### Membership source of truth

1. The v51 `member_subscriptions` table stores one provider-linked subscription row per Stripe subscription, with status, period, cancellation flag, and provider identifiers. RLS permits self/admin reads; clients have no insert/update/delete policy.
2. Repository v197 is labeled **NOT APPLIED**, but the latest read-only production metadata audit found the v197 objects and v198 checkout-reservation table already present. This is a migration-history/checksum reconciliation blocker, not permission to reapply v197.
3. `_shared/entitlements.ts` defines the membership state machine (`none`, `active`, `canceling`, `grace`, `expired`, `revoked`) and explicitly preserves standalone purchase/admin grants as a union rather than replacing them.
4. Membership price contract in code is `$19.99/month`, no trial, with `ALL_ACCESS_PLAN.introPriceCents = 1999`; provider IDs are intentionally absent from the pure entitlement constant.
5. `membership-stripe-webhook` is dedicated and not deployed. It handles server-authoritative lifecycle events, but the current code does not emit membership lifecycle rows into `analytics_events` or GA4/Meta.

### Existing dashboards

1. `MarketingFunnel.jsx` exposes acquisition, readiness, product funnels, attribution, activation, and verified revenue; no membership funnel, active-member KPI, churn, renewal, past-due, grace, refund, dispute, or standalone-preservation section exists.
2. `Analytics.jsx` is an operations/content dashboard and queries raw operational rows (invoices, lessons, progress, portal events, referrals). It has no membership-specific definitions or subscription aggregation.
3. `FinancialDashboard.jsx` keeps PAY01 earned/billed/collected/outstanding concepts separate, but it is not a membership business dashboard and does not expose membership-specific recurring-revenue definitions.
4. Existing revenue reporting recognizes `product = 'membership'` in the v153 invoice contract, but this only makes membership revenue eligible for the generic verified-purchase rollup; it does not provide subscription lifecycle metrics.

## Exact gaps and risks

- **No membership event taxonomy:** membership UI has no `membership_*` event names in `EVENT_ALLOWLIST`; checkout, account view, cancellation intent, and failure signals are not first-party measurable.
- **No lifecycle analytics mirror:** authoritative subscription lifecycle events are reduced into `member_subscriptions`/`membership_events`, but no dashboard-facing aggregate RPC currently exposes them.
- **No membership dashboard:** the admin surface cannot answer active members, new activations, renewal rate, churn, involuntary churn, grace exposure, refunds/disputes, MRR, or membership revenue by period.
- **Source ambiguity risk:** client `purchase_completed` is explicitly an intent signal and must not be used for membership revenue or subscriber counts. Membership activation must come from a verified server-side subscription/invoice path.
- **Event-ledger limitation:** v197 `membership_events` stores provider event id/type/subscription id/timestamp/outcome but not profile id or amount. Reporting must join through `member_subscriptions` and verified membership invoices, or add a narrowly scoped aggregate RPC; do not expose raw rows to clients.
- **Release-state risk:** v197/v198 production objects are present but repository migration labels and the remote ledger need reconciliation; v200 remains unapplied. Any dashboard implementation must use the verified remote ledger/checksums and separate migration approval.
- **GA4/Meta console gaps:** repository code cannot verify GA4 custom definitions, conversion flags, Meta event prioritization, deduplication configuration, or ad-account attribution. Those remain manual platform checks.

## MEM-039 implementation-ready event contract

### Client intent events — optional, non-authoritative

These may be added to the existing client tracker without touching website page files or lifecycle email files. They are useful for UX funnel diagnostics only.

| Event | Trigger | Required properties | Frequency/dedupe | Destination |
|---|---|---|---|---|
| `membership_page_viewed` | Membership information surface is rendered | `surface`, `membership_plan: 'apex_advantage_all_access'`, `currency: 'USD'`, `price_cents: 1999`, `interval: 'month'` | Once per surface view; no lifetime dedupe | GA4 + Meta custom + `analytics_events` |
| `membership_checkout_started` | Authenticated user successfully requests membership checkout | `surface`, `membership_plan`, `price_cents: 1999`, `interval: 'month'`, `checkout_step: 'request'` | At most once per `client_event_id`/checkout attempt | GA4 + Meta custom + `analytics_events` |
| `membership_checkout_create_failed` | Server checkout request fails before a Stripe session is returned | `surface`, stable `failure_code`; never include raw provider error, email, or IDs | At most once per attempt | GA4 + Meta custom + `analytics_events` |
| `membership_account_viewed` | Account/status surface is rendered | `membership_state` from the server response: `none|active|canceling|grace|expired|revoked` | Once per view; state is presentation only | GA4 + Meta custom + `analytics_events` |
| `membership_cancel_started` | User opens cancellation confirmation | `surface`, `membership_state` | Once per confirmation flow | GA4 + Meta custom + `analytics_events` |

Client events must not carry profile IDs unless the existing claim rule permits the caller's own ID, must not carry email/name/payment details, and must not be used to count paid conversions or revenue.

### Server-authoritative lifecycle contract

The existing v197 `membership_events` ledger is the authoritative lifecycle stream. Keep its unique key `(provider, provider_event_id)` and `outcome` values (`applied|stale|ignored`). The dashboard-facing aggregate layer should expose these normalized event types, with no provider payload or PII:

- `subscription_activated`
- `subscription_renewed`
- `payment_failed`
- `payment_recovered`
- `cancellation_scheduled`
- `cancellation_reverted`
- `subscription_ended`
- `payment_refunded`
- `dispute_opened`
- `dispute_won`

Recommended aggregate RPC output per selected UTC period: `{period_start, period_end, active_members, new_activations, renewals, payment_failures, recoveries, cancellations_scheduled, ended, refunds, disputes_opened, disputes_won, grace_members, membership_revenue_cents, standalone_revenue_cents, standalone_purchasers}`. Return counts and sums only; never return customer rows.

`subscription_activated` and `subscription_renewed` must be generated from the verified webhook/reconciliation path, not from the success redirect. `membership_revenue_cents` must come from paid membership invoices (`invoices.product = 'membership'`), not event properties.

## Metric contract

All periods are half-open UTC intervals `[start, end)`. Every ratio returns `null` when its denominator is zero. All counts are distinct by `profile_id` unless explicitly marked transaction/event count.

| Metric | Definition | Authoritative source |
|---|---|---|
| Active members | Distinct profiles with an effective membership state `active`, `canceling`, or `grace` at `as_of`; exclude revoked/expired/incomplete | `member_subscriptions` + v197 state rules |
| New activations | Distinct subscriptions with applied `subscription_activated` in period; report profile count and subscription count separately if they differ | `membership_events` joined to `member_subscriptions` |
| Renewals | Applied `subscription_renewed` events in period; transaction/event count, not distinct members | `membership_events` |
| MRR run-rate | `active + canceling` subscriptions at `as_of` × 1,999 cents; do not include incomplete, expired, revoked, or grace unless owner explicitly chooses a separate at-risk view | `member_subscriptions` + approved price constant |
| Grace exposure | Distinct profiles in `grace` at `as_of` | `member_subscriptions.grace_until` + v197 state rules |
| Gross membership revenue | Sum of paid invoice `amount_cents` where `product='membership'` and `issued_at` is in period | `invoices` / `verified_purchases` |
| Refunds/disputes | Count and amount of membership invoices/charges affected by applied refund/dispute events; do not subtract twice if accounting tables already net them | `membership_events` plus approved billing reconciliation source |
| Voluntary churn | Distinct subscriptions ending after `cancellation_scheduled` without `payment_failed` as the terminal cause | lifecycle ledger; requires explicit terminal-cause query |
| Involuntary churn | Distinct subscriptions ending after failed payment/grace exhaustion without cancellation scheduling | lifecycle ledger; requires explicit terminal-cause query |
| Activation conversion | New activations ÷ distinct `membership_checkout_started` identities in the same cohort definition; label as intent-to-paid and keep cohort window explicit | client event + verified activation |
| Standalone preservation | Existing standalone entitlement/revenue counts remain unchanged when membership state changes; never subtract standalone grants on cancellation/refund | `portal_access_purchases`, `verified_purchases`, entitlement resolver tests |

Do not label MRR as recognized revenue. Do not combine MRR, gross cash, invoices, refunds, and outstanding balances into a single “membership revenue” card.

## Safe focused improvements (MEM-039, no page/email overlap)

1. Add a pure, non-UI `membershipAnalyticsContract` module containing event names, allowed properties, metric labels, UTC-period conventions, and redaction rules. Add unit tests for schema shape, no PII/provider-secret fields, and stable price/interval values.
2. Add a service-role-only aggregate RPC for the metric contract. It should return JSON aggregates only, enforce admin authorization, use `SECURITY DEFINER` with a fixed `search_path`, and read only subscription/event/invoice tables. Add a PGlite test with synthetic rows for active/canceling/grace/expired/revoked, duplicate and stale provider events, refund/dispute, and standalone preservation.
3. Add an analytics-writer inventory assertion that membership lifecycle writers remain server-only and that client code cannot emit lifecycle event names or attach another profile’s ID. Extend the existing `analyticsWriterInventory.test.js`; do not weaken v187’s claim rule.
4. Add a dashboard adapter test for null denominators, UTC half-open period boundaries, and distinct-profile versus transaction counts. Keep the implementation behind a separate admin analytics surface or existing dashboard data layer; do not edit website pages or lifecycle email files in MEM-039.
5. Add a read-only reconciliation check comparing membership invoice totals to applied activation/renewal lifecycle counts, with count-only output and an explicit mismatch status. Do not auto-repair billing or entitlement state.

## Proposed acceptance tests

- A verified `invoice.paid` activation produces exactly one applied lifecycle record after duplicate delivery; no client success-page refresh changes the paid count.
- An older webhook is recorded as stale and cannot move the subscription backward.
- Refund/dispute revokes only membership access; standalone capability and historical standalone revenue remain present.
- A member in grace is included in grace exposure and excluded from MRR under the contract above.
- `cancellation_scheduled` remains active/canceling through the paid period; `subscription_ended` removes active membership after the period ends.
- A failed client attempt to emit lifecycle names or another profile ID is rejected/dropped by the analytics ingestion contract.
- Aggregate RPC returns no profile IDs, emails, names, Stripe customer IDs, raw metadata, or payment details.
- The admin dashboard displays `N/A` for zero-denominator ratios and labels cohort metrics versus same-period financial metrics.

## Metrics availability

### Verified from repository (not production values)

- GA4 measurement ID and Meta Pixel ID are embedded in existing site snippets.
- Existing client fan-out and first-party `analytics_events` schema/ingestion patterns.
- Existing verified revenue boundary (`verified_purchases`) and product value `membership`.
- Membership plan price/interval: 1,999 USD cents monthly, no trial in the pure contract.
- Membership state/event vocabulary, ordered/idempotent ledger design, default-off flags, and standalone entitlement union.
- Existing dashboards do not provide membership-specific lifecycle KPIs.

### Unavailable and intentionally not queried

- Current active member count, MRR, membership revenue, activations, renewals, churn, grace exposure, refunds, disputes, standalone purchaser counts, and conversion rates.
- GA4 event counts, DebugView/deduplication status, custom-event registration, conversion settings, and Enhanced Measurement settings.
- Meta Pixel event counts, event quality/deduplication, domain verification, Ads Manager configuration, and spend.
- Applied migration state for v187/v197 and actual deployed webhook behavior.

## Blockers / owner decisions

1. Confirm whether v197 is applied in the target environment before building against `membership_events` and the v197 state semantics; repository status says not applied.
2. Confirm the production Stripe membership webhook endpoint, signing configuration, and test-mode verification path separately; this audit did not access Stripe or deploy anything.
3. Approve whether `past_due`/grace belongs in MRR or only in a separate at-risk KPI; this contract excludes grace from MRR.
4. Define terminal-cause precedence for voluntary versus involuntary churn when cancellation and payment failure overlap.
5. Confirm the authoritative billing treatment of refunds/disputes before subtracting them from revenue; avoid double subtraction across invoices and lifecycle events.
6. Confirm the admin role/RPC deployment target and migration identifier reservation before adding any aggregate RPC.
7. GA4/Meta console checks require an authorized owner/operator; source inspection cannot verify external configuration.
