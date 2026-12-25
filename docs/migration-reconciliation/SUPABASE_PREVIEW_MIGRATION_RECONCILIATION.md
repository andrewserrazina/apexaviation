# Supabase Preview migration reconciliation

## Scope and baseline

- Repository baseline: `origin/main` at `e0b939d9000c38dc7af4cc2b22786e07002268b9` (PR #453 merge).
- Supabase project inspected read-only: `wqzfhcjsfzwrimvsudxy`.
- No migrations were applied, repaired, deployed, or otherwise written to Supabase.
- No customer rows were read. Connector queries inspected only migration metadata and PostgreSQL catalogs.
- v197 remains an owner backup exception/proposal and was not applied.

## Exact Preview failure

The Supabase GitHub check on `e0b939d9000c38dc7af4cc2b22786e07002268b9` failed at 2026-12-25T00:36:58Z:

> Remote migration versions not found in local migrations directory.

The repository has no Supabase Preview workflow in `.github/workflows`; the check is supplied by the external Supabase GitHub app. The checked-in workflows do not run a migration apply command. Therefore this is migration-history reconciliation drift, not evidence that PR #453's membership SQL was applied.

## Read-only remote ledger

The project ledger contains 113 applied versions. The relevant tail is:

| Version | Remote name |
| --- | --- |
| 20261219215913 | v187_analytics_events_ingestion_hardening |
| 20261219220204 | v188_analytics_excluded_profiles |
| 20261219220210 | v189_analytics_retention |
| 20261221013803 | v190_owner_authorization_and_audit |
| 20261221014421 | v191_digital_records_foundation |
| 20261221014803 | v192_dispatch_release_reconciliation |
| 20261222025951 | apex_mkt_v194_central_texas_conversion_sprint |
| 20261222205446 | daily_question_private_pilot_only |
| 20261222210301 | correct_fifteen_private_pilot_answers |
| 20261223015721 | v195_checkride_prep_products |
| 20261223023657 | cap_challenge_day_questions |

There is no remote ledger entry for v196 or v197.

## Local migration directory comparison

At the baseline, `supabase/migrations` contains the timestamped files through v186, plus the two daily-question files and v195. Of the 11 remote versions listed above, these eight timestamped versions are absent from the local directory:

- `20261219215913` (v187)
- `20261219220204` (v188)
- `20261219220210` (v189)
- `20261221013803` (v190)
- `20261221014421` (v191)
- `20261221014803` (v192)
- `20261222025951` (v194)
- `20261223023657` (challenge-day cap)

This exact set is sufficient to reproduce the Preview check's reported drift. The current local v195 and both daily-question files match remote version prefixes.

## Canonical SQL availability and provenance

Canonical source text is recoverable, but provenance is not uniform:

- v187: `portal/supabase-portal-schema-v187-analytics-events-ingestion-hardening.sql`, with rollback and verify files. Its header explicitly says `PREPARED, NOT APPLIED`, which conflicts with the remote ledger. The SQL is available, but this checkout cannot prove it is the exact SQL that produced the remote v187 state.
- v188: `portal/supabase-portal-schema-v188-analytics-excluded-profiles.sql` and rollback are present. The ledger and read-only catalog objects are consistent with this prepared SQL.
- v189: `portal/supabase-portal-schema-v189-analytics-retention.sql` and rollback are present. The ledger and read-only catalog objects are consistent with this prepared SQL.
- v190-v192: exact timestamped SQL is recoverable from the historical applied commits `28744b29dbcadd5d364ecb1d51cdee0b7abfc03e` (v190), `95bbf48e66b9dfc83a42d246e8284c833771871f` (v191), and `1177dff0ee684940d1d2e3117034cebd9ba2330f` (v192). These files are not present in the baseline tree.
- v194: `portal/supabase-portal-schema-v194-central-texas-conversion-sprint.sql` is present; its remote ledger name uses the `apex_mkt_v194_...` label.
- v195 and the two daily-question migrations: timestamped canonical files are present in `supabase/migrations`.
- `20261223023657` (challenge-day cap): exact SQL is recoverable from historical commit `60c5fc89cda34a11b3d46c1c52e6bb94855bd8d9`, but the file is absent from the baseline tree.
- v197: `portal/supabase-portal-schema-v197-all-access-membership-foundation.sql` is a proposal only, explicitly marked `NOT APPLIED`; it must not be added as an applied migration or executed.

Read-only catalog checks found v187/v188/v189 objects (`analytics_profile_claim_allowed`, `analytics_events_normalize_client_row`, `analytics_excluded_profiles`, `analytics_is_excluded`, `analytics_retention_runs`, `purge_expired_analytics_events`, and the two analytics indexes) in production. They found no `membership_events` or `capability_catalog` tables and no `record_membership_event` function. This supports the ledger distinction: analytics migrations are present remotely; the v197 membership foundation is not.

## Decision

Do not create a migration repair PR from this investigation. Copying prepared SQL into `supabase/migrations` would silently assert that the files are canonical for the already-applied remote versions, while v187's own header says the opposite and Supabase's ledger does not provide SQL checksums. Applying, repairing, renaming, deleting, or resetting production migration history would exceed this read-only reconciliation scope and could change production history.

The safe next action is an owner-approved provenance decision: reconstruct and review the exact SQL for every missing applied version, especially v187, then add only verified historical migrations to the local directory in a separate repair PR. Keep v196 reserved by APEX-ACS-002, preserve the owner backup exception, and keep v197 outside `supabase/migrations` and unapplied.

## Local checks

- `npm test -- --run test/analyticsEventsIngestion.pglite.test.js test/analyticsExclusions.pglite.test.js test/analyticsRetention.pglite.test.js`: **46 passed**, 3 files passed.
- `supabase migration list --local`: could not connect because no local PostgreSQL instance is running; no Docker daemon is available. This is an environment limitation, not a migration result.
- A read-only local/remote prefix comparison reproduced **8 missing remote versions**.
