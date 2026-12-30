# Apex PostgreSQL Recovery Checklist

This utility does not replace Supabase recovery of Auth, Storage bytes, project configuration, Edge Functions/secrets, Vault, or scheduled jobs. Provide an external-evidence JSON file naming the approved recovery source for each dependency before a backup can run.

## Backup

1. Use an approved privileged database role over TLS; never put credentials in files or command history.
2. Confirm PostgreSQL client major version matches the production server policy (currently 17).
3. Run `node scripts/recovery/backup.mjs --out <outside-repository-directory> --external-evidence <approved-evidence.json>` with `PGHOST`, `PGPORT`, `PGUSER`, `PGDATABASE`, and `PGPASSWORD` supplied in the process environment.
4. Confirm the command reports `Backup complete`, then independently verify `manifest.sha256`, archive hashes, non-zero sizes, required schemas, row-count snapshot, and globals coverage.
5. Copy the completed run directory to the approved encrypted backup location. Keep the original; never overwrite or delete a recovery artifact.

## Restore rehearsal

1. Start a disposable loopback PostgreSQL 17 database, not a shared or production target.
2. Verify the dump manifest and hashes before restoring.
3. Supply explicit confirmation to the rehearsal command and restore into a newly created database.
4. Verify schema, RLS policies, functions and aggregate row counts with read-only SQL hooks.
5. Record the rehearsal timestamp, target identifier, hash manifest and any expected count differences.
6. Destroy only the disposable rehearsal database after evidence is retained.

## Rollback procedure

1. Stop the dependent application release and prevent new writes using the approved emergency gate.
2. Capture a fresh failure-state backup if the database remains reachable.
3. Restore the last verified backup into an isolated target first and compare schema, policy, function and aggregate evidence.
4. Obtain owner approval for production restore; coordinate Auth, Storage, configuration, Edge Function, secret, Vault and scheduled-job recovery separately.
5. Restore database artifacts with `pg_restore`/`psql` according to the generated manifest, then run application health and entitlement checks.
6. Re-enable writes only after owner-approved readback confirms standalone purchases, membership state and protected-content authorization.

A logical dump is not proof of a complete Supabase recovery unless every external dependency is independently covered and the restore rehearsal succeeds.