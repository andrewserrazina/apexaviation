// V194 multi-certificate Checkride Prep, against real Postgres (pglite).
import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest'
import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { itemSql } from '../../scripts/checkride/generate_seed.mjs'

const PORTAL = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const read = (f) => readFileSync(path.join(PORTAL, f), 'utf8')
const V194 = read('supabase-portal-schema-v194-checkride-prep-products.sql')
const ROLLBACK = read('supabase-portal-schema-v194-checkride-prep-products.rollback.sql')

// Mirrors the production pieces V194 depends on, including Supabase's
// default EXECUTE grant to anon/authenticated on every new function.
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
  create table public.dpe_categories (id text primary key, label text, exam_type text);
  create table public.dpe_questions (id text primary key, category text, question text, model_answer text,
    dpe_evaluating text, real_world_application text, sort_order int, exam_type text,
    common_mistakes text, acs_reference text);
  insert into public.dpe_categories values ('wx', 'Weather', 'private_pilot'), ('ifr', 'IFR', 'instrument');
  insert into public.dpe_questions values ('wx-1','wx','pp q','a','e','r',0,'private_pilot'),
    ('ifr-1','ifr','hidden q','a','e','r',0,'instrument');
`

let db
const ids = {}

const asSuper = async () => { await db.exec('reset role') }
async function as(user, role = 'authenticated') {
  await db.exec('reset role')
  await db.query(`select set_config('test.user', $1, false)`, [user ?? ''])
  await db.exec(`set role ${role}`)
}
const rows = async (sql, params) => (await db.query(sql, params)).rows

async function seedItem(cert, key, extra = {}) {
  await asSuper()
  await db.exec(itemSql(cert, 'questions', { id: key, acs: ['X.I.A.K1'], question: `q ${key}`, ...extra }))
  return (await rows(`select id from public.checkride_content_items where item_key = $1 order by version desc limit 1`, [key]))[0].id
}

async function approve(itemId) {
  await as(ids.admin)
  await db.query(`select public.review_checkride_content($1, 'in_review')`, [itemId])
  await db.query(`select public.review_checkride_content($1, 'approved')`, [itemId])
}

beforeAll(() => { db = undefined })
beforeEach(async () => {
  if (db) await db.close()
  db = new PGlite()
  await db.exec(BOOTSTRAP)
  await db.exec(V194)
  const insert = async (role, unlocked = false) =>
    (await rows(`insert into public.profiles (role, checkride_prep_unlocked) values ($1,$2) returning id`, [role, unlocked]))[0].id
  ids.admin = await insert('admin')
  ids.ppBuyer = await insert('student', true)
  ids.ppLegacy = await insert('student')
  await db.query(`insert into public.portal_access_purchases (profile_id) values ($1)`, [ids.ppLegacy])
  ids.irBuyer = await insert('student')
  await db.query(`insert into public.checkride_entitlements (profile_id, certificate_key, source) values ($1,'instrument_airplane','admin_grant')`, [ids.irBuyer])
  ids.nobody = await insert('student')
})
afterAll(async () => { if (db) await db.close() })

async function access(user, cert) {
  await as(user)
  return (await rows(`select public.has_checkride_prep_access($1) a, public.can_use_checkride_prep($1) u`, [cert]))[0]
}
const release = async (cert) => { await asSuper(); await db.query(`update public.checkride_products set is_public = true where certificate_key = $1`, [cert]) }

describe('release and entitlement boundaries', () => {
  it('ships with every product unreleased', async () => {
    expect((await rows(`select count(*)::int n from public.checkride_products where is_public`))[0].n).toBe(0)
  })

  it('keeps both existing Private Pilot purchase paths, and grants them nothing new', async () => {
    for (const user of [ids.ppBuyer, ids.ppLegacy]) {
      expect((await access(user, 'private_airplane')).a).toBe(true)
      expect((await access(user, 'instrument_airplane')).a).toBe(false)
      expect((await access(user, 'commercial_asel')).a).toBe(false)
    }
  })

  it('an instrument entitlement does not unlock Private or Commercial', async () => {
    expect((await access(ids.irBuyer, 'instrument_airplane')).a).toBe(true)
    expect((await access(ids.irBuyer, 'private_airplane')).a).toBe(false)
    expect((await access(ids.irBuyer, 'commercial_asel')).a).toBe(false)
  })

  it('an entitled student cannot use an unreleased product; an admin can preview it', async () => {
    expect((await access(ids.irBuyer, 'instrument_airplane')).u).toBe(false)
    expect((await access(ids.admin, 'instrument_airplane')).u).toBe(true)
    await release('instrument_airplane')
    expect((await access(ids.irBuyer, 'instrument_airplane')).u).toBe(true)
    expect((await access(ids.nobody, 'instrument_airplane')).u).toBe(false)
  })

  it('revocation removes access', async () => {
    await asSuper()
    await db.query(`update public.checkride_entitlements set revoked_at = now() where profile_id = $1`, [ids.irBuyer])
    expect((await access(ids.irBuyer, 'instrument_airplane')).a).toBe(false)
  })

  it('students cannot grant themselves entitlements or release products', async () => {
    await as(ids.nobody)
    await expect(db.query(`insert into public.checkride_entitlements (profile_id, certificate_key, source) values ($1,'commercial_asel','admin_grant')`, [ids.nobody])).rejects.toThrow()
    await expect(db.query(`update public.checkride_products set is_public = true`)).rejects.toThrow()
  })

  it('never records a Private Pilot entitlement in the new table', async () => {
    await expect(db.query(`insert into public.checkride_entitlements (profile_id, certificate_key, source) values ($1,'private_airplane','stripe')`, [ids.nobody])).rejects.toThrow()
  })

  it('anon can execute none of the new functions', async () => {
    const found = await rows(`select proname from pg_proc where proname in
      ('review_checkride_content','has_checkride_prep_access','can_use_checkride_prep','checkride_content_guard')
      and has_function_privilege('anon', oid, 'execute')`)
    expect(found).toEqual([])
  })
})

describe('content versioning and instructor review', () => {
  it('loads as draft, and is invisible to students', async () => {
    const id = await seedItem('instrument_airplane', 'IRA-Q-1')
    expect((await rows(`select status from public.checkride_content_items where id = $1`, [id]))[0].status).toBe('draft')
    await as(ids.irBuyer)
    expect(await rows(`select * from public.checkride_content_items`)).toEqual([])
    await as(ids.admin)
    expect(await rows(`select item_key from public.checkride_content_items`)).toHaveLength(1)
  })

  it('cannot be inserted as already approved', async () => {
    await db.query(`insert into public.checkride_content_items (certificate_key, collection, item_key, version, status, body, content_hash)
      values ('commercial_asel','questions','CAS-Q-9',1,'approved','{}','h')`)
    expect((await rows(`select status from public.checkride_content_items where item_key='CAS-Q-9'`))[0].status).toBe('draft')
  })

  it('rejects a key belonging to another certificate', async () => {
    await expect(seedItem('commercial_asel', 'IRA-Q-1')).rejects.toThrow(/does not belong/)
  })

  it('only an admin can review, and only through legal transitions', async () => {
    const id = await seedItem('instrument_airplane', 'IRA-Q-1')
    await as(ids.irBuyer)
    await expect(db.query(`select public.review_checkride_content($1, 'in_review')`, [id])).rejects.toThrow(/Only an admin/)
    await as(ids.admin)
    await expect(db.query(`select public.review_checkride_content($1, 'approved')`, [id])).rejects.toThrow(/Cannot move/)
    await db.query(`select public.review_checkride_content($1, 'in_review')`, [id])
    await expect(db.query(`select public.review_checkride_content($1, 'changes_requested')`, [id])).rejects.toThrow(/Notes are required/)
  })

  it('status and body cannot be edited directly, even by the table owner', async () => {
    const id = await seedItem('instrument_airplane', 'IRA-Q-1')
    await expect(db.query(`update public.checkride_content_items set status='approved' where id=$1`, [id])).rejects.toThrow(/review_checkride_content/)
    await expect(db.query(`update public.checkride_content_items set body='{}' where id=$1`, [id])).rejects.toThrow(/immutable/)
  })

  it('re-seeding is idempotent; an edit becomes a new version that replaces the old one on approval', async () => {
    const v1 = await seedItem('instrument_airplane', 'IRA-Q-1')
    await seedItem('instrument_airplane', 'IRA-Q-1')
    expect(await rows(`select version from public.checkride_content_items`)).toHaveLength(1)
    await approve(v1)
    const v2 = await seedItem('instrument_airplane', 'IRA-Q-1', { question: "edited pilot's question" })
    await approve(v2)
    await asSuper()
    expect(await rows(`select version, status from public.checkride_content_items order by version`))
      .toEqual([{ version: 1, status: 'retired' }, { version: 2, status: 'approved' }])
    expect((await rows(`select count(*)::int n from public.checkride_content_review_events`))[0].n).toBe(5)
  })
})

describe('per-certificate progress and binder isolation', () => {
  beforeEach(async () => { await release('instrument_airplane') })
  const progress = (profile, cert, key) => db.query(
    `insert into public.checkride_item_progress (profile_id, certificate_key, item_key, self_rating) values ($1,$2,$3,'confident')`,
    [profile, cert, key])

  it('an entitled student writes their own progress only', async () => {
    await as(ids.irBuyer)
    await progress(ids.irBuyer, 'instrument_airplane', 'IRA-Q-1')
    await expect(progress(ids.nobody, 'instrument_airplane', 'IRA-Q-1')).rejects.toThrow()
    await as(ids.nobody)
    expect(await rows(`select * from public.checkride_item_progress`)).toEqual([])
  })

  it('cannot file one certificate\'s item under another, or write without access', async () => {
    await as(ids.irBuyer)
    await expect(progress(ids.irBuyer, 'instrument_airplane', 'CAS-Q-1')).rejects.toThrow()
    await expect(progress(ids.irBuyer, 'commercial_asel', 'CAS-Q-1')).rejects.toThrow()
  })

  it('binder entries are private and certificate-scoped', async () => {
    await as(ids.irBuyer)
    const add = (cert, section) => db.query(
      `insert into public.checkride_binder_entries (profile_id, certificate_key, section_key, entry_key, value) values ($1,$2,$3,'e','x')`,
      [ids.irBuyer, cert, section])
    await add('instrument_airplane', 'IRA-B-01')
    await expect(add('instrument_airplane', 'PPL-B-01')).rejects.toThrow()
    await as(ids.nobody)
    expect(await rows(`select * from public.checkride_binder_entries`)).toEqual([])
  })

  it('students cannot write oral session records', async () => {
    await as(ids.irBuyer)
    await expect(db.query(`insert into public.checkride_oral_sessions (profile_id, certificate_key) values ($1,'instrument_airplane')`, [ids.irBuyer])).rejects.toThrow()
  })
})

describe('daily question exposure', () => {
  it('still serves the Private Pilot question and nothing else', async () => {
    await as(null, 'anon')
    expect(await rows(`select id from public.get_daily_question()`)).toEqual([{ id: 'wx-1' }])
    expect(await rows(`select id from public.get_daily_question('private_pilot')`)).toEqual([{ id: 'wx-1' }])
    expect(await rows(`select id from public.get_daily_question('instrument')`)).toEqual([])
  })
})

describe('rollback', () => {
  it('removes every new object and keeps the closed exposure closed', async () => {
    await asSuper()
    await db.exec(ROLLBACK)
    expect(await rows(`select 1 from pg_tables where tablename like 'checkride_%'`)).toEqual([])
    expect(await rows(`select id from public.get_daily_question('instrument')`)).toEqual([])
  })
})

describe('publishing approved Private Pilot revisions', () => {
  const PUBLISH = read('checkride-publish-ppl-revisions.sql')
  const revision = { revises: 'wx-1', revision_reason: 'r', question: 'new q', model_answer: 'new a', common_mistakes: ['m1', 'm2'], dpe_evaluating: 'e2', real_world: 'r2' }

  it('changes nothing until approved, then updates in place once with a backup', async () => {
    const id = await seedItem('private_airplane', 'PPL-Q-REV-wx-1', revision)
    await db.exec(PUBLISH)
    expect((await rows(`select question from public.dpe_questions where id='wx-1'`))[0].question).toBe('pp q')

    await approve(id)
    await asSuper()
    await db.exec(PUBLISH)
    await db.exec(PUBLISH)
    expect((await rows(`select question, common_mistakes from public.dpe_questions where id='wx-1'`))[0])
      .toEqual({ question: 'new q', common_mistakes: 'm1 m2' })
    const backup = await rows(`select previous->>'question' q from public.dpe_question_revision_backup`)
    expect(backup).toEqual([{ q: 'pp q' }])
    expect((await rows(`select question from public.dpe_questions where id='ifr-1'`))[0].question).toBe('hidden q')
  })
})
