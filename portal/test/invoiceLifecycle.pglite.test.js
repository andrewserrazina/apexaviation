// PAY01 operational vertical slice -- real Postgres tests (pglite) for
// supabase-portal-schema-v177-ground-instruction-sessions.sql and
// supabase-portal-schema-v176/v178 (invoice draft/finalize/void
// lifecycle), executed in production migration order against the same
// kind of minimal bootstrap schema used by payDispatchConcurrency.
// pglite.test.js. The migration files' real text is executed verbatim,
// not reimplemented in JS.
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
const V178 = read('portal/supabase-portal-schema-v178-invoice-lifecycle.sql')
// v178's finalize_invoice()/create_draft_invoice() reference tax_rules
// (PAY01-R2 #11's server-side tax re-derivation).
const V184 = read('portal/supabase-portal-schema-v184-billing-rates-tax-rules.sql')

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

  create table public.invoices (
    id uuid primary key default gen_random_uuid(),
    student_id uuid references public.profiles(id),
    description text,
    amount_cents integer not null,
    status text not null default 'unpaid',
    issued_at timestamptz default now(),
    product text,
    stripe_session_id text
  );

  create table public.invoice_line_items (
    id uuid primary key default gen_random_uuid(),
    invoice_id uuid not null references public.invoices(id),
    description text not null,
    amount_cents integer not null,
    sort_order integer not null default 0,
    created_at timestamptz not null default now()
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

async function insertAircraft() {
  const { rows } = await db.query(`insert into public.aircraft (tail_number) values ('N3939K') returning id`)
  return rows[0].id
}

beforeEach(async () => {
  db = new PGlite({ extensions: { pgcrypto } })
  await db.exec(BOOTSTRAP_SQL)
  await db.exec(V176)
  await db.exec(V177)
  await db.exec(V178)
  await db.exec(V184)
})

afterAll(async () => {
  if (db) await db.close()
})

describe('record_ground_instruction_session(): standalone ground instruction', () => {
  it('allows an instructor to record a session and enqueues a billing_outbox row', async () => {
    const instructor = await insertProfile('instructor')
    const student = await insertProfile('student')
    await asUser(instructor)
    const { rows } = await db.query(
      `select record_ground_instruction_session($1, $2, 1.0) as id`, [student, instructor]
    )
    const id = rows[0].id
    expect(id).toBeTruthy()
    const { rows: outboxRows } = await db.query(`select * from public.billing_outbox where source_type = 'ground_instruction_session' and source_id = $1`, [id])
    expect(outboxRows).toHaveLength(1)
    expect(outboxRows[0].status).toBe('pending')
  })

  it('rejects a student recording their own session', async () => {
    const student = await insertProfile('student')
    await asUser(student)
    await expect(db.query(`select record_ground_instruction_session($1, $1, 1.0)`, [student])).rejects.toThrow(/Not authorized/)
  })

  it('rejects zero or negative hours', async () => {
    const instructor = await insertProfile('instructor')
    const student = await insertProfile('student')
    await asUser(instructor)
    await expect(db.query(`select record_ground_instruction_session($1, $2, 0)`, [student, instructor])).rejects.toThrow(/greater than zero/)
  })

  it('the recorded session is immutable -- not even an admin can UPDATE its hours', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    await asUser(admin)
    const { rows } = await db.query(`select record_ground_instruction_session($1, $2, 1.0) as id`, [student, admin])
    await expect(db.query(`update public.ground_instruction_sessions set hours = 5 where id = $1`, [rows[0].id]))
      .rejects.toThrow(/permanent record/)
  })

  it('void_ground_instruction_session() marks it void without deleting it, and requires a reason', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    await asUser(admin)
    const { rows } = await db.query(`select record_ground_instruction_session($1, $2, 1.0) as id`, [student, admin])
    const id = rows[0].id
    await expect(db.query(`select void_ground_instruction_session($1, '')`, [id])).rejects.toThrow(/reason is required/)
    await db.query(`select void_ground_instruction_session($1, 'Recorded against the wrong student')`, [id])
    const { rows: after } = await db.query(`select voided_at, void_reason, hours from public.ground_instruction_sessions where id = $1`, [id])
    expect(after[0].voided_at).toBeTruthy()
    expect(Number(after[0].hours)).toBe(1) // the record itself is untouched, only marked void
  })
})

