// AA-UX-003 (#404) -- real Postgres (pglite) regression tests for
// supabase-portal-schema-v187-analytics-events-ingestion-hardening.sql and
// its rollback. The pre-v187 state below mirrors what production returned
// on 2026-12-19 (pg_policies, role_table_grants, pg_indexes): the v39 table,
// the v39 "Anyone can log" / admin SELECT policies, the v146 purchase index
// and the Supabase-default grants.
import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest'
import { PGlite } from '@electric-sql/pglite'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const read = (rel) => readFileSync(path.join(REPO_ROOT, rel), 'utf8')
const V187 = read('portal/supabase-portal-schema-v187-analytics-events-ingestion-hardening.sql')
const V187_ROLLBACK = read('portal/supabase-portal-schema-v187-analytics-events-ingestion-hardening.rollback.sql')
const V187_VERIFY = read('portal/supabase-portal-schema-v187-analytics-events-ingestion-hardening.verify.sql')

const PRE_V187 = `
  create extension if not exists pgcrypto;
  do $$ begin
    if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon; end if;
    if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated; end if;
    if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role bypassrls; end if;
  end $$;
  create schema if not exists auth;
  -- Same body as Supabase's auth.uid(), so the verify script's PostgREST-style
  -- impersonation (SET ROLE + request.jwt.claims) works here unchanged.
  create or replace function auth.uid() returns uuid language sql stable as $$
    select coalesce(nullif(current_setting('request.jwt.claim.sub', true), ''),
                    (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub'))::uuid
  $$;

  create table public.profiles (
    id uuid primary key default gen_random_uuid(),
    role text not null default 'student',
    created_at timestamptz not null default now()
  );
  create or replace function public.is_staff() returns boolean language sql stable security definer
    set search_path = public, pg_temp as $$
    select exists (select 1 from public.profiles where id = auth.uid() and role in ('admin', 'instructor'));
  $$;

  create table public.analytics_events (
    id          uuid primary key default gen_random_uuid(),
    event_name  text not null,
    anon_id     text,
    profile_id  uuid references public.profiles(id),
    properties  jsonb not null default '{}'::jsonb,
    created_at  timestamptz not null default now()
  );
  alter table public.analytics_events enable row level security;
  create policy "Anyone can log an analytics event" on public.analytics_events for insert with check (true);
  create policy "Admins can view analytics events" on public.analytics_events for select
    using (exists (select 1 from public.profiles where id = auth.uid() and role = 'admin'));
  create unique index analytics_events_purchase_completed_session_unique
    on public.analytics_events (((properties->>'session_id')))
    where event_name = 'purchase_completed' and properties ? 'session_id';

  grant usage on schema public, auth to anon, authenticated, service_role;
  grant execute on function auth.uid(), public.is_staff() to anon, authenticated, service_role;
  grant select on public.profiles to authenticated; -- the v39 admin SELECT policy reads profiles
  grant select, insert, update, delete, truncate, references, trigger on public.analytics_events to anon, authenticated, service_role;
`

let db

async function as(role, uid = null) {
  await db.exec('reset role')
  await db.query(`select set_config('request.jwt.claims', $1, false)`, [uid ? JSON.stringify({ sub: uid, role }) : ''])
  if (role !== 'owner') await db.exec(`set role ${role}`)
}
async function profile(role = 'student', ageMinutes = 0) {
  await as('owner')
  const { rows } = await db.query(
    `insert into public.profiles (role, created_at) values ($1, now() - make_interval(mins => $2)) returning id`,
    [role, ageMinutes],
  )
  return rows[0].id
}
// Inserts like supabase-js .insert() (Prefer: return=minimal): no RETURNING,
// so no SELECT privilege is needed. Returns null on success or the error.
async function insert(row) {
  const cols = Object.keys(row)
  const vals = cols.map((c) => (c === 'properties' ? JSON.stringify(row[c]) : row[c]))
  const params = cols.map((c, i) => (c === 'properties' ? `$${i + 1}::jsonb` : `$${i + 1}`))
  try {
    await db.query(`insert into public.analytics_events (${cols.join(', ')}) values (${params.join(', ')})`, vals)
    return null
  } catch (e) {
    return e
  }
}
async function rows(where = 'true', params = []) {
  await as('owner')
  const { rows: r } = await db.query(`select * from public.analytics_events where ${where} order by xmin::text::bigint`, params)
  return r
}

