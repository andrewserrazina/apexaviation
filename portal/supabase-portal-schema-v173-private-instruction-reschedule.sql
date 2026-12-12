-- Apex Operations Portal — Private Instruction: admin reschedule (v173)
--
-- Adds reschedule_private_instruction_booking(), an admin-only,
-- security-definer RPC backing a new "Edit" popup on
-- PrivateInstructionDashboard.jsx (date, time, instructor), the one
-- booking type in the Operations Calendar that previously had no
-- edit affordance at all -- clicking it just landed on a plain list.
--
-- This deliberately never edits a booked availability row's own
-- date/time in place. PrivateInstructionAvailability.jsx's own
-- saveEdit() already guards that directly with `.eq('status', 'open')`,
-- commented "defense in depth -- never edit out from under a booking".
-- Instead this mirrors cancel_private_instruction_booking()'s existing
-- "reopen the old slot" pattern: it creates a brand-new booked
-- availability row at the requested time for the same instructor who
-- held the original slot, repoints the booking at it, and reopens the
-- original slot so it can be rebooked -- the same two-table bookkeeping
-- a cancellation already performs, just paired with a fresh slot
-- instead of leaving the booking canceled.
--
-- Run this in the Supabase SQL editor, after supabase-portal-schema-v171.

create or replace function public.reschedule_private_instruction_booking(
  p_booking_id uuid,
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
  v_booking record;
  v_old_slot record;
  v_new_slot_id uuid;
  v_conflict_count integer;
begin
  if not public.is_admin(auth.uid()) then
    raise exception 'Not authorized to reschedule this booking';
  end if;

  if p_end_time <= p_start_time then
    raise exception 'End time must be after start time';
  end if;

  select * into v_booking from public.private_instruction_bookings where id = p_booking_id for update;
  if v_booking is null then
    raise exception 'Booking not found';
  end if;
  if v_booking.status <> 'confirmed' then
    raise exception 'Only a confirmed booking can be rescheduled';
  end if;

  select * into v_old_slot from public.private_instruction_availability where id = v_booking.availability_id for update;
  if v_old_slot is null then
    raise exception 'Original availability slot not found';
  end if;

  -- Same overlap rule as the availability manager's own client-side
  -- findConflicts() (privateInstructionAvailability.js) -- any other
  -- slot already held by this instructor that overlaps the requested
  -- time blocks the reschedule, the original slot itself excepted.
  select count(*) into v_conflict_count
  from public.private_instruction_availability
  where instructor_id = v_old_slot.instructor_id
    and id <> v_old_slot.id
    and class_date = p_class_date
    and start_time < p_end_time
    and end_time > p_start_time;
  if v_conflict_count > 0 then
    raise exception 'The new time conflicts with another slot already on the instructor''s calendar';
  end if;

  insert into public.private_instruction_availability (instructor_id, class_date, start_time, end_time, timezone, status)
  values (v_old_slot.instructor_id, p_class_date, p_start_time, p_end_time, v_old_slot.timezone, 'booked')
  returning id into v_new_slot_id;

  update public.private_instruction_bookings
  set availability_id = v_new_slot_id, updated_at = now()
  where id = p_booking_id;

  update public.private_instruction_availability
  set status = 'open', updated_at = now()
  where id = v_old_slot.id;

  return v_new_slot_id;
end;
$$;

grant execute on function public.reschedule_private_instruction_booking(uuid, date, time, time) to authenticated;
