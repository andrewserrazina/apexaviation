// @vitest-environment node
// MEM-036: v200 systems_lab_can_access, run against real Postgres (PGlite). NOT applied to any live project.
import { describe, it, expect, beforeAll } from 'vitest'
import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'

const sql = readFileSync(new URL('../supabase-portal-schema-v200-systems-lab-entitlement.sql', import.meta.url), 'utf8')
const ADMIN = '00000000-0000-4000-8000-000000000001'
const FREE = '00000000-0000-4000-8000-000000000002'
const GRANTED = '00000000-0000-4000-8000-000000000003'
let db

async function canAccess(caller, profile) {
  await db.query(`select set_config('test.uid', $1, false)`, [caller])
  const { rows } = await db.query('select public.systems_lab_can_access($1) as ok', [profile])
  return rows[0].ok
}

beforeAll(async () => {
  db = new PGlite()
  await db.exec(`
    create role anon; create role authenticated;
    create schema auth;
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
    create table public.profiles (id uuid primary key, role text not null default 'student');
    create table public.systems_lab_attempts (profile_id uuid);
    create table public.portal_lesson_progress (profile_id uuid, lesson_id text);
    insert into public.profiles values ('${ADMIN}', 'admin'), ('${FREE}', 'student'), ('${GRANTED}', 'student');
  `)
  await db.exec(sql)
  await db.query(`insert into public.systems_lab_grants (profile_id, grant_reason) values ($1, 'historical purchase')`, [GRANTED])
}, 60_000)

describe('v200 systems_lab_can_access', () => {
  it('denies a free account and allows an explicit grant', async () => {
    expect(await canAccess(FREE, FREE)).toBe(false)
    expect(await canAccess(GRANTED, GRANTED)).toBe(true)
  })

  it('lets an admin preview their own account without a commercial membership', async () => {
    expect(await canAccess(ADMIN, ADMIN)).toBe(true)
  })

  it('does not extend admin preview to other profiles', async () => {
    expect(await canAccess(ADMIN, FREE)).toBe(false)
    expect(await canAccess(FREE, ADMIN)).toBe(false)
  })
})
