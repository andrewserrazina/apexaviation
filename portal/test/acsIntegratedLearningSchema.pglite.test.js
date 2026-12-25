// V196 (APEX-ACS-002) against real Postgres (pglite), applied on top of V195.
// Synthetic users only. Verifies RLS, entitlement/release boundaries,
// separation of instructor evidence from self-assessment, append-only
// records, the element_guides collection, and the rollback.
import { describe, it, expect, beforeEach, afterAll } from 'vitest'
import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { itemSql } from '../../scripts/checkride/generate_seed.mjs'

const PORTAL = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const read = (f) => readFileSync(path.join(PORTAL, f), 'utf8')
const V195 = read('supabase-portal-schema-v195-checkride-prep-products.sql')
const V196 = read('supabase-portal-schema-v196-acs-integrated-learning.sql')
const V196_ROLLBACK = read('supabase-portal-schema-v196-acs-integrated-learning.rollback.sql')
const V196_VERIFY = read('supabase-portal-schema-v196-acs-integrated-learning.verify.sql')

const BOOTSTRAP = `
  create role anon; create role authenticated;
  create schema auth;
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('test.user', true), '')::uuid $$;
  grant usage on schema auth, public to anon, authenticated;
  grant execute on function auth.uid() to anon, authenticated;
  alter default privileges in schema public grant execute on functions to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated;
  create table public.profiles (id uuid primary key default gen_random_uuid(), role text not null default 'student',
    checkride_prep_unlocked boolean not null default false);
  create table public.portal_access_purchases (id uuid primary key default gen_random_uuid(), profile_id uuid);
  create function public.is_admin(p_uid uuid) returns boolean language sql stable security definer as $$
    select exists (select 1 from public.profiles where id = p_uid and role = 'admin') $$;
  create function public.is_staff() returns boolean language sql stable security definer as $$
    select exists (select 1 from public.profiles where id = auth.uid() and role in ('admin', 'instructor')) $$;
  create table public.dpe_categories (id text primary key, label text, exam_type text);
  create table public.dpe_questions (id text primary key, category text, question text, model_answer text,
    dpe_evaluating text, real_world_application text, sort_order int, exam_type text,
    common_mistakes text, acs_reference text);
`

let db
const ids = {}
const asSuper = async () => { await db.exec('reset role') }
async function as(user) {
  await db.exec('reset role')
  await db.query(`select set_config('test.user', $1, false)`, [user ?? ''])
  await db.exec('set role authenticated')
}
const rows = async (sql, params) => (await db.query(sql, params)).rows
const release = async (cert) => { await asSuper(); await db.query(`update public.checkride_products set is_public = true where certificate_key = $1`, [cert]) }

const attempt = (user, cert = 'private_airplane', key = 'PPL-Q-1', codes = '{PA.I.B.K3a}') =>
  db.query(
    `insert into public.acs_practice_attempts (profile_id, certificate_key, item_key, collection, acs_codes, outcome, confidence)
     values ($1, $2, $3, 'questions', $4, 'correct', 2)`,
    [user, cert, key, codes],
  )
const assess = (student, result = 'proficient', code = 'PA.I.B.S3') =>
  db.query(
    `insert into public.acs_instructor_assessments (student_id, certificate_key, acs_document, element_code, result, method)
     values ($1, 'private_airplane', 'FAA-S-ACS-6C', $2, $3, 'flight')`,
    [student, code, result],
  )

beforeEach(async () => {
  if (db) await db.close()
  db = new PGlite()
  await db.exec(BOOTSTRAP)
  await db.exec(V195)
  await db.exec(V196)
  const insert = async (role, unlocked = false) =>
    (await rows(`insert into public.profiles (role, checkride_prep_unlocked) values ($1,$2) returning id`, [role, unlocked]))[0].id
  ids.admin = await insert('admin')
  ids.instructor = await insert('instructor')
  ids.ppBuyer = await insert('student', true)
  ids.ppLegacy = await insert('student')
  await db.query(`insert into public.portal_access_purchases (profile_id) values ($1)`, [ids.ppLegacy])
  ids.nobody = await insert('student')
})
afterAll(async () => { if (db) await db.close() })

