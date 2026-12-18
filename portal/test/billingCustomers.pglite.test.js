// PAY01-D -- real Postgres tests (pglite) for
// supabase-portal-schema-v179-billing-customers.sql.
import { describe, it, expect, beforeEach, afterAll } from 'vitest'
import { PGlite } from '@electric-sql/pglite'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const V179 = readFileSync(path.join(REPO_ROOT, 'portal/supabase-portal-schema-v179-billing-customers.sql'), 'utf8')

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

beforeEach(async () => {
  db = new PGlite({ extensions: { pgcrypto } })
  await db.exec(BOOTSTRAP_SQL)
  await db.exec(V179)
})

afterAll(async () => {
  if (db) await db.close()
})

describe('billing_customers / payment_methods: structural constraints', () => {
  it('a profile can have at most one billing_customers row (unique profile_id)', async () => {
    const student = await insertProfile('student')
    await db.query(`insert into public.billing_customers (profile_id, stripe_customer_id) values ($1, 'cus_1')`, [student])
    await expect(db.query(`insert into public.billing_customers (profile_id, stripe_customer_id) values ($1, 'cus_2')`, [student]))
      .rejects.toThrow()
  })

  it('two different profiles cannot share the same stripe_customer_id', async () => {
    const s1 = await insertProfile('student')
    const s2 = await insertProfile('student')
    await db.query(`insert into public.billing_customers (profile_id, stripe_customer_id) values ($1, 'cus_shared')`, [s1])
    await expect(db.query(`insert into public.billing_customers (profile_id, stripe_customer_id) values ($1, 'cus_shared')`, [s2]))
      .rejects.toThrow()
  })

  it('at most one active default payment method per profile', async () => {
    const student = await insertProfile('student')
    await db.query(`insert into public.payment_methods (profile_id, stripe_payment_method_id, type, is_default) values ($1, 'pm_1', 'card', true)`, [student])
    await expect(db.query(`insert into public.payment_methods (profile_id, stripe_payment_method_id, type, is_default) values ($1, 'pm_2', 'card', true)`, [student]))
      .rejects.toThrow()
  })

  it('a second default is fine once the first is detached (partial index only covers active rows)', async () => {
    const student = await insertProfile('student')
    const { rows } = await db.query(`insert into public.payment_methods (profile_id, stripe_payment_method_id, type, is_default) values ($1, 'pm_1', 'card', true) returning id`, [student])
    await asUser(student)
    await db.query(`select detach_payment_method($1)`, [rows[0].id])
    await expect(db.query(`insert into public.payment_methods (profile_id, stripe_payment_method_id, type, is_default) values ($1, 'pm_2', 'card', true)`, [student]))
      .resolves.not.toThrow()
  })

  it('rejects a payment method type outside card/us_bank_account', async () => {
    const student = await insertProfile('student')
    await expect(db.query(`insert into public.payment_methods (profile_id, stripe_payment_method_id, type) values ($1, 'pm_1', 'bitcoin')`, [student]))
      .rejects.toThrow()
  })
})

describe('detach_payment_method()', () => {
  it('a student can detach their own payment method, marking it detached without deleting the row', async () => {
    const student = await insertProfile('student')
    await asUser(student)
    const { rows } = await db.query(`insert into public.payment_methods (profile_id, stripe_payment_method_id, type, is_default) values ($1, 'pm_1', 'card', true) returning id`, [student])
    await db.query(`select detach_payment_method($1)`, [rows[0].id])
    const { rows: after } = await db.query(`select status, is_default, detached_at from public.payment_methods where id = $1`, [rows[0].id])
    expect(after[0].status).toBe('detached')
    expect(after[0].is_default).toBe(false)
    expect(after[0].detached_at).toBeTruthy()
  })

  it('rejects a student detaching someone else\'s payment method', async () => {
    const student = await insertProfile('student')
    const other = await insertProfile('student')
    const { rows } = await db.query(`insert into public.payment_methods (profile_id, stripe_payment_method_id, type) values ($1, 'pm_1', 'card') returning id`, [student])
    await asUser(other)
    await expect(db.query(`select detach_payment_method($1)`, [rows[0].id])).rejects.toThrow(/Not authorized/)
  })

  it('an admin can detach any payment method', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    const { rows } = await db.query(`insert into public.payment_methods (profile_id, stripe_payment_method_id, type) values ($1, 'pm_1', 'card') returning id`, [student])
    await asUser(admin)
    await expect(db.query(`select detach_payment_method($1)`, [rows[0].id])).resolves.not.toThrow()
  })

  it('PAY01-R2 #10: rejects an anonymous (unauthenticated) caller, not just a different student', async () => {
    // Regression for a real bug found during the independent security
    // review: `v_pm.profile_id <> auth.uid()` is null-unsafe -- for an
    // anonymous caller auth.uid() is null, "<>" against null is null
    // (not true), and PL/pgSQL treats `if null then` as false, so the
    // authorization check was silently skipped entirely and any
    // unauthenticated caller who knew a payment_method_id could detach
    // it. Confirmed live against a real isolated Supabase stack (an
    // anon REST call returned 204 success) before the fix below
    // (`is distinct from`, which is null-safe).
    const student = await insertProfile('student')
    const { rows } = await db.query(`insert into public.payment_methods (profile_id, stripe_payment_method_id, type) values ($1, 'pm_1', 'card') returning id`, [student])
    await asUser(null)
    await expect(db.query(`select detach_payment_method($1)`, [rows[0].id])).rejects.toThrow(/Not authorized/)
    const { rows: after } = await db.query(`select status from public.payment_methods where id = $1`, [rows[0].id])
    expect(after[0].status).toBe('active')
  })

  it('detaching an already-detached method is a no-op, not an error', async () => {
    const student = await insertProfile('student')
    await asUser(student)
    const { rows } = await db.query(`insert into public.payment_methods (profile_id, stripe_payment_method_id, type) values ($1, 'pm_1', 'card') returning id`, [student])
    await db.query(`select detach_payment_method($1)`, [rows[0].id])
    await expect(db.query(`select detach_payment_method($1)`, [rows[0].id])).resolves.not.toThrow()
  })
})
