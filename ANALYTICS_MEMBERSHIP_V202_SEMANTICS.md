# Membership analytics v202 metric semantics

This document defines what the review candidate reports and what it does **not** claim. The candidate is default-off and is not an activation, billing, entitlement, communication, scheduler, migration, or deployment instruction.

## Authorization and privacy

- `get_membership_analytics_v202(start, end)` requires an authenticated caller whose server-side `public.is_admin(auth.uid())` check succeeds. It has no profile/account selector, so one admin request returns one aggregate window rather than another member's record.
- `record_membership_analytics_event(...)` accepts writes only from the `service_role`. Client analytics events cannot create billing truth.
- Results are JSON aggregates only: counts, cents, window bounds, a literal `enabled: false`, and `privacy_mode: count_only`. No email, name, profile ID, Stripe ID, event key, or row-level detail is returned.
- Event keys are normalized server-owned deduplication keys. A repeated key is ignored, so `deduplicated_event_count` counts persisted unique ledger rows, not delivery attempts.

## Window convention

All time metrics use a half-open UTC interval: `window_start <= timestamp < window_end`. If either bound is omitted, the default window is the previous 30 days through `now()`. The function rejects an empty or reversed range. The timestamp stored in `occurred_at` is the event time supplied by the trusted server writer; ingestion time is `created_at` and is not used to shift the reporting window.

## Metric definitions

| Field | Semantics | Authority / caveat |
| --- | --- | --- |
| `acquisition_count` | Count of deduplicated server lifecycle events with `event_type = 'acquisition'` in the window. | Monitoring ledger only; not a claim that an anonymous marketing impression became an account. |
| `checkout_started_count` | Count of deduplicated server lifecycle events with `event_type = 'checkout_started'` in the window. | Monitoring ledger only; a start is not a paid order. |
| `activation_count` | Membership rows created in the window whose server-maintained status is `active`, `trialing`, or `past_due`. | Uses `member_subscriptions`; does not infer activation from a client success redirect. |
| `recurring_revenue_cents` | Sum of `amount_cents` from `verified_purchases` for membership product codes in the window. | Server-authoritative paid rows only. It excludes client event properties and is not a forecast, MRR, ARR, or net-of-refunds calculation unless the underlying verified view already encodes that policy. |
| `recurring_purchase_count` | Number of verified membership purchase rows contributing to `recurring_revenue_cents`. | Same source and product-code scope as revenue; it is transaction count, not member count. |
| `active_member_count` | Distinct profiles with a membership status in `active`, `trialing`, or `past_due`, created before the window end, whose `current_period_end` is null or on/after the window start. | Point-in-window cohort approximation from subscription state; it does not expose which profiles were counted. |
| `engaged_member_count` | Distinct members in the active-status population who have at least one meaningful activity row in the window from question progress, scenario completion, practice attempts, or AI DPE sessions. | Engagement is product activity, not login, page view, or billing activity. The underlying sources remain server-side and the output is aggregate-only. |
| `cancellation_count` | Membership rows updated in the window with `cancel_at_period_end = true` or `status = 'canceled'`. | A row can be counted again if its cancellation state is updated repeatedly; this is a row-transition proxy, not a deduplicated cancellation-event ledger. |
| `churn_count` | Membership rows updated in the window with `status = 'canceled'` and `current_period_end < window_end`. | This is a conservative expired-cancellation proxy; it does not claim involuntary churn, cohort churn rate, or retention without a separate denominator policy. |
| `deduplicated_event_count` | Number of unique persisted membership analytics event keys in the window across all allowed lifecycle types. | Measures ledger rows after key deduplication, not unique people or business outcomes. |

## Explicit non-semantics

The candidate does not report individual members, account-level drilldowns, raw event payloads, billing-provider identifiers, or client-supplied prices. It does not authorize a dashboard, enable a job, change a feature flag, create a charge, alter released membership behavior, or publish a migration. Any later activation would require separate approval plus DB-backed execution and readback.
