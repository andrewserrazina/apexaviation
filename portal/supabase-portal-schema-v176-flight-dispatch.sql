-- PAY01-B — Apex Ops: aircraft dispatch and return (v176)
--
-- Net new: no existing table models an actual dispatch/return event
-- with meter readings (confirmed in PAY01-A discovery -- `lessons` is
-- scheduled-time only, `dispatch_releases` is a safety-checklist sign-
-- off log, not a meter/billing record). This adds that event model,
-- extends `aircraft` with the fields it requires, and enforces the
-- PAY01 brief's explicit requirements at the database layer, not just
-- in application code:
--   - one active dispatch per aircraft at a time (exclusion via a
--     partial unique index, not an application-level check-then-insert
--     race)
--   - an authoritative grounding hold blocks dispatch (checked inside
--     create_flight_dispatch(), a security-definer RPC -- never a bare
--     client-side insert)
--   - an unexpected starting-meter discrepancy requires an explicit
--     explanation before dispatch is allowed to proceed
--   - a legitimate meter reset/replacement goes through a separate,
--     audited path (record_meter_replacement()), never an ordinary
--     update
--   - financial processing (invoice creation) is never inline in the
--     return transaction -- return_flight_dispatch() enqueues a
--     billing_outbox row in the SAME transaction as the operational
--     return, so a later billing-engine failure can never roll back or
--     block the return itself, and aircraft return remains possible
--     even if invoice generation is broken or disabled.
--
-- Run this in the Supabase SQL editor, after supabase-portal-schema-v171
-- (PAY01 numbering starts at v176; see PAY01-A discovery report for why).

-- ─────────────────────────────────────────────────────────────────
-- 1. Aircraft: new planning-configuration columns
-- ─────────────────────────────────────────────────────────────────
alter table public.aircraft
  add column if not exists current_hobbs numeric,
  add column if not exists rental_rate_cents integer,
  add column if not exists lease_rate_cents integer,
  -- Independently configurable per PAY01 §4 -- the customer rental
  -- basis and the lessor billing basis are never assumed to be the
  -- same meter.
  add column if not exists customer_billing_basis text not null default 'hobbs'
    check (customer_billing_basis in ('hobbs', 'tach')),
  add column if not exists lessor_billing_basis text not null default 'tach'
    check (lessor_billing_basis in ('hobbs', 'tach')),
  -- A real, time-aware grounding hold -- distinct from the existing
  -- coarse `status` enum, which has no notion of "until when".
  add column if not exists grounded_until timestamptz,
  add column if not exists grounded_reason text;

comment on column public.aircraft.customer_billing_basis is
  'Which meter the customer is billed on for rental. Hobbs is the PAY01 proposed default, pending explicit owner confirmation per the PAY01 brief -- configurable per aircraft, never hardcoded.';
comment on column public.aircraft.lessor_billing_basis is
  'Which meter the aircraft lessor (if leased) bills Apex on -- independently configurable from customer_billing_basis.';
comment on column public.aircraft.grounded_until is
  'A real, time-aware grounding hold. NULL or a past timestamp means not grounded by this mechanism (aircraft.status = ''unavailable'' is a separate, coarser hold that also blocks dispatch -- see create_flight_dispatch()).';

