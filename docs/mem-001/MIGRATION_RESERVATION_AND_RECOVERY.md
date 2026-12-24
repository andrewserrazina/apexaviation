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

## Explicit non-actions

This branch did not run `supabase db push`, `supabase migration up`, a hosted SQL query, a production backup, a restore, or a rollback. The isolated PGlite test is evidence for script behavior only.
