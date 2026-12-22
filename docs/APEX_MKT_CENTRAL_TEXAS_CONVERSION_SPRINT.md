# APEX-MKT Central Texas Conversion Sprint — Release-Readiness Report

## Scope and public-content review

- Added the Central Texas flight-training waitlist page for **planned March 2027** launch planning.
- States **Taylor Municipal Airport (T74) is preferred but unconfirmed** and keeps airport approval, aircraft arrangements, insurance, final rates, and operating readiness explicitly pending.
- Uses Central Texas positioning, a **priority launch notification**, and a **complimentary introductory training consultation**.
- Clearly states **no deposit, booking, or financial commitment** is required.
- Removes unconfirmed aircraft-rental pricing from the local launch content. The only local rate shown is the qualified **planned `$75/hour for instruction`** figure, identified as a planning estimate and subject to confirmation with the operating plan.
- Keeps the national Apex Advantage funnel and existing checkout/registration routes intact.

## Migration numbering decision

PR #414 / AO-OPS-003 reserves the existing `v190`–`v193` identifiers. Production read-only migration history currently ends at:

- `20261221013803` — v190
- `20261221014421` — v191
- `20261221014803` — v192

The AO-OPS-003 v193 identifier remains reserved by PR #414 even though its production application is separately gated. The marketing migration therefore uses the next nonconflicting identifier:

- **`portal/supabase-portal-schema-v194-central-texas-conversion-sprint.sql`**

The migration remains prepared only and was not executed.

## Email normalization correction

The canonical lead email identity is **`lower(trim(email))`** in every layer:

- v194 creates `leads_normalized_email_unique` on `lower(trim(email))`.
- `capture-waitlist-lead` normalizes submitted email values before validation,
  deduplication, persistence, and recovery logging.
- Deduplication normalizes candidate legacy values in memory, so existing rows
  with case or surrounding whitespace are recognized without rewriting them.
- The preflight below must use the same `lower(trim(email))` expression before
  the unique index is created.

No existing lead records are changed by this correction.

## Duplicate-email preflight (production, read-only)

Executed an aggregate-only query against the production Supabase project. It grouped `public.leads` by `lower(trim(email))` and returned no email values.

- `conflict_groups`: **0**
- `excess_rows`: **0**
- non-PII identifiers/hashes returned: **none**
- records modified: **none**

## Production schema compatibility evidence (read-only)

Production catalog checks confirmed the v194 prerequisites:

- `public.leads.email`: `text`
- `public.leads.first_touch_attribution` / `conversion_touch_attribution`: absent, so the `if not exists` additions are nonconflicting
- `public.analytics_events.properties`: `jsonb`
- `leads_normalized_email_unique`: absent
- `analytics_events_flight_training_lead_created_unique`: absent

The duplicate preflight passed, so the proposed normalized-email unique index has no observed conflicting groups. No migration, index, column, or record was created or changed in production.

## Tracked execution and recovery procedure

### Before execution

1. Confirm the target project and owner approval.
2. Re-run the aggregate duplicate-email preflight using `lower(trim(email))` and stop if `conflict_groups > 0` or `excess_rows > 0`.
3. Capture a schema/row-count baseline for `public.leads` and `public.analytics_events` without exporting PII.
4. Confirm the remote migration history still has AO-OPS-003 `v190`–`v193` reserved and that no other migration has claimed `v194`.
5. Review the SQL and rollback statements; do not use a dashboard-generated or renamed copy.

### Controlled execution (not performed here)

Run the exact tracked SQL file once, in the production SQL editor or approved migration runner, inside its existing transaction:

`portal/supabase-portal-schema-v194-central-texas-conversion-sprint.sql`

After a successful commit, verify only schema metadata and aggregate row counts: both attribution columns exist, both source indexes exist, `leads_normalized_email_unique` exists, `analytics_events_flight_training_lead_created_unique` exists, and lead/event row counts are unchanged.

### Recovery

- If execution fails before commit, confirm transaction rollback and verify none of the four indexes or two attribution columns were left behind.
- If a committed change must be reverted, stop new local waitlist traffic, review dependencies, then run the commented rollback block in the v194 file in a controlled transaction.
- Verify the same schema metadata and aggregate counts afterward. Do not delete or rewrite lead/event records as part of rollback.
- Restore the application commit only through the normal Git revert path; do not merge, deploy, or alter production data as part of this PR.

## Verification

- Normalization correction targeted tests: `2` files / `21` tests passed locally.
- Existing PR test report: targeted/relevant suite `11` files / `872` tests passed; full portal suite `83` files / `2,099` tests passed.
- Browser checks recorded in the original PR report: desktop page loaded with three visible fields; 390px mobile check had three fields, a 51px submit button, and no horizontal overflow.
- Mocked success verification recorded CRM persistence before `flight_training_lead_created`; analytics properties contained no email/name.
- Public-content inspection confirms the launch claims and pricing qualification listed above.

## Final production authorization checkpoint

Production execution is **not authorized by this PR update**. Before anyone
applies v194, the owner must explicitly approve the exact tracked SQL after a
fresh `lower(trim(email))` duplicate preflight, schema/row-count baseline, and
migration-history check. Approval must cover the target project, execution
operator, rollback readiness, and post-commit metadata/count verification.

## Scope limits and release gate

No production migration, deployment, merge, external publication, communication, spending, or financial action was performed. The draft PR remains subject to current GitHub CI and owner approval for the prepared migration and planned launch claims.

Rollback of the code-only change is the pushed commit identified in the PR description. If v194 is later applied, use the tracked recovery procedure above and the migration's rollback block only after dependency review.
