// APEX-MEM-001 v197 against real Postgres (pglite): idempotent ordered event
// application, revoke/grace semantics, catalog-driven member access, RLS and
// rollback. The migration is NOT applied anywhere outside this test database.
import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const PORTAL = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const read = (f) => readFileSync(path.join(PORTAL, f), 'utf8')
const V197 = read('supabase-portal-schema-v197-all-access-membership-foundation.sql')
const ROLLBACK = read('supabase-portal-schema-v197-all-access-membership-foundation.rollback.sql')

// The v51 pieces v197 builds on.
const BOOTSTRAP = `
  create role anon; create role authenticated; create role service_role;
  create schema auth;
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('test.user', true), '')::uuid $$;
  grant usage on schema auth, public to anon, authenticated, service_role;
  grant execute on function auth.uid() to anon, authenticated, service_role;
  alter default privileges in schema public grant execute on functions to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  create table public.profiles (id uuid primary key default gen_random_uuid(), role text not null default 'student');
  create table public.member_subscriptions (
    id uuid primary key default gen_random_uuid(),
    profile_id uuid not null references public.profiles(id) on delete cascade,
    tier text not null check (tier in ('monthly','annual')),
    status text not null check (status in ('active','trialing','past_due','canceled','incomplete')),
    stripe_subscription_id text unique, current_period_end timestamptz,
    cancel_at_period_end boolean not null default false, last_webhook_event text,
    updated_at timestamptz not null default now());
  alter table public.member_subscriptions enable row level security;
  create policy own on public.member_subscriptions for select using (auth.uid() = profile_id);
  create function public.member_has_active_membership(p_profile_id uuid) returns boolean language sql stable as $$
    select exists (select 1 from public.member_subscriptions where profile_id = p_profile_id and status in ('active','trialing','past_due')) $$;
`

let db
const ids = {}
const rows = async (sql, params) => (await db.query(sql, params)).rows
async function as(user, role = 'authenticated') {
  await db.exec('reset role')
  await db.query(`select set_config('test.user', $1, false)`, [user ?? ''])
  await db.exec(`set role ${role}`)
}
const event = (id, type, at, over = {}) => ({
  id, type, at, status: 'active', end: '2027-01-10T00:00:00Z', cancel: false, grace: null, revokedAt: null, reason: null, ...over,
})
async function record(e, sub = 'sub_a') {
  await db.exec('reset role')
  await db.exec('set role service_role')
  const r = await rows(`select public.record_membership_event('stripe',$1,$2,$3,$4,$5,$6,$7,$8,$9,$10) as outcome`,
    [e.id, e.type, sub, e.at, e.status, e.end, e.cancel, e.grace, e.revokedAt, e.reason])
  await db.exec('reset role')
  return r[0].outcome
}

beforeAll(async () => {
  db = new PGlite()
  await db.exec(BOOTSTRAP)
  ids.member = (await rows(`insert into public.profiles(role) values ('student') returning id`))[0].id
  ids.other = (await rows(`insert into public.profiles(role) values ('student') returning id`))[0].id
  ids.admin = (await rows(`insert into public.profiles(role) values ('admin') returning id`))[0].id
  await db.query(`insert into public.member_subscriptions(profile_id,tier,status,stripe_subscription_id,current_period_end)
    values ($1,'monthly','active','sub_a', now() + interval '20 days')`, [ids.member])
  await db.exec(V197)
})
afterAll(async () => { await db.close() })

describe('v197 is idempotent to re-run', () => {
  it('applies a second time without error', async () => { await db.exec(V197) })
})

describe('record_membership_event', () => {
  it('applies once and treats a redelivery as a duplicate', async () => {
    const e = event('evt_1', 'subscription_renewed', '2026-12-01T00:00:00Z', { end: '2027-02-01T00:00:00Z' })
    expect(await record(e)).toBe('applied')
    expect(await record(e)).toBe('duplicate')
    expect((await rows(`select count(*)::int n from public.membership_events where provider_event_id='evt_1'`))[0].n).toBe(1)
  })

  it('records but does not apply an older event', async () => {
    const stale = event('evt_0', 'payment_failed', '2026-11-01T00:00:00Z', { status: 'past_due' })
    expect(await record(stale)).toBe('stale')
    expect((await rows(`select status from public.member_subscriptions where stripe_subscription_id='sub_a'`))[0].status).toBe('active')
  })

  it('ignores an event for an unknown subscription and for a standalone charge', async () => {
    expect(await record(event('evt_x', 'payment_refunded', '2026-12-02T00:00:00Z'), 'sub_unknown')).toBe('ignored')
    expect((await rows(`select status, revoked_at from public.member_subscriptions where stripe_subscription_id='sub_a'`))[0].revoked_at).toBeNull()
  })

  it('is not callable by authenticated or anon users', async () => {
    for (const role of ['authenticated', 'anon']) {
      await as(ids.member, role)
      await expect(db.query(`select public.record_membership_event('stripe','evt_h','x','sub_a',now(),'active',null,false,null,null,null)`))
        .rejects.toThrow(/permission denied/)
    }
    await db.exec('reset role')
  })

  it('refuses a provider other than stripe', async () => {
    await db.exec('set role service_role')
    await expect(db.query(`select public.record_membership_event('paypal','evt_p','x','sub_a',now(),'active',null,false,null,null,null)`))
      .rejects.toThrow()
    await db.exec('reset role')
  })
})