-- ─────────────────────────────────────────────────────────────────
-- 2. flight_dispatches -- one row per dispatch/return cycle
-- ─────────────────────────────────────────────────────────────────
create table public.flight_dispatches (
  id                      uuid primary key default gen_random_uuid(),
  aircraft_id             uuid not null references public.aircraft(id),

  -- Exactly one of these may be set (an authorized walk-in dispatch
  -- sets neither) -- enforced below, not just by convention.
  lesson_id                       uuid references public.lessons(id),
  private_instruction_booking_id  uuid references public.private_instruction_bookings(id),

  student_id   uuid not null references public.profiles(id),
  instructor_id uuid references public.profiles(id),

  activity_type text not null check (activity_type in (
    'dual_instruction', 'student_solo', 'rental', 'discovery_flight',
    'checkout', 'instructor_proficiency', 'maintenance_flight',
    'ferry_repositioning', 'other_non_revenue'
  )),

  status text not null default 'dispatched' check (status in ('dispatched', 'returned', 'voided')),

  dispatched_at timestamptz not null default now(),
  dispatched_by uuid not null references public.profiles(id),
  starting_hobbs numeric not null,
  starting_tach  numeric not null,
  fuel_at_dispatch_gal numeric,
  -- Set when the entered starting reading didn't match the aircraft's
  -- last known reading -- required by create_flight_dispatch() in that
  -- case, optional otherwise.
  starting_meter_discrepancy_explanation text,

  returned_at timestamptz,
  returned_by uuid references public.profiles(id),
  ending_hobbs numeric,
  ending_tach  numeric,
  -- Never assumed equal to the Hobbs/tach duration -- entered
  -- independently at return, exactly as PAY01 §5 requires.
  billable_flight_instruction_hours numeric,
  billable_ground_instruction_hours numeric,
  fuel_added_gal numeric,
  discrepancies text,
  completion_notes text,

  requires_billing_adjustment_approval boolean not null default false,
  billing_adjustment_approved_by uuid references public.profiles(id),
  billing_adjustment_approved_at timestamptz,
  billing_adjustment_notes text,

  voided_at timestamptz,
  voided_by uuid references public.profiles(id),
  void_reason text,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint flight_dispatches_one_reservation_link check (
    lesson_id is null or private_instruction_booking_id is null
  ),
  constraint flight_dispatches_return_fields_present check (
    status <> 'returned' or (
      returned_at is not null and ending_hobbs is not null and ending_tach is not null
      and returned_by is not null
    )
  ),
  -- A dispatch that was opened but never actually flown (scrubbed
  -- before engine start, taxi-only, etc.) legitimately returns with
  -- the ending reading equal to the starting one -- zero billable
  -- aircraft time, not an error. Only a decrease is rejected: that
  -- can only mean a meter reset/replacement, which must go through
  -- record_meter_replacement()'s separate, audited path.
  constraint flight_dispatches_ending_after_starting check (
    ending_hobbs is null or ending_hobbs >= starting_hobbs
  ),
  constraint flight_dispatches_ending_tach_after_starting check (
    ending_tach is null or ending_tach >= starting_tach
  ),
  constraint flight_dispatches_void_fields_present check (
    status <> 'voided' or (voided_at is not null and voided_by is not null and void_reason is not null)
  )
);

-- The core database-enforced concurrency control PAY01 §5 requires:
-- at most one 'dispatched' (active, not yet returned/voided) row per
-- aircraft at any time. A second concurrent dispatch attempt for the
-- same aircraft fails this unique index at the database level, not
-- merely a check-then-insert race in application code.
create unique index flight_dispatches_one_active_per_aircraft
  on public.flight_dispatches (aircraft_id)
  where status = 'dispatched';

create index flight_dispatches_aircraft_idx on public.flight_dispatches (aircraft_id, dispatched_at desc);
create index flight_dispatches_student_idx on public.flight_dispatches (student_id, dispatched_at desc);
create index flight_dispatches_instructor_idx on public.flight_dispatches (instructor_id, dispatched_at desc);
create index flight_dispatches_lesson_idx on public.flight_dispatches (lesson_id) where lesson_id is not null;
create index flight_dispatches_pi_booking_idx on public.flight_dispatches (private_instruction_booking_id) where private_instruction_booking_id is not null;

alter table public.flight_dispatches enable row level security;

create policy "Admins manage all flight dispatches"
  on public.flight_dispatches for all
  using (public.is_admin(auth.uid()))
  with check (public.is_admin(auth.uid()));

create policy "Instructors view dispatches they are assigned to"
  on public.flight_dispatches for select
  using (instructor_id = auth.uid());

create policy "Students view their own dispatches"
  on public.flight_dispatches for select
  using (student_id = auth.uid());

