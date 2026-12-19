// AA-UX-003 (#404) deliverable 3 -- real Postgres (pglite) tests for
// supabase-portal-schema-v188-analytics-excluded-profiles.sql, its rollback,
// the reporting filters (docs/analytics/AA-UX-003_REPORTING_FILTERS.sql) and
// the backfill template's guard. Plus static checks that the registry never
// reaches a client bundle and no real ids are committed.
import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest'
import { PGlite } from '@electric-sql/pglite'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const read = (rel) => readFileSync(path.join(REPO, rel), 'utf8')
const V188 = read('portal/supabase-portal-schema-v188-analytics-excluded-profiles.sql')
const V188_ROLLBACK = read('portal/supabase-portal-schema-v188-analytics-excluded-profiles.rollback.sql')
const FILTERS = read('docs/analytics/AA-UX-003_REPORTING_FILTERS.sql')
const BACKFILL = read('docs/analytics/AA-UX-003_QA_EXCLUSION_BACKFILL.template.sql')

const FIXTURE = `
  create extension if not exists pgcrypto;
  do $$ begin
    if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon; end if;
    if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated; end if;
    if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role bypassrls; end if;
  end $$;
  create schema if not exists auth;
  create or replace function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('aaux003_test.uid', true), '')::uuid
  $$;
  create table public.profiles (id uuid primary key default gen_random_uuid(), role text not null default 'student', created_at timestamptz not null default now());
  create or replace function public.is_admin() returns boolean language sql stable security definer set search_path = public, pg_temp as $$
    select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
  $$;
  create table public.analytics_events (id uuid primary key default gen_random_uuid(), event_name text not null, anon_id text,
    profile_id uuid references public.profiles(id), properties jsonb not null default '{}', created_at timestamptz not null default now());
  create table public.analytics_identity_map (anon_id text primary key, profile_id uuid references public.profiles(id), linked_at timestamptz default now());
  create table public.portal_practice_attempts (id uuid primary key default gen_random_uuid(), profile_id uuid references public.profiles(id),
    mode text, question_ids text[], score int, total int, started_at timestamptz default now(), completed_at timestamptz);
  grant usage on schema public, auth to anon, authenticated, service_role;
  grant execute on function auth.uid(), public.is_admin() to anon, authenticated;
  grant select on public.profiles to authenticated;
`

let db
async function as(role, uid = null) {
  await db.exec('reset role')
  await db.query(`select set_config('aaux003_test.uid', $1, false)`, [uid ?? ''])
  if (role !== 'owner') await db.exec(`set role ${role}`)
}
async function profile(role = 'student') {
  await as('owner')
  return (await db.query('insert into public.profiles (role) values ($1) returning id', [role])).rows[0].id
}
// Splits a SQL file into statements on lines ending in ';' (the filter file has no $$ bodies).
const statements = (sql) => sql.replace(/--.*$/gm, '').split(/;\s*$/m).map((s) => s.trim()).filter(Boolean)

// One database per describe block (pglite start-up is the expensive part);
// each test starts from empty tables.
function useDatabase() {
  beforeAll(async () => {
    db = new PGlite({ extensions: { pgcrypto } })
    await db.exec(FIXTURE)
    await db.exec(V188)
  }, 60_000)
  beforeEach(async () => {
    await as('owner')
    await db.exec('truncate public.analytics_events, public.analytics_identity_map, public.portal_practice_attempts, public.profiles cascade')
  })
  afterAll(async () => { if (db) await db.close() })
}