// One database per describe block (pglite start-up is the expensive part,
// and the full suite runs many pglite files in parallel); each test starts
// from empty tables.
function useDatabase({ v187 }) {
  beforeAll(async () => {
    db = new PGlite({ extensions: { pgcrypto } })
    await db.exec(PRE_V187)
    if (v187) await db.exec(V187)
  }, 60_000)
  beforeEach(async () => {
    await as('owner')
    await db.exec('truncate public.analytics_events, public.profiles cascade')
  })
  afterAll(async () => { if (db) await db.close() })
}

describe('pre-v187 baseline (why this migration exists)', () => {
  useDatabase({ v187: false })
  it('lets an anonymous client impersonate any profile and backdate rows', async () => {
    const victim = await profile('student', 60 * 24 * 30)
    await as('anon')
    expect(await insert({ event_name: 'practice_completed', profile_id: victim, created_at: '2025-01-01T00:00:00Z' })).toBeNull()
    expect(await insert({ event_name: 'activation_email_1_sent', profile_id: victim })).toBeNull()
    const r = await rows()
    expect(r.map((x) => x.profile_id)).toEqual([victim, victim])
    expect(new Date(r[0].created_at).getUTCFullYear()).toBe(2025)
  })
})

describe('v187 with anonymous clients', () => {
  useDatabase({ v187: true })

  it('keeps ordinary anonymous funnel events (apexTrack page views, purchase_completed intent)', async () => {
    await as('anon')
    expect(await insert({ event_name: 'landing_page_view', anon_id: 'a-1', properties: { traffic_source: 'google' } })).toBeNull()
    expect(await insert({ event_name: 'purchase_completed', anon_id: 'a-1', properties: { session_id: 'cs_test_1', price: 49 } })).toBeNull()
    expect((await rows()).map((x) => x.event_name)).toEqual(['landing_page_view', 'purchase_completed'])
  })

  it('drops (does not reject) a claimed profile_id, flags it, and scrubs properties.profile_id', async () => {
    const victim = await profile('student', 60 * 24)
    await as('anon')
    expect(await insert({ event_name: 'practice_completed', anon_id: 'a-2', profile_id: victim, properties: { profile_id: victim, score: 9 } })).toBeNull()
    const [r] = await rows()
    expect(r.profile_id).toBeNull()
    expect(r.properties).toEqual({ score: 9, profile_claim_dropped: true })
  })

  it('forces server time, so rows cannot be backdated or future-dated', async () => {
    await as('anon')
    expect(await insert({ event_name: 'landing_page_view', created_at: '2020-01-01T00:00:00Z' })).toBeNull()
    expect(await insert({ event_name: 'landing_page_view', created_at: '2999-01-01T00:00:00Z' })).toBeNull()
    for (const r of await rows()) expect(Math.abs(Date.now() - new Date(r.created_at).getTime())).toBeLessThan(60_000)
  })

  it('keeps the one legitimate anonymous claim: registration_completed right after create-free-account', async () => {
    const fresh = await profile('student', 1)
    await as('anon')
    expect(await insert({ event_name: 'registration_completed', anon_id: 'a-3', profile_id: fresh, properties: { product: 'checkride_prep', profile_id: fresh } })).toBeNull()
    expect(await insert({ event_name: 'registration_completed', anon_id: 'a-4', profile_id: fresh })).toBeNull()
    const r = await rows()
    expect(r[0].profile_id).toBe(fresh)
    expect(r[0].properties).toEqual({ product: 'checkride_prep', profile_id: fresh })
    expect(r[1].profile_id).toBeNull() // a second claim for the same profile is dropped
    expect(r[1].properties.profile_claim_dropped).toBe(true)
  })

  it('drops registration_completed claims for old or non-student profiles', async () => {
    const old = await profile('student', 16)
    const admin = await profile('admin', 1)
    await as('anon')
    expect(await insert({ event_name: 'registration_completed', profile_id: old })).toBeNull()
    expect(await insert({ event_name: 'registration_completed', profile_id: admin })).toBeNull()
    expect((await rows()).map((x) => x.profile_id)).toEqual([null, null])
  })

  it('rejects server-only email/recovery/verified events from any client', async () => {
    await as('anon')
    for (const name of ['activation_email_1_sent', 'activation_email_4_sent', 'checkout_recovery_2_sent',
      'checkout_abandoned', 'checkout_recovered', 'seven_day_active_user', 'purchase_verified']) {
      expect((await insert({ event_name: name }))?.message, name).toMatch(/row-level security/)
    }
    // Their client-side _clicked halves stay allowed (site/portal-stable.js).
    expect(await insert({ event_name: 'activation_email_1_clicked' })).toBeNull()
    expect(await insert({ event_name: 'checkout_recovery_1_clicked' })).toBeNull()
  })

  it('rejects malformed names, oversized anon_id/properties and non-object properties', async () => {
    await as('anon')
    expect(await insert({ event_name: 'Bad Name' })).not.toBeNull()
    expect(await insert({ event_name: 'x'.repeat(65) })).not.toBeNull()
    expect(await insert({ event_name: 'ok_event', anon_id: 'a'.repeat(65) })).not.toBeNull()
    expect(await insert({ event_name: 'ok_event', properties: { blob: 'x'.repeat(5000) } })).not.toBeNull()
    expect(await insert({ event_name: 'ok_event', properties: [1, 2] })).not.toBeNull()
    expect(await rows()).toHaveLength(0)
  })

  it('removes UPDATE/DELETE/TRUNCATE/SELECT from anon', async () => {
    await as('anon')
    await expect(db.exec('truncate public.analytics_events')).rejects.toThrow(/permission denied/)
    await expect(db.exec('delete from public.analytics_events')).rejects.toThrow(/permission denied/)
    await expect(db.exec(`update public.analytics_events set event_name = 'x'`)).rejects.toThrow(/permission denied/)
    await expect(db.query('select 1 from public.analytics_events')).rejects.toThrow(/permission denied/)
  })
})

