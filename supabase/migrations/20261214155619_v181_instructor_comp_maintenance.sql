-- PAY01-F — instructor compensation accrual ledger + maintenance holds (v181)
--
-- Instructor compensation (PAY01 §7/§12): deliberately decoupled from
-- what the customer was billed, same as calculateInstructorCompensation()
-- in billingEngine.js already is -- this is the durable record of what
-- that pure function computed for a specific session, not a second
-- place that computes it. "Paid" here means an admin RECORDED that a
-- payout already happened some other way (check, manual ACH) -- this
-- migration never moves money or talks to Stripe Connect. The PAY01
-- brief's explicit Hard Approval Boundary ("do not ... Perform
-- instructor payouts") is about actually transferring money, which
-- nothing here does; record_instructor_payout() is bookkeeping for a
-- transfer that already happened outside this system.
--
-- Maintenance (PAY01 §13's "a maintenance hold blocks dispatch" --
-- v176 made the EXISTING status/grounded_until holds authoritative at
-- the dispatch-insert layer; this extends that same authority to an
-- hours-based maintenance-due threshold, not a second, separate
-- mechanism a dispatcher could forget to check).
--
-- Run this in the Supabase SQL editor, after supabase-portal-schema-v180.
-- NOT APPLIED. Apply only with owner approval.

-- ─────────────────────────────────────────────────────────────────
-- 1. instructor_compensation_entries
-- ─────────────────────────────────────────────────────────────────
create table public.instructor_compensation_entries (
  id uuid primary key default gen_random_uuid(),
  instructor_id uuid not null references public.profiles(id),

  -- Exactly one source, always -- unlike invoices' source links
  -- (which may legitimately be neither, for a manual/legacy invoice),
  -- a compensation entry always traces to one specific session.
  source_flight_dispatch_id uuid references public.flight_dispatches(id),
  source_ground_instruction_id uuid references public.ground_instruction_sessions(id),

  billable_tenths integer not null check (billable_tenths >= 0),
  amount_cents integer not null check (amount_cents >= 0),
  is_zero_compensation boolean not null default false,

  status text not null default 'accrued' check (status in ('accrued', 'paid')),
  paid_at timestamptz,
  paid_by uuid references public.profiles(id),
  payout_reference text,

  recorded_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),

  constraint instructor_compensation_entries_one_source check (
    num_nonnulls(source_flight_dispatch_id, source_ground_instruction_id) = 1
  ),
  constraint instructor_compensation_entries_paid_fields_present check (
    status <> 'paid' or (paid_at is not null and paid_by is not null and payout_reference is not null)
  )
);

-- At most one compensation entry per session -- prevents accidentally
-- accruing the same dispatch/ground session twice.
create unique index instructor_compensation_entries_one_per_dispatch
  on public.instructor_compensation_entries (source_flight_dispatch_id) where source_flight_dispatch_id is not null;
create unique index instructor_compensation_entries_one_per_ground_session
  on public.instructor_compensation_entries (source_ground_instruction_id) where source_ground_instruction_id is not null;

create index instructor_compensation_entries_instructor_idx
  on public.instructor_compensation_entries (instructor_id, status);

alter table public.instructor_compensation_entries enable row level security;

create policy "Admins manage instructor compensation entries"
  on public.instructor_compensation_entries for all
  using (public.is_admin(auth.uid()))
  with check (public.is_admin(auth.uid()));

create policy "Instructors view their own compensation entries"
  on public.instructor_compensation_entries for select
  using (instructor_id = auth.uid());

-- Permanent once written -- same reasoning as every other audit-style
-- table this session (aircraft_meter_replacements, payments, etc.):
-- an admin can go from 'accrued' to 'paid' (the one real transition,
-- performed by record_instructor_payout() below) and nothing else.
create or replace function public.instructor_compensation_entries_guard_immutability()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'instructor_compensation_entries rows are a permanent record and cannot be deleted';
  end if;
  if old.status = 'paid' then
    raise exception 'This compensation entry is already marked paid and cannot be changed further';
  end if;
  if new.instructor_id is distinct from old.instructor_id
     or new.source_flight_dispatch_id is distinct from old.source_flight_dispatch_id
     or new.source_ground_instruction_id is distinct from old.source_ground_instruction_id
     or new.billable_tenths is distinct from old.billable_tenths
     or new.amount_cents is distinct from old.amount_cents
     or new.is_zero_compensation is distinct from old.is_zero_compensation
     or new.recorded_by is distinct from old.recorded_by
     or new.created_at is distinct from old.created_at then
    raise exception 'instructor_compensation_entries rows are a permanent record -- only marking one paid is allowed, via record_instructor_payout()';
  end if;
  return new;
end;
$$;

create trigger instructor_compensation_entries_guard_immutability_trigger
  before update or delete on public.instructor_compensation_entries
  for each row execute function public.instructor_compensation_entries_guard_immutability();

