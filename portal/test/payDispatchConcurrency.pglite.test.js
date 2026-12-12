// PAY01-B — real Postgres constraint/concurrency tests for
// supabase-portal-schema-v176-flight-dispatch.sql, run against an
// actual embedded Postgres (pglite), not a JS reimplementation of the
// SQL. The migration file's real text is executed verbatim against a
// minimal bootstrap schema (stand-in profiles/aircraft/lessons/
// private_instruction_bookings tables + an is_admin()/auth.uid() shim
// matching production's real signatures) -- this is the only way to
// genuinely verify the brief's explicit "database-enforced concurrency
// controls" requirement (the unique partial index preventing a second
// active dispatch) rather than asserting on the SQL text.
import { describe, it, expect, beforeEach, afterAll } from 'vitest'
import { PGlite } from '@electric-sql/pglite'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const MIGRATION_SQL = readFileSync(path.join(REPO_ROOT, 'portal/supabase-portal-schema-v176-flight-dispatch.sql'), 'utf8')

const BOOTSTRAP_SQL = `
  create extension if not exists pgcrypto;
  do $$ begin
    if not exists (select 1 from pg_roles where rolname = 'authenticated') then
      create role authenticated;
    end if;
  end $$;
  create schema if not exists auth;
  create or replace function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('pay01_test.current_user', true), '')::uuid
  $$;

  create table public.profiles (
    id uuid primary key default gen_random_uuid(),
    full_name text,
    role text not null default 'student'
  );

  create table public.aircraft (
    id uuid primary key default gen_random_uuid(),
    tail_number text not null,
    status text not null default 'available',
    current_tach numeric,
    total_hours numeric default 0,
    created_at timestamptz default now()
  );

  create table public.lessons (
    id uuid primary key default gen_random_uuid()
  );

  create table public.private_instruction_bookings (
    id uuid primary key default gen_random_uuid()
  );

  create or replace function public.is_admin(p_user_id uuid) returns boolean language sql stable as $$
    select exists (select 1 from public.profiles where id = p_user_id and role = 'admin')
  $$;
`

let db

async function asUser(userId) {
  await db.query(`select set_config('pay01_test.current_user', $1, false)`, [userId ?? ''])
}

async function insertProfile(role) {
  const { rows } = await db.query(`insert into public.profiles (role) values ($1) returning id`, [role])
  return rows[0].id
}

async function insertAircraft({ status = 'available', current_tach = null, tail_number = 'N3939K' } = {}) {
  const { rows } = await db.query(
    `insert into public.aircraft (tail_number, status, current_tach) values ($1, $2, $3) returning id`,
    [tail_number, status, current_tach]
  )
  return rows[0].id
}

async function dispatch({ aircraftId, studentId, instructorId = null, activityType = 'rental', startingHobbs = 1245.3, startingTach = 8821.2, explanation = null }) {
  const { rows } = await db.query(
    `select create_flight_dispatch($1, $2, $3, $4, $5, $6, null, null, null, $7) as id`,
    [aircraftId, studentId, instructorId, activityType, startingHobbs, startingTach, explanation]
  )
  return rows[0].id
}

beforeEach(async () => {
  db = new PGlite({ extensions: { pgcrypto } })
  await db.exec(BOOTSTRAP_SQL)
  await db.exec(MIGRATION_SQL)
})

afterAll(async () => {
  if (db) await db.close()
})

describe('create_flight_dispatch(): authorization', () => {
  it('allows an admin to dispatch', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    const aircraft = await insertAircraft()
    await asUser(admin)
    const id = await dispatch({ aircraftId: aircraft, studentId: student })
    expect(id).toBeTruthy()
  })

  it('allows an instructor to dispatch', async () => {
    const instructor = await insertProfile('instructor')
    const student = await insertProfile('student')
    const aircraft = await insertAircraft()
    await asUser(instructor)
    const id = await dispatch({ aircraftId: aircraft, studentId: student, instructorId: instructor })
    expect(id).toBeTruthy()
  })

  it('rejects a student attempting to dispatch', async () => {
    const student = await insertProfile('student')
    const aircraft = await insertAircraft()
    await asUser(student)
    await expect(dispatch({ aircraftId: aircraft, studentId: student })).rejects.toThrow(/Not authorized/)
  })
})