describe('V196 release gate and entitlements', () => {
  it('passes its own verification script on a fresh database', async () => {
    const result = await rows(V196_VERIFY)
    expect(result.every((r) => r.ok === true)).toBe(true)
    expect(result.length).toBe(6)
  })

  it('while unreleased, only an admin can record practice', async () => {
    await as(ids.ppBuyer)
    await expect(attempt(ids.ppBuyer)).rejects.toThrow(/row-level security/)
    await as(ids.admin)
    await attempt(ids.admin)
    expect((await rows(`select count(*)::int n from public.acs_practice_attempts`))[0].n).toBe(1)
  })

  it('once released, existing Private Pilot purchasers (both paths) can record practice; others cannot', async () => {
    await release('private_airplane')
    for (const user of [ids.ppBuyer, ids.ppLegacy]) {
      await as(user)
      await attempt(user)
    }
    await as(ids.nobody)
    await expect(attempt(ids.nobody)).rejects.toThrow(/row-level security/)
    await expect(attempt(ids.ppBuyer)).rejects.toThrow(/row-level security/) // cannot write for someone else
  })

  it('a Private Pilot purchaser gains nothing for other certificates', async () => {
    await release('private_airplane')
    await release('instrument_airplane')
    await as(ids.ppBuyer)
    await expect(attempt(ids.ppBuyer, 'instrument_airplane', 'IRA-Q-1', '{IR.I.A.K1}')).rejects.toThrow(/row-level security/)
  })

  it('students only ever see their own records', async () => {
    await release('private_airplane')
    await as(ids.ppBuyer); await attempt(ids.ppBuyer)
    await as(ids.ppLegacy); await attempt(ids.ppLegacy)
    await as(ids.ppBuyer)
    const mine = await rows(`select profile_id from public.acs_practice_attempts`)
    expect(mine.map((r) => r.profile_id)).toEqual([ids.ppBuyer])
  })

  it('anon has no access to any V196 table', async () => {
    await db.exec('reset role')
    await db.exec('set role anon')
    await expect(db.query(`select * from public.acs_practice_attempts`)).rejects.toThrow(/permission denied/)
    await expect(db.query(`select * from public.acs_instructor_assessments`)).rejects.toThrow(/permission denied/)
  })
})

describe('V196 data integrity', () => {
  it('rejects item keys and ACS codes from another certificate', async () => {
    await as(ids.admin)
    await expect(attempt(ids.admin, 'private_airplane', 'IRA-Q-1')).rejects.toThrow(/check constraint/)
    await expect(attempt(ids.admin, 'private_airplane', 'PPL-Q-1', '{IR.I.A.K1}')).rejects.toThrow(/check constraint/)
  })

  it('keeps practice attempts append-only for students', async () => {
    await release('private_airplane')
    await as(ids.ppBuyer)
    await attempt(ids.ppBuyer)
    await expect(db.query(`update public.acs_practice_attempts set outcome = 'incorrect'`)).rejects.toThrow(/permission denied/)
  })

  it('bookmarks distinguish elements from items and are unique', async () => {
    await release('private_airplane')
    await as(ids.ppBuyer)
    await db.query(`insert into public.acs_bookmarks (profile_id, certificate_key, target_type, target_key) values ($1,'private_airplane','element','PA.I.B.R1')`, [ids.ppBuyer])
    await db.query(`insert into public.acs_bookmarks (profile_id, certificate_key, target_type, target_key) values ($1,'private_airplane','item','PPL-Q-1')`, [ids.ppBuyer])
    await expect(db.query(`insert into public.acs_bookmarks (profile_id, certificate_key, target_type, target_key) values ($1,'private_airplane','element','PA.I.B.R1')`, [ids.ppBuyer])).rejects.toThrow(/duplicate key/)
    await expect(db.query(`insert into public.acs_bookmarks (profile_id, certificate_key, target_type, target_key) values ($1,'private_airplane','element','PPL-Q-1')`, [ids.ppBuyer])).rejects.toThrow(/check constraint/)
  })

  it('deficiency entries only carry an element when the code resolved, and stay unique per code', async () => {
    await release('private_airplane')
    await as(ids.ppBuyer)
    const ins = (raw, code, status) => db.query(
      `insert into public.acs_deficiency_entries (profile_id, certificate_key, acs_document, raw_code, element_code, resolution_status) values ($1,'private_airplane','FAA-S-ACS-6C',$2,$3,$4)`,
      [ids.ppBuyer, raw, code, status])
    await ins('PA.I.B.K3a', 'PA.I.B.K3a', 'resolved')
    await ins('PLT058', null, 'legacy_format')
    await expect(ins('PA.I.B.K9', 'PA.I.B.K9', 'not_in_publication')).rejects.toThrow(/check constraint/)
    await expect(ins('pa.i.b.k3a', 'PA.I.B.K3a', 'resolved')).rejects.toThrow(/duplicate key/)
    await db.query(`update public.acs_deficiency_entries set remediation_status = 'studying' where raw_code = 'PA.I.B.K3a'`)
    const [row] = await rows(`select remediation_status, updated_at >= created_at as touched from public.acs_deficiency_entries where raw_code = 'PA.I.B.K3a'`)
    expect(row).toEqual({ remediation_status: 'studying', touched: true })
  })
})

