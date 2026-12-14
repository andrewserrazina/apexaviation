// PAY01-R2 §5 -- real Postgres tests (pglite) for
// supabase-portal-schema-v185-external-payments.sql, against the full
// v176-v178+v180+v185 chain.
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
const V185 = read('portal/supabase-portal-schema-v185-external-payments.sql')
// v178's finalize_invoice()/create_draft_invoice() reference tax_rules
// (PAY01-R2 #11's server-side tax re-derivation).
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
async function asRole(role, userId) {
  await asUser(userId)
  await db.exec(`set role ${role}`)
}
async function resetRole() {
  await db.exec('reset role')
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
  await db.exec(V185)
  await db.query('grant usage on schema public, auth to authenticated, anon')
  await db.query('grant execute on function auth.uid(), public.is_admin(uuid) to authenticated, anon')
})

afterAll(async () => {
  if (db) await db.close()
})

describe('record_external_invoice_payment()', () => {
  it('marks a finalized invoice paid and writes a payments row with method/external_reference', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    const invoiceId = await createFinalizedInvoice(student, admin)

    await asUser(admin)
    const { rows } = await db.query(
      `select record_external_invoice_payment($1, 9750, 'check', 'CHK-1042', 'Dropped off at the front desk') as id`,
      [invoiceId]
    )
    expect(rows[0].id).toBeTruthy()

    const { rows: invRows } = await db.query(`select status from public.invoices where id = $1`, [invoiceId])
    expect(invRows[0].status).toBe('paid')

    const { rows: payRows } = await db.query(`select method, external_reference, amount_cents, status from public.payments where invoice_id = $1`, [invoiceId])
    expect(payRows[0]).toMatchObject({ method: 'check', external_reference: 'CHK-1042', amount_cents: 9750, status: 'succeeded' })
  })

  it('refuses to record against an invoice that is not finalized', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    await asUser(admin)
    const items = JSON.stringify([{ description: 'Flight instruction', amountCents: 9750, kind: 'flight_instruction' }])
    const { rows } = await db.query(`select create_draft_invoice($1, $2::jsonb) as id`, [student, items])
    await expect(
      db.query(`select record_external_invoice_payment($1, 9750, 'cash', 'RCPT-1', null)`, [rows[0].id])
    ).rejects.toThrow(/not a finalized, unpaid invoice/)
  })

  it('refuses to record against an already-paid invoice', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    const invoiceId = await createFinalizedInvoice(student, admin)
    await asUser(admin)
    await db.query(`select record_external_invoice_payment($1, 9750, 'cash', 'RCPT-1', null)`, [invoiceId])
    await expect(
      db.query(`select record_external_invoice_payment($1, 9750, 'cash', 'RCPT-2', null)`, [invoiceId])
    ).rejects.toThrow(/not a finalized, unpaid invoice/)
  })

  it('rejects method = stripe -- a Stripe payment is only ever recorded by the webhook', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    const invoiceId = await createFinalizedInvoice(student, admin)
    await asUser(admin)
    await expect(
      db.query(`select record_external_invoice_payment($1, 9750, 'stripe', 'whatever', null)`, [invoiceId])
    ).rejects.toThrow(/method must be cash, check, external_ach, or other/)
  })

  it('requires a non-empty external_reference', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    const invoiceId = await createFinalizedInvoice(student, admin)
    await asUser(admin)
    await expect(
      db.query(`select record_external_invoice_payment($1, 9750, 'cash', '   ', null)`, [invoiceId])
    ).rejects.toThrow(/external_reference/)
  })

  it('refuses a non-admin caller', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    const invoiceId = await createFinalizedInvoice(student, admin)
    await asRole('authenticated', student)
    await expect(
      db.query(`select record_external_invoice_payment($1, 9750, 'cash', 'RCPT-1', null)`, [invoiceId])
    ).rejects.toThrow(/Not authorized/)
    await resetRole()
  })

  it('the resulting payments row is still immutable (payments_guard_immutability, v180, is unaffected)', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    const invoiceId = await createFinalizedInvoice(student, admin)
    await asUser(admin)
    const { rows } = await db.query(`select record_external_invoice_payment($1, 9750, 'cash', 'RCPT-1', null) as id`, [invoiceId])
    await expect(db.query(`update public.payments set amount_cents = 1 where id = $1`, [rows[0].id])).rejects.toThrow(/permanent record/)
  })
})

describe('payments.stripe_payment_intent_id: now nullable, still unique when present', () => {
  it('allows two external payments (no stripe_payment_intent_id) without colliding', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    const invoiceA = await createFinalizedInvoice(student, admin)
    const invoiceB = await createFinalizedInvoice(student, admin)
    await asUser(admin)
    await expect(db.query(`select record_external_invoice_payment($1, 9750, 'cash', 'RCPT-A', null)`, [invoiceA])).resolves.not.toThrow()
    await expect(db.query(`select record_external_invoice_payment($1, 9750, 'cash', 'RCPT-B', null)`, [invoiceB])).resolves.not.toThrow()
  })

  it('still rejects two Stripe payments with the same stripe_payment_intent_id', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    const invoiceId = await createFinalizedInvoice(student, admin)
    await db.query(`select record_invoice_payment($1, 'pi_dup', 9750, null)`, [invoiceId])
    const invoiceId2 = await createFinalizedInvoice(student, admin)
    await expect(
      db.query(`insert into public.payments (invoice_id, stripe_payment_intent_id, amount_cents, status) values ($1, 'pi_dup', 9750, 'succeeded')`, [invoiceId2])
    ).rejects.toThrow()
  })
})
