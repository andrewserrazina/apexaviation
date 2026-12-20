-- ============================================================================
-- v190: Owner Authorization Primitive + Operational Audit Events
-- ============================================================================
--
-- AO-OPS-003 "Digital Operational Records Foundation" (Decision C, Section 5.5)
--
-- Context: AO-OPS-002 found that no dedicated "company owner" concept exists
-- anywhere in this schema. `is_admin()` / `profiles.role = 'admin'` is the most
-- privileged role today, but ordinary admins must NOT be able to approve or
-- activate controlled policy documents (Decision C). This migration introduces
-- a wholly new, separate owner-authorization primitive keyed on a stable
-- `auth.users.id`, never on the mutable `profiles.email` column, and never
-- inferred from `profiles.role`.
--
-- Deliberate design choice: `company_owner_grants` has RLS enabled with NO
-- insert/update/delete policy granted to any application-facing role,
-- including admins. This is intentional, not an oversight -- it structurally
-- guarantees that owner authority:
--   (a) cannot be self-assigned via the app, editable profile fields, or any
--       client-submitted request (there is no code path that can write here);
--   (b) cannot be granted by an ordinary administrator through the app;
--   (c) can only be provisioned by someone with direct database access
--       (e.g. the Supabase SQL editor, acting as service_role / superuser,
--       which bypasses RLS by design) -- i.e. a separately reviewable,
--       out-of-band administrative act, exactly as AO-OPS-003 requires.
--
-- Per AO-OPS-003 Decision C ("do not assign/bootstrap owner privileges in
-- production during this task"), this migration creates the MECHANISM only.
-- It does NOT insert a grant row for aserrazina101@gmail.com or anyone else.
-- That is intentionally left as a separate, manual, owner-authorized step --
-- see the bootstrap note in the AO-OPS-003 Implementation Review Report.
--
-- This migration also introduces `audit_events`, a genuine append-only audit
-- log (Section 5.5) used by the v191 digital-records tables and by the v192
-- dispatch-reconciliation changes. Writes go only through `record_audit_event`,
-- a SECURITY DEFINER helper that pins `actor_id` to `auth.uid()` so a caller
-- cannot forge another user's actor identity in the audit trail.
--
-- Run this in the Supabase SQL editor, after supabase-portal-schema-v189
-- (the latest migration present in the production ledger as of 2026-12-20;
-- note the local repo's last snapshot file was v186 -- v187/v188/v189 were
-- applied to production without a corresponding snapshot file ever being
-- added to this repo. That gap is a pre-existing, out-of-scope finding noted
-- in the AO-OPS-003 report; this migration is numbered v190 to avoid
-- colliding with it).
--
-- THIS MIGRATION HAS NOT BEEN APPLIED TO PRODUCTION. It is a reviewable
-- artifact only, per AO-OPS-003 Section 1 / Section 11.
-- ============================================================================

-- ─────────────────────────────────────────────────────────────────
-- 1. Owner authorization primitive
-- ─────────────────────────────────────────────────────────────────

create table if not exists public.company_owner_grants (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id),
  granted_by uuid references auth.users(id),
  granted_at timestamptz not null default now(),
  revoked_at timestamptz,
  revoked_by uuid references auth.users(id),
  notes text,
  constraint company_owner_grants_revocation_consistent check (
    (revoked_at is null and revoked_by is null)
    or (revoked_at is not null and revoked_by is not null)
  )
);

comment on table public.company_owner_grants is
  'Append-oriented record of who holds company-owner authority. Keyed on the stable auth.users.id, never on email. '
  'No application-facing role has INSERT/UPDATE/DELETE privileges on this table (see RLS below) -- provisioning a '
  'grant is a deliberate, out-of-band, separately reviewable administrative act performed with direct database '
  'access, not a feature of the application. A revocation is recorded by setting revoked_at/revoked_by on the '
  'existing row, never by deleting it, so grant history is preserved.';
comment on column public.company_owner_grants.user_id is
  'Stable identifier of the owner account (auth.users.id). Never derive owner status from profiles.email or any '
  'other mutable field.';

alter table public.company_owner_grants enable row level security;

-- Read-only for operations staff and current owners; no write policy of any
-- kind exists for any app-facing role (admin included). This is the load-
-- bearing control for Decision C's "owner authority cannot be self-assigned
-- / cannot be granted by ordinary administrators" requirement.
create policy "Staff can view owner grants"
  on public.company_owner_grants
  for select
  using (public.is_staff());

-- Current-owner check, usable from RLS policies and SECURITY DEFINER
-- functions elsewhere in the schema. Mirrors the shape of is_admin(uuid)
-- but is intentionally backed by a distinct table, not profiles.role.
create or replace function public.is_owner(p_uid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.company_owner_grants g
    where g.user_id = p_uid
      and g.revoked_at is null
  );