describe('create_flight_dispatch(): database-enforced concurrency control', () => {
  it('prevents a second active dispatch on the same aircraft', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    const aircraft = await insertAircraft()
    await asUser(admin)
    await dispatch({ aircraftId: aircraft, studentId: student })
    await expect(dispatch({ aircraftId: aircraft, studentId: student })).rejects.toThrow(/already has an active dispatch/)
  })

  it('allows a new dispatch on the same aircraft once the first is returned', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    const aircraft = await insertAircraft()
    await asUser(admin)
    const firstId = await dispatch({ aircraftId: aircraft, studentId: student })
    await db.query(`select return_flight_dispatch($1, 1246.8, 8822.4, 0, 0, null, null, null)`, [firstId])
    const secondId = await dispatch({ aircraftId: aircraft, studentId: student, startingHobbs: 1246.8, startingTach: 8822.4 })
    expect(secondId).toBeTruthy()
    expect(secondId).not.toBe(firstId)
  })

  it('the unique partial index itself rejects a concurrent raw insert bypassing the RPC (the real safety mechanism, not just the RPC\'s friendlier error)', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    const aircraft = await insertAircraft()
    await db.query(
      `insert into public.flight_dispatches (aircraft_id, student_id, activity_type, dispatched_by, starting_hobbs, starting_tach) values ($1, $2, 'rental', $3, 1245.3, 8821.2)`,
      [aircraft, student, admin]
    )
    await expect(db.query(
      `insert into public.flight_dispatches (aircraft_id, student_id, activity_type, dispatched_by, starting_hobbs, starting_tach) values ($1, $2, 'rental', $3, 1245.3, 8821.2)`,
      [aircraft, student, admin]
    )).rejects.toThrow()
  })
})

describe('create_flight_dispatch(): grounding holds block dispatch', () => {
  it('rejects dispatch when aircraft.status is unavailable', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    const aircraft = await insertAircraft({ status: 'unavailable' })
    await asUser(admin)
    await expect(dispatch({ aircraftId: aircraft, studentId: student })).rejects.toThrow(/unavailable/)
  })

  it('rejects dispatch when grounded_until is in the future', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    const aircraft = await insertAircraft()
    await db.query(`update public.aircraft set grounded_until = now() + interval '1 day', grounded_reason = 'AD compliance' where id = $1`, [aircraft])
    await asUser(admin)
    await expect(dispatch({ aircraftId: aircraft, studentId: student })).rejects.toThrow(/grounded until/)
  })

  it('allows dispatch when grounded_until is in the past', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    const aircraft = await insertAircraft()
    await db.query(`update public.aircraft set grounded_until = now() - interval '1 day' where id = $1`, [aircraft])
    await asUser(admin)
    const id = await dispatch({ aircraftId: aircraft, studentId: student })
    expect(id).toBeTruthy()
  })

  it('billing/payment status never bypasses a grounding hold -- there is no such parameter on create_flight_dispatch at all', () => {
    expect(MIGRATION_SQL).not.toMatch(/create_flight_dispatch[\s\S]{0,400}p_(payment|billing|invoice)/)
  })
})