describe('v188 registry access', () => {
  useDatabase()
  it('anon cannot read, write or probe the registry', async () => {
    const s = await profile()
    await as('anon')
    await expect(db.query('select * from public.analytics_excluded_profiles')).rejects.toThrow(/permission denied/)
    await expect(db.query(`insert into public.analytics_excluded_profiles (profile_id, reason) values ($1, 'qa_test')`, [s])).rejects.toThrow(/permission denied/)
    await expect(db.query('select public.analytics_is_excluded($1)', [s])).rejects.toThrow(/permission denied/)
    await expect(db.query(`select public.analytics_is_excluded_anon('a')`)).rejects.toThrow(/permission denied/)
  })

  it('a student sees nothing, cannot add themselves or others, and cannot probe', async () => {
    const admin = await profile('admin')
    const me = await profile()
    const qa = await profile()
    await as('authenticated', admin)
    await db.query(`insert into public.analytics_excluded_profiles (profile_id, reason, added_by) values ($1, 'qa_test', $2)`, [qa, admin])
    await as('authenticated', me)
    expect((await db.query('select count(*)::int n from public.analytics_excluded_profiles')).rows[0].n).toBe(0)
    await expect(db.query(`insert into public.analytics_excluded_profiles (profile_id, reason, added_by) values ($1, 'qa_test', $1)`, [me])).rejects.toThrow(/row-level security/)
    await db.query('delete from public.analytics_excluded_profiles') // silently affects nothing under RLS
    await expect(db.query('select public.analytics_is_excluded($1)', [qa])).rejects.toThrow(/permission denied/)
    await as('owner')
    expect((await db.query('select count(*)::int n from public.analytics_excluded_profiles')).rows[0].n).toBe(1)
  })

  it('applies empty: v188 adds no exclusions (owner: no known QA-only student accounts)', async () => {
    await as('owner')
    await db.exec(V188) // re-apply on a populated profiles table must not backfill anything
    await profile()
    await profile('instructor')
    expect((await db.query('select count(*)::int n from public.analytics_excluded_profiles')).rows[0].n).toBe(0)
  })

  it('no one can edit an exclusion in place, and instructors and office managers cannot manage the list', async () => {
    const admin = await profile('admin')
    const qa = await profile()
    const me = await profile()
    await as('authenticated', admin)
    await db.query(`insert into public.analytics_excluded_profiles (profile_id, reason) values ($1, 'qa_test')`, [qa])
    for (const [role, uid] of [['student', me], ['instructor', await profile('instructor')], ['office_manager', await profile('office_manager')]]) {
      await as('authenticated', uid)
      await expect(db.query(`update public.analytics_excluded_profiles set reason = 'other'`), role).rejects.toThrow(/permission denied/)
      await expect(db.query(`insert into public.analytics_excluded_profiles (profile_id, reason) values ($1, 'qa_test')`, [uid]), role).rejects.toThrow(/row-level security/)
      expect((await db.query('select count(*)::int n from public.analytics_excluded_profiles')).rows[0].n, role).toBe(0)
      await db.query('delete from public.analytics_excluded_profiles')
    }
    await as('authenticated', admin)
    await expect(db.query(`update public.analytics_excluded_profiles set reason = 'other'`)).rejects.toThrow(/permission denied/) // admins remove and re-add
    await as('owner')
    expect((await db.query('select reason from public.analytics_excluded_profiles')).rows).toEqual([{ reason: 'qa_test' }])
  })

  it('an admin can list, add (attributed to themselves) and remove exclusions', async () => {
    const admin = await profile('admin')
    const qa = await profile()
    await as('authenticated', admin)
    await expect(db.query(`insert into public.analytics_excluded_profiles (profile_id, reason, added_by) values ($1, 'qa_test', $1)`, [qa])).rejects.toThrow(/row-level security/)
    await db.query(`insert into public.analytics_excluded_profiles (profile_id, reason) values ($1, 'qa_test')`, [qa])
    const { rows } = await db.query('select profile_id, reason, added_by from public.analytics_excluded_profiles')
    expect(rows).toEqual([{ profile_id: qa, reason: 'qa_test', added_by: admin }])
    await db.query('delete from public.analytics_excluded_profiles where profile_id = $1', [qa])
    expect((await db.query('select count(*)::int n from public.analytics_excluded_profiles')).rows[0].n).toBe(0)
  })

  it('rejects unknown reasons, long notes and ids that are not profiles; cascades on profile delete', async () => {
    const qa = await profile()
    await as('owner')
    await expect(db.query(`insert into public.analytics_excluded_profiles (profile_id, reason) values ($1, 'because')`, [qa])).rejects.toThrow(/check/)
    await expect(db.query(`insert into public.analytics_excluded_profiles (profile_id, reason, note) values ($1, 'qa_test', $2)`, [qa, 'x'.repeat(201)])).rejects.toThrow(/check/)
    await expect(db.query(`insert into public.analytics_excluded_profiles (profile_id, reason) values (gen_random_uuid(), 'qa_test')`)).rejects.toThrow(/foreign key/)
    await db.query(`insert into public.analytics_excluded_profiles (profile_id, reason) values ($1, 'qa_test')`, [qa])
    await db.query('delete from public.profiles where id = $1', [qa])
    expect((await db.query('select count(*)::int n from public.analytics_excluded_profiles')).rows[0].n).toBe(0)
  })
})

