// PAY01-E -- real Postgres tests (pglite) for
// supabase-portal-schema-v180-payment-collection.sql, against the full
// v176-v178+v180 chain (a finalized invoice is the real precondition
// for collecting payment on it).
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
const V180 = read('portal/supabase-portal-schema-v180-payment-collection.sql')
// v178's finalize_invoice()/create_draft_invoice() reference tax_rules
// (PAY01-R2 #11's server-side tax re-derivation), so this bootstrap
// needs it even though these tests are otherwise about payments only.
const V184 = read('portal/supabase-portal-schema-v184-billing-rates-tax-rules.sql')

const BOOTSTRAP_SQL = `
  create extension if not exists pgcrypto;
  do $$ begin
    if not exists (select 1 from pg_roles where rolname = 'authenticated') then
      create role authenticated;
    end if;
    if not exists (select 1 from pg_roles where rolname = 'anon') then
      create role anon;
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
async function createFinalizedInvoice(student, admin) {
  await asUser(admin)
  const items = JSON.stringify([{ description: 'Flight instruction', amountCents: 9750, kind: 'flight_instruction' }])
  const { rows } = await db.query(`select create_draft_invoice($1, $2::jsonb) as id`, [student, items])
  await db.query(`select finalize_invoice($1)`, [rows[0].id])
  return rows[0].id
}

beforeEach(async () => {
  db = new PGlite({ extensions: { pgcrypto } })
  await db.exec(BOOTSTRAP_SQL)
  await db.exec(V176)
  await db.exec(V177)
  await db.exec(V178)
  await db.exec(V184)
  await db.exec(V180)
})

afterAll(async () => {
  if (db) await db.close()
})

describe('record_invoice_payment(): marks a finalized invoice paid, atomically', () => {
  it('marks the invoice paid and writes a succeeded payments row', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    const invoiceId = await createFinalizedInvoice(student, admin)

    await db.query(`select record_invoice_payment($1, 'pi_123', 9750, 300)`, [invoiceId])

    const { rows: invRows } = await db.query(`select status, stripe_payment_intent_id from public.invoices where id = $1`, [invoiceId])
    expect(invRows[0].status).toBe('paid')
    expect(invRows[0].stripe_payment_intent_id).toBe('pi_123')

    const { rows: payRows } = await db.query(`select amount_cents, stripe_fee_cents, net_cents, status from public.payments where invoice_id = $1`, [invoiceId])
    expect(payRows).toHaveLength(1)
    expect(payRows[0].amount_cents).toBe(9750)
    expect(payRows[0].stripe_fee_cents).toBe(300)
    expect(payRows[0].net_cents).toBe(9450)
    expect(payRows[0].status).toBe('succeeded')
  })

  it('is a no-op, not an error, when the invoice is already paid (a retried webhook delivery)', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    const invoiceId = await createFinalizedInvoice(student, admin)
    await db.query(`select record_invoice_payment($1, 'pi_123', 9750, null)`, [invoiceId])
    await expect(db.query(`select record_invoice_payment($1, 'pi_123', 9750, null)`, [invoiceId])).resolves.not.toThrow()
    const { rows } = await db.query(`select count(*) from public.payments where invoice_id = $1`, [invoiceId])
    expect(Number(rows[0].count)).toBe(1) // not double-recorded
  })

  it('two different PaymentIntents racing for the same invoice: only the first actually marks it paid and records a payment', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    const invoiceId = await createFinalizedInvoice(student, admin)
    await db.query(`select record_invoice_payment($1, 'pi_first', 9750, null)`, [invoiceId])
    await db.query(`select record_invoice_payment($1, 'pi_second', 9750, null)`, [invoiceId]) // the legacy flow's own second attempt, or a true race
    const { rows: invRows } = await db.query(`select stripe_payment_intent_id from public.invoices where id = $1`, [invoiceId])
    expect(invRows[0].stripe_payment_intent_id).toBe('pi_first')
    const { rows: payRows } = await db.query(`select stripe_payment_intent_id from public.payments where invoice_id = $1`, [invoiceId])
    expect(payRows).toHaveLength(1)
    expect(payRows[0].stripe_payment_intent_id).toBe('pi_first')
  })

  it('refuses to mark an invoice paid for the wrong amount, instead of silently accepting it', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    const invoiceId = await createFinalizedInvoice(student, admin)
    await expect(db.query(`select record_invoice_payment($1, 'pi_123', 100, null)`, [invoiceId]))
      .rejects.toThrow(/refusing to mark it paid/)
    const { rows } = await db.query(`select status from public.invoices where id = $1`, [invoiceId])
    expect(rows[0].status).toBe('unpaid') // left untouched, not partially applied
  })

  it('rejects a non-positive amount outright', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    const invoiceId = await createFinalizedInvoice(student, admin)
    await expect(db.query(`select record_invoice_payment($1, 'pi_123', 0, null)`, [invoiceId])).rejects.toThrow(/must be positive/)
  })

  it('a payments row is immutable -- not even an admin can edit or delete it', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    const invoiceId = await createFinalizedInvoice(student, admin)
    await db.query(`select record_invoice_payment($1, 'pi_123', 9750, null)`, [invoiceId])
    const { rows } = await db.query(`select id from public.payments where invoice_id = $1`, [invoiceId])
    await expect(db.query(`update public.payments set amount_cents = 1 where id = $1`, [rows[0].id]))
      .rejects.toThrow(/permanent record/)
    await expect(db.query(`delete from public.payments where id = $1`, [rows[0].id]))
      .rejects.toThrow(/permanent record/)
  })

  it('EXECUTE is explicitly revoked from authenticated and anon -- this project grants it by default on every new function, so the absence of a GRANT alone would NOT have blocked this', async () => {
    const { rows } = await db.query(`
      select
        has_function_privilege('authenticated', 'public.record_invoice_payment(uuid, text, integer, integer)', 'execute') as authenticated_can_execute,
        has_function_privilege('anon', 'public.record_invoice_payment(uuid, text, integer, integer)', 'execute') as anon_can_execute
    `)
    expect(rows[0].authenticated_can_execute).toBe(false)
    expect(rows[0].anon_can_execute).toBe(false)
  })
})

describe('record_invoice_payment_failure(): durable record, invoice left untouched', () => {
  it('records a failed attempt without changing the invoice\'s status', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    const invoiceId = await createFinalizedInvoice(student, admin)
    await db.query(`select record_invoice_payment_failure($1, 'pi_failed', 9750, 'card_declined')`, [invoiceId])
    const { rows: invRows } = await db.query(`select status from public.invoices where id = $1`, [invoiceId])
    expect(invRows[0].status).toBe('unpaid')
    const { rows: payRows } = await db.query(`select status, failure_reason from public.payments where invoice_id = $1`, [invoiceId])
    expect(payRows[0].status).toBe('failed')
    expect(payRows[0].failure_reason).toBe('card_declined')
  })

  it('a retried failure event for the same PaymentIntent does not duplicate the row', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    const invoiceId = await createFinalizedInvoice(student, admin)
    await db.query(`select record_invoice_payment_failure($1, 'pi_failed', 9750, 'card_declined')`, [invoiceId])
    await db.query(`select record_invoice_payment_failure($1, 'pi_failed', 9750, 'card_declined')`, [invoiceId])
    const { rows } = await db.query(`select count(*) from public.payments where invoice_id = $1`, [invoiceId])
    expect(Number(rows[0].count)).toBe(1)
  })

  it('EXECUTE is explicitly revoked from authenticated and anon here too', async () => {
    const { rows } = await db.query(`
      select
        has_function_privilege('authenticated', 'public.record_invoice_payment_failure(uuid, text, integer, text)', 'execute') as authenticated_can_execute,
        has_function_privilege('anon', 'public.record_invoice_payment_failure(uuid, text, integer, text)', 'execute') as anon_can_execute
    `)
    expect(rows[0].authenticated_can_execute).toBe(false)
    expect(rows[0].anon_can_execute).toBe(false)
  })
})
