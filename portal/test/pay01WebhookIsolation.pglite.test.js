// PAY01-R2 #3 -- real Postgres test (pglite) for
// supabase-portal-schema-v182-pay01-webhook-isolation.sql: confirms
// pay01_webhook_events is a genuinely separate table from the Apex
// Advantage stripe_webhook_events (v3), not a shared row/namespace,
// and that only an admin can read it -- enforced as real RLS, not
// read off the policy's source text.
import { describe, it, expect, beforeEach, afterAll } from 'vitest'
import { PGlite } from '@electric-sql/pglite'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const V182 = readFileSync(path.join(REPO_ROOT, 'portal/supabase-portal-schema-v182-pay01-webhook-isolation.sql'), 'utf8')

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
    role text not null default 'student'
  );

  create or replace function public.is_admin(p_user_id uuid) returns boolean language sql stable as $$
    select exists (select 1 from public.profiles where id = p_user_id and role = 'admin')
  $$;

  -- A stand-in for the Apex Advantage table (v3) that this one must
  -- never share rows or a dedupe namespace with.
  create table public.stripe_webhook_events (
    event_id text primary key,
    event_type text not null,
    processed_at timestamptz not null default now()
  );

  grant usage on schema public to authenticated, anon;
  grant usage on schema auth to authenticated, anon;
  grant execute on function auth.uid() to authenticated, anon;
  grant execute on function public.is_admin(uuid) to authenticated, anon;
  grant select on public.profiles to authenticated, anon;
`

let db

// PGlite's single bootstrap connection runs as a superuser, which
// bypasses RLS entirely -- SET ROLE to a real, non-bypassrls role
// (plus the same set_config() GUC PostgREST sets from a verified JWT)
// is what makes RLS actually apply, exactly as it does in production.
// Confirmed experimentally before writing this: a cross-owner SELECT
// under 'authenticated' with a mismatched auth.uid() genuinely returns
// zero rows here, not merely "the policy text looks right."
async function asRole(role, userId) {
  await db.query(`select set_config('pay01_test.current_user', $1, false)`, [userId ?? ''])
  await db.exec(`set role ${role}`)
}
async function resetRole() {
  await db.exec('reset role')
}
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
  await db.exec(V182)
})

afterAll(async () => {
  if (db) await db.close()
})

describe('pay01_webhook_events: its own table, its own namespace', () => {
  it('an event_id can exist in both tables independently -- they do not share a primary-key space', async () => {
    await db.query(`insert into public.stripe_webhook_events (event_id, event_type) values ('evt_shared', 'checkout.session.completed')`)
    await expect(
      db.query(`insert into public.pay01_webhook_events (event_id, event_type) values ('evt_shared', 'payment_intent.succeeded')`)
    ).resolves.not.toThrow()
    const { rows } = await db.query(`select event_type from public.pay01_webhook_events where event_id = 'evt_shared'`)
    expect(rows[0].event_type).toBe('payment_intent.succeeded')
  })

  it('rejects a duplicate event_id within its own table -- same idempotency guarantee as the Apex Advantage table', async () => {
    await db.query(`insert into public.pay01_webhook_events (event_id, event_type) values ('evt_1', 'payment_intent.succeeded')`)
    await expect(
      db.query(`insert into public.pay01_webhook_events (event_id, event_type) values ('evt_1', 'payment_intent.succeeded')`)
    ).rejects.toThrow()
  })

  it('defaults to status processing with attempt_count 1', async () => {
    const { rows } = await db.query(`insert into public.pay01_webhook_events (event_id, event_type) values ('evt_1', 'payment_intent.succeeded') returning status, attempt_count`)
    expect(rows[0].status).toBe('processing')
    expect(rows[0].attempt_count).toBe(1)
  })

  it('rejects a status outside the known set', async () => {
    await expect(
      db.query(`insert into public.pay01_webhook_events (event_id, event_type, status) values ('evt_1', 'x', 'bogus')`)
    ).rejects.toThrow()
  })
})

describe('pay01_webhook_events RLS, enforced for real via SET ROLE', () => {
  it('a student cannot read the PAY01 webhook event log at all', async () => {
    await db.query(`grant select on public.pay01_webhook_events to authenticated, anon`)
    const student = await insertProfile('student')
    await db.query(`insert into public.pay01_webhook_events (event_id, event_type) values ('evt_1', 'payment_intent.succeeded')`)

    await asRole('authenticated', student)
    const { rows } = await db.query(`select * from public.pay01_webhook_events`)
    expect(rows).toHaveLength(0)
    await resetRole()
  })

  it('an anonymous caller (no auth.uid() at all) cannot read it either', async () => {
    await db.query(`grant select on public.pay01_webhook_events to authenticated, anon`)
    await db.query(`insert into public.pay01_webhook_events (event_id, event_type) values ('evt_1', 'payment_intent.succeeded')`)

    await asRole('anon', null)
    const { rows } = await db.query(`select * from public.pay01_webhook_events`)
    expect(rows).toHaveLength(0)
    await resetRole()
  })

  it('an admin can read it', async () => {
    await db.query(`grant select on public.pay01_webhook_events to authenticated, anon`)
    const admin = await insertProfile('admin')
    await db.query(`insert into public.pay01_webhook_events (event_id, event_type) values ('evt_1', 'payment_intent.succeeded')`)

    await asRole('authenticated', admin)
    const { rows } = await db.query(`select * from public.pay01_webhook_events`)
    expect(rows).toHaveLength(1)
    await resetRole()
  })
})