describe('v188 helpers and reporting filters', () => {
  useDatabase()
  it('excludes registry students and every non-student role, and linked anon browsers', async () => {
    const real = await profile()
    const qa = await profile()
    const instructor = await profile('instructor')
    const om = await profile('office_manager')
    await as('owner')
    await db.query(`insert into public.analytics_excluded_profiles (profile_id, reason) values ($1, 'qa_test')`, [qa])
    await db.query(`insert into public.analytics_identity_map (anon_id, profile_id) values ('anon-qa', $1), ('anon-real', $2)`, [qa, real])
    const q = async (sql, p) => (await db.query(sql, p)).rows[0].v
    expect(await q('select public.analytics_is_excluded($1) v', [real])).toBe(false)
    expect(await q('select public.analytics_is_excluded($1) v', [qa])).toBe(true)
    expect(await q('select public.analytics_is_excluded($1) v', [instructor])).toBe(true)
    expect(await q('select public.analytics_is_excluded($1) v', [om])).toBe(true)
    expect(await q('select public.analytics_is_excluded(null) v')).toBe(false)
    expect(await q(`select public.analytics_is_excluded_anon('anon-qa') v`)).toBe(true)
    expect(await q(`select public.analytics_is_excluded_anon('anon-real') v`)).toBe(false)
    expect(await q(`select public.analytics_is_excluded_anon('never-linked') v`)).toBe(false)
  })

  it('every statement in the reporting filter file runs and counts only real students', async () => {
    const real = await profile()
    const qa = await profile()
    const admin = await profile('admin')
    await as('owner')
    await db.query(`insert into public.analytics_excluded_profiles (profile_id, reason) values ($1, 'family_test')`, [qa])
    await db.query(`insert into public.analytics_identity_map (anon_id, profile_id) values ('anon-qa', $1)`, [qa])
    await db.query(`insert into public.analytics_events (event_name, profile_id, anon_id) values
      ('practice_completed', $1, null), ('practice_completed', $2, null), ('landing_page_view', null, 'anon-qa'),
      ('landing_page_view', null, 'anon-stranger'), ('onboarding_viewed', $3, null)`, [real, qa, admin])
    await db.query(`insert into public.portal_practice_attempts (profile_id, completed_at) values ($1, now()), ($2, now()), ($3, now())`, [real, qa, admin])
    const results = []
    for (const s of statements(FILTERS)) results.push((await db.query(s)).rows[0])
    expect(results).toEqual([
      { students: 1 },
      { countable_events: 2 }, // real student's event + the unlinked stranger
      { practising_students_30d: 1 },
      { excluded_by_role: 1, excluded_by_registry: 1, counted_students: 1 },
    ])
  })

  it('the backfill template refuses to run until an owner replaces the placeholder', async () => {
    await as('owner')
    await expect(db.exec(BACKFILL)).rejects.toThrow(/invalid input syntax for type uuid|placeholder/)
    await db.exec('rollback') // as the SQL editor does after an error
    expect((await db.query('select count(*)::int n from public.analytics_excluded_profiles')).rows[0].n).toBe(0)
  })

  it('the backfill template refuses ids that are not existing profiles', async () => {
    await as('owner')
    const filled = BACKFILL
      .replace(`'REPLACE-WITH-CONFIRMED-PROFILE-ID'::text::uuid`, `'00000000-0000-4000-8000-000000000000'::uuid`)
      .replace('REPLACE: short non-identifying note', 'tester')
    await expect(db.exec(filled)).rejects.toThrow(/not existing profiles/)
    await db.exec('rollback')
    expect((await db.query('select count(*)::int n from public.analytics_excluded_profiles')).rows[0].n).toBe(0)
  })

  it('is idempotent and the rollback removes everything it added', async () => {
    await as('owner')
    await db.exec(V188)
    await db.exec(V188_ROLLBACK)
    const { rows } = await db.query(`select
      to_regclass('public.analytics_excluded_profiles') t,
      to_regprocedure('public.analytics_is_excluded(uuid)') f1,
      to_regprocedure('public.analytics_is_excluded_anon(text)') f2`)
    expect(rows[0]).toEqual({ t: null, f1: null, f2: null })
  })
})

describe('the registry stays server-side', () => {
  function walk(dir, out = []) {
    for (const name of readdirSync(dir)) {
      if (['node_modules', 'dist', '.expo', 'ios', 'android'].includes(name) || name.startsWith('.')) continue
      const full = path.join(dir, name)
      if (statSync(full).isDirectory()) walk(full, out)
      else if (/\.(js|jsx|ts|tsx|html|json|mjs)$/.test(name)) out.push(full)
    }
    return out
  }
  const CLIENT_DIRS = ['site', 'portal/src', 'mobile-expo/app', 'mobile-expo/lib', 'mobile-expo/hooks', 'mobile-expo/components', 'shared']

  it('no client bundle source references the registry or its helpers', () => {
    const hits = []
    for (const d of CLIENT_DIRS) {
      for (const f of walk(path.join(REPO, d))) {
        if (/analytics_excluded_profiles|analytics_is_excluded/.test(readFileSync(f, 'utf8'))) hits.push(path.relative(REPO, f))
      }
    }
    expect(hits).toEqual([])
  })

  it('no committed exclusion file contains a real profile id or an email address', () => {
    for (const [name, src] of [['filters', FILTERS], ['backfill', BACKFILL], ['v188', V188]]) {
      expect(src, name).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/i)
      expect(src, name).not.toMatch(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/)
    }
  })
})
