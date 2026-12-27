// AO-OPS-004 -- real Postgres tests (pglite) for
// supabase-portal-schema-v199-independent-client-scheduling.sql, loaded on
// top of v176/v177/v181 so the real dispatch RPCs are exercised.
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { PGlite } from '@electric-sql/pglite'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const PORTAL = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const read = (name) => readFileSync(path.join(PORTAL, name), 'utf8')
const PRIOR = [
  'supabase-portal-schema-v176-flight-dispatch.sql',
  'supabase-portal-schema-v177-ground-instruction-sessions.sql',
  'supabase-portal-schema-v181-instructor-comp-maintenance.sql',
].map(read)
const V199 = read('supabase-portal-schema-v199-independent-client-scheduling.sql')
const ROLLBACK = read('supabase-portal-schema-v199-independent-client-scheduling.rollback.sql')

const BOOTSTRAP_SQL = `
  create extension if not exists pgcrypto;
  create role anon;
  create role authenticated;
  create schema auth;
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('test.current_user', true), '')::uuid
  $$;
  create table public.profiles (id uuid primary key default gen_random_uuid(), full_name text, role text not null default 'student');
  create table public.aircraft (
    id uuid primary key default gen_random_uuid(), tail_number text not null,
    status text not null default 'available', current_tach numeric, created_at timestamptz default now()
  );
  create table public.lessons (
    id uuid primary key default gen_random_uuid(),
    student_id uuid references public.profiles(id),
    starts_at timestamptz not null default now(),
    ends_at timestamptz not null default now()
  );
  create table public.private_instruction_bookings (id uuid primary key default gen_random_uuid());
  create table public.dispatch_releases (id uuid primary key default gen_random_uuid(), lesson_id uuid references public.lessons(id));
  create function public.is_admin(p_uid uuid) returns boolean language sql stable security definer as $$
    select exists (select 1 from public.profiles where id = p_uid and role = 'admin')
  $$;
  grant usage on schema auth to authenticated;
  grant select on public.profiles to authenticated;
`

let db
let admin, instructor, student

const one = async (sql, params) => (await db.query(sql, params)).rows[0]
const asUser = (id) => db.query(`select set_config('test.current_user', $1, false)`, [id ?? ''])
const profile = async (role) => (await one(`insert into public.profiles (role) values ($1) returning id`, [role])).id
const client = async (name = 'Pat Client') => (await one(`insert into public.independent_clients (full_name) values ($1) returning id`, [name])).id
const studentLesson = async () => (await one(`insert into public.lessons (student_id) values ($1) returning id`, [student])).id
const clientLesson = async () => (await one(
  `insert into public.lessons (independent_client_id, client_type) values ($1, 'independent_client') returning id`, [await client()]
)).id
const aircraft = async () => (await one(`insert into public.aircraft (tail_number) values ('N12345') returning id`)).id
const dispatch = async (lessonId) => db.query(
  `select create_flight_dispatch($1, $2, $3, 'dual_instruction', 100, 100, $4, null, null, null)`,
  [await aircraft(), student, instructor, lessonId]
)

beforeEach(async () => {
  db = new PGlite({ extensions: { pgcrypto } })
  await db.exec(BOOTSTRAP_SQL)
  for (const sql of PRIOR) await db.exec(sql)
  // One pre-existing lesson proves the migration leaves history intact.
  await db.exec(`insert into public.lessons default values`)
  await db.exec(V199)
  admin = await profile('admin')
  instructor = await profile('instructor')
  student = await profile('student')
  await asUser(admin)
})

afterEach(async () => { await db.close() })

describe('v199 lesson client rules', () => {
  it('keeps existing lessons as student lessons', async () => {
    const row = await one(`select client_type, independent_client_id from public.lessons`)
    expect(row).toEqual({ client_type: 'student', independent_client_id: null })
  })

  it('accepts a student lesson and an independent-client lesson', async () => {
    await expect(studentLesson()).resolves.toBeTruthy()
    await expect(clientLesson()).resolves.toBeTruthy()
  })

  it('rejects a lesson with both a student and a client', async () => {
    await expect(db.query(
      `insert into public.lessons (student_id, independent_client_id, client_type) values ($1, $2, 'independent_client')`,
      [student, await client()]
    )).rejects.toThrow(/lessons_client_exclusivity/)
  })

  it('rejects an independent lesson with no client, and a mislabelled one', async () => {
    await expect(db.query(`insert into public.lessons (client_type) values ('independent_client')`)).rejects.toThrow(/lessons_client_exclusivity/)
    await expect(db.query(`insert into public.lessons (independent_client_id) values ($1)`, [await client()])).rejects.toThrow(/lessons_client_exclusivity/)
  })

  it('rejects a blank client name', async () => {
    await expect(client('   ')).rejects.toThrow(/check constraint/)
  })
})

describe('v199 dispatch safety', () => {
  it('still dispatches a student lesson', async () => {
    await expect(dispatch(await studentLesson())).resolves.toBeTruthy()
  })

  it('refuses to dispatch an independent-client lesson through the RPC', async () => {
    await expect(dispatch(await clientLesson())).rejects.toThrow(/Independent-client lessons cannot be dispatched/)
  })

  it('refuses a dispatch release for an independent-client lesson', async () => {
    await expect(db.query(`insert into public.dispatch_releases (lesson_id) values ($1)`, [await clientLesson()]))
      .rejects.toThrow(/cannot be dispatched/)
  })

  it('refuses to move a dispatched lesson to an independent client', async () => {
    const lessonId = await studentLesson()
    await dispatch(lessonId)
    await expect(db.query(
      `update public.lessons set student_id = null, client_type = 'independent_client', independent_client_id = $1 where id = $2`,
      [await client(), lessonId]
    )).rejects.toThrow(/already has a dispatch/)
  })
})

describe('v199 row level security', () => {
  const asRole = async (userId) => {
    await asUser(userId)
    await db.exec('set role authenticated')
  }
  const addClient = (createdBy) => db.query(`insert into public.independent_clients (full_name, created_by) values ('New', $1) returning id`, [createdBy])

  it('lets an instructor add and read clients', async () => {
    await asRole(instructor)
    await expect(addClient(instructor)).resolves.toBeTruthy()
    expect((await db.query(`select id from public.independent_clients`)).rows).toHaveLength(1)
  })

  it('hides client contact records from students and blocks their writes', async () => {
    await client()
    await asRole(student)
    expect((await db.query(`select id from public.independent_clients`)).rows).toHaveLength(0)
    await expect(addClient(student)).rejects.toThrow(/row-level security/)
  })
})

describe('v199 rollback', () => {
  it('refuses while independent-client lessons exist', async () => {
    await clientLesson()
    await expect(db.exec(ROLLBACK)).rejects.toThrow(/Rollback refused/)
  })

  it('removes the additions when none exist', async () => {
    await db.exec(ROLLBACK)
    const row = await one(`select to_regclass('public.independent_clients') as t`)
    expect(row.t).toBeNull()
    await expect(dispatch(await studentLesson())).resolves.toBeTruthy()
  })
})
