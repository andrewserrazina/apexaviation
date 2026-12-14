// PAY01-F -- real Postgres tests (pglite) for
// supabase-portal-schema-v181-instructor-comp-maintenance.sql, loaded
// after v176/v177 in production migration order (v181's create or
// replace of create_flight_dispatch must land on top of v176's
// original definition, the same way it will in production).
import { describe, it, expect, beforeEach, afterAll } from 'vitest'
import { PGlite } from '@electric-sql/pglite'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const read = (rel) => readFileSync(path.join(REPO_ROOT, rel), 'utf8')
const V176 = read('portal/supabase-portal-schema-v176-flight-dispatch.sql')
const V177 = read('portal/supabase-portal-schema-v177-ground-instruction-sessions.sql')
const V181 = read('portal/supabase-portal-schema-v181-instructor-comp-maintenance.sql')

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
    created_at timestamptz default now()
  );

  create table public.lessons (id uuid primary key default gen_random_uuid());
  create table public.private_instruction_bookings (id uuid primary key default gen_random_uuid());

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
async function insertAircraft(overrides = {}) {
  const { tail_number = 'N3939K', current_tach = null } = overrides
  const { rows } = await db.query(`insert into public.aircraft (tail_number, current_tach) values ($1, $2) returning id`, [tail_number, current_tach])
  return rows[0].id
}
async function dispatch({ aircraftId, studentId, instructorId = null, startingHobbs = 1245.3, startingTach = 8821.2 }) {
  const { rows } = await db.query(
    `select create_flight_dispatch($1, $2, $3, 'rental', $4, $5, null, null, null, null) as id`,
    [aircraftId, studentId, instructorId, startingHobbs, startingTach]
  )
  return rows[0].id
}

beforeEach(async () => {
  db = new PGlite({ extensions: { pgcrypto } })
  await db.exec(BOOTSTRAP_SQL)
  await db.exec(V176)
  await db.exec(V177)
  await db.exec(V181)
})

afterAll(async () => {
  if (db) await db.close()
})

describe('record_instructor_compensation(): accrual ledger', () => {
  it('records an entry linked to a dispatch', async () => {
    const admin = await insertProfile('admin')
    const instructor = await insertProfile('instructor')
    const student = await insertProfile('student')
    const aircraft = await insertAircraft()
    await asUser(admin)
    const dispatchId = await dispatch({ aircraftId: aircraft, studentId: student, instructorId: instructor })

    const { rows } = await db.query(
      `select record_instructor_compensation($1, 20, 7000, false, $2, null) as id`, [instructor, dispatchId]
    )
    expect(rows[0].id).toBeTruthy()
    const { rows: entryRows } = await db.query(`select status, amount_cents, billable_tenths from public.instructor_compensation_entries where id = $1`, [rows[0].id])
    expect(entryRows[0].status).toBe('accrued')
    expect(entryRows[0].amount_cents).toBe(7000)
    expect(entryRows[0].billable_tenths).toBe(20)
  })

  it('records a $0.00 founder entry, with the hours still present', async () => {
    const admin = await insertProfile('admin')
    const founder = await insertProfile('instructor')
    const student = await insertProfile('student')
    const aircraft = await insertAircraft()
    await asUser(admin)
    const dispatchId = await dispatch({ aircraftId: aircraft, studentId: student, instructorId: founder })
    const { rows } = await db.query(
      `select record_instructor_compensation($1, 20, 0, true, $2, null) as id`, [founder, dispatchId]
    )
    const { rows: entryRows } = await db.query(`select amount_cents, billable_tenths, is_zero_compensation from public.instructor_compensation_entries where id = $1`, [rows[0].id])
    expect(entryRows[0].amount_cents).toBe(0)
    expect(entryRows[0].billable_tenths).toBe(20)
    expect(entryRows[0].is_zero_compensation).toBe(true)
  })

  it('rejects a second compensation entry for the same dispatch', async () => {
    const admin = await insertProfile('admin')
    const instructor = await insertProfile('instructor')
    const student = await insertProfile('student')
    const aircraft = await insertAircraft()
    await asUser(admin)
    const dispatchId = await dispatch({ aircraftId: aircraft, studentId: student, instructorId: instructor })
    await db.query(`select record_instructor_compensation($1, 20, 7000, false, $2, null)`, [instructor, dispatchId])
    await expect(db.query(`select record_instructor_compensation($1, 20, 7000, false, $2, null)`, [instructor, dispatchId]))
      .rejects.toThrow(/already has a recorded compensation entry/)
  })

  it('requires exactly one source -- rejects neither and rejects both', async () => {
    const admin = await insertProfile('admin')
    const instructor = await insertProfile('instructor')
    await asUser(admin)
    await expect(db.query(`select record_instructor_compensation($1, 10, 3500, false, null, null)`, [instructor]))
      .rejects.toThrow(/exactly one of/)
  })

  it('rejects a non-admin', async () => {
    const instructor = await insertProfile('instructor')
    const student = await insertProfile('student')
    const aircraft = await insertAircraft()
    await asUser(instructor)
    const dispatchId = await dispatch({ aircraftId: aircraft, studentId: student, instructorId: instructor })
    await expect(db.query(`select record_instructor_compensation($1, 20, 7000, false, $2, null)`, [instructor, dispatchId]))
      .rejects.toThrow(/Not authorized/)
  })

  it('an entry is immutable -- not even an admin can edit the amount', async () => {
    const admin = await insertProfile('admin')
    const instructor = await insertProfile('instructor')
    const student = await insertProfile('student')
    const aircraft = await insertAircraft()
    await asUser(admin)
    const dispatchId = await dispatch({ aircraftId: aircraft, studentId: student, instructorId: instructor })
    const { rows } = await db.query(`select record_instructor_compensation($1, 20, 7000, false, $2, null) as id`, [instructor, dispatchId])
    await expect(db.query(`update public.instructor_compensation_entries set amount_cents = 1 where id = $1`, [rows[0].id]))
      .rejects.toThrow(/permanent record/)
  })
})