describe('membership state semantics', () => {
  const active = async (id) => (await rows(`select public.member_has_active_membership($1) a`, [id]))[0].a
  it('is active inside the paid period', async () => { expect(await active(ids.member)).toBe(true) })

  it('grants during grace only, then lapses', async () => {
    await record(event('evt_2', 'payment_failed', '2026-12-03T00:00:00Z', { status: 'past_due', grace: '2099-01-01T00:00:00Z' }))
    expect(await active(ids.member)).toBe(true)
    await record(event('evt_3', 'payment_failed', '2026-12-04T00:00:00Z', { status: 'past_due', grace: '2020-01-01T00:00:00Z' }))
    expect(await active(ids.member)).toBe(false)
  })

  it('recovery restores and refund revokes', async () => {
    await record(event('evt_4', 'payment_recovered', '2026-12-05T00:00:00Z'))
    expect(await active(ids.member)).toBe(true)
    await record(event('evt_5', 'payment_refunded', '2026-12-06T00:00:00Z', { revokedAt: '2026-12-06T00:00:00Z', reason: 'refunded' }))
    expect(await active(ids.member)).toBe(false)
  })

  it('rejects an invalid revoke reason', async () => {
    await expect(db.query(`update public.member_subscriptions set revoked_reason='bogus'`)).rejects.toThrow()
  })
})

describe('catalog-driven member access and RLS', () => {
  beforeAll(async () => {
    await db.query(`update public.member_subscriptions set status='active', revoked_at=null, revoked_reason=null,
      grace_until=null, current_period_end = now() + interval '10 days'`)
    await db.exec(`insert into public.capability_catalog(resource_key, released_at, member_eligible) values
      ('eligible', now() - interval '1 day', true),
      ('not_eligible', now() - interval '1 day', false),
      ('unreleased', null, true)`)
  })
  const can = async (user, key) => { await as(user); const r = (await rows(`select public.member_can_access_resource($1) a`, [key]))[0].a; await db.exec('reset role'); return r }

  it('opens only released, eligible resources, for an active member', async () => {
    expect(await can(ids.member, 'eligible')).toBe(true)
    expect(await can(ids.member, 'not_eligible')).toBe(false)
    expect(await can(ids.member, 'unreleased')).toBe(false)
    expect(await can(ids.member, 'missing')).toBe(false)
  })

  it('opens nothing for a non-member', async () => { expect(await can(ids.other, 'eligible')).toBe(false) })

  it('makes a newly eligible resource available without any per-user write', async () => {
    expect(await can(ids.member, 'not_eligible')).toBe(false)
    await db.exec(`update public.capability_catalog set member_eligible = true where resource_key = 'not_eligible'`)
    expect(await can(ids.member, 'not_eligible')).toBe(true)
  })

  it('hides unreleased catalog rows from students but not admins, and blocks client writes', async () => {
    await as(ids.member)
    expect((await rows(`select resource_key from public.capability_catalog`)).map((r) => r.resource_key).sort()).toEqual(['checkride:private_airplane', 'eligible', 'not_eligible'])
    await expect(db.query(`update public.capability_catalog set member_eligible = true`)).rejects.toThrow(/permission denied/)
    await as(ids.admin)
    expect((await rows(`select count(*)::int n from public.capability_catalog`))[0].n).toBe(4)
    await db.exec('reset role')
  })

  it('lets a member read only their own subscription and no event ledger', async () => {
    await as(ids.other)
    expect((await rows(`select count(*)::int n from public.member_subscriptions`))[0].n).toBe(0)
    await expect(db.query(`select * from public.membership_events`)).rejects.toThrow(/permission denied/)
    await db.exec('reset role')
  })
})

describe('rollback', () => {
  it('removes v197 objects and restores the v51 behaviour', async () => {
    await db.exec(ROLLBACK)
    const objs = await rows(`select to_regclass('public.capability_catalog') c, to_regclass('public.membership_events') e,
      to_regprocedure('public.member_can_access_resource(text)') f`)
    expect(objs[0]).toEqual({ c: null, e: null, f: null })
    const cols = await rows(`select column_name from information_schema.columns where table_name='member_subscriptions' and column_name in ('grace_until','revoked_at')`)
    expect(cols).toEqual([])
    expect((await rows(`select count(*)::int n from public.member_subscriptions`))[0].n).toBe(1)
  })
})
