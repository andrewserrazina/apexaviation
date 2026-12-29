import { describe, expect, it } from 'vitest'
import { PGlite } from '@electric-sql/pglite'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'
import { readFileSync } from 'node:fs'
import path from 'node:path'

const PORTAL = path.resolve('.')
const read = (file) => readFileSync(path.join(PORTAL, file), 'utf8')
const migration = read('supabase-portal-schema-v202-membership-analytics-remediation.sql')

async function dbForMigration() {
  const db = new PGlite({ extensions: { pgcrypto } })
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role;
    create schema auth;
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('test.user', true), '')::uuid
    $$;
    create function auth.role() returns text language sql stable as $$
      select coalesce(nullif(current_setting('test.role', true), ''), 'anon')
    $$;
    create table public.profiles (
      id uuid primary key,
      role text not null default 'student'
    );
    create function public.is_admin(p uuid) returns boolean language sql stable as $$
      select exists (select 1 from public.profiles where id = p and role = 'admin')
    $$;
    create table public.member_subscriptions (
      id uuid primary key default gen_random_uuid(), profile_id uuid not null,
      status text not null, created_at timestamptz not null default now(),
      updated_at timestamptz not null default now(), current_period_end timestamptz,
      cancel_at_period_end boolean not null default false
    );
    create table public.verified_purchases (
      uid text, product text, amount_cents bigint, paid_at timestamptz
    );
    create table public.portal_question_progress (
      profile_id uuid, updated_at timestamptz, answered_count integer default 0, completed boolean default false
    );
    create table public.portal_scenario_progress (
      profile_id uuid, updated_at timestamptz, completed boolean default false
    );
    create table public.portal_practice_attempts (profile_id uuid, started_at timestamptz);
    create table public.ai_dpe_sessions (profile_id uuid, started_at timestamptz);
  `)
  await db.exec(migration)
  return db
}

const asAdmin = async (db, id) => {
  await db.exec(`select set_config('test.role', 'authenticated', false), set_config('test.user', '${id}', false)`)
}
const asService = async (db) => {
  await db.exec("select set_config('test.role', 'service_role', false), set_config('test.user', '', false)")
}

describe('v202 DB-backed authorization, isolation, and aggregate behavior', () => {
  it('rejects anonymous and non-admin report access, while an admin receives only aggregates', async () => {
    const db = await dbForMigration()
    const admin = '00000000-0000-0000-0000-000000000001'
    const student = '00000000-0000-0000-0000-000000000002'
    await db.query('insert into public.profiles (id, role) values ($1, $2), ($3, $4)', [admin, 'admin', student, 'student'])
    await expect(db.query('select public.get_membership_analytics_v202($1, $2)', ['2026-01-01', '2026-02-01'])).rejects.toThrow(/admin authorization/i)
    await asAdmin(db, student)
    await expect(db.query('select public.get_membership_analytics_v202($1, $2)', ['2026-01-01', '2026-02-01'])).rejects.toThrow(/admin authorization/i)
    await asAdmin(db, admin)
    const result = await db.query('select public.get_membership_analytics_v202($1, $2) as report', ['2026-01-01', '2026-02-01'])
    expect(result.rows[0].report).toMatchObject({ enabled: false, privacy_mode: 'count_only' })
    expect(JSON.stringify(result.rows[0].report)).not.toMatch(new RegExp(`${admin}|${student}|profile_id|email`, 'i'))
    await db.close()
  })

  it('allows only service_role event writes and deduplicates keys', async () => {
    const db = await dbForMigration()
    await asAdmin(db, '00000000-0000-0000-0000-000000000001')
    await expect(db.query("select public.record_membership_analytics_event('acq-1', 'acquisition')")).rejects.toThrow(/server-only/i)
    await asService(db)
    const first = await db.query("select public.record_membership_analytics_event('acq-1', 'acquisition', '2026-01-10') as inserted")
    const second = await db.query("select public.record_membership_analytics_event('acq-1', 'acquisition', '2026-01-11') as inserted")
    expect(first.rows[0].inserted).toBe(true)
    expect(second.rows[0].inserted).toBe(false)
    const count = await db.query('select count(*)::int as n from public.membership_analytics_events')
    expect(count.rows[0].n).toBe(1)
    await db.close()
  })

  it('counts only verified membership purchases, not client events, and keeps accounts cross-isolated', async () => {
    const db = await dbForMigration()
    const admin = '00000000-0000-0000-0000-000000000001'
    const other = '00000000-0000-0000-0000-000000000002'
    await db.query('insert into public.profiles (id, role) values ($1, $2)', [admin, 'admin'])
    await db.query(`insert into public.member_subscriptions (profile_id, status, created_at, updated_at, current_period_end)
      values ($1, 'active', '2026-01-02', '2026-01-02', '2026-02-02'),
             ($2, 'active', '2026-01-02', '2026-01-02', '2026-02-02')`, [admin, other])
    await db.query(`insert into public.verified_purchases (uid, product, amount_cents, paid_at)
      values ($1, 'membership_monthly', 1900, '2026-01-03'), ($2, 'mock_oral', 5000, '2026-01-03')`, [admin, other])
    await asService(db)
    await db.query("select public.record_membership_analytics_event('client-price', 'checkout_started', '2026-01-03')")
    await asAdmin(db, admin)
    const result = await db.query('select public.get_membership_analytics_v202($1, $2) as report', ['2026-01-01', '2026-02-01'])
    expect(result.rows[0].report.recurring_revenue_cents).toBe(1900)
    expect(result.rows[0].report.recurring_purchase_count).toBe(1)
    expect(result.rows[0].report.active_member_count).toBe(2)
    expect(result.rows[0].report.checkout_started_count).toBe(1)
    await db.close()
  })
})
