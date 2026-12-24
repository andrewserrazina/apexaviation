# v187 analytics ingestion hardening runbook

Status: prepared for review only. This branch does not apply hosted migrations,
create hosted data, or deploy Supabase functions.

## Artifacts

- `supabase-portal-schema-v187-analytics-events-ingestion-hardening.preflight.sql`
  is a read-only preflight. It checks the target table/RLS, confirms the v39
  policy is still present, detects an already-applied v187 state, and rejects
  duplicate `client_event_id` values before the unique index is created.
- `supabase-portal-schema-v187-analytics-events-ingestion-hardening.sql` is the
  transactional migration. It changes only `analytics_events` ingestion policy,
  normalization, grants, and client-event idempotency.
- `supabase-portal-schema-v187-analytics-events-ingestion-hardening.verify.sql`
  is a rollback-safe post-apply probe. It must report all checks passed and
  ends with `ROLLBACK`; it is not a substitute for a backup or restore test.
- `supabase-portal-schema-v187-analytics-events-ingestion-hardening.rollback.sql`
  restores the documented pre-v187 policy/grants and leaves rows written while
  v187 was active intact.

## Owner-gated execution sequence

1. Confirm the intended project and migration reservation with the owner. Do
   not run these commands from this branch against production without a separate
   hosted-migration approval.
2. Obtain a timestamped restorable backup/PITR point and name the recovery
   operator. A backup listing alone is not recovery evidence.
3. Run the preflight as the database owner with `ON_ERROR_STOP=1`. Stop on any
   mismatch; do not edit the migration to accommodate live drift.
4. Review the preflight output, migration diff, and expected writer inventory.
5. Apply the migration exactly once inside its own transaction, only after the
   owner authorizes hosted execution.
6. Run `verify.sql` immediately afterward. The expected success notice is
   `v187 verify: all N checks passed (probe rows will be rolled back)`.
7. Read back policies, grants, trigger, function, and unique index. Confirm
   server writers still use the service-role client and that ordinary client
   events remain accepted.
8. If rollback is approved, run the rollback SQL, then rerun `verify.sql`; it
   should fail at structure check 1 because the v187 policy/index/trigger are
   intentionally absent. Record the rollback SHA and readback.

Example command shape (placeholders only; do not paste credentials in shell
history):

```sh
psql "$APPROVED_DATABASE_URL" --set ON_ERROR_STOP=1 \
  --file supabase-portal-schema-v187-analytics-events-ingestion-hardening.preflight.sql
# owner approval required before the next two commands
psql "$APPROVED_DATABASE_URL" --set ON_ERROR_STOP=1 \
  --file supabase-portal-schema-v187-analytics-events-ingestion-hardening.sql
psql "$APPROVED_DATABASE_URL" --set ON_ERROR_STOP=1 \
  --file supabase-portal-schema-v187-analytics-events-ingestion-hardening.verify.sql
```

Local validation in this repository uses PGlite tests and does not contact a
hosted Supabase project. The tests cover anonymous claim dropping and
backdating, free `registration_completed` allowance, signed-in ownership,
staff mock-oral scope, server-only events, idempotency, grants, and rollback
shape. They are evidence for SQL behavior only, not hosted readiness.
