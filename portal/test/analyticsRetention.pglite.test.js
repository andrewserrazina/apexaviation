// AA-UX-003 (#404): real Postgres (pglite) tests for v189, the automated
// 14-month analytics retention job, and its rollback. pglite has no
// pg_cron, so the fixture provides a stand-in cron schema with the same
// schedule/unschedule signatures and a cron.job table to inspect.
import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest'
import { PGlite } from '@electric-sql/pglite'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const read = (rel) => readFileSync(path.join(REPO, rel), 'utf8')
const V189 = read('portal/supabase-portal-schema-v189-analytics-retention.sql')
const V189_ROLLBACK = read('portal/supabase-portal-schema-v189-analytics-retention.rollback.sql')

const BASE = `
  create extension if not exists pgcrypto;
  do $$ begin
    if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon; end if;
    if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated; end if;
    if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role bypassrls; end if;
  end $$;
  create schema if not exists auth;
  create or replace function auth.uid() returns uuid language sql stable as $$
    select coalesce(nullif(current_setting('request.jwt.claim.sub', true), ''),
                    (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub'))::uuid
  $$;
  create table public.profiles (id uuid primary key default gen_random_uuid(), role text not null default 'student', created_at timestamptz not null default now());
  create or replace function public.is_admin() returns boolean language sql stable security definer set search_path = public, pg_temp as $$
    select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
  $$;
  create table public.analytics_events (id uuid primary key default gen_random_uuid(), event_name text not null, anon_id text,
    profile_id uuid references public.profiles(id), properties jsonb not null default '{}', created_at timestamptz not null default now());
  create table public.analytics_identity_map (anon_id text primary key, profile_id uuid not null references public.profiles(id), linked_at timestamptz not null default now());
  create table public.portal_practice_attempts (id uuid primary key default gen_random_uuid(), profile_id uuid references public.profiles(id), created_at timestamptz not null default now());
  grant usage on schema public, auth to anon, authenticated, service_role;
  grant execute on function auth.uid(), public.is_admin() to anon, authenticated;
  grant select on public.profiles to authenticated;
`
const FAKE_CRON = `
  create schema cron;
  create table cron.job (jobid serial primary key, jobname text unique, schedule text, command text);
  create function cron.schedule(job_name text, schedule text, command text) returns bigint language sql as $$
    insert into cron.job (jobname, schedule, command) values (job_name, schedule, command)
    on conflict (jobname) do update set schedule = excluded.schedule, command = excluded.command
    returning jobid::bigint
  $$;
  create function cron.unschedule(job_name text) returns boolean language sql as $$
    with d as (delete from cron.job where jobname = job_name returning 1) select exists (select 1 from d)
  $$;
`

let db
async function as(role, uid = null) {
  await db.exec('reset role')
  await db.query(`select set_config('request.jwt.claims', $1, false)`, [uid ? JSON.stringify({ sub: uid }) : ''])
  if (role !== 'owner') await db.exec(`set role ${role}`)
}
async function profile(role = 'student') {
  await as('owner')
  return (await db.query('insert into public.profiles (role) values ($1) returning id', [role])).rows[0].id
}
async function event(ageDays, anon = null, name = 'landing_page_view') {
  await db.query(`insert into public.analytics_events (event_name, anon_id, created_at) values ($1, $2, now() - make_interval(days => $3))`, [name, anon, ageDays])
}
const count = async (sql) => (await db.query(sql)).rows[0].n

function useDatabase({ cron = true, v189 = true } = {}) {
  beforeAll(async () => {
    db = new PGlite({ extensions: { pgcrypto } })
    await db.exec(BASE)
    if (cron) await db.exec(FAKE_CRON)
    if (v189) await db.exec(V189)
  }, 60_000)
  beforeEach(async () => {
    await as('owner')
    await db.exec('truncate public.analytics_events, public.analytics_identity_map, public.portal_practice_attempts, public.profiles cascade')
    if (v189) await db.exec('truncate public.analytics_retention_runs')
  })
  afterAll(async () => { if (db) await db.close() })
}