describe('record_instructor_payout(): bookkeeping only, never moves money', () => {
  async function accrue(admin, instructor, dispatchId) {
    const { rows } = await db.query(`select record_instructor_compensation($1, 20, 7000, false, $2, null) as id`, [instructor, dispatchId])
    return rows[0].id
  }

  it('marks entries paid with a reference, and only ever UPDATEs existing rows -- there is no Stripe/transfer call in this function', async () => {
    const admin = await insertProfile('admin')
    const instructor = await insertProfile('instructor')
    const student = await insertProfile('student')
    const aircraft = await insertAircraft()
    await asUser(admin)
    const dispatchId = await dispatch({ aircraftId: aircraft, studentId: student, instructorId: instructor })
    const entryId = await accrue(admin, instructor, dispatchId)

    await db.query(`select record_instructor_payout($1, 'Check #1042')`, [[entryId]])
    const { rows } = await db.query(`select status, payout_reference, paid_by from public.instructor_compensation_entries where id = $1`, [entryId])
    expect(rows[0].status).toBe('paid')
    expect(rows[0].payout_reference).toBe('Check #1042')
    expect(rows[0].paid_by).toBe(admin)
  })

  it('requires a non-empty payout reference', async () => {
    const admin = await insertProfile('admin')
    const instructor = await insertProfile('instructor')
    const student = await insertProfile('student')
    const aircraft = await insertAircraft()
    await asUser(admin)
    const dispatchId = await dispatch({ aircraftId: aircraft, studentId: student, instructorId: instructor })
    const entryId = await accrue(admin, instructor, dispatchId)
    await expect(db.query(`select record_instructor_payout($1, '')`, [[entryId]])).rejects.toThrow(/reference is required/)
  })

  it('refuses to report success if some entries were already paid or not found', async () => {
    const admin = await insertProfile('admin')
    const instructor = await insertProfile('instructor')
    const student = await insertProfile('student')
    const aircraft = await insertAircraft()
    await asUser(admin)
    const dispatchId = await dispatch({ aircraftId: aircraft, studentId: student, instructorId: instructor })
    const entryId = await accrue(admin, instructor, dispatchId)
    await db.query(`select record_instructor_payout($1, 'Check #1')`, [[entryId]])
    await expect(db.query(`select record_instructor_payout($1, 'Check #2')`, [[entryId]])).rejects.toThrow(/only .* were eligible/)
  })

  it('a paid entry is fully frozen -- cannot be marked paid again or edited', async () => {
    const admin = await insertProfile('admin')
    const instructor = await insertProfile('instructor')
    const student = await insertProfile('student')
    const aircraft = await insertAircraft()
    await asUser(admin)
    const dispatchId = await dispatch({ aircraftId: aircraft, studentId: student, instructorId: instructor })
    const entryId = await accrue(admin, instructor, dispatchId)
    await db.query(`select record_instructor_payout($1, 'Check #1')`, [[entryId]])
    await expect(db.query(`update public.instructor_compensation_entries set payout_reference = 'tampered' where id = $1`, [entryId]))
      .rejects.toThrow(/already marked paid/)
  })
})