describe('create_flight_dispatch(): unexpected starting-meter change requires an explanation', () => {
  it('rejects a mismatched starting reading with no explanation', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    const aircraft = await insertAircraft({ current_tach: 8900.0 }) // aircraft's last known tach is 8900, but dispatch claims starting tach 8821.2
    await asUser(admin)
    await expect(dispatch({ aircraftId: aircraft, studentId: student })).rejects.toThrow(/does not match the aircraft's last known reading/)
  })

  it('accepts the same mismatch when an explanation is provided', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    const aircraft = await insertAircraft({ current_tach: 8900.0 })
    await asUser(admin)
    const id = await dispatch({ aircraftId: aircraft, studentId: student, explanation: 'Tach replaced last week, aircraft.current_tach not yet updated in the fleet record.' })
    expect(id).toBeTruthy()
  })

  it('does not require an explanation when there is no prior known reading at all (new aircraft, first dispatch)', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    const aircraft = await insertAircraft({ current_tach: null })
    await asUser(admin)
    const id = await dispatch({ aircraftId: aircraft, studentId: student })
    expect(id).toBeTruthy()
  })

  it('tolerates a small (<= 0.05 hr) reading difference without requiring an explanation', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    const aircraft = await insertAircraft({ current_tach: 8821.23 })
    await asUser(admin)
    const id = await dispatch({ aircraftId: aircraft, studentId: student, startingTach: 8821.2 })
    expect(id).toBeTruthy()
  })
})

describe('return_flight_dispatch(): return workflow', () => {
  it('a successful return updates status, aircraft meters, and enqueues exactly one billing_outbox row', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    const aircraft = await insertAircraft()
    await asUser(admin)
    const id = await dispatch({ aircraftId: aircraft, studentId: student })
    await db.query(`select return_flight_dispatch($1, 1246.8, 8822.4, 1.5, 0.5, 8, 'none', 'Good flight')`, [id])

    const { rows: dispatchRows } = await db.query(`select * from public.flight_dispatches where id = $1`, [id])
    expect(dispatchRows[0].status).toBe('returned')
    expect(Number(dispatchRows[0].billable_flight_instruction_hours)).toBe(1.5)
    expect(Number(dispatchRows[0].billable_ground_instruction_hours)).toBe(0.5)

    const { rows: aircraftRows } = await db.query(`select current_hobbs, current_tach from public.aircraft where id = $1`, [aircraft])
    expect(Number(aircraftRows[0].current_hobbs)).toBe(1246.8)
    expect(Number(aircraftRows[0].current_tach)).toBe(8822.4)

    const { rows: outboxRows } = await db.query(`select * from public.billing_outbox where source_type = 'flight_dispatch' and source_id = $1`, [id])
    expect(outboxRows).toHaveLength(1)
    expect(outboxRows[0].status).toBe('pending')
  })

  it('billable instructional hours are independent of the meter duration -- a 1.5-hour Hobbs block can carry any entered instructional hours', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    const aircraft = await insertAircraft()
    await asUser(admin)
    const id = await dispatch({ aircraftId: aircraft, studentId: student })
    await db.query(`select return_flight_dispatch($1, 1246.8, 8822.4, 1.2, 0, null, null, null)`, [id])
    const { rows } = await db.query(`select billable_flight_instruction_hours from public.flight_dispatches where id = $1`, [id])
    expect(Number(rows[0].billable_flight_instruction_hours)).toBe(1.2)
  })

  it('a non-revenue flight still returns successfully and still enqueues a billing_outbox row (the billing engine, not dispatch/return, decides it produces no charge)', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    const aircraft = await insertAircraft()
    await asUser(admin)
    const id = await dispatch({ aircraftId: aircraft, studentId: student, activityType: 'maintenance_flight' })
    await db.query(`select return_flight_dispatch($1, 1246.8, 8822.4, 0, 0, null, null, null)`, [id])
    const { rows } = await db.query(`select status from public.flight_dispatches where id = $1`, [id])
    expect(rows[0].status).toBe('returned')
    const { rows: outboxRows } = await db.query(`select * from public.billing_outbox where source_id = $1`, [id])
    expect(outboxRows).toHaveLength(1)
  })

  it('rejects a return with an ending Hobbs below the starting reading (a decrease, not a scrub)', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    const aircraft = await insertAircraft()
    await asUser(admin)
    const id = await dispatch({ aircraftId: aircraft, studentId: student })
    await expect(db.query(`select return_flight_dispatch($1, 1244.9, 8822.4, 0, 0, null, null, null)`, [id])).rejects.toThrow(/Ending Hobbs/)
  })

  it('rejects a return with an ending tach below the starting reading (a decrease, not a scrub)', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    const aircraft = await insertAircraft()
    await asUser(admin)
    const id = await dispatch({ aircraftId: aircraft, studentId: student })
    await expect(db.query(`select return_flight_dispatch($1, 1246.8, 8820.9, 0, 0, null, null, null)`, [id])).rejects.toThrow(/Ending tach/)
  })

  it('accepts a return where ending readings equal starting readings -- a dispatch scrubbed before engine start, not an error', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    const aircraft = await insertAircraft()
    await asUser(admin)
    const id = await dispatch({ aircraftId: aircraft, studentId: student })
    await db.query(`select return_flight_dispatch($1, 1245.3, 8821.2, 0, 0.5, null, 'Scrubbed for weather before engine start; ground briefing completed', null)`, [id])
    const { rows } = await db.query(`select status, ending_hobbs, ending_tach, billable_ground_instruction_hours from public.flight_dispatches where id = $1`, [id])
    expect(rows[0].status).toBe('returned')
    expect(Number(rows[0].ending_hobbs)).toBe(1245.3)
    expect(Number(rows[0].ending_tach)).toBe(8821.2)
    expect(Number(rows[0].billable_ground_instruction_hours)).toBe(0.5)
    const { rows: outboxRows } = await db.query(`select * from public.billing_outbox where source_id = $1`, [id])
    expect(outboxRows).toHaveLength(1) // still enqueued for billing -- ground instruction may still need invoicing
  })

  it('rejects negative billable instructional hours', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    const aircraft = await insertAircraft()
    await asUser(admin)
    const id = await dispatch({ aircraftId: aircraft, studentId: student })
    await expect(db.query(`select return_flight_dispatch($1, 1246.8, 8822.4, -1, 0, null, null, null)`, [id])).rejects.toThrow(/cannot be negative/)
  })

  it('prevents a duplicate return of an already-returned dispatch', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    const aircraft = await insertAircraft()
    await asUser(admin)
    const id = await dispatch({ aircraftId: aircraft, studentId: student })
    await db.query(`select return_flight_dispatch($1, 1246.8, 8822.4, 0, 0, null, null, null)`, [id])
    await expect(db.query(`select return_flight_dispatch($1, 1247.8, 8823.4, 0, 0, null, null, null)`, [id])).rejects.toThrow(/already .* -- it cannot be returned again/)
  })
})

