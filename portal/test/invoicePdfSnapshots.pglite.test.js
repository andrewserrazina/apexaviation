// PAY01-R2 #3 -- real Postgres tests (pglite) for
// supabase-portal-schema-v183-invoice-pdf-snapshots.sql, against the
// full v176-v178+v180+v183 chain (a finalized invoice and a succeeded
// payment are the real preconditions for an invoice/receipt snapshot).
//
// RLS is exercised for real via SET ROLE to the non-bypassrls
// 'authenticated'/'anon' roles plus the existing auth.uid() GUC shim --
// the same methodology adopted in pay01WebhookIsolation.pglite.test.js
// after confirming experimentally that pglite enforces real row
// security this way, matching how PostgREST connects in production.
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
const V183 = read('portal/supabase-portal-schema-v183-invoice-pdf-snapshots.sql')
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

  grant usage on schema public to authenticated, anon;
  grant usage on schema auth to authenticated, anon;
  grant execute on function auth.uid() to authenticated, anon;
  grant execute on function public.is_admin(uuid) to authenticated, anon;
  grant select on public.profiles, public.invoices, public.invoice_line_items to authenticated, anon;
`

let db

async function asUser(userId) {
  await db.query(`select set_config('pay01_test.current_user', $1, false)`, [userId ?? ''])
}
async function asRole(role, userId) {
  await db.query(`select set_config('pay01_test.current_user', $1, false)`, [userId ?? ''])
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
async function recordSuccessfulPayment(invoiceId, stripeId = 'pi_123') {
  await db.query(`select record_invoice_payment($1, $2, 9750, 300)`, [invoiceId, stripeId])
  const { rows } = await db.query(`select id from public.payments where invoice_id = $1`, [invoiceId])
  return rows[0].id
}
async function insertSnapshot({ invoiceId, kind, paymentId = null }) {
  return db.query(
    `insert into public.invoice_pdf_snapshots (invoice_id, kind, payment_id, pdf_bytes, byte_length, sha256)
     values ($1, $2, $3, '\\x255044462d'::bytea, 5, 'deadbeef') returning id`,
    [invoiceId, kind, paymentId]
  )
}

beforeEach(async () => {
  db = new PGlite({ extensions: { pgcrypto } })
  await db.exec(BOOTSTRAP_SQL)
  await db.exec(V176)
  await db.exec(V177)
  await db.exec(V178)
  await db.exec(V184)
  await db.exec(V180)
  await db.exec(V183)
  // Mirrors the production default-ACL finding this migration's own
  // header documents: a freshly created table is NOT automatically
  // grant-free in Supabase (anon/authenticated already have it there),
  // but pglite has no such default ACL configured, so the grant is
  // made explicit here to model that starting condition faithfully --
  // RLS (tested below) is what actually has to do the restricting.
  await db.query('grant select on public.invoice_pdf_snapshots to authenticated, anon')
})

afterAll(async () => {
  if (db) await db.close()
})

describe('invoice_pdf_snapshots: write-time source-state guard', () => {
  it('refuses an invoice-kind snapshot for a draft invoice', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    await asUser(admin)
    const items = JSON.stringify([{ description: 'Flight instruction', amountCents: 9750, kind: 'flight_instruction' }])
    const { rows } = await db.query(`select create_draft_invoice($1, $2::jsonb) as id`, [student, items])
    await expect(insertSnapshot({ invoiceId: rows[0].id, kind: 'invoice' })).rejects.toThrow(/is not finalized/)
  })

  it('accepts an invoice-kind snapshot for a finalized invoice', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    const invoiceId = await createFinalizedInvoice(student, admin)
    await expect(insertSnapshot({ invoiceId, kind: 'invoice' })).resolves.not.toThrow()
  })

  it('refuses a receipt-kind snapshot with no payment_id', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    const invoiceId = await createFinalizedInvoice(student, admin)
    await expect(insertSnapshot({ invoiceId, kind: 'receipt' })).rejects.toThrow()
  })

  it('refuses a receipt-kind snapshot for a payment that has not succeeded', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    const invoiceId = await createFinalizedInvoice(student, admin)
    const { rows } = await db.query(
      `insert into public.payments (invoice_id, stripe_payment_intent_id, amount_cents, status, failure_reason)
       values ($1, 'pi_failed', 9750, 'failed', 'card_declined') returning id`,
      [invoiceId]
    )
    await expect(insertSnapshot({ invoiceId, kind: 'receipt', paymentId: rows[0].id })).rejects.toThrow(/has not succeeded/)
  })

  it('accepts a receipt-kind snapshot for a succeeded payment on the matching invoice', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    const invoiceId = await createFinalizedInvoice(student, admin)
    const paymentId = await recordSuccessfulPayment(invoiceId)
    await expect(insertSnapshot({ invoiceId, kind: 'receipt', paymentId })).resolves.not.toThrow()
  })

  it('refuses a receipt-kind snapshot whose payment belongs to a different invoice', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    const invoiceA = await createFinalizedInvoice(student, admin)
    const invoiceB = await createFinalizedInvoice(student, admin)
    const paymentId = await recordSuccessfulPayment(invoiceA)
    await expect(insertSnapshot({ invoiceId: invoiceB, kind: 'receipt', paymentId })).rejects.toThrow(/does not belong to invoice/)
  })

  it('refuses a second invoice-kind snapshot for the same invoice', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    const invoiceId = await createFinalizedInvoice(student, admin)
    await insertSnapshot({ invoiceId, kind: 'invoice' })
    await expect(insertSnapshot({ invoiceId, kind: 'invoice' })).rejects.toThrow()
  })
})

describe('invoice_pdf_snapshots: permanent record', () => {
  it('cannot be updated once written', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    const invoiceId = await createFinalizedInvoice(student, admin)
    const { rows } = await insertSnapshot({ invoiceId, kind: 'invoice' })
    await expect(db.query(`update public.invoice_pdf_snapshots set sha256 = 'tampered' where id = $1`, [rows[0].id]))
      .rejects.toThrow(/permanent record/)
  })

  it('cannot be deleted once written', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    const invoiceId = await createFinalizedInvoice(student, admin)
    const { rows } = await insertSnapshot({ invoiceId, kind: 'invoice' })
    await expect(db.query(`delete from public.invoice_pdf_snapshots where id = $1`, [rows[0].id]))
      .rejects.toThrow(/permanent record/)
  })
})

describe('invoice_pdf_snapshots RLS, enforced for real via SET ROLE', () => {
  it('the owning student can read their own finalized invoice snapshot', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    const invoiceId = await createFinalizedInvoice(student, admin)
    await insertSnapshot({ invoiceId, kind: 'invoice' })

    await asRole('authenticated', student)
    const { rows } = await db.query(`select * from public.invoice_pdf_snapshots where invoice_id = $1`, [invoiceId])
    expect(rows).toHaveLength(1)
    await resetRole()
  })

  it('a different student cannot read it', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    const otherStudent = await insertProfile('student')
    const invoiceId = await createFinalizedInvoice(student, admin)
    await insertSnapshot({ invoiceId, kind: 'invoice' })

    await asRole('authenticated', otherStudent)
    const { rows } = await db.query(`select * from public.invoice_pdf_snapshots where invoice_id = $1`, [invoiceId])
    expect(rows).toHaveLength(0)
    await resetRole()
  })

  it('an anonymous caller cannot read it', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    const invoiceId = await createFinalizedInvoice(student, admin)
    await insertSnapshot({ invoiceId, kind: 'invoice' })

    await asRole('anon', null)
    const { rows } = await db.query(`select * from public.invoice_pdf_snapshots where invoice_id = $1`, [invoiceId])
    expect(rows).toHaveLength(0)
    await resetRole()
  })

  it('an admin can read any snapshot', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    const invoiceId = await createFinalizedInvoice(student, admin)
    await insertSnapshot({ invoiceId, kind: 'invoice' })

    await asRole('authenticated', admin)
    const { rows } = await db.query(`select * from public.invoice_pdf_snapshots where invoice_id = $1`, [invoiceId])
    expect(rows).toHaveLength(1)
    await resetRole()
  })

  it('no authenticated or anonymous caller can write a row, regardless of RLS select policies', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    const invoiceId = await createFinalizedInvoice(student, admin)

    await asRole('authenticated', student)
    await expect(insertSnapshot({ invoiceId, kind: 'invoice' })).rejects.toThrow()
    await resetRole()

    await asRole('authenticated', admin)
    await expect(insertSnapshot({ invoiceId, kind: 'invoice' })).rejects.toThrow()
    await resetRole()
  })
})