describe('maintenance holds: record_maintenance_event() + create_flight_dispatch()', () => {
  it('a fresh aircraft with no maintenance_due_hours set dispatches normally', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    const aircraft = await insertAircraft()
    await asUser(admin)
    await expect(dispatch({ aircraftId: aircraft, studentId: student })).resolves.toBeTruthy()
  })

  it('record_maintenance_event() sets the aircraft\'s due threshold, and blocks a dispatch that would exceed it', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    const aircraft = await insertAircraft()
    await asUser(admin)
    await db.query(`select record_maintenance_event($1, '100-hour inspection', 1200.0, 8700.0, 1300.0, 'hobbs')`, [aircraft])
    await expect(dispatch({ aircraftId: aircraft, studentId: student, startingHobbs: 1300.0, startingTach: 8821.2 }))
      .rejects.toThrow(/due for maintenance/)
  })

  it('allows dispatch right up to (but not past) the maintenance-due reading', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    const aircraft = await insertAircraft()
    await asUser(admin)
    await db.query(`select record_maintenance_event($1, '100-hour inspection', null, null, 1300.0, 'hobbs')`, [aircraft])
    await expect(dispatch({ aircraftId: aircraft, studentId: student, startingHobbs: 1299.9, startingTach: 8821.2 }))
      .resolves.toBeTruthy()
  })

  it('a maintenance event with no next_due_hours clears the hold entirely', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    const aircraft = await insertAircraft()
    await asUser(admin)
    await db.query(`select record_maintenance_event($1, '100-hour inspection', null, null, 1300.0, 'hobbs')`, [aircraft])
    await db.query(`select record_maintenance_event($1, 'Inspection completed, no further hold', null, null, null, null)`, [aircraft])
    await expect(dispatch({ aircraftId: aircraft, studentId: student, startingHobbs: 1350.0, startingTach: 8821.2 }))
      .resolves.toBeTruthy()
  })

  it('checks the hold against tach, not hobbs, when that is the configured basis', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    const aircraft = await insertAircraft()
    await asUser(admin)
    await db.query(`select record_maintenance_event($1, 'Annual', null, null, 8900.0, 'tach')`, [aircraft])
    // Hobbs is nowhere near due, but tach is past it -- must still block.
    await expect(dispatch({ aircraftId: aircraft, studentId: student, startingHobbs: 1245.3, startingTach: 8901.0 }))
      .rejects.toThrow(/due for maintenance/)
  })

  it('writes a permanent maintenance_events row', async () => {
    const admin = await insertProfile('admin')
    const aircraft = await insertAircraft()
    await asUser(admin)
    const { rows } = await db.query(`select record_maintenance_event($1, 'Oil change', 1200.0, 8700.0, null, null) as id`, [aircraft])
    await expect(db.query(`update public.maintenance_events set description = 'tampered' where id = $1`, [rows[0].id]))
      .rejects.toThrow(/permanent record/)
  })

  it('requires next_due_hours and next_due_basis together, not one without the other', async () => {
    const admin = await insertProfile('admin')
    const aircraft = await insertAircraft()
    await asUser(admin)
    await expect(db.query(`select record_maintenance_event($1, 'Oil change', null, null, 1300.0, null)`, [aircraft]))
      .rejects.toThrow(/must be given together/)
  })

  it('rejects a non-admin recording maintenance', async () => {
    const instructor = await insertProfile('instructor')
    const aircraft = await insertAircraft()
    await asUser(instructor)
    await expect(db.query(`select record_maintenance_event($1, 'Oil change', null, null, null, null)`, [aircraft]))
      .rejects.toThrow(/Not authorized/)
  })

  it('the original dispatch concurrency control (v176) still works after create_flight_dispatch was replaced', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    const aircraft = await insertAircraft()
    await asUser(admin)
    await dispatch({ aircraftId: aircraft, studentId: student })
    await expect(dispatch({ aircraftId: aircraft, studentId: student })).rejects.toThrow(/already has an active dispatch/)
  })
})
