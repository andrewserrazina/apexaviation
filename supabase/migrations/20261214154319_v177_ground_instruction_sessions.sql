-- PAY01-B (continued) — standalone ground instruction sessions (v177)
--
-- A ground-instruction session has no aircraft, no meter, and no
-- dispatch/return cycle -- it is complete the moment it's recorded, not
-- opened-then-closed like flight_dispatches. It still needs to be: (a)
-- linkable to an existing reservation (lesson or private-instruction
-- booking) when there is one, exactly like flight_dispatches, (b) a
-- permanent record once created (same reasoning as
-- aircraft_meter_replacements -- this directly drives billing, so an
-- admin "editing" the hours after the fact would be silently rewriting
-- what a student was charged for), and (c) a source for billing_outbox
-- (whose source_type check constraint, from v176, already names
-- 'ground_instruction_session' -- this table is what that name refers to).
--
-- Run this in the Supabase SQL editor, after supabase-portal-schema-v176.
-- NOT APPLIED. Apply only with owner approval.

create table public.ground_instruction_sessions (
  id              uuid primary key default gen_random_uuid(),
  student_id      uuid not null references public.profiles(id),
  instructor_id   uuid not null references public.profiles(id),

  -- Exactly one of these may be set, same convention as
  -- flight_dispatches -- a session may stand entirely alone.
  lesson_id                       uuid references public.lessons(id),
  private_instruction_booking_id  uuid references public.private_instruction_bookings(id),

  hours        numeric not null,
  occurred_at  timestamptz not null default now(),
  notes        text,

  -- Same founder-vs-contracted-instructor decoupling as
  -- calculateInstructorCompensation()'s isZeroCompensation: the
  -- customer may still be billed for this time even when the
  -- instructor's own compensation for it is $0.00. Recorded here, not
  -- derived later, so a change in who's "the founder" after the fact
  -- can never silently rewrite a past session's compensation basis.
  is_zero_compensation boolean not null default false,

  recorded_by  uuid not null references public.profiles(id),
  created_at   timestamptz not null default now(),

  void_reason  text,
  voided_at    timestamptz,
  voided_by    uuid references public.profiles(id),

  constraint ground_instruction_sessions_one_reservation_link check (
    lesson_id is null or private_instruction_booking_id is null
  ),
  constraint ground_instruction_sessions_hours_positive check (hours > 0),
  constraint ground_instruction_sessions_void_fields_present check (
    voided_at is null or (void_reason is not null and voided_by is not null)
  )
);

create index ground_instruction_sessions_student_idx on public.ground_instruction_sessions (student_id, occurred_at desc);
create index ground_instruction_sessions_instructor_idx on public.ground_instruction_sessions (instructor_id, occurred_at desc);

alter table public.ground_instruction_sessions enable row level security;

create policy "Admins manage all ground instruction sessions"
  on public.ground_instruction_sessions for all
  using (public.is_admin(auth.uid()))
  with check (public.is_admin(auth.uid()));

create policy "Instructors view ground instruction sessions they gave"
  on public.ground_instruction_sessions for select
  using (instructor_id = auth.uid());

create policy "Students view their own ground instruction sessions"
  on public.ground_instruction_sessions for select
  using (student_id = auth.uid());

-- A recorded session is permanent, same reasoning as
-- aircraft_meter_replacements (v176): the "for all" RLS policy above
-- governs who can act through the API, not whether the action is
-- allowed at all. The one legitimate change is voiding -- recorded in
-- error -- which does not erase or rewrite what was recorded, only
-- marks it void; the trigger allows exactly that one-way transition
-- (not-voided -> voided, touching only the void_* columns) and
-- unconditionally blocks everything else, including un-voiding,
-- voiding twice, and any change to any other column.
create or replace function public.ground_instruction_sessions_guard_immutability()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'ground_instruction_sessions rows are a permanent record and cannot be deleted -- use void_ground_instruction_session() to correct one recorded in error';
  end if;
  if old.voided_at is not null then
    raise exception 'This ground instruction session is already voided and cannot be changed further';
  end if;
  if new.student_id is distinct from old.student_id or new.instructor_id is distinct from old.instructor_id
     or new.lesson_id is distinct from old.lesson_id or new.private_instruction_booking_id is distinct from old.private_instruction_booking_id
     or new.hours is distinct from old.hours or new.occurred_at is distinct from old.occurred_at
     or new.notes is distinct from old.notes or new.is_zero_compensation is distinct from old.is_zero_compensation
     or new.recorded_by is distinct from old.recorded_by or new.created_at is distinct from old.created_at then
    raise exception 'ground_instruction_sessions rows are a permanent record -- only voiding is allowed, via void_ground_instruction_session()';
  end if;
  return new;
