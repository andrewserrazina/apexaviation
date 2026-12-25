# APEX-MEM-012 Production Runbook

**Authorization boundary:** This document is a controlled runbook for a separately authorized production migration. It does not authorize execution. Do not merge, deploy, apply SQL, change flags, enable billing, access Stripe, or read customer rows as part of readiness review.

## Reviewed artifact

- Migration: `supabase/migrations/20261225020000_v198_membership_checkout_reservations.sql`
- SHA-256: `f476de8fcbdef3ac44785ee3035116292ba3220fad91764cb2b85b875a8d1304`
- Reviewed base/head: `a58571fffc36a433adc3187d478bb92d9d14d7f6`
- Production ref: `wqzfhcjsfzwrimvsudxy`
- Reported prerequisite: v197 `20261225012822` applied; reservation table/RPCs absent. Re-query this; do not rely on this paragraph as a live preflight result.

## Preconditions — all must pass

1. Named migration operator, reviewer, abort authority, maintenance window, and communication channel are recorded.
2. Exact candidate bytes and SHA-256 match this package.
3. `supabase migration list --linked` (or the approved read-only ledger query) confirms the expected history and no conflicting v198/reservation migration.
4. `public.profiles(id)` exists; the reservation table and all four v198 routines are absent, or the owner has explicitly reconciled the drift. Use null-safe catalog checks such as `to_regclass(...)` and `to_regprocedure(...)`.
5. Existing membership aggregate baselines are captured as counts only. Do not export or inspect customer rows.
6. A timestamped restorable backup/PITR point and isolated restore rehearsal are verified per `RECOVERY_PLAN.md`.
7. CI and review gates are current for the exact candidate head. Supabase Preview is not treated as a substitute for production ledger or recovery evidence.
8. No production flag, billing state, Stripe object, secret, or customer data is changed as a preflight.

If any precondition fails, stop with NO-GO.

## Controlled execution

1. From the approved migration runner, print the exact file hash and compare it to this runbook.
2. Re-run ledger, prerequisite, object-absence, and aggregate-count preflights immediately before execution.
3. Apply only the exact v198 file through the approved Supabase migration path. Do not edit, concatenate, rename, or repair historical migrations to bypass a mismatch.
4. Use the provider's normal statement/lock timeout and transaction behavior. Abort on lock timeout, unexpected dependency, checksum mismatch, or any statement error.
5. Do not run the old v197 rollback file. It drops unrelated v197 membership objects and columns.
6. After a successful transaction, read back only schema metadata and aggregate counts: migration ledger, table columns/constraints, function signatures, RLS enabled state, table ACL, function ACL, and unchanged baselines.

## Post-migration verification

Verify each item independently:

- `membership_checkout_reservations` exists with the profile foreign key and unique `profile_id` constraint.
- RLS is enabled; `anon` and `authenticated` have no table privileges and cannot call the RPCs.
- Exactly four expected routines exist with the reviewed signatures.
- `service_role` has execute on the four routines; public/anon/authenticated do not.
- No unrelated tables, functions, flags, billing rows, Stripe objects, or customer rows were changed.
- The ledger records the exact v198 version/checksum.

No production customer checkout, Stripe session, or synthetic customer row is authorized by this runbook. A controlled application smoke test would require a separate owner approval, explicitly synthetic identifiers, disabled outbound effects, exact cleanup, and readback proving no PII; it is outside this package.

## Abort and recovery

Stop on any preflight mismatch, unexpected object, lock timeout, checksum mismatch, or failed readback. Preserve logs and metadata, do not retry blindly, and follow `RECOVERY_PLAN.md`. Recovery is not considered successful without an isolated restore rehearsal and dated evidence.