describe('v187 with signed-in clients', () => {
  useDatabase({ v187: true })

  it('accepts a student logging their own events (apexTrack member.id, Systems Lab native, AA-UX-002)', async () => {
    const me = await profile('student', 60)
    await as('authenticated', me)
    expect(await insert({ event_name: 'practice_completed', profile_id: me, properties: { profile_id: me, score: 8 } })).toBeNull()
    expect(await insert({ event_name: 'systems_lab_opened', profile_id: me, properties: { platform: 'native' } })).toBeNull()
    expect(await insert({ event_name: 'onboarding_viewed', properties: {} })).toBeNull()
    expect((await rows()).map((x) => x.profile_id)).toEqual([me, me, null])
  })

  it('drops a student claiming another student', async () => {
    const me = await profile('student', 60)
    const other = await profile('student', 60)
    await as('authenticated', me)
    expect(await insert({ event_name: 'practice_completed', profile_id: other })).toBeNull()
    expect(await insert({ event_name: 'mock_oral_session_completed', profile_id: other })).toBeNull()
    expect((await rows()).map((x) => [x.profile_id, x.properties.profile_claim_dropped])).toEqual([[null, true], [null, true]])
  })

  it('keeps instructor/admin mock oral logging for a student (MockOralAssessment.jsx), and nothing broader', async () => {
    const student = await profile('student', 60)
    const instructor = await profile('instructor', 60)
    const admin = await profile('admin', 60)
    await as('authenticated', instructor)
    expect(await insert({ event_name: 'mock_oral_session_started', profile_id: student, properties: { certificate_type: 'private_pilot' } })).toBeNull()
    await as('authenticated', admin)
    expect(await insert({ event_name: 'mock_oral_session_completed', profile_id: student, properties: { certificate_type: 'private_pilot' } })).toBeNull()
    expect(await insert({ event_name: 'practice_completed', profile_id: student })).toBeNull()
    expect((await rows()).map((x) => x.profile_id)).toEqual([student, student, null])
  })

  it('an office manager is not staff for this purpose', async () => {
    const student = await profile('student', 60)
    const om = await profile('office_manager', 60)
    await as('authenticated', om)
    expect(await insert({ event_name: 'mock_oral_session_started', profile_id: student })).toBeNull()
    expect((await rows())[0].profile_id).toBeNull()
  })

  it('still lets admins read and denies students', async () => {
    const admin = await profile('admin', 60)
    const student = await profile('student', 60)
    await as('authenticated', student)
    await insert({ event_name: 'onboarding_viewed', profile_id: student })
    const { rows: seen } = await db.query('select count(*)::int n from public.analytics_events')
    expect(seen[0].n).toBe(0)
    await as('authenticated', admin)
    const { rows: adminSeen } = await db.query('select count(*)::int n from public.analytics_events')
    expect(adminSeen[0].n).toBe(1)
    await expect(db.exec('delete from public.analytics_events')).rejects.toThrow(/permission denied/)
  })

  it('cannot bypass the claim rule by disabling or re-pointing the trigger', async () => {
    const me = await profile('student', 60)
    await as('authenticated', me)
    await expect(db.exec('alter table public.analytics_events disable trigger analytics_events_normalize_client_row')).rejects.toThrow()
  })
})