-- ─────────────────────────────────────────────────────────────────
-- 3. billing_outbox -- durable record that a completed dispatch needs
--    invoice processing, written in the SAME transaction as the
--    operational return so financial-side failures can never
--    compromise or block aircraft operational records (PAY01 §5's
--    explicit "recoverable background jobs or an outbox pattern"
--    requirement).
-- ─────────────────────────────────────────────────────────────────
create table public.billing_outbox (
  id uuid primary key default gen_random_uuid(),
  source_type text not null check (source_type in ('flight_dispatch', 'ground_instruction_session')),
  source_id uuid not null,
  status text not null default 'pending' check (status in ('pending', 'processing', 'completed', 'failed')),
  attempts integer not null default 0,
  last_error text,
  invoice_id uuid, -- set once the draft invoice this produced exists (PAY01-C)
  created_at timestamptz not null default now(),
  processed_at timestamptz,
  unique (source_type, source_id)
);

create index billing_outbox_pending_idx on public.billing_outbox (status, created_at) where status in ('pending', 'failed');

alter table public.billing_outbox enable row level security;

create policy "Admins manage the billing outbox"
  on public.billing_outbox for all
  using (public.is_admin(auth.uid()))
  with check (public.is_admin(auth.uid()));

-- This is a durable ledger of "this activity was processed for
-- billing consideration" (comment above return_flight_dispatch()) --
-- an "admin for all" RLS policy, by itself, lets an admin UPDATE or
-- DELETE a row through the API same as INSERT/SELECT, which would
-- let the processing history itself be rewritten or erased. The job
-- queue's own state machine (status/attempts/last_error/processed_at/
-- invoice_id) legitimately changes as a background consumer works a
-- row, so this is not fully immutable like aircraft_meter_replacements
-- below -- only its identity/provenance is locked for the life of the
-- row, and the row itself can never be deleted.
create or replace function public.billing_outbox_guard_immutability()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'billing_outbox rows are a permanent processing ledger and cannot be deleted';
  end if;
  if new.source_type is distinct from old.source_type or new.source_id is distinct from old.source_id
     or new.created_at is distinct from old.created_at then
    raise exception 'billing_outbox.source_type, source_id and created_at cannot be changed once written';
  end if;
  return new;
end;
$$;

create trigger billing_outbox_guard_immutability_trigger
  before update or delete on public.billing_outbox
  for each row execute function public.billing_outbox_guard_immutability();

-- ─────────────────────────────────────────────────────────────────
-- 4. create_flight_dispatch() -- the only sanctioned way to open a
--    dispatch. Enforces authorization, the grounding hold, and the
--    unexpected-meter-change-requires-explanation rule, all inside one
--    transaction so a concurrent double-dispatch still only ever lets
--    one caller through (the unique index above is the actual
--    tie-breaker; this function's own pre-check is a friendlier error
--    message for the common case, not the real safety mechanism).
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

grant execute on function public.create_flight_dispatch(uuid, uuid, uuid, text, numeric, numeric, uuid, uuid, numeric, text) to authenticated;