end;
$$;

create trigger ground_instruction_sessions_guard_immutability_trigger
  before update or delete on public.ground_instruction_sessions
  for each row execute function public.ground_instruction_sessions_guard_immutability();

-- ─────────────────────────────────────────────────────────────────
-- record_ground_instruction_session() -- the only sanctioned way to
-- create a session. Enqueues a billing_outbox row in the same
-- transaction, exactly like return_flight_dispatch() does -- billing
-- processing is never inline here either.
-- ─────────────────────────────────────────────────────────────────
create or replace function public.record_ground_instruction_session(
  p_student_id uuid,
  p_instructor_id uuid,
  p_hours numeric,
  p_lesson_id uuid default null,
  p_private_instruction_booking_id uuid default null,
  p_notes text default null,
  p_is_zero_compensation boolean default false
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_new_id uuid;
begin
  if not (public.is_admin(auth.uid()) or exists (
    select 1 from public.profiles where id = auth.uid() and role = 'instructor'
  )) then
    raise exception 'Not authorized to record a ground instruction session';
  end if;

  if p_lesson_id is not null and p_private_instruction_booking_id is not null then
    raise exception 'A session may reference at most one of lesson_id or private_instruction_booking_id, not both';
  end if;

  if p_hours is null or p_hours <= 0 then
    raise exception 'hours must be greater than zero';
  end if;

  insert into public.ground_instruction_sessions (
    student_id, instructor_id, lesson_id, private_instruction_booking_id,
    hours, notes, is_zero_compensation, recorded_by
  ) values (
    p_student_id, p_instructor_id, p_lesson_id, p_private_instruction_booking_id,
    p_hours, p_notes, p_is_zero_compensation, auth.uid()
  )
  returning id into v_new_id;

  insert into public.billing_outbox (source_type, source_id)
  values ('ground_instruction_session', v_new_id)
  on conflict (source_type, source_id) do nothing;

  return v_new_id;
end;
$$;

grant execute on function public.record_ground_instruction_session(uuid, uuid, numeric, uuid, uuid, text, boolean) to authenticated;

-- ─────────────────────────────────────────────────────────────────
-- void_ground_instruction_session() -- admin-only correction path for
-- a session recorded in error. Leaves the row in place, marked void,
-- rather than deleting it (the audit trail requirement this whole
-- table exists for).
-- ─────────────────────────────────────────────────────────────────
create or replace function public.void_ground_instruction_session(
  p_session_id uuid,
  p_void_reason text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_session record;
begin
  if not public.is_admin(auth.uid()) then
    raise exception 'Not authorized to void a ground instruction session';
  end if;
  if p_void_reason is null or btrim(p_void_reason) = '' then
    raise exception 'A void reason is required';
  end if;

  select * into v_session from public.ground_instruction_sessions where id = p_session_id for update;
  if v_session is null then
    raise exception 'Ground instruction session not found';
  end if;
  if v_session.voided_at is not null then
    raise exception 'This session is already voided';
  end if;

  update public.ground_instruction_sessions set
    voided_at = now(),
    voided_by = auth.uid(),
    void_reason = p_void_reason
  where id = p_session_id;
end;
$$;

grant execute on function public.void_ground_instruction_session(uuid, text) to authenticated;