describe('void_flight_dispatch(): authorized cancellation of an open dispatch', () => {
  it('lets an admin void an active dispatch and frees the aircraft for a new dispatch', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    const aircraft = await insertAircraft()
    await asUser(admin)
    const id = await dispatch({ aircraftId: aircraft, studentId: student })
    await db.query(`select void_flight_dispatch($1, 'Dispatched to the wrong tail number')`, [id])
    const { rows } = await db.query(`select status from public.flight_dispatches where id = $1`, [id])
    expect(rows[0].status).toBe('voided')
    const secondId = await dispatch({ aircraftId: aircraft, studentId: student })
    expect(secondId).toBeTruthy()
  })

  it('requires a non-empty void reason', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    const aircraft = await insertAircraft()
    await asUser(admin)
    const id = await dispatch({ aircraftId: aircraft, studentId: student })
    await expect(db.query(`select void_flight_dispatch($1, '')`, [id])).rejects.toThrow(/void reason is required/)
  })

  it('rejects a non-admin (an instructor) attempting to void', async () => {
    const instructor = await insertProfile('instructor')
    const student = await insertProfile('student')
    const aircraft = await insertAircraft()
    await asUser(instructor)
    const id = await dispatch({ aircraftId: aircraft, studentId: student, instructorId: instructor })
    await expect(db.query(`select void_flight_dispatch($1, 'test')`, [id])).rejects.toThrow(/Not authorized/)
  })

  it('cannot void an already-returned dispatch', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    const aircraft = await insertAircraft()
    await asUser(admin)
    const id = await dispatch({ aircraftId: aircraft, studentId: student })
    await db.query(`select return_flight_dispatch($1, 1246.8, 8822.4, 0, 0, null, null, null)`, [id])
    await expect(db.query(`select void_flight_dispatch($1, 'too late')`, [id])).rejects.toThrow(/Only an active \(dispatched\) record can be voided/)
  })
})

