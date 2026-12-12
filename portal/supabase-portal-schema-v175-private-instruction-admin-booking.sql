-- Apex Operations Portal — Private Instruction: admin-created bookings (v175)
--
-- Adds create_private_instruction_booking(), an admin-only,
-- security-definer RPC backing a new "+ Book Session" action on
-- PrivateInstructionDashboard.jsx and the Operations Calendar's "+
-- Schedule" day action -- lets an admin book a student directly onto an
-- instructor's calendar for any open time, without going through the
-- student-facing paid Stripe checkout flow.
--
-- Same conflict rule as reschedule_private_instruction_booking() (v174):
-- only 'booked'/'blocked' availability rows represent real occupied
-- time. A merely-published 'open' slot never blocks a new admin
-- booking, and this never requires an open slot to already exist at the
-- requested time either -- it always creates its own fresh 'booked' row,
-- the same approach v174 already uses for rescheduling.
--
-- Admin-created bookings carry no real Stripe payment -- amount_cents is
-- recorded as 0 and stripe_session_id is a synthetic, clearly-marked
-- 'admin_<uuid>' placeholder (the column is NOT NULL UNIQUE, so it can't
-- be left blank or shared with a real session id).
--
-- Run this in the Supabase SQL editor, after supabase-portal-schema-v174.

create or replace function public.create_private_instruction_booking(
  p_profile_id uuid,
  p_instructor_id uuid,
  p_class_date date,
  p_start_time time,
  p_end_time time
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profile record;
  v_new_slot_id uuid;
  v_new_booking_id uuid;
  v_conflict_count integer;
begin
  if not public.is_admin(auth.uid()) then
    raise exception 'Not authorized to create a Private Instruction booking';
  end if;

  if p_end_time <= p_start_time then
    raise exception 'End time must be after start time';
  end if;

  select id, full_name, email into v_profile from public.profiles where id = p_profile_id;
  if v_profile is null then
    raise exception 'Student profile not found';
  end if;

  if not exists (select 1 from public.profiles where id = p_instructor_id) then
    raise exception 'Instructor profile not found';
  end if;

  select count(*) into v_conflict_count
  from public.private_instruction_availability
  where instructor_id = p_instructor_id
    and status in ('booked', 'blocked')
    and class_date = p_class_date
    and start_time < p_end_time
    and end_time > p_start_time;
  if v_conflict_count > 0 then
    raise exception 'This time conflicts with another slot already on the instructor''s calendar';
  end if;

  insert into public.private_instruction_availability (instructor_id, class_date, start_time, end_time, status)
  values (p_instructor_id, p_class_date, p_start_time, p_end_time, 'booked')
  returning id into v_new_slot_id;

  insert into public.private_instruction_bookings (
    profile_id, instructor_id, availability_id, full_name, email, stripe_session_id, amount_cents, status
  )
  values (
    v_profile.id, p_instructor_id, v_new_slot_id, v_profile.full_name, v_profile.email,
    'admin_' || gen_random_uuid()::text, 0, 'confirmed'
  )
  returning id into v_new_booking_id;

  return v_new_booking_id;
end;
$$;

grant execute on function public.create_private_instruction_booking(uuid, uuid, date, time, time) to authenticated;