describe('create_draft_invoice() / finalize_invoice() / void_invoice(): custom Apex-owned invoice lifecycle', () => {
  function lineItems() {
    return JSON.stringify([
      { description: 'Aircraft rental (hobbs)', amountCents: 26850, kind: 'aircraft_rental', quantityTenths: 15, rateCentsPerHour: 17900 },
      { description: 'Flight instruction', amountCents: 9750, kind: 'flight_instruction', quantityTenths: 15, rateCentsPerHour: 6500 },
      { description: 'Ground instruction', amountCents: 3250, kind: 'ground_instruction', quantityTenths: 5, rateCentsPerHour: 6500 },
    ])
  }

  it('creates a draft invoice from already-computed line items, totalling exactly $398.50 (the PAY01 acceptance case)', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    await asUser(admin)
    const { rows } = await db.query(`select create_draft_invoice($1, $2::jsonb) as id`, [student, lineItems()])
    const invoiceId = rows[0].id
    const { rows: invRows } = await db.query(`select amount_cents, invoice_status, status from public.invoices where id = $1`, [invoiceId])
    expect(invRows[0].amount_cents).toBe(39850)
    expect(invRows[0].invoice_status).toBe('draft')
    expect(invRows[0].status).toBe('unpaid')
    const { rows: liRows } = await db.query(`select kind, amount_cents, sort_order from public.invoice_line_items where invoice_id = $1 order by sort_order`, [invoiceId])
    expect(liRows).toHaveLength(3)
    expect(liRows[0].kind).toBe('aircraft_rental')
    expect(liRows.reduce((s, r) => s + r.amount_cents, 0)).toBe(39850)
  })

  it('rejects a non-admin creating an invoice', async () => {
    const instructor = await insertProfile('instructor')
    const student = await insertProfile('student')
    await asUser(instructor)
    await expect(db.query(`select create_draft_invoice($1, $2::jsonb)`, [student, lineItems()])).rejects.toThrow(/Not authorized/)
  })

  it('rejects an empty line-item array', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    await asUser(admin)
    await expect(db.query(`select create_draft_invoice($1, '[]'::jsonb)`, [student])).rejects.toThrow(/non-empty/)
  })

  it('rejects a line item missing amountCents', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    await asUser(admin)
    await expect(db.query(`select create_draft_invoice($1, '[{"description":"x"}]'::jsonb)`, [student])).rejects.toThrow(/requires description and amountCents/)
  })

  it('links a flight-dispatch source and closes out its billing_outbox row', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    const aircraft = await insertAircraft()
    await asUser(admin)
    const { rows: dispatchRows } = await db.query(
      `select create_flight_dispatch($1, $2, $3, 'rental', 1245.3, 8821.2, null, null, null, null) as id`,
      [aircraft, student, admin]
    )
    const dispatchId = dispatchRows[0].id
    await db.query(`select return_flight_dispatch($1, 1246.8, 8822.4, 1.5, 0.5, null, null, null)`, [dispatchId])

    const { rows } = await db.query(
      `select create_draft_invoice($1, $2::jsonb, null, $3) as id`, [student, lineItems(), dispatchId]
    )
    const invoiceId = rows[0].id
    const { rows: outboxRows } = await db.query(`select status, invoice_id from public.billing_outbox where source_type = 'flight_dispatch' and source_id = $1`, [dispatchId])
    expect(outboxRows[0].status).toBe('completed')
    expect(outboxRows[0].invoice_id).toBe(invoiceId)
  })

  it('finalize_invoice() assigns an invoice_number and freezes the invoice', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    await asUser(admin)
    const { rows } = await db.query(`select create_draft_invoice($1, $2::jsonb) as id`, [student, lineItems()])
    const invoiceId = rows[0].id
    await db.query(`select finalize_invoice($1)`, [invoiceId])
    const { rows: after } = await db.query(`select invoice_status, invoice_number, finalized_at, finalized_by from public.invoices where id = $1`, [invoiceId])
    expect(after[0].invoice_status).toBe('finalized')
    expect(after[0].invoice_number).toBeTruthy()
    expect(after[0].finalized_at).toBeTruthy()
    expect(after[0].finalized_by).toBe(admin)
  })

  it('two invoices finalized in sequence get distinct, increasing invoice numbers', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    await asUser(admin)
    const { rows: r1 } = await db.query(`select create_draft_invoice($1, $2::jsonb) as id`, [student, lineItems()])
    const { rows: r2 } = await db.query(`select create_draft_invoice($1, $2::jsonb) as id`, [student, lineItems()])
    await db.query(`select finalize_invoice($1)`, [r1[0].id])
    await db.query(`select finalize_invoice($1)`, [r2[0].id])
    const { rows: nums } = await db.query(`select invoice_number from public.invoices where id in ($1, $2) order by invoice_number`, [r1[0].id, r2[0].id])
    expect(nums[0].invoice_number).not.toBe(nums[1].invoice_number)
    expect(Number(nums[1].invoice_number)).toBeGreaterThan(Number(nums[0].invoice_number))
  })

  it('a finalized invoice cannot be edited directly -- the immutability trigger blocks it', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    await asUser(admin)
    const { rows } = await db.query(`select create_draft_invoice($1, $2::jsonb) as id`, [student, lineItems()])
    const invoiceId = rows[0].id
    await db.query(`select finalize_invoice($1)`, [invoiceId])
    await expect(db.query(`update public.invoices set amount_cents = 1 where id = $1`, [invoiceId]))
      .rejects.toThrow(/finalized and cannot be changed/)
  })

  it('a finalized invoice\'s line items cannot be edited either', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    await asUser(admin)
    const { rows } = await db.query(`select create_draft_invoice($1, $2::jsonb) as id`, [student, lineItems()])
    const invoiceId = rows[0].id
    await db.query(`select finalize_invoice($1)`, [invoiceId])
    const { rows: liRows } = await db.query(`select id from public.invoice_line_items where invoice_id = $1 limit 1`, [invoiceId])
    await expect(db.query(`update public.invoice_line_items set amount_cents = 1 where id = $1`, [liRows[0].id]))
      .rejects.toThrow(/cannot be changed/)
  })

  it('PAY01-R2 #10: a finalized invoice cannot be deleted directly either, not just edited', async () => {
    // Regression for a real gap found during the independent security
    // review: every other audit/ledger table this release touches
    // (invoice_line_items, payments, instructor_compensation_entries,
    // aircraft_meter_replacements, billing_rates, maintenance_events,
    // invoice_pdf_snapshots) guards both UPDATE and DELETE, but this
    // trigger only covered UPDATE -- so a finalized invoice (its own
    // line items already fully protected) could be deleted outright by
    // an admin or service_role direct call, with nothing but an
    // incidental foreign-key constraint (which only holds while line
    // items still exist) standing in the way.
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    await asUser(admin)
    const { rows } = await db.query(`select create_draft_invoice($1, $2::jsonb) as id`, [student, lineItems()])
    const invoiceId = rows[0].id
    await db.query(`select finalize_invoice($1)`, [invoiceId])
    await expect(db.query(`delete from public.invoices where id = $1`, [invoiceId]))
      .rejects.toThrow(/finalized and cannot be deleted/)
  })

  it('a void invoice cannot be deleted directly either', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    await asUser(admin)
    const { rows } = await db.query(`select create_draft_invoice($1, $2::jsonb) as id`, [student, lineItems()])
    const invoiceId = rows[0].id
    await db.query(`select void_invoice($1, 'test void')`, [invoiceId])
    await expect(db.query(`delete from public.invoices where id = $1`, [invoiceId]))
      .rejects.toThrow(/void and cannot be deleted/)
  })

  it('a draft invoice, with no lifecycle commitment yet, can still be deleted directly', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    await asUser(admin)
    const { rows } = await db.query(`select create_draft_invoice($1, $2::jsonb) as id`, [student, lineItems()])
    const invoiceId = rows[0].id
    // A draft invoice's line items reference it by FK, so delete them
    // first -- this test is only about the immutability trigger, not
    // the unrelated FK constraint.
    await db.query(`delete from public.invoice_line_items where invoice_id = $1`, [invoiceId])
    await expect(db.query(`delete from public.invoices where id = $1`, [invoiceId])).resolves.not.toThrow()
  })

  describe('PAY01-R2 #11: tax is re-derived server-side, never trusted from the client', () => {
    async function activateTaxRule(admin, classification, rateBasisPoints) {
      await asUser(admin)
      await db.query(
        `insert into public.tax_rules (classification, rate_basis_points, created_by, is_active) values ($1, $2, $3, true)`,
        [classification, rateBasisPoints, admin]
      )
    }

    it('rejects a submitted tax line item when no active, approved tax rule accounts for it', async () => {
      const admin = await insertProfile('admin')
      const student = await insertProfile('student')
      await asUser(admin)
      const items = JSON.parse(lineItems())
      items.push({ description: 'Sales tax', amountCents: 500, kind: 'tax' })
      await expect(db.query(`select create_draft_invoice($1, $2::jsonb)`, [student, JSON.stringify(items)]))
        .rejects.toThrow(/no active, approved tax rule accounts for it/)
    })

    it('accepts a tax line item that matches what an active, approved tax rule computes', async () => {
      const admin = await insertProfile('admin')
      const student = await insertProfile('student')
      await activateTaxRule(admin, 'flight_instruction', 825) // 8.25% of the $97.50 flight_instruction line = $8.04
      const items = JSON.parse(lineItems())
      items.push({ description: 'flight_instruction tax (8.25%)', amountCents: 804, kind: 'tax' })
      const { rows } = await db.query(`select create_draft_invoice($1, $2::jsonb) as id`, [student, JSON.stringify(items)])
      const { rows: inv } = await db.query(`select amount_cents from public.invoices where id = $1`, [rows[0].id])
      expect(inv[0].amount_cents).toBe(39850 + 804)
    })

    it('rejects a tax line item whose amount does not match the server-computed tax', async () => {
      const admin = await insertProfile('admin')
      const student = await insertProfile('student')
      await activateTaxRule(admin, 'flight_instruction', 825)
      const items = JSON.parse(lineItems())
      items.push({ description: 'flight_instruction tax', amountCents: 50000, kind: 'tax' }) // nowhere near 804
      await expect(db.query(`select create_draft_invoice($1, $2::jsonb)`, [student, JSON.stringify(items)]))
        .rejects.toThrow(/does not match the server-computed tax/)
    })

    it('finalize_invoice() blocks finalization when the backing tax rule was deactivated after the draft was created', async () => {
      const admin = await insertProfile('admin')
      const student = await insertProfile('student')
      await activateTaxRule(admin, 'flight_instruction', 825)
      const items = JSON.parse(lineItems())
      items.push({ description: 'flight_instruction tax', amountCents: 804, kind: 'tax' })
      const { rows } = await db.query(`select create_draft_invoice($1, $2::jsonb) as id`, [student, JSON.stringify(items)])
      const invoiceId = rows[0].id

      await db.query(`update public.tax_rules set is_active = false where classification = 'flight_instruction'`)

      await expect(db.query(`select finalize_invoice($1)`, [invoiceId]))
        .rejects.toThrow(/tax configuration changed since this draft was created/)
    })

    it('finalize_invoice() still succeeds when the backing tax rule is unchanged', async () => {
      const admin = await insertProfile('admin')
      const student = await insertProfile('student')
      await activateTaxRule(admin, 'flight_instruction', 825)
      const items = JSON.parse(lineItems())
      items.push({ description: 'flight_instruction tax', amountCents: 804, kind: 'tax' })
      const { rows } = await db.query(`select create_draft_invoice($1, $2::jsonb) as id`, [student, JSON.stringify(items)])
      await expect(db.query(`select finalize_invoice($1)`, [rows[0].id])).resolves.not.toThrow()
    })
  })

  it('cannot finalize an invoice twice', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    await asUser(admin)
    const { rows } = await db.query(`select create_draft_invoice($1, $2::jsonb) as id`, [student, lineItems()])
    const invoiceId = rows[0].id
    await db.query(`select finalize_invoice($1)`, [invoiceId])
    await expect(db.query(`select finalize_invoice($1)`, [invoiceId])).rejects.toThrow(/Only a draft invoice can be finalized/)
  })

  it('void_invoice() on a draft reopens its billing_outbox row for a fresh invoice attempt', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    const aircraft = await insertAircraft()
    await asUser(admin)
    const { rows: dispatchRows } = await db.query(
      `select create_flight_dispatch($1, $2, $3, 'rental', 1245.3, 8821.2, null, null, null, null) as id`,
      [aircraft, student, admin]
    )
    const dispatchId = dispatchRows[0].id
    await db.query(`select return_flight_dispatch($1, 1246.8, 8822.4, 1.5, 0.5, null, null, null)`, [dispatchId])
    const { rows } = await db.query(`select create_draft_invoice($1, $2::jsonb, null, $3) as id`, [student, lineItems(), dispatchId])
    const invoiceId = rows[0].id

    await db.query(`select void_invoice($1, 'Wrong rate used, redoing the draft')`, [invoiceId])
    const { rows: outboxRows } = await db.query(`select status, invoice_id from public.billing_outbox where source_type = 'flight_dispatch' and source_id = $1`, [dispatchId])
    expect(outboxRows[0].status).toBe('pending')
    expect(outboxRows[0].invoice_id).toBeNull()

    const { rows: second } = await db.query(`select create_draft_invoice($1, $2::jsonb, null, $3) as id`, [student, lineItems(), dispatchId])
    expect(second[0].id).not.toBe(invoiceId)
  })

  it('void_invoice() can void a finalized-but-unpaid invoice', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    await asUser(admin)
    const { rows } = await db.query(`select create_draft_invoice($1, $2::jsonb) as id`, [student, lineItems()])
    const invoiceId = rows[0].id
    await db.query(`select finalize_invoice($1)`, [invoiceId])
    await db.query(`select void_invoice($1, 'Student withdrew before payment')`, [invoiceId])
    const { rows: after } = await db.query(`select invoice_status from public.invoices where id = $1`, [invoiceId])
    expect(after[0].invoice_status).toBe('void')
  })

  it('void_invoice() refuses to void a paid invoice', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    await asUser(admin)
    const { rows } = await db.query(`select create_draft_invoice($1, $2::jsonb) as id`, [student, lineItems()])
    const invoiceId = rows[0].id
    await db.query(`select finalize_invoice($1)`, [invoiceId])
    await db.query(`update public.invoices set status = 'paid' where id = $1`, [invoiceId]) // simulating the webhook's own marking
    await expect(db.query(`select void_invoice($1, 'test')`, [invoiceId])).rejects.toThrow(/paid invoice cannot be voided/)
  })

  it('rejects linking an invoice to both a flight-dispatch and a ground-instruction source', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    const instructor = await insertProfile('instructor')
    const aircraft = await insertAircraft()
    await asUser(admin)
    const { rows: dispatchRows } = await db.query(
      `select create_flight_dispatch($1, $2, $3, 'rental', 1245.3, 8821.2, null, null, null, null) as id`,
      [aircraft, student, instructor]
    )
    const { rows: sessionRows } = await db.query(`select record_ground_instruction_session($1, $2, 1.0) as id`, [student, instructor])
    await expect(db.query(
      `select create_draft_invoice($1, $2::jsonb, null, $3, $4)`,
      [student, lineItems(), dispatchRows[0].id, sessionRows[0].id]
    )).rejects.toThrow(/at most one of/)
  })
})
