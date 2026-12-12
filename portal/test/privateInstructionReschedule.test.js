// Private Instruction admin "Edit" popup -- OperationsCalendar previously
// linked a clicked Private Instruction event to a plain list page
// (PrivateInstructionDashboard.jsx) with no way to change its date,
// time, or instructor. This adds: a deep link from the calendar straight
// into an edit popup (mirroring how flight lessons/ground classes
// already behave), and reschedule_private_instruction_booking(), an
// admin-only RPC that reschedules a confirmed booking without ever
// mutating a booked availability row's own date/time in place -- see
// PrivateInstructionAvailability.jsx's own saveEdit(), whose
// `.eq('status', 'open')` guard exists specifically so a booked slot is
// never edited out from under its booking. Structural/source-text
// assertions, matching this repo's convention for pages and SQL
// migrations that can't be imported directly under Node/vitest
// (Supabase client, react-router, or a Postgres-only function body).
//
// v173 shipped the function; v174 (`create or replace`, same name and
// signature) is a same-day hotfix for a real bug it reported live: its
// conflict check counted ANY overlapping availability row for the
// instructor, including a merely-published 'open' slot that was never
// actually booked -- rejecting a reschedule into the instructor's own
// open availability, exactly backwards from the point of publishing
// that availability. v174 is read here as the source of truth for the
// function's current, live behavior; v173's own (superseded) file is
// left on disk unedited, matching this repo's append-only migration
// convention, and is not re-asserted on here.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const read = (p) => readFileSync(path.join(REPO_ROOT, p), 'utf8').replace(/\r\n/g, '\n')

const MIGRATION_PATH = 'portal/supabase-portal-schema-v174-private-instruction-reschedule-open-slot-fix.sql'
const DASHBOARD_PATH = 'portal/src/pages/PrivateInstructionDashboard.jsx'
const CALENDAR_PATH = 'portal/src/pages/OperationsCalendar.jsx'
const EVENTS_PATH = 'portal/src/lib/operationsEvents.js'

const migration = read(MIGRATION_PATH)
const dashboard = read(DASHBOARD_PATH)
const calendar = read(CALENDAR_PATH)
const events = read(EVENTS_PATH)

describe('reschedule_private_instruction_booking() (current behavior, v174)', () => {
  it('is admin-only', () => {
    expect(migration).toMatch(/if not public\.is_admin\(auth\.uid\(\)\) then\s*\n\s*raise exception/)
  })

  it('rejects an end time at or before the start time', () => {
    expect(migration).toContain('if p_end_time <= p_start_time then')
  })

  it('only reschedules a confirmed booking', () => {
    expect(migration).toMatch(/if v_booking\.status <> 'confirmed' then/)
  })

  it('checks for an overlapping slot already held by the same instructor, excluding the original slot', () => {
    const idx = migration.indexOf('select count(*) into v_conflict_count')
    expect(idx).toBeGreaterThan(-1)
    const block = migration.slice(idx, idx + 400)
    expect(block).toContain('instructor_id = v_old_slot.instructor_id')
    expect(block).toContain('id <> v_old_slot.id')
    expect(block).toContain('class_date = p_class_date')
  })

  // v174 fix: reported live on a real reschedule attempt -- the
  // conflict check previously counted every overlapping availability
  // row regardless of status, so moving a booking into a time that
  // happened to fall inside the instructor's own published-but-unclaimed
  // 'open' availability was rejected as a "conflict". An 'open' slot is
  // not occupied time; only 'booked' (an actual session) or 'blocked'
  // (the instructor explicitly marked themselves unavailable -- see
  // PrivateInstructionAvailability.jsx's toggleCloseReopen()) are.
  it('does not treat a merely-published "open" availability slot as a conflict -- only booked/blocked slots block a reschedule', () => {
    const idx = migration.indexOf('select count(*) into v_conflict_count')
    expect(idx).toBeGreaterThan(-1)
    const block = migration.slice(idx, idx + 400)
    expect(block).toContain("status in ('booked', 'blocked')")
    expect(block).not.toMatch(/status\s*=\s*'open'/)
  })

  it('never updates the original availability row\'s own date/time -- it inserts a new booked slot instead', () => {
    expect(migration).not.toMatch(/update public\.private_instruction_availability\s*\n\s*set\s+class_date/)
    expect(migration).toContain("insert into public.private_instruction_availability (instructor_id, class_date, start_time, end_time, timezone, status)")
    expect(migration).toContain("'booked'")
  })

  it('repoints the booking at the new slot', () => {
    expect(migration).toMatch(/update public\.private_instruction_bookings\s*\n\s*set availability_id = v_new_slot_id/)
  })

  it('reopens the original slot, same "reopen the slot" pattern as cancel_private_instruction_booking()', () => {
    const idx = migration.lastIndexOf('update public.private_instruction_availability')
    expect(idx).toBeGreaterThan(-1)
    const block = migration.slice(idx, idx + 150)
    expect(block).toContain("set status = 'open'")
    expect(block).toContain('where id = v_old_slot.id')
  })

  it('is granted to authenticated (authorization is enforced inside the function, not by withholding the grant)', () => {
    expect(migration).toContain('grant execute on function public.reschedule_private_instruction_booking(uuid, date, time, time) to authenticated;')
  })
})