describe('v187 with trusted server writers (edge functions, service_role)', () => {
  useDatabase({ v187: true })

  it('leaves lifecycle-email, recovery and seven-day rows exactly as written', async () => {
    const student = await profile('student', 60 * 24 * 10)
    await as('service_role')
    for (const name of ['activation_email_1_sent', 'activation_email_3_sent', 'checkout_abandoned',
      'checkout_recovery_1_sent', 'checkout_recovered', 'seven_day_active_user']) {
      expect(await insert({ event_name: name, profile_id: student, properties: { via: 'signup' } }), name).toBeNull()
    }
    expect(await insert({ event_name: 'checkout_session_create_failed', properties: { origin: 'server' } })).toBeNull()
    const r = await rows()
    expect(r).toHaveLength(7)
    const withProfile = r.filter((x) => x.event_name !== 'checkout_session_create_failed')
    expect(withProfile).toHaveLength(6)
    expect(withProfile.every((x) => x.profile_id === student && !x.properties.profile_claim_dropped)).toBe(true)
  })

  it('does not rewrite created_at for backfills run by trusted roles', async () => {
    await as('service_role')
    expect(await insert({ event_name: 'checkout_abandoned', created_at: '2026-10-01T00:00:00Z' })).toBeNull()
    expect(new Date((await rows())[0].created_at).toISOString()).toBe('2026-10-01T00:00:00.000Z')
  })
})