describe('v189 purge', () => {
  useDatabase()

  it('deletes events older than 14 months and keeps everything newer', async () => {
    await event(14 * 31 + 5)   // ~14.2 months: expired
    await event(500)           // ~16 months: expired
    await event(30 * 13)       // 13 months: kept
    await event(1)             // kept
    await as('owner')
    const { rows: [{ r }] } = await db.query('select public.purge_expired_analytics_events() as r')
    expect(r.events_deleted).toBe(2)
    expect(await count('select count(*)::int n from public.analytics_events')).toBe(2)
    expect(await count(`select count(*)::int n from public.analytics_events where created_at < now() - interval '14 months'`)).toBe(0)
  })

  it('works in batches without missing rows', async () => {
    for (let i = 0; i < 23; i++) await event(600)
    await event(10)
    await as('owner')
    const { rows: [{ r }] } = await db.query('select public.purge_expired_analytics_events(5) as r')
    expect(r.events_deleted).toBe(23)
    expect(await count('select count(*)::int n from public.analytics_events')).toBe(1)
  })

  it('drops old identity links with no remaining events, keeps links still in use and recent links', async () => {
    const a = await profile()
    const b = await profile()
    const c = await profile()
    await db.query(`insert into public.analytics_identity_map values ('old-unused', $1, now() - interval '15 months'), ('old-in-use', $2, now() - interval '15 months'), ('recent', $3, now() - interval '1 month')`, [a, b, c])
    await event(600, 'old-unused')
    await event(3, 'old-in-use')
    const { rows: [{ r }] } = await db.query('select public.purge_expired_analytics_events() as r')
    expect(r.links_deleted).toBe(1)
    expect((await db.query('select anon_id from public.analytics_identity_map order by 1')).rows.map((x) => x.anon_id)).toEqual(['old-in-use', 'recent'])
  })

  it('touches no other table', async () => {
    const p = await profile()
    await db.query(`insert into public.portal_practice_attempts (profile_id, created_at) values ($1, now() - interval '3 years')`, [p])
    await db.query(`update public.profiles set created_at = now() - interval '3 years'`)
    await event(600)
    await db.query('select public.purge_expired_analytics_events()')
    expect(await count('select count(*)::int n from public.portal_practice_attempts')).toBe(1)
    expect(await count('select count(*)::int n from public.profiles')).toBe(1)
  })

  it('logs every run with counts only, readable by admins and nobody else', async () => {
    const admin = await profile('admin')
    const student = await profile()
    await event(600)
    await db.query('select public.purge_expired_analytics_events()')
    await db.query('select public.purge_expired_analytics_events()')
    const runs = (await db.query('select events_deleted, links_deleted from public.analytics_retention_runs order by id')).rows
    expect(runs.map((x) => [Number(x.events_deleted), Number(x.links_deleted)])).toEqual([[1, 0], [0, 0]])
    await as('authenticated', admin)
    expect(await count('select count(*)::int n from public.analytics_retention_runs')).toBe(2)
    await as('authenticated', student)
    expect(await count('select count(*)::int n from public.analytics_retention_runs')).toBe(0)
    await expect(db.query('insert into public.analytics_retention_runs (cutoff, events_deleted, links_deleted) values (now(), 0, 0)')).rejects.toThrow(/permission denied/)
    await as('anon')
    await expect(db.query('select * from public.analytics_retention_runs')).rejects.toThrow(/permission denied/)
  })

  it('cannot be called by clients, only by service_role and the cron owner', async () => {
    const student = await profile()
    for (const [role, uid] of [['anon', null], ['authenticated', student]]) {
      await as(role, uid)
      await expect(db.query('select public.purge_expired_analytics_events()'), role).rejects.toThrow(/permission denied/)
    }
    await as('service_role')
    await expect(db.query('select public.purge_expired_analytics_events()')).resolves.toBeTruthy()
  })

  it('rejects a non-positive batch size', async () => {
    await expect(db.query('select public.purge_expired_analytics_events(0)')).rejects.toThrow(/batch must be positive/)
  })
})

describe('v189 schedule', () => {
  useDatabase()

  it('schedules one daily cron job that calls the purge, and re-applying keeps it to one job', async () => {
    await db.exec(V189)
    const { rows } = await db.query('select jobname, schedule, command from cron.job')
    expect(rows).toEqual([{ jobname: 'purge-expired-analytics-events', schedule: '17 4 * * *', command: 'select public.purge_expired_analytics_events()' }])
  })

  it('rollback unschedules the job and removes everything v189 added', async () => {
    await db.exec(V189_ROLLBACK)
    expect(await count('select count(*)::int n from cron.job')).toBe(0)
    expect((await db.query(`select to_regclass('public.analytics_retention_runs') r, to_regprocedure('public.purge_expired_analytics_events(integer)') f, to_regclass('public.analytics_events_created_at_idx') i`)).rows[0])
      .toEqual({ r: null, f: null, i: null })
    await db.exec(V189_ROLLBACK) // safe to run twice
    await db.exec(V189) // and v189 re-applies cleanly afterwards
    expect(await count('select count(*)::int n from cron.job')).toBe(1)
  })
})

describe('v189 without pg_cron', () => {
  useDatabase({ cron: false, v189: false })
  it('refuses to apply, so the retention promise never exists without a job', async () => {
    await expect(db.exec(V189)).rejects.toThrow(/pg_cron is not installed/)
    await db.exec('rollback')
    expect((await db.query(`select to_regclass('public.analytics_retention_runs') r`)).rows[0].r).toBeNull()
  })
})
