# APEX-MEM-012 Recovery Plan

## Status

This is a readiness/recovery plan only. No production migration, backup, restore, deploy, flag change, billing action, secret access, Stripe action, or customer-row read was performed.

## Verified versus unverified recovery evidence

### Verified in this package

- The candidate is additive and contains no destructive SQL.
- The candidate has a fixed SHA-256 and is reproducible from the isolated worktree.
- The candidate was applied to a disposable PGlite database with synthetic schema/roles and exercised through the reservation lifecycle.
- The local v197 PGlite regression suite passed 92 tests.
- A local rollback rehearsal for the candidate was **not** claimed because the candidate has no rollback file and a production reverse migration would be unsafe without a recovery point.

### Unverified and blocking

- Supabase PITR availability, retention window, and a named usable recovery timestamp were not verified.
- No timestamped production backup or schema/data dump was obtained.
- No isolated restore rehearsal was performed.
- No restore target, recovery operator, or restore-success evidence exists.
- The production migration ledger/checksum for v197 and the absence of v198 objects were not independently queried in this package; they remain owner-supplied context and must be rechecked immediately before execution.

Do not describe backups as restorable, PITR as enabled, or recovery as successful until the operator produces dated provider evidence and an isolated restore rehearsal.

## Required pre-authorization recovery gate

1. An authorized operator confirms the exact production project/ref and obtains a timestamped restorable backup or PITR point without exposing customer rows in this package.
2. Record provider evidence: backup/PITR identifier, creation or retention timestamp, operator, retention/expiry, and target project/region. Store only metadata and hashes where possible.
3. Restore the required public schema/data to a disposable non-production PostgreSQL target. Do not restore into production or a customer-facing preview.
4. Verify, without printing customer values:
   - affected table and aggregate row counts match the dump metadata;
   - `public.profiles(id)` exists and the migration can create its foreign key;
   - the four routines, RLS state, ACLs, unique constraint, and table shape are correct after applying v198;
   - no unrelated schema objects changed;
   - the restored target remains isolated and has no outbound Stripe/CRM side effects.
5. Retain the evidence path, dump hashes, restore target identifier, command output, and cleanup confirmation. Delete temporary sensitive copies after the retention decision.
6. If any step fails, stop. Recovery is unverified and migration authorization remains NO-GO.

## Recovery/abort procedure if an authorized migration partially executes

- Stop the runner; do not rerun blindly and do not repair or delete migration history to make checks pass.
- Read back the migration ledger and the exact reservation table/function/ACL/RLS state.
- If the migration is transactionally incomplete, confirm the transaction rolled back before retrying.
- If the table and functions exist but the ledger is uncertain, stop and escalate to the database owner; do not infer success from object presence.
- Restore the approved backup/PITR point into an isolated target first. Production restore requires a separate owner authorization and a tested target/rollback decision; this package does not authorize it.
- The candidate has no safe standalone reverse migration. Do not use the old v197 rollback file to remove v198 objects because that file also removes unrelated v197 membership objects and columns.

## Recovery acceptance criteria

Recovery is **verified** only when the operator has all of: dated backup/PITR evidence, an isolated restore rehearsal, affected aggregate/count verification, post-migration object/ACL/RLS verification, and documented cleanup. Until then the release gate is NO-GO.