-- ─────────────────────────────────────────────────────────────────
-- 5. return_flight_dispatch() -- captures return data, updates the
--    aircraft's known meter readings, and enqueues a billing_outbox
--    row in the same transaction. Deliberately does NOT create an
--    invoice itself -- that is PAY01-C's billing-engine job, consuming
--    this outbox asynchronously, so a billing-engine bug or a Stripe
--    outage can never prevent or roll back an aircraft return.
-- ─────────────────────────────────────────────────────────────────
create or replace function public.return_flight_dispatch(
  p_dispatch_id uuid,
  p_ending_hobbs numeric,
  p_ending_tach numeric,
  p_billable_flight_instruction_hours numeric default 0,
  p_billable_ground_instruction_hours numeric default 0,
  p_fuel_added_gal numeric default null,
  p_discrepancies text default null,
  p_completion_notes text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_dispatch record;
begin
  if not (public.is_admin(auth.uid()) or exists (
    select 1 from public.profiles where id = auth.uid() and role = 'instructor'
  )) then
    raise exception 'Not authorized to return an aircraft dispatch';
  end if;

  select * into v_dispatch from public.flight_dispatches where id = p_dispatch_id for update;
  if v_dispatch is null then
    raise exception 'Dispatch not found';
  end if;
  if v_dispatch.status <> 'dispatched' then
    raise exception 'Dispatch % is already % -- it cannot be returned again', p_dispatch_id, v_dispatch.status;
  end if;
  -- Equal to the starting reading is allowed -- a dispatch that was
  -- never actually flown (scrubbed, taxi-only) legitimately returns
  -- with zero accrued meter time. Only a decrease is rejected.
  if p_ending_hobbs < v_dispatch.starting_hobbs then
    raise exception 'Ending Hobbs (%) must not be less than the starting reading (%)', p_ending_hobbs, v_dispatch.starting_hobbs;
  end if;
  if p_ending_tach < v_dispatch.starting_tach then
    raise exception 'Ending tach (%) must not be less than the starting reading (%)', p_ending_tach, v_dispatch.starting_tach;
  end if;
  if p_billable_flight_instruction_hours < 0 or p_billable_ground_instruction_hours < 0 then
    raise exception 'Billable instructional hours cannot be negative';
  end if;

  update public.flight_dispatches set
    status = 'returned',
    returned_at = now(),
    returned_by = auth.uid(),
    ending_hobbs = p_ending_hobbs,
    ending_tach = p_ending_tach,
    billable_flight_instruction_hours = p_billable_flight_instruction_hours,
    billable_ground_instruction_hours = p_billable_ground_instruction_hours,
    fuel_added_gal = p_fuel_added_gal,
    discrepancies = p_discrepancies,
    completion_notes = p_completion_notes,
    updated_at = now()
  where id = p_dispatch_id;

  update public.aircraft set
    current_hobbs = p_ending_hobbs,
    current_tach = p_ending_tach
  where id = v_dispatch.aircraft_id;

  -- Durable outbox row -- the actual invoice draft is created by a
  -- separate consumer (PAY01-C), never inline here. Never-revenue
  -- activity types still get an outbox row (so the ledger of "this
  -- flight was processed for billing consideration" is complete); the
  -- billing engine itself is responsible for recognizing a non-revenue
  -- activity_type and producing no customer charge for it.
  insert into public.billing_outbox (source_type, source_id)
  values ('flight_dispatch', p_dispatch_id)
  on conflict (source_type, source_id) do nothing;
end;
$$;

grant execute on function public.return_flight_dispatch(uuid, numeric, numeric, numeric, numeric, numeric, text, text) to authenticated;

-- ─────────────────────────────────────────────────────────────────
-- 6. void_flight_dispatch() -- an authorized way to cancel an open
--    dispatch without returning it (e.g. dispatched in error). Frees
--    the aircraft for a new dispatch (the unique index only applies to
--    status = 'dispatched'). Admin-only -- more sensitive than a normal
--    return since it discards an in-progress record rather than
--    completing it.
-- ─────────────────────────────────────────────────────────────────
create or replace function public.void_flight_dispatch(
  p_dispatch_id uuid,
  p_void_reason text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_dispatch record;
begin
  if not public.is_admin(auth.uid()) then
    raise exception 'Not authorized to void a dispatch';
  end if;
  if p_void_reason is null or btrim(p_void_reason) = '' then
    raise exception 'A void reason is required';
  end if;

  select * into v_dispatch from public.flight_dispatches where id = p_dispatch_id for update;
  if v_dispatch is null then
    raise exception 'Dispatch not found';
  end if;
  if v_dispatch.status <> 'dispatched' then
    raise exception 'Only an active (dispatched) record can be voided -- this one is %', v_dispatch.status;
  end if;

  update public.flight_dispatches set
    status = 'voided',
    voided_at = now(),
    voided_by = auth.uid(),
    void_reason = p_void_reason,
    updated_at = now()
  where id = p_dispatch_id;
end;
$$;

grant execute on function public.void_flight_dispatch(uuid, text) to authenticated;

-- ─────────────────────────────────────────────────────────────────
-- 7. record_meter_replacement() -- the audited administrative path for
--    a legitimate meter reset/replacement (PAY01 §5/§13). Updates
--    aircraft.current_hobbs/current_tach directly to the new
--    instrument's starting values, with a mandatory, permanently
--    recorded reason -- never a silent UPDATE.
-- ─────────────────────────────────────────────────────────────────
create table public.aircraft_meter_replacements (
  id uuid primary key default gen_random_uuid(),
  aircraft_id uuid not null references public.aircraft(id),
  previous_hobbs numeric,
  previous_tach numeric,
  new_hobbs numeric not null,
  new_tach numeric not null,
  reason text not null,
  authorized_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);

alter table public.aircraft_meter_replacements enable row level security;

create policy "Admins manage meter replacement records"
  on public.aircraft_meter_replacements for all
  using (public.is_admin(auth.uid()))
  with check (public.is_admin(auth.uid()));

-- This table exists specifically so a meter reset/replacement is
-- "never a silent UPDATE" (comment above) -- a permanent, auditable
-- record. The RLS policy above governs who can act through the API,
-- not whether the action is allowed at all; without this trigger, an
-- admin could still UPDATE or DELETE a row through the API (the "for
-- all" policy covers every command), which would defeat the entire
-- point of keeping this as an audit trail. Unlike billing_outbox,
-- nothing about this table is a working job-state machine, so it is
-- fully immutable: no column may ever change and no row may ever be
-- removed, by anyone, once written.
create or replace function public.aircraft_meter_replacements_guard_immutability()
returns trigger
language plpgsql
as $$
begin
  raise exception 'aircraft_meter_replacements rows are a permanent audit record and cannot be changed or deleted';
end;
$$;

create trigger aircraft_meter_replacements_guard_immutability_trigger
  before update or delete on public.aircraft_meter_replacements
  for each row execute function public.aircraft_meter_replacements_guard_immutability();

create or replace function public.record_meter_replacement(
  p_aircraft_id uuid,
  p_new_hobbs numeric,
  p_new_tach numeric,
  p_reason text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_aircraft record;
  v_new_id uuid;
begin
  if not public.is_admin(auth.uid()) then
    raise exception 'Not authorized to record a meter replacement';
  end if;
  if p_reason is null or btrim(p_reason) = '' then
    raise exception 'A reason is required for a meter replacement';
  end if;

  -- Lock the aircraft row BEFORE checking for an active dispatch, not
  -- after. create_flight_dispatch() takes this exact same row lock
  -- before it inserts its flight_dispatches row, so locking first here
  -- makes the two functions mutually exclusive on this aircraft: either
  -- this transaction's lock wins and the dispatch has to wait (and will
  -- then see the just-updated meter readings as its own baseline), or
  -- the dispatch's lock wins and this existence check -- now run only
  -- after acquiring the same lock the dispatch already held -- correctly
  -- sees the just-inserted row and rejects the replacement. Checking
  -- existence before taking the lock (the previous order) left a window
  -- where a dispatch could be inserted between the check and the lock,
  -- letting a meter replacement silently reset the aircraft's readings
  -- out from under an aircraft that was, by then, already dispatched.
  select * into v_aircraft from public.aircraft where id = p_aircraft_id for update;
  if v_aircraft is null then
    raise exception 'Aircraft not found';
  end if;
  if exists (select 1 from public.flight_dispatches where aircraft_id = p_aircraft_id and status = 'dispatched') then
    raise exception 'Aircraft has an active dispatch -- return or void it before recording a meter replacement';
  end if;

  insert into public.aircraft_meter_replacements (aircraft_id, previous_hobbs, previous_tach, new_hobbs, new_tach, reason, authorized_by)
  values (p_aircraft_id, v_aircraft.current_hobbs, v_aircraft.current_tach, p_new_hobbs, p_new_tach, p_reason, auth.uid())
  returning id into v_new_id;

  update public.aircraft set current_hobbs = p_new_hobbs, current_tach = p_new_tach where id = p_aircraft_id;

  return v_new_id;
end;
$$;

grant execute on function public.record_meter_replacement(uuid, numeric, numeric, text) to authenticated;