describe('v187 data integrity', () => {
  useDatabase({ v187: true })

  it('makes AA-UX-002 client_event_id idempotent server-side', async () => {
    const me = await profile('student', 60)
    await as('authenticated', me)
    const props = { client_event_id: '6f1c1b1e-0000-4000-8000-000000000001', schema_version: 1 }
    expect(await insert({ event_name: 'daily_drill_completed', profile_id: me, properties: props })).toBeNull()
    expect((await insert({ event_name: 'daily_drill_completed', profile_id: me, properties: props }))?.code).toBe('23505')
    expect(await insert({ event_name: 'landing_page_view', properties: {} })).toBeNull() // rows without the key are unaffected
    expect(await rows()).toHaveLength(2)
  })

  it('keeps the v146 purchase_completed session dedupe', async () => {
    await as('anon')
    expect(await insert({ event_name: 'purchase_completed', properties: { session_id: 'cs_1' } })).toBeNull()
    expect((await insert({ event_name: 'purchase_completed', properties: { session_id: 'cs_1' } }))?.code).toBe('23505')
  })

  it('is idempotent (safe to re-run)', async () => {
    await as('owner')
    await db.exec(V187)
    const { rows: p } = await db.query(`select policyname from pg_policies where tablename = 'analytics_events' order by 1`)
    expect(p.map((x) => x.policyname)).toEqual(['Admins can view analytics events', 'Clients log analytics events without impersonation'])
  })
})

describe('v187 rollback', () => {
  useDatabase({ v187: false })
  it('restores the exact pre-v187 policies, grants and indexes', async () => {
    const snapshot = async () => {
      await as('owner')
      const policies = (await db.query(`select policyname, cmd, roles::text, qual, with_check from pg_policies where tablename = 'analytics_events' order by 1`)).rows
      const grants = (await db.query(`select grantee, privilege_type from information_schema.role_table_grants where table_name = 'analytics_events' and grantee in ('anon','authenticated') order by 1, 2`)).rows
      const indexes = (await db.query(`select indexname from pg_indexes where tablename = 'analytics_events' order by 1`)).rows
      const triggers = (await db.query(`select tgname from pg_trigger where tgrelid = 'public.analytics_events'::regclass and not tgisinternal`)).rows
      return { policies, grants, indexes, triggers }
    }
    const before = await snapshot()
    await db.exec(V187)
    expect(await snapshot()).not.toEqual(before)
    await db.exec(V187_ROLLBACK)
    expect(await snapshot()).toEqual(before)
    const victim = await profile('student', 60)
    await as('anon')
    expect(await insert({ event_name: 'practice_completed', profile_id: victim })).toBeNull()
    expect((await rows())[0].profile_id).toBe(victim)
  })
})

// The owner runs the verify script in production right after applying v187.
// It must pass on v187, fail before v187 and after the rollback, and never
// leave a row behind (it ends in ROLLBACK, and an error aborts it).
describe('v187 production verification script', () => {
  useDatabase({ v187: false })

  async function runVerify() {
    await as('owner')
    await profile('student', 60 * 24 * 30)
    await profile('student', 60 * 24 * 20)
    await profile('instructor', 60 * 24 * 90)
    await as('owner')
    try {
      await db.exec(V187_VERIFY)
      return null
    } catch (e) {
      await db.exec('rollback')
      return e
    } finally {
      await as('owner')
      const { rows: left } = await db.query('select count(*)::int n from public.analytics_events')
      expect(left[0].n).toBe(0) // writes nothing, pass or fail
    }
  }

  it('fails at check 1 before v187, passes on v187 and fails again after rollback', async () => {
    expect((await runVerify())?.message).toMatch(/v187 verify FAIL 1/)
    await as('owner')
    await db.exec(V187)
    await db.exec('truncate public.analytics_events, public.profiles cascade')
    expect(await runVerify()).toBeNull()
    await db.exec(V187_ROLLBACK)
    await db.exec('truncate public.analytics_events, public.profiles cascade')
    expect((await runVerify())?.message).toMatch(/v187 verify FAIL 1/)
  })

  it('still passes when there is no instructor (check 6 is skipped, not failed)', async () => {
    await as('owner')
    await db.exec(V187)
    await profile('student', 600)
    await profile('student', 600)
    await as('owner')
    await db.exec(V187_VERIFY)
    const { rows: left } = await db.query('select count(*)::int n from public.analytics_events')
    expect(left[0].n).toBe(0)
    await db.exec(V187_ROLLBACK)
  })
})
