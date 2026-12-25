# APEX-MEM-012 Security Review

## Scope and evidence

- Candidate: `supabase/migrations/20261225020000_v198_membership_checkout_reservations.sql`
- Candidate source worktree: `C:/Users/andre/apexaviation-mem-011`
- Reviewed worktree base/head: `a58571fffc36a433adc3187d478bb92d9d14d7f6`
- Candidate SHA-256: `f476de8fcbdef3ac44785ee3035116292ba3220fad91764cb2b85b875a8d1304`
- Candidate size: 5,284 bytes; 110 lines
- Production statement supplied for this review: Supabase ref `wqzfhcjsfzwrimvsudxy` reports v197 `20261225012822` applied and does not have the reservation table/RPCs. No production rows were read and no production write was attempted.

## Comparison with v197 evidence

The local v197 schema file contains the same reservation block as a late addition to v197. That local file is not evidence of the production database state. The v198 candidate extracts the reservation block into a timestamped migration so it can be applied independently after the reported production v197. The executable reservation logic is semantically the same; the candidate mainly normalizes formatting and adds explicit non-production comments. No local v197 modification is treated as a remote migration ledger or checksum proof.

## Object and control inventory

### Created or replaced

- Table: `public.membership_checkout_reservations`
  - UUID primary key with `gen_random_uuid()` default.
  - Foreign key `profile_id -> public.profiles(id) ON DELETE CASCADE`.
  - Required `reservation_key`, `status`, and `expires_at`.
  - Status check: `pending`, `completed`, or `failed`.
  - Nullable Stripe session and checkout URL fields; no email, name, payment detail, or customer row is stored.
  - `created_at`, `updated_at`, and `completed_at` timestamps.
  - Table-level unique constraint on `profile_id`, which is the serialization/concurrency control.
- Function: `public.reserve_membership_checkout(uuid,text,timestamptz,timestamptz)`
  - `SECURITY DEFINER`, fixed `search_path = public`.
  - Acquires a new reservation only when there is no row, or when the existing row is failed or pending and expired.
  - Uses the unique profile constraint and `ON CONFLICT` update predicate to make competing attempts fail closed.
- Function: `public.save_membership_checkout(uuid,text,text,text)`
  - Updates only a matching pending reservation key.
- Function: `public.finish_membership_checkout(uuid,text)`
  - Completes only a pending row and requires a matching session ID when one has been saved.
- Function: `public.fail_membership_checkout(uuid,text,text)`
  - Fails only a matching pending reservation and truncates the failure code to 80 characters.

### Security controls

- RLS is enabled on the reservation table.
- `ALL` is revoked from `anon` and `authenticated` on the table.
- No client-facing table policy is created; the table is service-role-only.
- `PUBLIC`, `anon`, and `authenticated` execution is revoked on all four functions.
- Execution is granted only to `service_role`.
- All `SECURITY DEFINER` functions set `search_path = public`.
- No user-supplied identifier is interpolated into SQL; arguments are typed parameters inside SQL/PLpgSQL.

## Destructive statements, locking, and dependencies

- Destructive SQL found: none. No `DROP`, `TRUNCATE`, `DELETE`, data backfill, flag change, billing mutation, Stripe operation, or customer-row access exists in the candidate.
- Expected DDL locks: table creation and RLS/ACL changes take catalog/table locks while the migration runs; the table is new, so there is no existing reservation-table traffic to block. `CREATE OR REPLACE FUNCTION` takes routine catalog locks and can briefly block concurrent calls to those routine definitions. Schedule during a controlled window and use a lock/statement timeout policy owned by the migration operator.
- Dependency: `public.profiles(id)` must exist before the migration. `gen_random_uuid()` must be available, as it is in the supplied v197/production Supabase baseline. The caller must be the Supabase `service_role` or an equivalent server-only role.
- The migration does not reference or depend on a v197 migration filename or ledger row. Independence from v197 is verified from SQL text, not from the production ledger.
- No rollback SQL is included in this candidate. Recovery is therefore backup/PITR dependent; do not attempt an ad hoc reverse migration against production.

## Security assessment

**Candidate severity: Low, with release-gating operational blockers.** The candidate is additive and server-authoritative with appropriate RLS and execute grants. The principal residual risks are operational: a caller can supply `p_now` and `p_expires_at`, so the service function must remain behind trusted application code; a completed reservation permanently occupies the profile until an explicitly reviewed lifecycle action changes it; and failure/recovery depends on the migration runner and a verified recovery point.

The candidate is **not migration-authorized** by this review. The security controls are acceptable for further approval review, but production authorization requires the preflight, recovery, ledger, and CI/Preview gates in the approval summary.

## Disposable rehearsal results

A PGlite database was created with synthetic profiles and realistic `anon`, `authenticated`, and `service_role` roles; the candidate SQL was executed verbatim.

- Inventory: table and all four functions were present.
- First reservation: acquired `true`.
- Second unexpired reservation for the same profile: returned the original pending row with `acquired` null/false-equivalent; no second row was created.
- Expired reservation replacement: acquired `true` and replaced the pending reservation.
- Save with the wrong key: returned null/no update.
- Save with the correct key: returned `true`.
- Finish with the wrong Stripe session: returned null/no update.
- Finish with the matching session: returned `true`; row became `completed`.
- Failure path on a separate synthetic profile: reservation was acquired and failure RPC returned `true`.
- `authenticated` direct table read and direct RPC invocation: both denied with PostgreSQL `42501`.
- Existing v197 PGlite regression files: 3 files, 92 tests passed.

PGlite is an embedded single-database rehearsal, not proof of a multi-session hosted race under production load. The unique `profile_id` constraint and conflict predicate are the database-enforced controls that must be retained.