describe('V196 instructor assessments are separate from self-assessment', () => {
  it('a student cannot record an instructor assessment, even for themselves', async () => {
    await release('private_airplane')
    await as(ids.ppBuyer)
    await expect(assess(ids.ppBuyer)).rejects.toThrow(/row-level security|permission denied/)
  })

  it('staff can record one; the assessor and time come from the database', async () => {
    await as(ids.instructor)
    await db.query(
      `insert into public.acs_instructor_assessments (student_id, certificate_key, acs_document, element_code, result, method, assessor_id, assessed_at)
       values ($1, 'private_airplane', 'FAA-S-ACS-6C', 'PA.I.B.S3', 'proficient', 'flight', $2, '2000-01-01')`,
      [ids.ppBuyer, ids.ppBuyer],
    )
    await asSuper()
    const [row] = await rows(`select assessor_id, assessed_at > now() - interval '1 minute' as recent from public.acs_instructor_assessments`)
    expect(row).toEqual({ assessor_id: ids.instructor, recent: true })
  })

  it('staff cannot assess themselves, and assessments cannot be edited', async () => {
    await as(ids.instructor)
    await expect(assess(ids.instructor)).rejects.toThrow()
    await assess(ids.ppBuyer)
    await expect(db.query(`update public.acs_instructor_assessments set result = 'not_yet'`)).rejects.toThrow(/permission denied/)
    await asSuper()
    await expect(db.query(`update public.acs_instructor_assessments set result = 'not_yet'`)).rejects.toThrow(/append-only/)
  })

  it('a student reads their own assessments once released, and nobody else’s', async () => {
    await as(ids.instructor)
    await assess(ids.ppBuyer)
    await assess(ids.ppLegacy)
    await as(ids.ppBuyer)
    expect(await rows(`select * from public.acs_instructor_assessments`)).toEqual([])
    await release('private_airplane')
    await as(ids.ppBuyer)
    expect((await rows(`select student_id from public.acs_instructor_assessments`)).map((r) => r.student_id)).toEqual([ids.ppBuyer])
  })
})

describe('V196 element guides and rollback', () => {
  it('element guides load as drafts through the existing review workflow', async () => {
    await asSuper()
    await db.exec(itemSql('private_airplane', 'element_guides', { id: 'PPL-G-I-B-K3a', acs: ['PA.I.B.K3a'], learning_objective: 'x' }))
    const [row] = await rows(`select status, collection from public.checkride_content_items where item_key = 'PPL-G-I-B-K3a'`)
    expect(row).toEqual({ status: 'draft', collection: 'element_guides' })
    await expect(db.exec(itemSql('private_airplane', 'not_a_collection', { id: 'PPL-G-x', acs: ['PA.I.B.K3a'] }))).rejects.toThrow(/check constraint/)
  })

  it('rolls back cleanly, refusing to drop the collection while guides exist', async () => {
    await asSuper()
    await db.exec(itemSql('private_airplane', 'element_guides', { id: 'PPL-G-I-B-K3a', acs: ['PA.I.B.K3a'] }))
    await expect(db.exec(V196_ROLLBACK)).rejects.toThrow(/element_guides rows exist/)
    await db.exec('rollback')
    await db.query(`delete from public.checkride_content_items where collection = 'element_guides'`)
    await db.exec(V196_ROLLBACK)
    const left = await rows(`select table_name from information_schema.tables where table_name like 'acs\\_%' escape '\\'`)
    expect(left).toEqual([])
    expect((await rows(`select count(*)::int n from public.checkride_products`))[0].n).toBe(3) // V195 intact
  })
})