describe('PrivateInstructionDashboard.jsx: admin edit popup', () => {
  it('fetches the booked availability row\'s instructor_id, needed for the reschedule conflict check', () => {
    expect(dashboard).toContain("availability:private_instruction_availability(class_date, start_time, end_time, timezone, instructor_id)")
  })

  it('the Edit action is gated to admins on a confirmed booking, same gating as No-Show/Cancel', () => {
    expect(dashboard).toContain("{isAdmin && b.status === 'confirmed' && <button className=\"btn-link\" onClick={() => openEdit(b)}>Edit</button>}")
  })

  it('calls reschedule_private_instruction_booking() only when the date/time actually changed', () => {
    const idx = dashboard.indexOf('const timeChanged =')
    expect(idx).toBeGreaterThan(-1)
    const rpcIdx = dashboard.indexOf("supabase.rpc('reschedule_private_instruction_booking'", idx)
    expect(rpcIdx).toBeGreaterThan(idx)
    const guardBlock = dashboard.slice(idx, rpcIdx)
    expect(guardBlock).toContain('if (timeChanged) {')
  })

  it('reassigns the instructor via a plain update, independent of the reschedule RPC', () => {
    expect(dashboard).toContain("supabase\n        .from('private_instruction_bookings')\n        .update({ instructor_id: editForm.instructor_id || null })")
  })

  it('opens the edit popup for a deep-linked booking id from OperationsCalendar, admin-gated, and clears the nav state', () => {
    const idx = dashboard.indexOf('location.state?.openBookingId')
    expect(idx).toBeGreaterThan(-1)
    const block = dashboard.slice(Math.max(0, idx - 200), idx + 400)
    expect(block).toContain('!isAdmin')
    expect(block).toContain('navigate(location.pathname, { replace: true, state: null })')
  })
})

describe('OperationsCalendar.jsx -> operationsEvents.js: Private Instruction deep link', () => {
  it('normalizePrivateInstruction exposes the raw booking id for the deep link', () => {
    const idx = events.indexOf('export function normalizePrivateInstruction')
    expect(idx).toBeGreaterThan(-1)
    const body = events.slice(idx, events.indexOf('\n}', idx))
    expect(body).toContain('recordId: row.id')
  })

  it('navStateFor only attaches openBookingId for the private_instruction event type', () => {
    const idx = calendar.indexOf('function navStateFor(event)')
    expect(idx).toBeGreaterThan(-1)
    const body = calendar.slice(idx, calendar.indexOf('\n}', idx) + 1)
    expect(body).toContain('EVENT_TYPES.PRIVATE_INSTRUCTION')
    expect(body).toContain('openBookingId: event.recordId')
    expect(body).toContain('return undefined')
  })

  it('both the calendar-chip click and the day-agenda "Manage" button pass navStateFor through to navigate()', () => {
    const chipClickCount = (calendar.match(/navigate\(event\.link, navStateFor\(event\)\)/g) || []).length
    expect(chipClickCount).toBe(2)
  })
})

// create_private_instruction_booking() (v175): lets an admin book a
// student directly onto an instructor's calendar, bypassing the
// student-facing paid Stripe checkout flow entirely. Added after the
// v174 fix, on request, once it was clear the real need was "let me
// schedule into any time that isn't actually occupied" rather than only
// "let me reschedule an existing booking into one."
const BOOKING_MIGRATION_PATH = 'portal/supabase-portal-schema-v175-private-instruction-admin-booking.sql'
const bookingMigration = read(BOOKING_MIGRATION_PATH)

