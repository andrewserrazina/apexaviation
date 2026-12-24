# APEX-MEM-001 migration reservation and recovery readiness

**Scope:** read-only reservation/recovery verification. No migration was applied, no production database was changed, and no scheduler was activated.

## Reservation evidence

- `v196` is present on the remote `feature/apex-acs-002-integrated-learning` branch (`2880801 Add unapplied V196 schema for ACS practice evidence`) and remains owned by APEX-ACS-002.
- `v197` is present on this branch as `portal/supabase-portal-schema-v197-all-access-membership-foundation.sql` with a matching rollback file.
- The v197 file is not under `portal/supabase/migrations/`; it is intentionally not discoverable by an auto-apply migration runner.
- The repository has no v198 file in the Phase 4 change set. Re-check the live migration history immediately before any future application.

Commands used for the non-mutating check:

```text
git ls-remote --heads origin feature/apex-acs-002-integrated-learning main
# feature/apex-acs-002-integrated-learning -> d7e6430b...
# main -> df94aeb9...

git log --all --oneline -- portal/supabase-portal-schema-v196*
# 2880801 Add unapplied V196 schema for ACS practice evidence

git log --all --oneline -- portal/supabase-portal-schema-v197-all-access-membership-foundation.sql
# 72e1c59 Keep a membership revocation when a stale event is written (v197, unapplied)
# aeb3b0f feat(membership): add gated all-access entitlement foundation
```

These are repository/remote-ref checks, not proof of the production migration table. Production migration history remains an owner-authorized pre-apply check.

## Recovery and rollback readiness

- The v197 rollback script is exercised in `portal/test/allAccessMembership.pglite.test.js` after applying v197 to an isolated PGlite database.
- The test verifies v197 objects are removed, v51 `member_has_active_membership` behavior is restored, v197 columns are removed, and existing subscription data remains.
- Before any production apply, the owner must record a verified backup/PITR recovery point, confirm restore access, rehearse the forward and rollback scripts in an isolated copy, and approve the abort threshold below.
- Proposed abort threshold: stop immediately for any migration-history mismatch, missing recovery point, failed restore rehearsal, unexpected object/column/index/function diff, RLS regression, nonzero unintended data delta, checksum mismatch, or failed post-rollback entitlement check. Do not continue on warning-only interpretation without owner approval.
- Rollback is not automatic: stop writes, assess event/application state, obtain owner approval, run the reviewed rollback, and re-run entitlement/RLS checks.

## Read-only hosted preflight (2026-12-24)

The connected Supabase integration read metadata only for project `wqzfhcjsfzwrimvsudxy`; no customer rows or PII were retrieved and no write operation was performed.

- Migration ledger: v187 (`20261219215913`) and v195 (`20261223015721`) are applied; v196 and v197 are absent.
- Existing objects: `member_subscriptions` exists with 0 rows; `portal_access_purchases` has 24 rows; `profiles` has 313 rows; `checkride_entitlements` has 0 rows; `stripe_webhook_events` has 41 rows.
- Proposed v197 objects `membership_events` and `capability_catalog` are absent, as expected before application.
- Existing `member_subscriptions` contains the columns v197 extends (`profile_id`, status/period fields, cancellation fields, webhook field) and has RLS enabled with member/admin read policies.
- Recovery metadata reported no listed backups, `pitr_enabled=false`, region `us-east-2`, and `walg_enabled=true`. WAL capability is not a verified restorable recovery point.

### Compatibility verdict

SQL inspection shows v197 is additive against the observed schema and does not reference v196-only objects; it creates the new event/catalog objects and extends `member_subscriptions`. On dependency evidence, v197 appears able to run without v196. This is not an authorization to apply it: hosted migration readiness remains **NO-GO** until recovery is established and verified.

## Explicit non-actions

This branch did not run `supabase db push`, `supabase migration up`, a hosted SQL query that changes state, a production backup, a restore, or a rollback. The isolated PGlite test and read-only connector metadata are evidence for compatibility only.
