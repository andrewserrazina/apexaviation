-- Apex Operations Portal — Private Instruction: reschedule conflict fix (v174)
--
-- Fixes reschedule_private_instruction_booking() (v173): its conflict
-- check counted ANY overlapping private_instruction_availability row
-- for the instructor, including 'open' slots -- a published, bookable
-- window that has never actually been claimed. That's not a real
-- conflict: an 'open' slot means the instructor has made this time
-- available to book, not that they're already doing something else at
-- it. Reported live: trying to move a confirmed booking to a time that
-- happened to fall inside the instructor's own open availability window
-- was rejected with "The new time conflicts with another slot already
-- on the instructor's calendar", which is backwards -- that's exactly
-- the kind of slot a reschedule should be free to land on.
--
-- Only 'booked' (an actual session already sits there) and 'blocked'
-- (the instructor explicitly marked themselves unavailable -- see
-- PrivateInstructionAvailability.jsx's toggleCloseReopen()) represent
-- real occupied time and should still block a reschedule.
--
-- Run this in the Supabase SQL editor, after supabase-portal-schema-v173.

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

  -- Only 'booked'/'blocked' represent real occupied time -- an 'open'
  -- slot is just a published, still-unclaimed window and must never
  -- block a reschedule into it.
  select count(*) into v_conflict_count
  from public.private_instruction_availability
  where instructor_id = v_old_slot.instructor_id
    and id <> v_old_slot.id
    and status in ('booked', 'blocked')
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