$$;

comment on function public.is_owner(uuid) is
  'True iff p_uid currently holds an unrevoked company_owner_grants row. Distinct from is_admin(): company '
  'ownership is never conflated with operational/instructor/admin role (AO-OPS-003 Decision C).';

-- AR-03: every SECURITY DEFINER function in this migration explicitly
-- revokes the PUBLIC execute privilege Postgres grants implicitly at
-- CREATE FUNCTION time, then grants only to the specific roles that are
-- meant to call it directly. is_owner() is a pure read-only boolean check
-- with no side effects, so it is safe to leave callable by any
-- authenticated user (e.g. for UI conditionals), but anon/PUBLIC access is
-- still removed for consistency with the rest of this review.
revoke execute on function public.is_owner(uuid) from public;
grant execute on function public.is_owner(uuid) to authenticated;

create or replace function public.is_owner()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_owner(auth.uid());
$$;

revoke execute on function public.is_owner() from public;
grant execute on function public.is_owner() to authenticated;

-- ─────────────────────────────────────────────────────────────────
-- 2. Operational audit events (append-only)
-- ─────────────────────────────────────────────────────────────────

create table if not exists public.audit_events (
  id uuid primary key default gen_random_uuid(),
  event_type text not null,
  actor_id uuid references auth.users(id),
  affected_table text not null,
  affected_id uuid not null,
  occurred_at timestamptz not null default now(),
  correlation_id uuid,
  state_transition text,
  metadata jsonb,
  constraint audit_events_metadata_bounded check (
    metadata is null or pg_column_size(metadata) < 8000
  )
);

comment on table public.audit_events is
  'Append-only operational audit trail (AO-OPS-003 Section 5.5): document revision creation, form submission, '
  'form review/approval, supersession/amendment, policy approval decisions, evidence association changes, and '
  'the N3939K-style status corrections recorded in aircraft_status_event. Rows are never updated or deleted '
  '(see guard trigger below). Writes go only through record_audit_event(), never via direct INSERT from the '
  'application, so actor_id cannot be forged. Deliberately excludes full document contents and sensitive PII -- '
  'metadata is a small, bounded JSON blob of explanatory context only.';
comment on column public.audit_events.correlation_id is
  'Optional grouping key for audit rows that are part of one logical operation (e.g. a form submission and its '
  'evidence attachment created in the same transaction).';

create index if not exists audit_events_affected_idx on public.audit_events (affected_table, affected_id);
create index if not exists audit_events_actor_idx on public.audit_events (actor_id, occurred_at desc);
create index if not exists audit_events_correlation_idx on public.audit_events (correlation_id) where correlation_id is not null;

alter table public.audit_events enable row level security;

create policy "Staff and owners can view audit events"
  on public.audit_events
  for select
  using (public.is_staff() or public.is_owner(auth.uid()));

-- Full immutability guard: no UPDATE or DELETE is permitted by anyone,
-- including service_role-level direct SQL, short of dropping the trigger
-- itself. This is the same full-immutability pattern used by
-- aircraft_meter_replacements_guard_immutability() in v176.
create or replace function public.audit_events_guard_immutability()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'UPDATE' then
    raise exception 'audit_events rows are immutable and cannot be updated';
  elsif tg_op = 'DELETE' then
    raise exception 'audit_events rows are immutable and cannot be deleted';
  end if;
  return null;
end;
$$;

drop trigger if exists audit_events_guard_immutability_trigger on public.audit_events;
create trigger audit_events_guard_immutability_trigger
  before update or delete on public.audit_events
  for each row execute function public.audit_events_guard_immutability();

