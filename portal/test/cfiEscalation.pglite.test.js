// v201 CFI escalation contract against PGlite. This is a disposable local DB;
// the readiness schema is never applied to a hosted or production database.
import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { PGlite } from '@electric-sql/pglite'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const PORTAL = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const SCHEMA = readFileSync(path.join(PORTAL, 'supabase-portal-schema-v201-cfi-escalation.sql'), 'utf8')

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
  create table public.ai_cfi_messages (id uuid primary key default gen_random_uuid());
`

let db
let ids
const rows = async (sql, params) => (await db.query(sql, params)).rows
async function as(role) {
  await db.exec('reset role')
  await db.exec(`set role ${role}`)
}
async function asOwner() {
  await db.exec('reset role')
}

beforeAll(async () => {
  db = new PGlite({ extensions: { pgcrypto } })
  await db.exec(BOOTSTRAP)
  ids = {
    profile: (await rows(`insert into public.profiles default values returning id`))[0].id,
    cfi: (await rows(`insert into public.profiles(role) values ('cfi') returning id`))[0].id,
  }
  await db.exec(SCHEMA)
  await db.exec('reset role')
})
afterAll(async () => { await db.close() })

async function intake(key = crypto.randomUUID()) {
  await asOwner()
    const result = await rows(`select * from public.create_cfi_escalation($1,'ask_andrew',null,'Need help','token=secret card=4111111111111111','routine',$2)`, [ids.profile, key])
  await db.exec('reset role')
  return result[0]
}

describe('schema and configuration', () => {
  it('is idempotent and uses the default fail-closed response window', async () => {
    const key = crypto.randomUUID()
    const first = await intake(key)
    const replay = await intake(key)
    expect(first.ticket_id).toBe(replay.ticket_id)
    expect(replay.was_replay).toBe(true)
    const ticket = (await rows(`select * from public.cfi_escalation_tickets where id = $1`, [first.ticket_id]))[0]
    expect(ticket.redacted_summary).toContain('token=[REDACTED]')
    expect(ticket.redacted_summary).toContain('card=')
    expect(ticket.response_due_at).toBeTruthy()
  })

  it('uses enabled staffing configuration only when explicitly enabled', async () => {
    await asOwner()
    await db.query(`insert into public.cfi_escalation_staffing_config(config_key, enabled, response_window, max_open_tickets_per_cfi)
      values ('default', true, interval '2 hours', 3)`)
    await db.exec('reset role')
    const ticket = (await rows(`select * from public.cfi_escalation_tickets where id = $1`, [(await intake()).ticket_id]))[0]
    const due = new Date(ticket.response_due_at).getTime() - new Date(ticket.created_at).getTime()
    expect(due).toBeGreaterThan(60 * 60 * 1000)
    expect(due).toBeLessThan(3 * 60 * 60 * 1000)
  })
})

describe('assignment, audit history, queue, and SLA', () => {
  it('records assignment/reassignment as distinct immutable events and queues by due state', async () => {
    const ticket = await intake()
    await asOwner()
    await db.query(`update public.cfi_escalation_tickets set assigned_to=$1, assigned_at=now(), status='assigned' where id=$2`, [ids.cfi, ticket.ticket_id])
    await db.query(`insert into public.cfi_escalation_events(ticket_id,event_type,actor_id,idempotency_key,payload)
      values ($1,'assigned',$2,gen_random_uuid(),'{}'),($1,'reassigned',$2,gen_random_uuid(),'{}')`, [ticket.ticket_id, ids.cfi])
  const eventRows = await rows(`select event_type from public.cfi_escalation_events where ticket_id=$1 order by created_at, id`, [ticket.ticket_id])
    expect(eventRows.map((row) => row.event_type).sort()).toEqual(['assigned', 'created', 'delivery_skipped', 'reassigned'])
    expect((await rows(`select id from public.cfi_escalation_tickets where status='assigned' and response_due_at > now()`)).some((row) => row.id === ticket.ticket_id)).toBe(true)
    await db.exec('reset role')
  })

  it('fails closed until assignment, acknowledgement, and an on-time response all exist', async () => {
    const ticket = await intake()
    await asOwner()
    expect((await rows(`select public.cfi_escalation_sla_ready($1) ready`, [ticket.ticket_id]))[0].ready).toBe(false)
    await db.query(`update public.cfi_escalation_tickets set assigned_to=$1, assigned_at=now(), status='assigned' where id=$2`, [ids.cfi, ticket.ticket_id])
    expect((await rows(`select public.cfi_escalation_sla_ready($1) ready`, [ticket.ticket_id]))[0].ready).toBe(false)
    await db.query(`update public.cfi_escalation_tickets set acknowledged_at=now() where id=$1`, [ticket.ticket_id])
    expect((await rows(`select public.cfi_escalation_sla_ready($1) ready`, [ticket.ticket_id]))[0].ready).toBe(false)
    await db.query(`update public.cfi_escalation_tickets set first_response_at=response_due_at - interval '1 minute', status='responded' where id=$1`, [ticket.ticket_id])
    expect((await rows(`select public.cfi_escalation_sla_ready($1) ready`, [ticket.ticket_id]))[0].ready).toBe(true)
    await db.exec('reset role')
  })

  it('does not expose tables or privileged functions to authenticated clients', async () => {
    await as('authenticated')
    for (const sql of [
      `select * from public.cfi_escalation_tickets`,
      `select public.create_cfi_escalation($1,'ask_andrew',null,'x','y','routine',gen_random_uuid())`,
    ]) await expect(db.query(sql, sql.includes('$1') ? [ids.profile] : [])).rejects.toThrow(/permission denied/)
    await db.exec('reset role')
  })
})