describe('record_meter_replacement(): audited administrative correction', () => {
  it('updates aircraft readings and writes a permanent audit row', async () => {
    const admin = await insertProfile('admin')
    const aircraft = await insertAircraft({ current_tach: 8822.4 })
    await asUser(admin)
    const replacementId = await db.query(`select record_meter_replacement($1, 0, 0, 'Tach instrument replaced after failure') as id`, [aircraft])
    expect(replacementId.rows[0].id).toBeTruthy()
    const { rows } = await db.query(`select current_hobbs, current_tach from public.aircraft where id = $1`, [aircraft])
    expect(Number(rows[0].current_hobbs)).toBe(0)
    expect(Number(rows[0].current_tach)).toBe(0)
    const { rows: auditRows } = await db.query(`select * from public.aircraft_meter_replacements where aircraft_id = $1`, [aircraft])
    expect(auditRows).toHaveLength(1)
    expect(auditRows[0].reason).toContain('Tach instrument replaced')
    expect(Number(auditRows[0].previous_tach)).toBe(8822.4)
  })

  it('requires a reason', async () => {
    const admin = await insertProfile('admin')
    const aircraft = await insertAircraft()
    await asUser(admin)
    await expect(db.query(`select record_meter_replacement($1, 0, 0, '')`, [aircraft])).rejects.toThrow(/reason is required/)
  })

  it('rejects a non-admin', async () => {
    const instructor = await insertProfile('instructor')
    const aircraft = await insertAircraft()
    await asUser(instructor)
    await expect(db.query(`select record_meter_replacement($1, 0, 0, 'test')`, [aircraft])).rejects.toThrow(/Not authorized/)
  })

  it('is blocked while the aircraft has an active dispatch', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    const aircraft = await insertAircraft()
    await asUser(admin)
    await dispatch({ aircraftId: aircraft, studentId: student })
    await expect(db.query(`select record_meter_replacement($1, 0, 0, 'test')`, [aircraft])).rejects.toThrow(/active dispatch/)
  })

  // PGlite is a single, embedded connection -- it cannot run two
  // transactions genuinely concurrently, so the actual race (a dispatch
  // inserted in the gap between record_meter_replacement()'s existence
  // check and its aircraft lock) cannot be reproduced by interleaving
  // real queries in this harness. What can be verified directly from
  // the function's own source is the fix for that race: the row lock on
  // aircraft (`for update`) must be acquired BEFORE the "any active
  // dispatch?" existence check, not after -- otherwise a dispatch could
  // be inserted, by a truly concurrent session, in the gap between the
  // two, letting a meter replacement silently reset readings out from
  // under an aircraft that is, by then, already dispatched.
  it('locks the aircraft row before checking for an active dispatch (closes the gap a concurrent dispatch could land in)', () => {
    const fn = MIGRATION_SQL.slice(MIGRATION_SQL.indexOf('function public.record_meter_replacement'))
    const lockIdx = fn.indexOf('for update')
    const existsIdx = fn.indexOf("exists (select 1 from public.flight_dispatches")
    expect(lockIdx).toBeGreaterThan(-1)
    expect(existsIdx).toBeGreaterThan(-1)
    expect(lockIdx).toBeLessThan(existsIdx)
  })
})

describe('flight_dispatches table constraints (defense in depth, independent of the RPCs)', () => {
  it('rejects a row referencing both a lesson and a private-instruction booking', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    const aircraft = await insertAircraft()
    const { rows: lessonRows } = await db.query(`insert into public.lessons default values returning id`)
    const { rows: bookingRows } = await db.query(`insert into public.private_instruction_bookings default values returning id`)
    await expect(db.query(
      `insert into public.flight_dispatches (aircraft_id, lesson_id, private_instruction_booking_id, student_id, activity_type, dispatched_by, starting_hobbs, starting_tach)
       values ($1, $2, $3, $4, 'rental', $5, 1245.3, 8821.2)`,
      [aircraft, lessonRows[0].id, bookingRows[0].id, student, admin]
    )).rejects.toThrow()
  })

  it('rejects an activity_type outside the approved list', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    const aircraft = await insertAircraft()
    await expect(db.query(
      `insert into public.flight_dispatches (aircraft_id, student_id, activity_type, dispatched_by, starting_hobbs, starting_tach)
       values ($1, $2, 'joyride', $3, 1245.3, 8821.2)`,
      [aircraft, student, admin]
    )).rejects.toThrow()
  })
})