describe('create_private_instruction_booking() (v175 migration)', () => {
  it('is admin-only', () => {
    expect(bookingMigration).toMatch(/if not public\.is_admin\(auth\.uid\(\)\) then\s*\n\s*raise exception/)
  })

  it('rejects an end time at or before the start time', () => {
    expect(bookingMigration).toContain('if p_end_time <= p_start_time then')
  })

  it('requires a real student profile and a real instructor profile', () => {
    expect(bookingMigration).toContain('if v_profile is null then')
    expect(bookingMigration).toContain("if not exists (select 1 from public.profiles where id = p_instructor_id) then")
  })

  it('uses the same booked/blocked-only conflict rule as the reschedule RPC -- an open slot never blocks a new booking', () => {
    const idx = bookingMigration.indexOf('select count(*) into v_conflict_count')
    expect(idx).toBeGreaterThan(-1)
    const block = bookingMigration.slice(idx, idx + 400)
    expect(block).toContain('instructor_id = p_instructor_id')
    expect(block).toContain("status in ('booked', 'blocked')")
    expect(block).not.toMatch(/status\s*=\s*'open'/)
  })

  it('never requires an existing open slot -- it always creates its own fresh booked row', () => {
    expect(bookingMigration).toContain("insert into public.private_instruction_availability (instructor_id, class_date, start_time, end_time, status)")
    expect(bookingMigration).toMatch(/values\s*\(\s*p_instructor_id, p_class_date, p_start_time, p_end_time, 'booked'\s*\)/)
  })

  it('records a synthetic, clearly-marked stripe_session_id and zero amount -- no real payment is involved', () => {
    const idx = bookingMigration.indexOf('insert into public.private_instruction_bookings')
    expect(idx).toBeGreaterThan(-1)
    const block = bookingMigration.slice(idx, idx + 400)
    expect(block).toContain("'admin_' || gen_random_uuid()::text")
    expect(block).toMatch(/,\s*0,\s*'confirmed'/)
  })

  it('is granted to authenticated (authorization is enforced inside the function, not by withholding the grant)', () => {
    expect(bookingMigration).toContain('grant execute on function public.create_private_instruction_booking(uuid, uuid, date, time, time) to authenticated;')
  })
})

describe('PrivateInstructionDashboard.jsx: admin "+ Book Session" popup', () => {
  it('loads every student profile, not just flight students (Private Instruction is open to every certificate level)', () => {
    expect(dashboard).toContain("supabase.from('profiles').select('id, full_name, email').eq('role', 'student').order('full_name')")
    expect(dashboard).not.toContain("eq('student_type'")
  })

  it('the Book Session button is admin-only', () => {
    expect(dashboard).toContain("{isAdmin && <button className=\"btn-primary-sm\" onClick={() => openBook()}>+ Book Session</button>}")
  })

  it('requires student, instructor, date, and both times before calling the RPC', () => {
    const idx = dashboard.indexOf('async function handleBookSave')
    expect(idx).toBeGreaterThan(-1)
    const rpcIdx = dashboard.indexOf("supabase.rpc('create_private_instruction_booking'", idx)
    expect(rpcIdx).toBeGreaterThan(idx)
    const guardBlock = dashboard.slice(idx, rpcIdx)
    expect(guardBlock).toContain("if (!bookForm.profile_id)")
    expect(guardBlock).toContain("if (!bookForm.instructor_id)")
    expect(guardBlock).toContain("bookForm.end_time <= bookForm.start_time")
  })

  it('opens the Book Session flow for a deep-linked prefillDate from OperationsCalendar\'s "+ Schedule" day action, admin-gated, and clears the nav state', () => {
    const idx = dashboard.indexOf('location.state?.prefillDate')
    expect(idx).toBeGreaterThan(-1)
    const block = dashboard.slice(Math.max(0, idx - 200), idx + 400)
    expect(block).toContain('!isAdmin')
    expect(block).toContain('openBook(location.state.prefillDate)')
    expect(block).toContain('navigate(location.pathname, { replace: true, state: null })')
  })
})

describe('OperationsCalendar.jsx: Private Instruction joins the quick-schedule day action', () => {
  it('Private Instruction is in QUICK_SCHEDULE_TYPES alongside flight lessons and ground classes', () => {
    const idx = calendar.indexOf('const QUICK_SCHEDULE_TYPES =')
    expect(idx).toBeGreaterThan(-1)
    const line = calendar.slice(idx, calendar.indexOf('\n', idx))
    expect(line).toContain('EVENT_TYPES.PRIVATE_INSTRUCTION')
  })

  it('Mock Oral is deliberately NOT included -- it remains a pure self-service availability-slot system', () => {
    const idx = calendar.indexOf('const QUICK_SCHEDULE_TYPES =')
    const line = calendar.slice(idx, calendar.indexOf('\n', idx))
    expect(line).not.toContain('EVENT_TYPES.MOCK_ORAL')
  })
})