-- Sole write path. SECURITY DEFINER so it can insert regardless of the
-- caller's own RLS visibility, but it pins actor_id to auth.uid() itself --
-- a caller cannot pass an arbitrary p_actor_id to forge someone else's
-- audit trail entry.
--
-- AR-03 (AO-OPS-003-R1): pinning actor_id to auth.uid() is NOT, by itself,
-- enough to guarantee an audit_events row corresponds to a real protected
-- operation. Two gaps existed in the original version of this function,
-- both fixed here:
--   1. auth.uid() being null (an unauthenticated/anon caller, or a
--      superuser/service-role session with no JWT claim) was never
--      rejected, so a row with actor_id = null could be inserted.
--   2. This function was directly callable by ANY `authenticated` caller
--      via PostgREST RPC -- there was no requirement that the call
--      originate from inside one of the actual protected-operation
--      functions (approve_policy_revision, void_dispatch_release,
--      create_flight_dispatch, etc). An ordinary authenticated user could
--      invoke record_audit_event() directly and manufacture an
--      audit_events row describing an operation that never happened.
--
-- The fix: reject a null auth.uid(), and revoke EXECUTE from PUBLIC and
-- from `authenticated` entirely (see below) -- this function is no longer
-- callable by any application-facing role. It remains callable from
-- within the other SECURITY DEFINER functions in this schema because a
-- SECURITY DEFINER function executes as its OWNER, and a function's owner
-- always has an implicit, ungrantable EXECUTE privilege on that function
-- (and, transitively, on functions it calls) regardless of REVOKE -- this
-- is ordinary Postgres privilege semantics, not a workaround. See
-- record_administrative_remediation_event() below for the one sanctioned
-- direct entry point left for genuinely separate administrative acts.
create or replace function public.record_audit_event(
  p_event_type text,
  p_affected_table text,
  p_affected_id uuid,
  p_state_transition text default null,
  p_correlation_id uuid default null,
  p_metadata jsonb default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  if auth.uid() is null then
    raise exception 'record_audit_event requires an authenticated actor (auth.uid() is null)';
  end if;
  if p_event_type is null or length(trim(p_event_type)) = 0 then
    raise exception 'event_type is required';
  end if;
  if p_affected_table is null or p_affected_id is null then
    raise exception 'affected_table and affected_id are required';
  end if;

  insert into public.audit_events (
    event_type, actor_id, affected_table, affected_id,
    state_transition, correlation_id, metadata
  ) values (
    p_event_type, auth.uid(), p_affected_table, p_affected_id,
    p_state_transition, p_correlation_id, p_metadata
  )
  returning id into v_id;

  return v_id;
end;
$$;

comment on function public.record_audit_event(text, text, uuid, text, uuid, jsonb) is
  'Sole write path into audit_events. actor_id is always auth.uid() -- never a caller-supplied value -- so audit '
  'rows cannot be forged to misattribute an action to a different user, and a null auth.uid() is rejected '
  'outright. NOT directly callable by any application-facing role (see the revoke below) -- only by the other '
  'SECURITY DEFINER protected-operation functions in this schema (which call it as their shared owner) and by '
  'record_administrative_remediation_event() for separately authorized administrative acts. Intended to be '
  'called from within the same transaction as the protected operation it documents (AO-OPS-003 Section 5.5: '
  '"audit writes must be transactionally associated with the protected operation wherever appropriate").';

-- AR-03: no application-facing role -- not PUBLIC, not even `authenticated`
-- -- may call this directly. Only this function's owner (and anything
-- executing as that owner, i.e. the other SECURITY DEFINER functions in
-- this schema) can invoke it.
revoke all on function public.record_audit_event(text, text, uuid, text, uuid, jsonb) from public;
revoke all on function public.record_audit_event(text, text, uuid, text, uuid, jsonb) from authenticated;

-- AR-03: the one sanctioned direct entry point for a genuinely separate,
-- owner-authorized "administrative remediation" audit event -- e.g. a
-- manually reviewed data correction that is not itself the output of one
-- of the normal protected-operation functions (the N3939K status
-- correction in v193 is the motivating example, though that script runs
-- with full database privileges in the SQL editor and so does not
-- actually need this wrapper -- see v193's own updated header note).
-- Distinguished from ordinary audit rows by tagging metadata with
-- administrative_remediation = true, and gated on is_owner() exactly like
-- approve_policy_revision() above, so it cannot be used to quietly
-- fabricate an ordinary operational audit event either.
create or replace function public.record_administrative_remediation_event(
  p_event_type text,
  p_affected_table text,
  p_affected_id uuid,
  p_state_transition text default null,
  p_metadata jsonb default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  if not public.is_owner(auth.uid()) then
    raise exception 'Only a company owner may record an administrative remediation event';
  end if;

  v_id := public.record_audit_event(
    p_event_type,
    p_affected_table,
    p_affected_id,
    p_state_transition,
    null,
    coalesce(p_metadata, '{}'::jsonb) || jsonb_build_object('administrative_remediation', true)
  );

  return v_id;
end;
$$;

comment on function public.record_administrative_remediation_event(text, text, uuid, text, jsonb) is
  'Owner-gated direct entry point into audit_events for administrative remediation actions that are not '
  'performed by one of the normal protected-operation functions. The only application-facing path that remains '
  'able to write an audit_events row directly -- gated on is_owner(), and every row it writes is tagged '
  '{"administrative_remediation": true} in metadata so it stays distinguishable from audit rows a real protected '
  'operation produced (AO-OPS-003-R1 AR-03).';

revoke all on function public.record_administrative_remediation_event(text, text, uuid, text, jsonb) from public;
grant execute on function public.record_administrative_remediation_event(text, text, uuid, text, jsonb) to authenticated;
