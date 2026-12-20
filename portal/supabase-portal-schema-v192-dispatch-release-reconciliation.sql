-- ============================================================================
-- v192: Dispatch Release <-> Flight Dispatch Reconciliation
-- ============================================================================
--
-- AO-OPS-003 "Digital Operational Records Foundation" (Decision B, Section 6)
--
-- Empirical findings this migration is built on (verified against production
-- schema and application source during AO-OPS-003's investigation phase):
--   - dispatch_releases (v16x) is a thin safety-checklist sign-off log:
--     id, lesson_id, released_by, checklist jsonb, created_at. No status
--     column, no uniqueness constraint of any kind beyond its primary key.
--     Created by a bare client-side `supabase.from('dispatch_releases')
--     .insert(...)` in Schedule.jsx -- no RPC, no server-side validation
--     beyond RLS's blanket "any staff member may insert/select/update/delete
--     any row" policy.
--   - flight_dispatches (v176) is the authoritative operational dispatch
--     record with real invariants (one active dispatch per aircraft via a
--     partial unique index) and PAY01 billing integration. Created only via
--     create_flight_dispatch().
--   - The two tables share no FK today. DispatchCenter.jsx's
--     "lessonsWithoutDispatch" filter checks only flight_dispatches by
--     lesson_id and never looks at dispatch_releases at all -- a flight can
--     be fully dispatched with no checklist ever completed, and a checklist
--     can be completed (possibly repeatedly, since nothing prevents
--     duplicates) with no flight ever dispatched. Both tables had 0
--     production rows at the time of this investigation.
--
-- Decision B requires both tables to be RETAINED with differentiated
-- purposes and an explicit DB relationship -- not a third dispatch
-- authority, and a completed checklist must never, by itself, be treated as
-- proof a flight was dispatched. This migration:
--   1. Gives dispatch_releases a real status + voiding workflow, and a
--      partial unique index preventing more than one live checklist per
--      lesson (closing the duplicate-row gap found above).
--   2. Adds a nullable flight_dispatch_id FK on dispatch_releases -- the
--      explicit link -- populated ONLY when create_flight_dispatch() is
--      called with an optional, backward-compatible new parameter
--      referencing an existing completed checklist.
--   3. Leaves flight_dispatches itself, and every existing call site in
--      Schedule.jsx / DispatchCenter.jsx, fully functional unchanged: the
--      new parameter is optional and defaults to the current no-link
--      behavior, so dispatching without ever touching dispatch_releases --
--      exactly today's DispatchCenter.jsx flow -- continues to work. Full
--      DSP-001 digitization (making the link mandatory, enforcing it in the
--      UI) is explicitly out of scope for this task (Section 9).
--
-- State-transition model (dispatch_releases):
--   (insert, status='completed') --[create_flight_dispatch(..., p_dispatch_release_id)]--> linked (flight_dispatch_id set)
--                                 --[void_dispatch_release()]--------------------------> voided (frees the lesson for a new checklist)
--   A 'voided' release can never be linked. A 'completed' release that is
--   already linked cannot be linked to a second flight_dispatch (the unique
--   constraint on flight_dispatch_id enforces this at the database level).
--   Rescheduling a lesson to a later time does not change this table at all
--   -- lesson_id continues to point at the same lessons row regardless of
--   when it is flown; if a checklist becomes stale because the flight it
--   was for will clearly not happen as planned, staff void it explicitly via
--   void_dispatch_release() rather than leaving an ambiguous completed-but-
--   orphaned row, and a fresh checklist can then be completed for the same
--   lesson.
--
-- Historical records: this migration does not and cannot manufacture a
-- flight_dispatch_id link for any dispatch_releases row created before this
-- migration (there are currently 0 such rows in production, per the
-- investigation above) -- a null flight_dispatch_id on an old row simply
-- means no link was ever recorded, not that no flight happened.
--
-- Run this in the Supabase SQL editor, after supabase-portal-schema-v191.
--
-- THIS MIGRATION HAS NOT BEEN APPLIED TO PRODUCTION. It is a reviewable
-- artifact only, per AO-OPS-003 Section 1 / Section 11.
-- ============================================================================

-- ─────────────────────────────────────────────────────────────────
-- 1. dispatch_releases: status, voiding, and the explicit link
-- ─────────────────────────────────────────────────────────────────

alter table public.dispatch_releases
  add column if not exists status text not null default 'completed'
    check (status in ('completed', 'voided')),
  add column if not exists flight_dispatch_id uuid references public.flight_dispatches(id),
  add column if not exists voided_at timestamptz,
  add column if not exists voided_by uuid references public.profiles(id),
  add column if not exists void_reason text,
  add constraint dispatch_releases_void_fields_present check (
    status <> 'voided' or (voided_at is not null and voided_by is not null and void_reason is not null)
  );

comment on column public.dispatch_releases.flight_dispatch_id is
  'Explicit link to the flight_dispatches row this preflight checklist evidence was used for, set only by '
  'create_flight_dispatch() when called with a p_dispatch_release_id argument -- never set by a direct client '
  'write. NULL means either: this checklist has not yet been consumed by a dispatch, or it predates this column '
  '(historical rows are never backfilled with a manufactured link). A completed-but-unlinked checklist is '
  'evidence of a completed safety check -- it is never, by itself, treated as proof a flight was actually '
  'dispatched (AO-OPS-003 Decision B); flight_dispatches remains the sole authoritative dispatch record.';
comment on column public.dispatch_releases.status is
  'completed: the normal state for a fully-checked-off checklist (the only state the existing Schedule.jsx insert '
  'path produces). voided: explicitly invalidated by staff via void_dispatch_release(), e.g. because the lesson '
  'it was for was rescheduled, cancelled, or the checklist was a duplicate -- frees the lesson for a new '
  'checklist under the partial unique index below.';

-- At most one unresolved (non-voided) checklist per lesson. Closes the
-- duplicate-row gap the investigation found: previously nothing prevented
-- Schedule.jsx from inserting multiple dispatch_releases rows for the same
-- lesson_id.
create unique index if not exists dispatch_releases_one_live_per_lesson
  on public.dispatch_releases (lesson_id)
  where status = 'completed' and lesson_id is not null;

-- At most one checklist may ever be linked to a given flight_dispatch.
-- A plain UNIQUE constraint on a nullable column permits any number of
-- NULLs (not-yet-linked rows) while still forbidding two releases from
-- pointing at the same dispatch.
alter table public.dispatch_releases
  add constraint dispatch_releases_flight_dispatch_unique unique (flight_dispatch_id);

create index if not exists dispatch_releases_flight_dispatch_idx
  on public.dispatch_releases (flight_dispatch_id) where flight_dispatch_id is not null;

-- Provenance-immutable, lifecycle-mutable, same pattern as billing_outbox in
-- v176: the original checklist content and who released it can never be
-- rewritten after the fact, but the status/void/link fields legitimately
-- change over the record's life.
create or replace function public.dispatch_releases_guard_immutability()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'dispatch_releases rows are a permanent safety-checklist record and cannot be deleted';
  end if;
  if new.lesson_id is distinct from old.lesson_id
     or new.released_by is distinct from old.released_by
     or new.checklist is distinct from old.checklist
     or new.created_at is distinct from old.created_at then
    raise exception 'dispatch_releases.lesson_id, released_by, checklist and created_at cannot be changed once recorded';
  end if;
  return new;
end;
$$;

drop trigger if exists dispatch_releases_guard_immutability_trigger on public.dispatch_releases;
create trigger dispatch_releases_guard_immutability_trigger
  before update or delete on public.dispatch_releases
  for each row execute function public.dispatch_releases_guard_immutability();

-- Explicit, audited voiding path -- mirrors void_flight_dispatch()'s shape.
-- Staff-authorized (same population as can currently insert dispatch_releases
-- under the existing "Staff can manage dispatch releases" RLS policy), not
-- owner-only -- voiding a stale checklist is an ordinary operational action,
-- not a policy decision.
create or replace function public.void_dispatch_release(
  p_release_id uuid,
  p_void_reason text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_release record;
begin
  if not public.is_staff() then
    raise exception 'Not authorized to void a dispatch release';
  end if;
  if p_void_reason is null or btrim(p_void_reason) = '' then
    raise exception 'A void reason is required';
  end if;

  select * into v_release from public.dispatch_releases where id = p_release_id for update;
  if v_release is null then
    raise exception 'Dispatch release not found';
  end if;
  if v_release.status <> 'completed' then
    raise exception 'Only a completed (unresolved) release can be voided -- this one is %', v_release.status;
  end if;
  if v_release.flight_dispatch_id is not null then
    raise exception 'This checklist is already linked to a flight dispatch and cannot be voided';
  end if;

  update public.dispatch_releases set
    status = 'voided',
    voided_at = now(),
    voided_by = auth.uid(),
    void_reason = p_void_reason
  where id = p_release_id;

  perform public.record_audit_event(
    'dispatch_release_voided', 'dispatch_releases', p_release_id,
    'completed -> voided', null,
    jsonb_build_object('void_reason', p_void_reason)
  );
end;
$$;

grant execute on function public.void_dispatch_release(uuid, text) to authenticated;

-- ─────────────────────────────────────────────────────────────────
-- 2. create_flight_dispatch(): optional checklist link
-- ─────────────────────────────────────────────────────────────────
--
-- Same name and existing 10-parameter prefix as the v176 definition, with
-- one new trailing defaulted parameter appended. IMPORTANT: CREATE OR
-- REPLACE FUNCTION does NOT treat this as replacing the v176 definition --
-- Postgres identifies a function by its full ordered parameter-type list,
-- and a 10-type list and an 11-type list are different signatures, so
-- CREATE OR REPLACE would instead create a second, overloaded function
-- while leaving the original 10-parameter one in place. This was verified
-- empirically during AO-OPS-003 testing (opsOps003DigitalRecords.pglite.test.js)
-- and is a genuine, production-breaking defect in an earlier draft of this
-- migration: with both overloads present, Supabase/PostgREST's named-
-- argument RPC call style (supabase.rpc('create_flight_dispatch', {...})),
-- which DispatchCenter.jsx uses today and which supplies only the original
-- 10 argument names, becomes AMBIGUOUS ("function create_flight_dispatch(...)
-- is not unique") because both the 10-parameter function (exact match) and
-- the 11-parameter function (10 supplied + 1 defaulted) are equally valid
-- candidates. The fix is to explicitly drop the old 10-parameter signature
-- first, so only one create_flight_dispatch function ever exists after this
-- migration runs -- every existing call site (positional or named, with or
-- without the new argument) then resolves unambiguously to it, and omitting
-- the new argument reproduces today's behavior exactly via its default.
drop function if exists public.create_flight_dispatch(uuid, uuid, uuid, text, numeric, numeric, uuid, uuid, numeric, text);

create or replace function public.create_flight_dispatch(
  p_aircraft_id uuid,
  p_student_id uuid,
  p_instructor_id uuid,
  p_activity_type text,
  p_starting_hobbs numeric,
  p_starting_tach numeric,
  p_lesson_id uuid default null,
  p_private_instruction_booking_id uuid default null,
  p_fuel_at_dispatch_gal numeric default null,
  p_starting_meter_discrepancy_explanation text default null,
  p_dispatch_release_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_aircraft record;
  v_new_id uuid;
  v_hobbs_mismatch boolean;
  v_tach_mismatch boolean;
  v_release record;
begin
  if not (public.is_admin(auth.uid()) or exists (
    select 1 from public.profiles where id = auth.uid() and role = 'instructor'
  )) then
    raise exception 'Not authorized to dispatch an aircraft';
  end if;

  if p_lesson_id is not null and p_private_instruction_booking_id is not null then
    raise exception 'A dispatch may reference at most one of lesson_id or private_instruction_booking_id, not both';
  end if;

  -- Optional preflight-checklist link. Validated but never required:
  -- omitting p_dispatch_release_id reproduces today's DispatchCenter.jsx
  -- behavior exactly (full DSP-001 digitization -- making this mandatory --
  -- is explicitly out of scope for this task).
  if p_dispatch_release_id is not null then
    select * into v_release from public.dispatch_releases where id = p_dispatch_release_id for update;
    if v_release is null then
      raise exception 'Dispatch release not found';
    end if;
    if v_release.status <> 'completed' then
      raise exception 'Dispatch release % is % and cannot be linked to a new dispatch', p_dispatch_release_id, v_release.status;
    end if;
    if v_release.flight_dispatch_id is not null then
      raise exception 'Dispatch release % is already linked to another flight dispatch', p_dispatch_release_id;
    end if;
    if p_lesson_id is not null and v_release.lesson_id is distinct from p_lesson_id then
      raise exception 'Dispatch release % belongs to a different lesson than this dispatch', p_dispatch_release_id;
    end if;
  end if;

  select * into v_aircraft from public.aircraft where id = p_aircraft_id for update;
  if v_aircraft is null then
    raise exception 'Aircraft not found';
  end if;

  if v_aircraft.status = 'unavailable' then
    raise exception 'Aircraft % is marked unavailable and cannot be dispatched', v_aircraft.tail_number;
  end if;
  if v_aircraft.grounded_until is not null and v_aircraft.grounded_until > now() then
    raise exception 'Aircraft % is grounded until % (%)', v_aircraft.tail_number, v_aircraft.grounded_until, coalesce(v_aircraft.grounded_reason, 'no reason recorded');
  end if;

  v_hobbs_mismatch := v_aircraft.current_hobbs is not null and abs(v_aircraft.current_hobbs - p_starting_hobbs) > 0.05;
  v_tach_mismatch := v_aircraft.current_tach is not null and abs(v_aircraft.current_tach - p_starting_tach) > 0.05;
  if (v_hobbs_mismatch or v_tach_mismatch) and (p_starting_meter_discrepancy_explanation is null or btrim(p_starting_meter_discrepancy_explanation) = '') then
    raise exception 'Starting reading does not match the aircraft''s last known reading (Hobbs % -> %, tach % -> %) -- an explanation is required before dispatch', v_aircraft.current_hobbs, p_starting_hobbs, v_aircraft.current_tach, p_starting_tach;
  end if;

  insert into public.flight_dispatches (
    aircraft_id, lesson_id, private_instruction_booking_id, student_id, instructor_id,
    activity_type, dispatched_by, starting_hobbs, starting_tach,
    fuel_at_dispatch_gal, starting_meter_discrepancy_explanation
  ) values (
    p_aircraft_id, p_lesson_id, p_private_instruction_booking_id, p_student_id, p_instructor_id,
    p_activity_type, auth.uid(), p_starting_hobbs, p_starting_tach,
    p_fuel_at_dispatch_gal, p_starting_meter_discrepancy_explanation
  )
  returning id into v_new_id;

  if p_dispatch_release_id is not null then
    update public.dispatch_releases
    set flight_dispatch_id = v_new_id
    where id = p_dispatch_release_id;

    perform public.record_audit_event(
      'dispatch_release_linked', 'flight_dispatches', v_new_id,
      null, v_new_id,
      jsonb_build_object('dispatch_release_id', p_dispatch_release_id)
    );
  end if;

  return v_new_id;
exception
  when unique_violation then
    raise exception 'Aircraft % already has an active dispatch -- return it before dispatching again', v_aircraft.tail_number;
end;
$$;

grant execute on function public.create_flight_dispatch(uuid, uuid, uuid, text, numeric, numeric, uuid, uuid, numeric, text, uuid) to authenticated;