-- ─────────────────────────────────────────────────────────────────
-- record_instructor_compensation() -- the only place a compensation
-- entry is created. Takes already-computed amounts (calculateInstructor
-- Compensation() in billingEngine.js), the same "RPCs persist, the pure
-- engine computes" division of labor as create_draft_invoice().
-- ─────────────────────────────────────────────────────────────────
create or replace function public.record_instructor_compensation(
  p_instructor_id uuid,
  p_billable_tenths integer,
  p_amount_cents integer,
  p_is_zero_compensation boolean default false,
  p_source_flight_dispatch_id uuid default null,
  p_source_ground_instruction_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_new_id uuid;
begin
  if not public.is_admin(auth.uid()) then
    raise exception 'Not authorized to record instructor compensation';
  end if;
  if num_nonnulls(p_source_flight_dispatch_id, p_source_ground_instruction_id) <> 1 then
    raise exception 'record_instructor_compensation: exactly one of source_flight_dispatch_id or source_ground_instruction_id is required';
  end if;

  insert into public.instructor_compensation_entries (
    instructor_id, source_flight_dispatch_id, source_ground_instruction_id,
    billable_tenths, amount_cents, is_zero_compensation, recorded_by
  ) values (
    p_instructor_id, p_source_flight_dispatch_id, p_source_ground_instruction_id,
    p_billable_tenths, p_amount_cents, p_is_zero_compensation, auth.uid()
  )
  returning id into v_new_id;

  return v_new_id;
exception
  when unique_violation then
    raise exception 'This session already has a recorded compensation entry';
end;
$$;

grant execute on function public.record_instructor_compensation(uuid, integer, integer, boolean, uuid, uuid) to authenticated;

-- ─────────────────────────────────────────────────────────────────
-- record_instructor_payout() -- bookkeeping only. Records that a
-- payout for these entries already happened some other way (check,
-- manual ACH) -- never initiates a transfer, never talks to Stripe.
-- ─────────────────────────────────────────────────────────────────
create or replace function public.record_instructor_payout(
  p_entry_ids uuid[],
  p_payout_reference text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer;
begin
  if not public.is_admin(auth.uid()) then
    raise exception 'Not authorized to record an instructor payout';
  end if;
  if p_payout_reference is null or btrim(p_payout_reference) = '' then
    raise exception 'A payout reference is required (e.g. a check number or manual transfer reference)';
  end if;
  if p_entry_ids is null or array_length(p_entry_ids, 1) is null then
    raise exception 'At least one compensation entry id is required';
  end if;

  update public.instructor_compensation_entries
  set status = 'paid', paid_at = now(), paid_by = auth.uid(), payout_reference = p_payout_reference
  where id = any(p_entry_ids) and status = 'accrued';

  get diagnostics v_count = row_count;
  if v_count <> array_length(p_entry_ids, 1) then
    raise exception 'Expected to mark % entries paid but only % were eligible (already paid, or not found)', array_length(p_entry_ids, 1), v_count;
  end if;
end;
$$;

grant execute on function public.record_instructor_payout(uuid[], text) to authenticated;

-- ─────────────────────────────────────────────────────────────────
-- 2. Maintenance holds -- extends the aircraft table with an
--    hours-based due threshold, and maintenance_events as the audited
--    log of work performed (parallel to aircraft_meter_replacements).
-- ─────────────────────────────────────────────────────────────────
alter table public.aircraft
  add column if not exists maintenance_due_hours numeric,
  add column if not exists maintenance_due_basis text
    check (maintenance_due_basis is null or maintenance_due_basis in ('hobbs', 'tach'));

comment on column public.aircraft.maintenance_due_hours is
  'The meter reading (on maintenance_due_basis) at or past which this aircraft may not be dispatched until record_maintenance_event() clears it. NULL means no hours-based maintenance hold is tracked -- aircraft.status/grounded_until (v176) are the only holds in effect.';

create table public.maintenance_events (
  id uuid primary key default gen_random_uuid(),
  aircraft_id uuid not null references public.aircraft(id),
  performed_at timestamptz not null default now(),
  hobbs_at_event numeric,
  tach_at_event numeric,
  description text not null,
  next_due_hours numeric,
  next_due_basis text check (next_due_basis is null or next_due_basis in ('hobbs', 'tach')),
  recorded_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  constraint maintenance_events_next_due_consistent check (
    (next_due_hours is null) = (next_due_basis is null)
  )
);

create index maintenance_events_aircraft_idx on public.maintenance_events (aircraft_id, performed_at desc);

alter table public.maintenance_events enable row level security;

create policy "Admins manage maintenance events"
  on public.maintenance_events for all
  using (public.is_admin(auth.uid()))
  with check (public.is_admin(auth.uid()));

create policy "Staff and instructors view maintenance events"
  on public.maintenance_events for select
  using (exists (select 1 from public.profiles where id = auth.uid() and role in ('admin', 'instructor')));

create or replace function public.maintenance_events_guard_immutability()
returns trigger
language plpgsql
as $$
begin
  raise exception 'maintenance_events rows are a permanent record and cannot be changed or deleted';
end;
$$;

create trigger maintenance_events_guard_immutability_trigger
  before update or delete on public.maintenance_events
  for each row execute function public.maintenance_events_guard_immutability();

-- ─────────────────────────────────────────────────────────────────
-- record_maintenance_event() -- the only sanctioned way to log
-- maintenance and advance (or clear) the aircraft's due threshold.
-- ─────────────────────────────────────────────────────────────────
create or replace function public.record_maintenance_event(
  p_aircraft_id uuid,
  p_description text,
  p_hobbs_at_event numeric default null,
  p_tach_at_event numeric default null,
  p_next_due_hours numeric default null,
  p_next_due_basis text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_new_id uuid;
begin
  if not public.is_admin(auth.uid()) then
    raise exception 'Not authorized to record a maintenance event';
  end if;
  if p_description is null or btrim(p_description) = '' then
    raise exception 'A description is required';
  end if;
  if (p_next_due_hours is null) <> (p_next_due_basis is null) then
    raise exception 'next_due_hours and next_due_basis must be given together, or not at all';
  end if;

  insert into public.maintenance_events (
    aircraft_id, description, hobbs_at_event, tach_at_event, next_due_hours, next_due_basis, recorded_by
  ) values (
    p_aircraft_id, p_description, p_hobbs_at_event, p_tach_at_event, p_next_due_hours, p_next_due_basis, auth.uid()
  )
  returning id into v_new_id;

  -- Advances the aircraft's own due threshold to what this event set --
  -- NULL clears the hold entirely (maintenance performed with nothing
  -- further due yet), a value sets/moves it.
  update public.aircraft
  set maintenance_due_hours = p_next_due_hours, maintenance_due_basis = p_next_due_basis
  where id = p_aircraft_id;

  return v_new_id;
end;
$$;

grant execute on function public.record_maintenance_event(uuid, text, numeric, numeric, numeric, text) to authenticated;

-- ─────────────────────────────────────────────────────────────────
-- 3. create_flight_dispatch(): extend the authoritative grounding
--    check (v176) to also cover an hours-based maintenance hold.
--    create or replace keeps the exact same signature/grants v176
--    already established -- this is the same function, not a new one.
-- ─────────────────────────────────────────────────────────────────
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
  p_starting_meter_discrepancy_explanation text default null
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
  v_current_maintenance_reading numeric;
begin
  if not (public.is_admin(auth.uid()) or exists (
    select 1 from public.profiles where id = auth.uid() and role = 'instructor'
  )) then
    raise exception 'Not authorized to dispatch an aircraft';
  end if;

  if p_lesson_id is not null and p_private_instruction_booking_id is not null then
    raise exception 'A dispatch may reference at most one of lesson_id or private_instruction_booking_id, not both';
  end if;

  select * into v_aircraft from public.aircraft where id = p_aircraft_id for update;
  if v_aircraft is null then
    raise exception 'Aircraft not found';
  end if;

  -- Authoritative grounding holds -- billing/payment status is never
  -- consulted here and never can bypass this (PAY01 §13).
  if v_aircraft.status = 'unavailable' then
    raise exception 'Aircraft % is marked unavailable and cannot be dispatched', v_aircraft.tail_number;
  end if;
  if v_aircraft.grounded_until is not null and v_aircraft.grounded_until > now() then
    raise exception 'Aircraft % is grounded until % (%)', v_aircraft.tail_number, v_aircraft.grounded_until, coalesce(v_aircraft.grounded_reason, 'no reason recorded');
  end if;

  -- Hours-based maintenance hold (v181): the same authority as the
  -- holds above, checked against whichever meter the aircraft's own
  -- maintenance schedule is tracked on, using the STARTING reading
  -- being entered now, not a possibly-stale aircraft.current_* value.
  if v_aircraft.maintenance_due_hours is not null then
    v_current_maintenance_reading := case v_aircraft.maintenance_due_basis when 'tach' then p_starting_tach else p_starting_hobbs end;
    if v_current_maintenance_reading >= v_aircraft.maintenance_due_hours then
      raise exception 'Aircraft % is due for maintenance at % % and cannot be dispatched until record_maintenance_event() clears it', v_aircraft.tail_number, v_aircraft.maintenance_due_hours, v_aircraft.maintenance_due_basis;
    end if;
  end if;

  -- Unexpected starting-meter change requires an explicit explanation.
  -- A small epsilon (0.05 hr) absorbs ordinary reading-entry rounding,
  -- not real discrepancies.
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

  return v_new_id;
exception
  when unique_violation then
    raise exception 'Aircraft % already has an active dispatch -- return it before dispatching again', v_aircraft.tail_number;
end;
$$;