describe('aircraft_meter_replacements: immutable audit trail, enforced by the database, not just RLS', () => {
  async function recordReplacement(aircraft) {
    const { rows } = await db.query(`select record_meter_replacement($1, 10, 10, 'instrument swap') as id`, [aircraft])
    return rows[0].id
  }

  it('an admin -- who passes the "for all" RLS policy -- still cannot UPDATE a replacement row', async () => {
    const admin = await insertProfile('admin')
    const aircraft = await insertAircraft()
    await asUser(admin)
    const id = await recordReplacement(aircraft)
    await expect(db.query(`update public.aircraft_meter_replacements set reason = 'rewritten' where id = $1`, [id]))
      .rejects.toThrow(/permanent audit record and cannot be changed or deleted/)
  })

  it('an admin still cannot DELETE a replacement row', async () => {
    const admin = await insertProfile('admin')
    const aircraft = await insertAircraft()
    await asUser(admin)
    const id = await recordReplacement(aircraft)
    await expect(db.query(`delete from public.aircraft_meter_replacements where id = $1`, [id]))
      .rejects.toThrow(/permanent audit record and cannot be changed or deleted/)
  })
})

describe('billing_outbox: provenance is immutable, lifecycle fields are not, rows are never deleted', () => {
  it('the job-queue lifecycle fields (status, attempts, last_error, processed_at, invoice_id) can still be updated -- this is a working queue, not a frozen ledger', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    const aircraft = await insertAircraft()
    await asUser(admin)
    const id = await dispatch({ aircraftId: aircraft, studentId: student })
    await db.query(`select return_flight_dispatch($1, 1246.8, 8822.4, 0, 0, null, null, null)`, [id])
    const { rows } = await db.query(`select id from public.billing_outbox where source_id = $1`, [id])
    const outboxId = rows[0].id
    await expect(db.query(
      `update public.billing_outbox set status = 'processing', attempts = attempts + 1 where id = $1`, [outboxId]
    )).resolves.not.toThrow()
    const { rows: after } = await db.query(`select status, attempts from public.billing_outbox where id = $1`, [outboxId])
    expect(after[0].status).toBe('processing')
    expect(after[0].attempts).toBe(1)
  })

  it('rejects changing source_type or source_id once written, even on an otherwise-legitimate update', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    const aircraft = await insertAircraft()
    await asUser(admin)
    const id = await dispatch({ aircraftId: aircraft, studentId: student })
    await db.query(`select return_flight_dispatch($1, 1246.8, 8822.4, 0, 0, null, null, null)`, [id])
    const { rows } = await db.query(`select id from public.billing_outbox where source_id = $1`, [id])
    await expect(db.query(
      `update public.billing_outbox set source_id = gen_random_uuid() where id = $1`, [rows[0].id]
    )).rejects.toThrow(/cannot be changed once written/)
  })

  it('rejects deleting a billing_outbox row outright', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    const aircraft = await insertAircraft()
    await asUser(admin)
    const id = await dispatch({ aircraftId: aircraft, studentId: student })
    await db.query(`select return_flight_dispatch($1, 1246.8, 8822.4, 0, 0, null, null, null)`, [id])
    const { rows } = await db.query(`select id from public.billing_outbox where source_id = $1`, [id])
    await expect(db.query(`delete from public.billing_outbox where id = $1`, [rows[0].id]))
      .rejects.toThrow(/permanent processing ledger and cannot be deleted/)
  })
})
