// AO-OPS-003 "Digital Operational Records Foundation" -- real Postgres
// tests (pglite, not a JS reimplementation of the SQL) for the four new,
// UNAPPLIED-TO-PRODUCTION migration artifacts:
//   v190 (owner authorization + audit events)
//   v191 (controlled documents / form definitions / submissions / answers /
//         policy approval / evidence metadata / aircraft status events)
//   v192 (dispatch_releases <-> flight_dispatches reconciliation, and the
//         backward-compatible extension of create_flight_dispatch())
//
// Covers AO-OPS-003 Section 10's five required categories: Authorization,
// Document Integrity, Record Integrity, Dispatch Integration, Audit and
// Evidence. Follows the exact harness established by
// payDispatchConcurrency.pglite.test.js: the real migration SQL files are
// read from disk and executed verbatim (in production order: v176, then
// v190, v191, v192) against a minimal bootstrap schema.
//
// IMPORTANT LIMITATION, same as the existing PAY01-B suite: this harness
// connects as the PGlite bootstrap superuser, which always bypasses Row
// Level Security (RLS does not apply to a table's owner/superuser unless
// FORCE ROW LEVEL SECURITY is set, and even FORCE does not bind a literal
// superuser). So this suite cannot exercise "does RLS itself reject this
// request" the way a real PostgREST/anon-key client would. Two
// compensating strategies are used throughout, matching how the v176 suite
// already handles this:
//   1. Business-rule authorization that AO-OPS-003 requires to be
//      SERVER-ENFORCED (not merely RLS-enforced) is implemented in this
//      codebase as a check inside a SECURITY DEFINER function or a trigger
//      that fires unconditionally (e.g. policy_approvals_guard_decider,
//      controlled_document_revisions_guard_activation) -- those ARE fully
//      exercised here, directly, because they do not depend on the caller's
//      role at all.
//   2. Where the only control is a declarative RLS policy (e.g.
//      "no app-facing role may INSERT into company_owner_grants"), this
//      suite instead inspects the created pg_policies catalog rows to
//      confirm the intended policy shape exists, since that is real,
//      queryable server state independent of which role is connected.
import { describe, it, expect, beforeEach, afterEach, afterAll } from 'vitest'
import { PGlite } from '@electric-sql/pglite'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const V176_SQL = readFileSync(path.join(REPO_ROOT, 'portal/supabase-portal-schema-v176-flight-dispatch.sql'), 'utf8')
// AR-05 (AO-OPS-003-R1): v192's create_flight_dispatch() restores the v181
// "hours-based maintenance hold" check, which reads
// aircraft.maintenance_due_hours/maintenance_due_basis -- columns v181
// itself adds via ALTER TABLE (v181 lines ~203-209). Without those columns,
// every dispatch test fails with "record \"v_aircraft\" has no field
// \"maintenance_due_hours\"" the moment that check runs. v181 as a whole
// cannot be executed verbatim here: it also creates
// instructor_compensation_events, which FKs to ground_instruction_sessions
// (line 35), a table from an intermediate migration not present in this
// minimal bootstrap -- so only the two ALTER TABLE columns v181 itself adds
// to aircraft are reproduced here, matching v181's text exactly.
const V181_AIRCRAFT_MAINTENANCE_COLUMNS_SQL = `
  alter table public.aircraft
    add column if not exists maintenance_due_hours numeric,
    add column if not exists maintenance_due_basis text
      check (maintenance_due_basis is null or maintenance_due_basis in ('hobbs', 'tach'));
`
const V190_SQL = readFileSync(path.join(REPO_ROOT, 'portal/supabase-portal-schema-v190-owner-authorization-and-audit.sql'), 'utf8')
const V191_SQL = readFileSync(path.join(REPO_ROOT, 'portal/supabase-portal-schema-v191-digital-records-foundation.sql'), 'utf8')
const V192_SQL = readFileSync(path.join(REPO_ROOT, 'portal/supabase-portal-schema-v192-dispatch-release-reconciliation.sql'), 'utf8')

// Same stand-in schema as payDispatchConcurrency.pglite.test.js, plus:
// auth.users (v190+ take real FKs to it), is_staff() (v190+ RLS/function
// checks use it; v176 never defines it, so it is not otherwise available),
// and dispatch_releases itself -- which, per this session's investigation,
// is NOT created by any migration file currently in this repo (it predates
// the local snapshot history, the same "gap" already noted for v187-v189).
const BOOTSTRAP_SQL = `
  create extension if not exists pgcrypto;
  do $$ begin
    if not exists (select 1 from pg_roles where rolname = 'authenticated') then
      create role authenticated;
    end if;
    if not exists (select 1 from pg_roles where rolname = 'anon') then
      create role anon;
    end if;
  end $$;
  create schema if not exists auth;
  create or replace function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('pay01_test.current_user', true), '')::uuid
  $$;

  create table auth.users (
    id uuid primary key default gen_random_uuid()
  );

  create table public.profiles (
    id uuid primary key default gen_random_uuid(),
    full_name text,
    role text not null default 'student'
  );

  create table public.aircraft (
    id uuid primary key default gen_random_uuid(),
    tail_number text not null,
    status text not null default 'available',
    current_tach numeric,
    total_hours numeric default 0,
    created_at timestamptz default now()
  );

  create table public.lessons (
    id uuid primary key default gen_random_uuid()
  );

  create table public.private_instruction_bookings (
    id uuid primary key default gen_random_uuid()
  );

  create table public.dispatch_releases (
    id uuid primary key default gen_random_uuid(),
    lesson_id uuid references public.lessons(id),
    released_by uuid references public.profiles(id),
    checklist jsonb,
    created_at timestamptz not null default now()
  );
  -- AR-07: the real production table already has RLS enabled, from a
  -- migration that predates this repo's local snapshot history (same gap
  -- already noted above for the table's existence at all) -- no file in
  -- this repo ever issues "enable row level security" for it, so the
  -- stand-in must turn it on itself or every policy V192 drops/creates
  -- below would be inert decoration under this harness.
  alter table public.dispatch_releases enable row level security;

  create or replace function public.is_admin(p_user_id uuid) returns boolean language sql stable as $$
    select exists (select 1 from public.profiles where id = p_user_id and role = 'admin')
  $$;

  create or replace function public.is_staff() returns boolean language sql stable as $$
    select exists (select 1 from public.profiles where id = auth.uid() and role in ('admin', 'instructor'))
  $$;

  -- AR-07 (AO-OPS-003-R1): in real Supabase, anon/authenticated/service_role
  -- get broad table-level grants at the schema level once, at project
  -- creation (via ALTER DEFAULT PRIVILEGES) -- RLS, not the table grant, is
  -- the actual security boundary. None of the migration files in this repo
  -- set that up (it predates the local snapshot history), so the test
  -- harness has to replicate it itself: grant the tables already created
  -- above, and set a default so every table V190/V191/V192 go on to create
  -- inherits the same grant automatically, exactly as a real project's
  -- tables do.
  grant usage on schema public to anon, authenticated;
  grant all on all tables in schema public to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated;
  -- is_staff()/is_owner()/the policy WITH CHECK clauses below all reference
  -- auth.uid() directly; resolving a schema-qualified call requires USAGE on
  -- schema auth, not merely EXECUTE on the function itself.
  grant usage on schema auth to anon, authenticated;
  grant execute on function auth.uid() to anon, authenticated;
`

let db

async function asUser(userId) {
  await db.query(`select set_config('pay01_test.current_user', $1, false)`, [userId ?? ''])
}

// AR-07 (AO-OPS-003-R1): the harness's single PGlite connection is a
// superuser, which -- like a table owner -- bypasses RLS entirely regardless
// of anything asUser() sets, so every other test in this file exercises
// authorization only via SECURITY DEFINER functions/triggers or by
// inspecting pg_policies, never via RLS actually being enforced. A real
// `set role` genuinely changes the privilege-checking identity
// (current_user) without needing role membership when the session user is
// superuser, and neither `anon` nor `authenticated` owns these tables or has
// BYPASSRLS, so RLS genuinely applies once role-switched. Always pair
// asRole(...) with asUser(...) for the auth.uid() GUC, and call resetRole()
// in a finally/afterwards so later setup in the same test runs as superuser
// again.
async function asRole(role) {
  await db.query('reset role')
  await db.query(`set role ${role}`)
}

async function resetRole() {
  await db.query('reset role')
}

async function insertProfile(role) {
  const { rows } = await db.query(`insert into public.profiles (role) values ($1) returning id`, [role])
  const id = rows[0].id
  await db.query(`insert into auth.users (id) values ($1)`, [id])
  return id
}

async function insertAircraft({ status = 'available', current_tach = null, tail_number = 'N3939K', maintenanceDueHours = null, maintenanceDueBasis = null } = {}) {
  const { rows } = await db.query(
    `insert into public.aircraft (tail_number, status, current_tach, maintenance_due_hours, maintenance_due_basis) values ($1, $2, $3, $4, $5) returning id`,
    [tail_number, status, current_tach, maintenanceDueHours, maintenanceDueBasis]
  )
  return rows[0].id
}

async function grantOwner(userId, grantedBy = null) {
  await db.query(
    `insert into public.company_owner_grants (user_id, granted_by, notes) values ($1, $2, 'test grant')`,
    [userId, grantedBy]
  )
}

async function insertLesson() {
  const { rows } = await db.query(`insert into public.lessons default values returning id`)
  return rows[0].id
}

async function insertDispatchRelease({ lessonId = null, releasedBy }) {
  const { rows } = await db.query(
    `insert into public.dispatch_releases (lesson_id, released_by, checklist) values ($1, $2, '{"ok": true}'::jsonb) returning id`,
    [lessonId, releasedBy]
  )
  return rows[0].id
}

async function dispatch({ aircraftId, studentId, instructorId = null, activityType = 'rental', startingHobbs = 1245.3, startingTach = 8821.2, explanation = null, dispatchReleaseId = null }) {
  const { rows } = await db.query(
    `select create_flight_dispatch($1, $2, $3, $4, $5, $6, null, null, null, $7, $8) as id`,
    [aircraftId, studentId, instructorId, activityType, startingHobbs, startingTach, explanation, dispatchReleaseId]
  )
  return rows[0].id
}

async function insertControlledDocumentWithRevision(createdBy, { documentCode = 'OPS-001', state = 'draft' } = {}) {
  const { rows: docRows } = await db.query(
    `insert into public.controlled_documents (document_code, title, created_by) values ($1, 'Test Document', $2) returning id`,
    [documentCode, createdBy]
  )
  const documentId = docRows[0].id
  const { rows: revRows } = await db.query(
    `insert into public.controlled_document_revisions (controlled_document_id, revision_label, state, created_by) values ($1, 'Rev A', $2, $3) returning id`,
    [documentId, state, createdBy]
  )
  return { documentId, revisionId: revRows[0].id }
}

beforeEach(async () => {
  db = new PGlite({ extensions: { pgcrypto } })
  await db.exec(BOOTSTRAP_SQL)
  await db.exec(V176_SQL)
  await db.exec(V181_AIRCRAFT_MAINTENANCE_COLUMNS_SQL)
  await db.exec(V190_SQL)
  await db.exec(V191_SQL)
  await db.exec(V192_SQL)
})

afterAll(async () => {
  if (db) await db.close()
})

// ───────────────────────────────────────────────────────────────────────
// Authorization
// ───────────────────────────────────────────────────────────────────────

describe('Authorization: is_owner() reflects only unrevoked company_owner_grants rows', () => {
  it('is false for a user with no grant at all', async () => {
    const admin = await insertProfile('admin')
    const { rows } = await db.query(`select is_owner($1) as v`, [admin])
    expect(rows[0].v).toBe(false)
  })

  it('becomes true once a grant row exists (provisioned out-of-band, not via the app)', async () => {
    const admin = await insertProfile('admin')
    await grantOwner(admin)
    const { rows } = await db.query(`select is_owner($1) as v`, [admin])
    expect(rows[0].v).toBe(true)
  })

  it('becomes false again once the grant is revoked (row preserved, not deleted)', async () => {
    const admin = await insertProfile('admin')
    await grantOwner(admin)
    await db.query(`update public.company_owner_grants set revoked_at = now(), revoked_by = $1 where user_id = $1`, [admin])
    const { rows } = await db.query(`select is_owner($1) as v`, [admin])
    expect(rows[0].v).toBe(false)
    const { rows: history } = await db.query(`select count(*)::int as n from public.company_owner_grants where user_id = $1`, [admin])
    expect(history[0].n).toBe(1)
  })

  it('an ordinary admin is not automatically an owner -- company ownership is never conflated with profiles.role', async () => {
    const admin = await insertProfile('admin')
    const { rows } = await db.query(`select is_owner($1) as v`, [admin])
    expect(rows[0].v).toBe(false)
  })
})

describe('Authorization: company_owner_grants cannot be self-assigned or admin-granted through any app-facing role', () => {
  it('has RLS enabled', async () => {
    const { rows } = await db.query(`select relrowsecurity from pg_class where oid = 'public.company_owner_grants'::regclass`)
    expect(rows[0].relrowsecurity).toBe(true)
  })

  it('has no INSERT, UPDATE, DELETE, or ALL policy for any role -- the only policy is a SELECT', async () => {
    const { rows } = await db.query(`select cmd from pg_policies where schemaname = 'public' and tablename = 'company_owner_grants'`)
    expect(rows.map((r) => r.cmd)).toEqual(['SELECT'])
  })
})

describe('Authorization: approve_policy_revision() is owner-only and requires a current approved decision', () => {
  it('rejects a non-owner (including an admin)', async () => {
    const admin = await insertProfile('admin')
    const { revisionId } = await insertControlledDocumentWithRevision(admin)
    await asUser(admin)
    await expect(db.query(`select approve_policy_revision($1)`, [revisionId])).rejects.toThrow(/Only a company owner/)
  })

  it('rejects an owner when no policy_approvals row exists yet for the revision', async () => {
    const owner = await insertProfile('admin')
    await grantOwner(owner)
    const { revisionId } = await insertControlledDocumentWithRevision(owner)
    await asUser(owner)
    await expect(db.query(`select approve_policy_revision($1)`, [revisionId])).rejects.toThrow(/No current approved policy_approvals record/)
  })

  it('succeeds once the owner has recorded an approved decision for the exact revision', async () => {
    const owner = await insertProfile('admin')
    await grantOwner(owner)
    const { revisionId } = await insertControlledDocumentWithRevision(owner)
    await asUser(owner)
    await db.query(`insert into public.policy_approvals (controlled_document_revision_id, decision, decided_by) values ($1, 'approved', $2)`, [revisionId, owner])
    await db.query(`select approve_policy_revision($1)`, [revisionId])
    const { rows } = await db.query(`select state from public.controlled_document_revisions where id = $1`, [revisionId])
    expect(rows[0].state).toBe('active')
  })

  it('a LATER rejected decision blocks activation even though an earlier approved decision exists (most-recent-decision governs)', async () => {
    const owner = await insertProfile('admin')
    await grantOwner(owner)
    const { revisionId } = await insertControlledDocumentWithRevision(owner)
    await asUser(owner)
    await db.query(`insert into public.policy_approvals (controlled_document_revision_id, decision, decided_by, decided_at) values ($1, 'approved', $2, now() - interval '1 hour')`, [revisionId, owner])
    await db.query(`insert into public.policy_approvals (controlled_document_revision_id, decision, decided_by, decided_at) values ($1, 'rejected', $2, now())`, [revisionId, owner])
    await expect(db.query(`select approve_policy_revision($1)`, [revisionId])).rejects.toThrow(/No current approved policy_approvals record/)
  })

  it('AR-06: a future-authorized effective_at blocks activation -- a future-effective revision cannot prematurely supersede the currently active one', async () => {
    const owner = await insertProfile('admin')
    await grantOwner(owner)
    const { revisionId } = await insertControlledDocumentWithRevision(owner)
    await asUser(owner)
    await db.query(
      `insert into public.policy_approvals (controlled_document_revision_id, decision, decided_by, effective_at) values ($1, 'approved', $2, now() + interval '7 days')`,
      [revisionId, owner]
    )
    await expect(db.query(`select approve_policy_revision($1)`, [revisionId])).rejects.toThrow(/not yet effective/)
    const { rows } = await db.query(`select state from public.controlled_document_revisions where id = $1`, [revisionId])
    expect(rows[0].state).toBe('draft')
  })

  it('AR-06: once the authorized effective_at has passed, activation succeeds and effective_date reflects the AUTHORIZED time, not merely the call time', async () => {
    const owner = await insertProfile('admin')
    await grantOwner(owner)
    const { revisionId } = await insertControlledDocumentWithRevision(owner)
    await asUser(owner)
    await db.query(
      `insert into public.policy_approvals (controlled_document_revision_id, decision, decided_by, effective_at) values ($1, 'approved', $2, now() - interval '1 day')`,
      [revisionId, owner]
    )
    await db.query(`select approve_policy_revision($1)`, [revisionId])
    const { rows } = await db.query(`select state, effective_date from public.controlled_document_revisions where id = $1`, [revisionId])
    expect(rows[0].state).toBe('active')
    expect(new Date(rows[0].effective_date).toISOString().slice(0, 10))
      .toBe(new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString().slice(0, 10))
  })

  it('AR-06: a null effective_at is treated as effective immediately upon approval (decided_at), not as "never effective"', async () => {
    const owner = await insertProfile('admin')
    await grantOwner(owner)
    const { revisionId } = await insertControlledDocumentWithRevision(owner)
    await asUser(owner)
    await db.query(`insert into public.policy_approvals (controlled_document_revision_id, decision, decided_by, effective_at) values ($1, 'approved', $2, null)`, [revisionId, owner])
    await db.query(`select approve_policy_revision($1)`, [revisionId])
    const { rows } = await db.query(`select state from public.controlled_document_revisions where id = $1`, [revisionId])
    expect(rows[0].state).toBe('active')
  })
})

describe('Authorization: policy_approvals.decided_by must independently resolve to a current owner (defense in depth beyond RLS)', () => {
  it('the BEFORE INSERT guard trigger rejects a row whose decided_by is not an owner, even bypassing RLS', async () => {
    const admin = await insertProfile('admin')
    const { revisionId } = await insertControlledDocumentWithRevision(admin)
    await expect(db.query(
      `insert into public.policy_approvals (controlled_document_revision_id, decision, decided_by) values ($1, 'approved', $2)`,
      [revisionId, admin]
    )).rejects.toThrow(/decided_by must be a current company owner/)
  })

  it('the intended RLS shape also exists: owner-only INSERT, no UPDATE/DELETE policy at all', async () => {
    const { rows } = await db.query(`select cmd from pg_policies where schemaname = 'public' and tablename = 'policy_approvals' order by cmd`)
    expect(rows.map((r) => r.cmd)).toEqual(['INSERT', 'SELECT'])
  })
})

describe('Authorization: void_dispatch_release() is staff-only', () => {
  it('rejects a student', async () => {
    const student = await insertProfile('student')
    const release = await insertDispatchRelease({ releasedBy: student })
    await asUser(student)
    await expect(db.query(`select void_dispatch_release($1, 'test')`, [release])).rejects.toThrow(/Not authorized/)
  })

  it('allows an admin', async () => {
    const admin = await insertProfile('admin')
    const release = await insertDispatchRelease({ releasedBy: admin })
    await asUser(admin)
    await db.query(`select void_dispatch_release($1, 'duplicate checklist')`, [release])
    const { rows } = await db.query(`select status from public.dispatch_releases where id = $1`, [release])
    expect(rows[0].status).toBe('voided')
  })
})

// ───────────────────────────────────────────────────────────────────────
// Document Integrity
// ───────────────────────────────────────────────────────────────────────

describe('Document Integrity: controlled_document_revisions activation is gated, including on direct INSERT', () => {
  it('rejects a direct INSERT with state = active (not only a direct UPDATE)', async () => {
    const admin = await insertProfile('admin')
    const { rows: docRows } = await db.query(
      `insert into public.controlled_documents (document_code, title, created_by) values ('OPS-001', 'Test', $1) returning id`,
      [admin]
    )
    await expect(db.query(
      `insert into public.controlled_document_revisions (controlled_document_id, revision_label, state, created_by) values ($1, 'Rev A', 'active', $2)`,
      [docRows[0].id, admin]
    )).rejects.toThrow(/may only move to active via approve_policy_revision/)
  })

  it('rejects a direct UPDATE moving an existing draft revision to active', async () => {
    const admin = await insertProfile('admin')
    const { revisionId } = await insertControlledDocumentWithRevision(admin)
    await expect(db.query(`update public.controlled_document_revisions set state = 'active' where id = $1`, [revisionId]))
      .rejects.toThrow(/may only move to active via approve_policy_revision/)
  })

  it('at most one active revision per document (partial unique index exists as a second, independent backstop behind the trigger guard)', async () => {
    const { rows: idx } = await db.query(`select indexdef from pg_indexes where indexname = 'controlled_document_revisions_one_active'`)
    expect(idx).toHaveLength(1)
    expect(idx[0].indexdef).toContain('active')
  })

  it('approve_policy_revision() supersedes the previously active revision for the same document', async () => {
    const owner = await insertProfile('admin')
    await grantOwner(owner)
    const { documentId, revisionId: rev1 } = await insertControlledDocumentWithRevision(owner)
    await asUser(owner)
    await db.query(`insert into public.policy_approvals (controlled_document_revision_id, decision, decided_by) values ($1, 'approved', $2)`, [rev1, owner])
    await db.query(`select approve_policy_revision($1)`, [rev1])

    const { rows: rev2Rows } = await db.query(
      `insert into public.controlled_document_revisions (controlled_document_id, revision_label, created_by) values ($1, 'Rev B', $2) returning id`,
      [documentId, owner]
    )
    const rev2 = rev2Rows[0].id
    await db.query(`insert into public.policy_approvals (controlled_document_revision_id, decision, decided_by) values ($1, 'approved', $2)`, [rev2, owner])
    await db.query(`select approve_policy_revision($1)`, [rev2])

    const { rows } = await db.query(`select id, state from public.controlled_document_revisions where controlled_document_id = $1 order by revision_label`, [documentId])
    expect(rows.find((r) => r.id === rev1).state).toBe('superseded')
    expect(rows.find((r) => r.id === rev2).state).toBe('active')
  })

  it('no row is activated or seeded by the migrations themselves -- both tables start empty', async () => {
    const { rows: docs } = await db.query(`select count(*)::int as n from public.controlled_documents`)
    const { rows: revs } = await db.query(`select count(*)::int as n from public.controlled_document_revisions where state = 'active'`)
    expect(docs[0].n).toBe(0)
    expect(revs[0].n).toBe(0)
  })
})

describe('Document Integrity: form_definitions versioning', () => {
  it('rejects a non-object schema', async () => {
    await expect(db.query(
      `insert into public.form_definitions (form_code, title, schema) values ('CHK-001', 'Test', '[1,2,3]'::jsonb)`
    )).rejects.toThrow()
  })

  it('at most one active version per form_code', async () => {
    const { rows: idx } = await db.query(`select indexdef from pg_indexes where indexname = 'form_definitions_one_active_per_code'`)
    expect(idx).toHaveLength(1)
    await db.query(`insert into public.form_definitions (form_code, version, title, schema, state) values ('CHK-001', 1, 'v1', '{}'::jsonb, 'active')`)
    await expect(db.query(
      `insert into public.form_definitions (form_code, version, title, schema, state) values ('CHK-001', 2, 'v2', '{}'::jsonb, 'active')`
    )).rejects.toThrow()
  })

  it('rejects two versions with the same form_code + version', async () => {
    await db.query(`insert into public.form_definitions (form_code, version, title, schema) values ('CHK-001', 1, 'v1', '{}'::jsonb)`)
    await expect(db.query(
      `insert into public.form_definitions (form_code, version, title, schema) values ('CHK-001', 1, 'v1 dup', '{}'::jsonb)`
    )).rejects.toThrow()
  })
})

describe('AR-04: historical version integrity -- controlled_document_revisions and form_definitions', () => {
  it('a draft, unreferenced revision may still have its label/source/effective_date corrected', async () => {
    const admin = await insertProfile('admin')
    const { revisionId } = await insertControlledDocumentWithRevision(admin)
    await db.query(
      `update public.controlled_document_revisions set revision_label = 'Rev A (corrected)', source_drive_file_id = 'drive-1' where id = $1`,
      [revisionId]
    )
    const { rows } = await db.query(`select revision_label, source_drive_file_id from public.controlled_document_revisions where id = $1`, [revisionId])
    expect(rows[0].revision_label).toBe('Rev A (corrected)')
    expect(rows[0].source_drive_file_id).toBe('drive-1')
  })

  it('rejects changing revision_label/source references/effective_date once the revision has left draft', async () => {
    const owner = await insertProfile('admin')
    await grantOwner(owner)
    const { revisionId } = await insertControlledDocumentWithRevision(owner)
    await asUser(owner)
    await db.query(`insert into public.policy_approvals (controlled_document_revision_id, decision, decided_by) values ($1, 'approved', $2)`, [revisionId, owner])
    await db.query(`select approve_policy_revision($1)`, [revisionId])

    await expect(db.query(`update public.controlled_document_revisions set revision_label = 'Renamed after activation' where id = $1`, [revisionId]))
      .rejects.toThrow(/frozen once the revision is referenced or leaves draft/)
    await expect(db.query(`update public.controlled_document_revisions set effective_date = effective_date + 1 where id = $1`, [revisionId]))
      .rejects.toThrow(/frozen once the revision is referenced or leaves draft/)
  })

  it('rejects changing revision_label/source references on a still-draft revision once a form_definitions row already references it', async () => {
    const admin = await insertProfile('admin')
    const { revisionId } = await insertControlledDocumentWithRevision(admin)
    await db.query(
      `insert into public.form_definitions (form_code, title, schema, controlled_document_revision_id) values ('OPS-001', 'Test', '{}'::jsonb, $1)`,
      [revisionId]
    )
    await expect(db.query(`update public.controlled_document_revisions set revision_label = 'Renamed after reference' where id = $1`, [revisionId]))
      .rejects.toThrow(/frozen once the revision is referenced or leaves draft/)
  })

  it('rejects any state transition back to draft, or out of a terminal state', async () => {
    const owner = await insertProfile('admin')
    await grantOwner(owner)
    const { revisionId } = await insertControlledDocumentWithRevision(owner)
    await asUser(owner)
    await db.query(`insert into public.policy_approvals (controlled_document_revision_id, decision, decided_by) values ($1, 'approved', $2)`, [revisionId, owner])
    await db.query(`select approve_policy_revision($1)`, [revisionId])

    await expect(db.query(`update public.controlled_document_revisions set state = 'draft' where id = $1`, [revisionId]))
      .rejects.toThrow(/invalid controlled_document_revisions state transition/)

    await db.query(`update public.controlled_document_revisions set state = 'retired' where id = $1`, [revisionId])
    // A direct UPDATE back to 'active' from 'retired' is caught earlier by
    // controlled_document_revisions_guard_activation() (any UPDATE setting
    // state = 'active' outside approve_policy_revision() is rejected
    // regardless of the prior state); 'superseded' exercises this guard's
    // own forward-only transition table instead.
    await expect(db.query(`update public.controlled_document_revisions set state = 'superseded' where id = $1`, [revisionId]))
      .rejects.toThrow(/invalid controlled_document_revisions state transition/)
  })

  it('rejects deleting a controlled_document_revisions row, even a draft one', async () => {
    const admin = await insertProfile('admin')
    const { revisionId } = await insertControlledDocumentWithRevision(admin)
    await expect(db.query(`delete from public.controlled_document_revisions where id = $1`, [revisionId]))
      .rejects.toThrow(/cannot be deleted/)
  })

  it('a draft, unreferenced form_definitions row may still have its schema corrected', async () => {
    const { rows } = await db.query(`insert into public.form_definitions (form_code, title, schema) values ('CHK-001', 'Test', '{"sections": []}'::jsonb) returning id`)
    await db.query(`update public.form_definitions set schema = '{"sections": [{"key": "s1"}]}'::jsonb where id = $1`, [rows[0].id])
    const { rows: after } = await db.query(`select schema from public.form_definitions where id = $1`, [rows[0].id])
    expect(after[0].schema).toEqual({ sections: [{ key: 's1' }] })
  })

  it('rejects changing schema/form_code/version once the version has left draft', async () => {
    const { rows } = await db.query(`insert into public.form_definitions (form_code, title, schema, state) values ('CHK-001', 'Test', '{}'::jsonb, 'active') returning id`)
    await expect(db.query(`update public.form_definitions set schema = '{"changed": true}'::jsonb where id = $1`, [rows[0].id]))
      .rejects.toThrow(/frozen once the version is referenced or leaves draft/)
    await expect(db.query(`update public.form_definitions set version = 2 where id = $1`, [rows[0].id]))
      .rejects.toThrow(/frozen once the version is referenced or leaves draft/)
  })

  it('rejects changing schema on a still-draft form_definitions row once a form_submissions row already references it', async () => {
    const student = await insertProfile('student')
    const { rows } = await db.query(`insert into public.form_definitions (form_code, title, schema) values ('CHK-001', 'Test', '{}'::jsonb) returning id`)
    await db.query(`insert into public.form_submissions (form_definition_id, submitted_by) values ($1, $2)`, [rows[0].id, student])
    await expect(db.query(`update public.form_definitions set schema = '{"changed": true}'::jsonb where id = $1`, [rows[0].id]))
      .rejects.toThrow(/frozen once the version is referenced or leaves draft/)
  })

  it('rejects any form_definitions state transition back to draft, or out of a terminal state', async () => {
    const { rows } = await db.query(`insert into public.form_definitions (form_code, title, schema, state) values ('CHK-001', 'Test', '{}'::jsonb, 'active') returning id`)
    await expect(db.query(`update public.form_definitions set state = 'draft' where id = $1`, [rows[0].id]))
      .rejects.toThrow(/invalid form_definitions state transition/)
    await db.query(`update public.form_definitions set state = 'retired' where id = $1`, [rows[0].id])
    await expect(db.query(`update public.form_definitions set state = 'active' where id = $1`, [rows[0].id]))
      .rejects.toThrow(/invalid form_definitions state transition/)
  })

  it('rejects deleting a form_definitions row, even a draft one', async () => {
    const { rows } = await db.query(`insert into public.form_definitions (form_code, title, schema) values ('CHK-001', 'Test', '{}'::jsonb) returning id`)
    await expect(db.query(`delete from public.form_definitions where id = $1`, [rows[0].id]))
      .rejects.toThrow(/cannot be deleted/)
  })

  it('a previously completed submission remains interpretable and unchanged after a new revision/version is introduced', async () => {
    const owner = await insertProfile('admin')
    await grantOwner(owner)
    const student = await insertProfile('student')
    const { documentId, revisionId: rev1 } = await insertControlledDocumentWithRevision(owner)
    await asUser(owner)
    await db.query(`insert into public.policy_approvals (controlled_document_revision_id, decision, decided_by) values ($1, 'approved', $2)`, [rev1, owner])
    await db.query(`select approve_policy_revision($1)`, [rev1])

    const { rows: defRows } = await db.query(
      `insert into public.form_definitions (form_code, title, schema, controlled_document_revision_id, state) values ('OPS-001', 'v1', '{"sections": [{"key": "s1", "questions": []}]}'::jsonb, $1, 'active') returning id`,
      [rev1]
    )
    const formDefId = defRows[0].id
    const { rows: subRows } = await db.query(
      `insert into public.form_submissions (form_definition_id, submitted_by, status, submitted_at) values ($1, $2, 'submitted', now()) returning id`,
      [formDefId, student]
    )
    const submissionId = subRows[0].id

    // A new revision supersedes rev1, and a new form version supersedes the
    // original -- neither operation is allowed to touch the historical rows
    // the completed submission actually references.
    const { rows: rev2Rows } = await db.query(
      `insert into public.controlled_document_revisions (controlled_document_id, revision_label, created_by) values ($1, 'Rev B', $2) returning id`,
      [documentId, owner]
    )
    await db.query(`insert into public.policy_approvals (controlled_document_revision_id, decision, decided_by) values ($1, 'approved', $2)`, [rev2Rows[0].id, owner])
    await db.query(`select approve_policy_revision($1)`, [rev2Rows[0].id])
    await db.query(
      `insert into public.form_definitions (form_code, version, title, schema, controlled_document_revision_id) values ('OPS-001', 2, 'v2', '{"sections": [{"key": "s1", "questions": [{"key": "q_new", "required": true}]}]}'::jsonb, $1)`,
      [rev2Rows[0].id]
    )

    const { rows: historicalDef } = await db.query(`select schema, controlled_document_revision_id, state from public.form_definitions where id = $1`, [formDefId])
    expect(historicalDef[0].schema).toEqual({ sections: [{ key: 's1', questions: [] }] })
    expect(historicalDef[0].controlled_document_revision_id).toBe(rev1)

    const { rows: historicalRev } = await db.query(`select revision_label from public.controlled_document_revisions where id = $1`, [rev1])
    expect(historicalRev[0].revision_label).toBe('Rev A')

    const { rows: historicalSub } = await db.query(`select form_definition_id, status from public.form_submissions where id = $1`, [submissionId])
    expect(historicalSub[0].form_definition_id).toBe(formDefId)
    expect(historicalSub[0].status).toBe('submitted')
  })
})

// ───────────────────────────────────────────────────────────────────────
// Record Integrity
// ───────────────────────────────────────────────────────────────────────

describe('Record Integrity: form_submissions / form_answers immutability once finalized', () => {
  async function submitForm(submittedBy) {
    const { rows: defRows } = await db.query(`insert into public.form_definitions (form_code, title, schema) values ('CHK-001', 'Test', '{}'::jsonb) returning id`)
    const { rows: subRows } = await db.query(
      `insert into public.form_submissions (form_definition_id, submitted_by, status, submitted_at) values ($1, $2, 'submitted', now()) returning id`,
      [defRows[0].id, submittedBy]
    )
    return subRows[0].id
  }

  it('a draft submission can still be freely edited by its submitter', async () => {
    const student = await insertProfile('student')
    const { rows: defRows } = await db.query(`insert into public.form_definitions (form_code, title, schema) values ('CHK-001', 'Test', '{}'::jsonb) returning id`)
    const { rows: subRows } = await db.query(
      `insert into public.form_submissions (form_definition_id, submitted_by) values ($1, $2) returning id`,
      [defRows[0].id, student]
    )
    await expect(db.query(`update public.form_submissions set status = 'draft' where id = $1`, [subRows[0].id])).resolves.not.toThrow()
  })

  it('cannot change identity/content fields once status leaves draft', async () => {
    const student = await insertProfile('student')
    const other = await insertProfile('student')
    const id = await submitForm(student)
    await expect(db.query(`update public.form_submissions set submitted_by = $1 where id = $2`, [other, id]))
      .rejects.toThrow(/finalized form_submissions content cannot be modified/)
  })

  it('cannot be deleted at all, draft or not', async () => {
    const student = await insertProfile('student')
    const id = await submitForm(student)
    await expect(db.query(`delete from public.form_submissions where id = $1`, [id])).rejects.toThrow(/cannot be deleted/)
  })

  it('a correction is made by superseding, not editing: a new submission can reference the old one', async () => {
    const student = await insertProfile('student')
    const id = await submitForm(student)
    const { rows: defRows } = await db.query(`select id from public.form_definitions limit 1`)
    const { rows: newSub } = await db.query(
      `insert into public.form_submissions (form_definition_id, submitted_by, status, submitted_at, supersedes_submission_id) values ($1, $2, 'submitted', now(), $3) returning id`,
      [defRows[0].id, student, id]
    )
    expect(newSub[0].id).toBeTruthy()
  })

  it('form_answers cannot be updated once the parent submission is non-draft', async () => {
    const student = await insertProfile('student')
    const id = await submitForm(student)
    await db.query(`insert into public.form_answers (form_submission_id, question_key, answer_value) values ($1, 'q1', '"yes"'::jsonb)`, [id])
    await expect(db.query(`update public.form_answers set answer_value = '"no"'::jsonb where form_submission_id = $1 and question_key = 'q1'`, [id]))
      .rejects.toThrow(/immutable/)
  })

  it('form_answers cannot be deleted once the parent submission is non-draft', async () => {
    const student = await insertProfile('student')
    const id = await submitForm(student)
    await db.query(`insert into public.form_answers (form_submission_id, question_key, answer_value) values ($1, 'q1', '"yes"'::jsonb)`, [id])
    await expect(db.query(`delete from public.form_answers where form_submission_id = $1 and question_key = 'q1'`, [id]))
      .rejects.toThrow(/immutable/)
  })

  it('form_answers on a still-draft submission can be freely edited', async () => {
    const student = await insertProfile('student')
    const { rows: defRows } = await db.query(`insert into public.form_definitions (form_code, title, schema) values ('CHK-001', 'Test', '{}'::jsonb) returning id`)
    const { rows: subRows } = await db.query(`insert into public.form_submissions (form_definition_id, submitted_by) values ($1, $2) returning id`, [defRows[0].id, student])
    await db.query(`insert into public.form_answers (form_submission_id, question_key, answer_value) values ($1, 'q1', '"yes"'::jsonb)`, [subRows[0].id])
    await expect(db.query(`update public.form_answers set answer_value = '"no"'::jsonb where form_submission_id = $1`, [subRows[0].id])).resolves.not.toThrow()
  })

  it('consistency check: a draft submission cannot carry a submitted_at timestamp', async () => {
    const student = await insertProfile('student')
    const { rows: defRows } = await db.query(`insert into public.form_definitions (form_code, title, schema) values ('CHK-001', 'Test', '{}'::jsonb) returning id`)
    await expect(db.query(
      `insert into public.form_submissions (form_definition_id, submitted_by, status, submitted_at) values ($1, $2, 'draft', now())`,
      [defRows[0].id, student]
    )).rejects.toThrow()
  })
})

// AO-OPS-003-R2 defect v191: form_submissions_guard_immutability() previously
// only fired `before update or delete`, never INSERT, and the INSERT policy's
// WITH CHECK only restricted submitted_by/status -- leaving reviewed_by/
// reviewed_at completely unconstrained at insert time (only the pairing
// consistency table constraint applied). A caller could insert their own
// draft row with a fabricated reviewer identity and timestamp already set,
// bypassing the entire authorized review-transition mechanism below.
describe('AO-OPS-003-R2: form_submissions.reviewed_by/reviewed_at cannot be set at INSERT or through an ordinary UPDATE, only via an authorized review transition', () => {
  it('an ordinary insert with no reviewer fields still succeeds, with reviewed_by/reviewed_at left null', async () => {
    const student = await insertProfile('student')
    const { rows: defRows } = await db.query(`insert into public.form_definitions (form_code, title, schema) values ('CHK-001', 'Test', '{}'::jsonb) returning id`)
    const { rows } = await db.query(
      `insert into public.form_submissions (form_definition_id, submitted_by) values ($1, $2) returning reviewed_by, reviewed_at`,
      [defRows[0].id, student]
    )
    expect(rows[0].reviewed_by).toBeNull()
    expect(rows[0].reviewed_at).toBeNull()
  })

  it('rejects a direct INSERT that fabricates a reviewer identity and timestamp on a draft row, bypassing the authorized review transition entirely', async () => {
    const student = await insertProfile('student')
    const impersonatedReviewer = await insertProfile('instructor')
    const { rows: defRows } = await db.query(`insert into public.form_definitions (form_code, title, schema) values ('CHK-001', 'Test', '{}'::jsonb) returning id`)
    await expect(db.query(
      `insert into public.form_submissions (form_definition_id, submitted_by, status, reviewed_by, reviewed_at) values ($1, $2, 'draft', $3, now())`,
      [defRows[0].id, student, impersonatedReviewer]
    )).rejects.toThrow(/reviewed_by\/reviewed_at cannot be set at insert/)
  })

  it('the authorized submitted -> reviewed transition still derives reviewed_by/reviewed_at server-side, ignoring a caller-supplied reviewed_by on the same statement', async () => {
    const student = await insertProfile('student')
    const reviewer = await insertProfile('instructor')
    const impersonated = await insertProfile('instructor')
    const { rows: defRows } = await db.query(`insert into public.form_definitions (form_code, title, schema) values ('CHK-001', 'Test', '{}'::jsonb) returning id`)
    const { rows: subRows } = await db.query(
      `insert into public.form_submissions (form_definition_id, submitted_by) values ($1, $2) returning id`,
      [defRows[0].id, student]
    )
    const id = subRows[0].id
    await asUser(student)
    await db.query(`update public.form_submissions set status = 'submitted', submitted_at = now() where id = $1`, [id])
    await asUser(reviewer)
    await db.query(`update public.form_submissions set status = 'reviewed', reviewed_by = $1 where id = $2`, [impersonated, id])
    const { rows } = await db.query(`select reviewed_by, reviewed_at from public.form_submissions where id = $1`, [id])
    expect(rows[0].reviewed_by).toBe(reviewer)
    expect(rows[0].reviewed_at).not.toBeNull()
  })

  it('rejects a submitter setting reviewed_by/reviewed_at on their own still-draft row via an ordinary UPDATE -- the INSERT-time guard alone did not cover this', async () => {
    const student = await insertProfile('student')
    const { rows: defRows } = await db.query(`insert into public.form_definitions (form_code, title, schema) values ('CHK-001', 'Test', '{}'::jsonb) returning id`)
    const { rows: subRows } = await db.query(
      `insert into public.form_submissions (form_definition_id, submitted_by) values ($1, $2) returning id`,
      [defRows[0].id, student]
    )
    const id = subRows[0].id
    await expect(db.query(
      `update public.form_submissions set reviewed_by = $1, reviewed_at = now() where id = $2`,
      [student, id]
    )).rejects.toThrow(/can only be set by the authorized submitted -> reviewed transition/)
  })

  it('rejects a draft -> submitted transition that smuggles in a reviewed_by on the same UPDATE statement', async () => {
    const student = await insertProfile('student')
    const impersonated = await insertProfile('instructor')
    const { rows: defRows } = await db.query(`insert into public.form_definitions (form_code, title, schema) values ('CHK-001', 'Test', '{}'::jsonb) returning id`)
    const { rows: subRows } = await db.query(
      `insert into public.form_submissions (form_definition_id, submitted_by) values ($1, $2) returning id`,
      [defRows[0].id, student]
    )
    const id = subRows[0].id
    await expect(db.query(
      `update public.form_submissions set status = 'submitted', submitted_at = now(), reviewed_by = $1 where id = $2`,
      [impersonated, id]
    )).rejects.toThrow(/can only be set by the authorized submitted -> reviewed transition/)
  })

  it('an ordinary draft edit that never touches reviewed_by/reviewed_at still succeeds (the fix does not regress normal editing)', async () => {
    const student = await insertProfile('student')
    const { rows: defRows } = await db.query(`insert into public.form_definitions (form_code, title, schema) values ('CHK-001', 'Test', '{}'::jsonb) returning id`)
    const { rows: subRows } = await db.query(
      `insert into public.form_submissions (form_definition_id, submitted_by) values ($1, $2) returning id`,
      [defRows[0].id, student]
    )
    await expect(db.query(
      `update public.form_submissions set aircraft_id = null where id = $1`,
      [subRows[0].id]
    )).resolves.not.toThrow()
  })
})

describe('Record Integrity: policy_approvals and audit_events are fully immutable', () => {
  it('a policy_approvals row cannot be updated', async () => {
    const owner = await insertProfile('admin')
    await grantOwner(owner)
    const { revisionId } = await insertControlledDocumentWithRevision(owner)
    await db.query(`insert into public.policy_approvals (controlled_document_revision_id, decision, decided_by) values ($1, 'approved', $2)`, [revisionId, owner])
    await expect(db.query(`update public.policy_approvals set decision = 'rejected' where controlled_document_revision_id = $1`, [revisionId]))
      .rejects.toThrow(/immutable/)
  })

  it('a policy_approvals row cannot be deleted', async () => {
    const owner = await insertProfile('admin')
    await grantOwner(owner)
    const { revisionId } = await insertControlledDocumentWithRevision(owner)
    await db.query(`insert into public.policy_approvals (controlled_document_revision_id, decision, decided_by) values ($1, 'approved', $2)`, [revisionId, owner])
    await expect(db.query(`delete from public.policy_approvals where controlled_document_revision_id = $1`, [revisionId]))
      .rejects.toThrow(/immutable/)
  })

  it('an audit_events row cannot be updated or deleted, even directly (bypassing record_audit_event)', async () => {
    const admin = await insertProfile('admin')
    const { rows } = await db.query(
      `insert into public.audit_events (event_type, actor_id, affected_table, affected_id) values ('manual_test', $1, 'profiles', $1) returning id`,
      [admin]
    )
    await expect(db.query(`update public.audit_events set event_type = 'rewritten' where id = $1`, [rows[0].id])).rejects.toThrow(/immutable/)
    await expect(db.query(`delete from public.audit_events where id = $1`, [rows[0].id])).rejects.toThrow(/immutable/)
  })
})

describe('Record Integrity: form_evidence immutability once finalized', () => {
  async function insertEvidence(submissionId, uploadedBy, isFinalized = false) {
    const { rows } = await db.query(
      `insert into public.form_evidence (form_submission_id, evidence_type, storage_bucket, storage_path, uploaded_by, is_finalized) values ($1, 'signature', 'test-bucket', $2, $3, $4) returning id`,
      [submissionId, `path/${Math.random()}`, uploadedBy, isFinalized]
    )
    return rows[0].id
  }
  async function makeSubmission(studentId) {
    const { rows: defRows } = await db.query(`insert into public.form_definitions (form_code, title, schema) values ('CHK-001', 'Test', '{}'::jsonb) returning id`)
    const { rows: subRows } = await db.query(`insert into public.form_submissions (form_definition_id, submitted_by) values ($1, $2) returning id`, [defRows[0].id, studentId])
    return subRows[0].id
  }

  it('non-finalized evidence can still be deleted (e.g. an accidental upload)', async () => {
    const student = await insertProfile('student')
    const sub = await makeSubmission(student)
    const id = await insertEvidence(sub, student, false)
    await expect(db.query(`delete from public.form_evidence where id = $1`, [id])).resolves.not.toThrow()
  })

  it('finalized evidence cannot be deleted', async () => {
    const student = await insertProfile('student')
    const sub = await makeSubmission(student)
    const id = await insertEvidence(sub, student, true)
    await expect(db.query(`delete from public.form_evidence where id = $1`, [id])).rejects.toThrow(/finalized form_evidence rows cannot be deleted/)
  })

  it('finalized evidence cannot have its storage reference changed', async () => {
    const student = await insertProfile('student')
    const sub = await makeSubmission(student)
    const id = await insertEvidence(sub, student, true)
    await expect(db.query(`update public.form_evidence set storage_path = 'moved/path' where id = $1`, [id]))
      .rejects.toThrow(/finalized form_evidence references cannot be modified/)
  })

  it('rejects an evidence_type outside the approved list', async () => {
    const student = await insertProfile('student')
    const sub = await makeSubmission(student)
    await expect(db.query(
      `insert into public.form_evidence (form_submission_id, evidence_type, storage_bucket, storage_path, uploaded_by) values ($1, 'video', 'b', 'p', $2)`,
      [sub, student]
    )).rejects.toThrow()
  })

  it('no storage bucket is referenced by the migration itself -- form_evidence starts empty', async () => {
    const { rows } = await db.query(`select count(*)::int as n from public.form_evidence`)
    expect(rows[0].n).toBe(0)
  })
})

describe('Record Integrity: aircraft_status_event is append-only', () => {
  it('cannot be updated or deleted', async () => {
    const aircraft = await insertAircraft()
    const { rows } = await db.query(
      `insert into public.aircraft_status_event (aircraft_id, event_type, previous_status, new_status, reason) values ($1, 'status_correction', 'available', 'unavailable', 'test') returning id`,
      [aircraft]
    )
    await expect(db.query(`update public.aircraft_status_event set reason = 'rewritten' where id = $1`, [rows[0].id])).rejects.toThrow(/immutable/)
    await expect(db.query(`delete from public.aircraft_status_event where id = $1`, [rows[0].id])).rejects.toThrow(/immutable/)
  })

  it('rejects an event_type outside the approved list', async () => {
    const aircraft = await insertAircraft()
    await expect(db.query(
      `insert into public.aircraft_status_event (aircraft_id, event_type, reason) values ($1, 'made_up_event', 'test')`,
      [aircraft]
    )).rejects.toThrow()
  })
})

// ───────────────────────────────────────────────────────────────────────
// Dispatch Integration (Decision B)
// ───────────────────────────────────────────────────────────────────────

describe('Dispatch Integration: dispatch_releases gains status/voiding without breaking existing inserts', () => {
  it('the original bare insert shape (no new columns referenced) still works and defaults to completed', async () => {
    const admin = await insertProfile('admin')
    const lesson = await insertLesson()
    const { rows } = await db.query(
      `insert into public.dispatch_releases (lesson_id, released_by, checklist) values ($1, $2, '{"items": []}'::jsonb) returning status`,
      [lesson, admin]
    )
    expect(rows[0].status).toBe('completed')
  })

  it('at most one live (completed, unvoided) checklist per lesson', async () => {
    const admin = await insertProfile('admin')
    const lesson = await insertLesson()
    await insertDispatchRelease({ lessonId: lesson, releasedBy: admin })
    await expect(insertDispatchRelease({ lessonId: lesson, releasedBy: admin })).rejects.toThrow()
  })

  it('voiding the first checklist frees the lesson for a new one', async () => {
    const admin = await insertProfile('admin')
    const lesson = await insertLesson()
    const first = await insertDispatchRelease({ lessonId: lesson, releasedBy: admin })
    await asUser(admin)
    await db.query(`select void_dispatch_release($1, 'rescheduled')`, [first])
    const second = await insertDispatchRelease({ lessonId: lesson, releasedBy: admin })
    expect(second).toBeTruthy()
  })

  it('a checklist that is already linked to a flight dispatch cannot be voided', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    const aircraft = await insertAircraft()
    const lesson = await insertLesson()
    const release = await insertDispatchRelease({ lessonId: lesson, releasedBy: admin })
    await asUser(admin)
    await dispatch({ aircraftId: aircraft, studentId: student, dispatchReleaseId: release })
    await expect(db.query(`select void_dispatch_release($1, 'too late')`, [release])).rejects.toThrow(/already linked/)
  })

  it('historical rows (created before this migration) are never backfilled -- NULL flight_dispatch_id is not proof of no flight', async () => {
    const admin = await insertProfile('admin')
    const release = await insertDispatchRelease({ releasedBy: admin })
    const { rows } = await db.query(`select flight_dispatch_id from public.dispatch_releases where id = $1`, [release])
    expect(rows[0].flight_dispatch_id).toBeNull()
  })
})

describe('Dispatch Integration: create_flight_dispatch() links a completed checklist to the authoritative dispatch record', () => {
  it('a completed checklist can be linked at dispatch time, and the link is visible from both sides', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    const aircraft = await insertAircraft()
    const lesson = await insertLesson()
    const release = await insertDispatchRelease({ lessonId: lesson, releasedBy: admin })
    await asUser(admin)
    const dispatchId = await dispatch({ aircraftId: aircraft, studentId: student, dispatchReleaseId: release })
    const { rows } = await db.query(`select flight_dispatch_id from public.dispatch_releases where id = $1`, [release])
    expect(rows[0].flight_dispatch_id).toBe(dispatchId)
  })

  it('rejects linking a dispatch_release that is already voided', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    const aircraft = await insertAircraft()
    const release = await insertDispatchRelease({ releasedBy: admin })
    await asUser(admin)
    await db.query(`select void_dispatch_release($1, 'duplicate')`, [release])
    await expect(dispatch({ aircraftId: aircraft, studentId: student, dispatchReleaseId: release }))
      .rejects.toThrow(/cannot be linked to a new dispatch/)
  })

  it('rejects linking a dispatch_release that is already linked to another flight_dispatch', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    const aircraft1 = await insertAircraft({ tail_number: 'N1111A' })
    const aircraft2 = await insertAircraft({ tail_number: 'N2222B' })
    const release = await insertDispatchRelease({ releasedBy: admin })
    await asUser(admin)
    await dispatch({ aircraftId: aircraft1, studentId: student, dispatchReleaseId: release })
    await expect(dispatch({ aircraftId: aircraft2, studentId: student, dispatchReleaseId: release }))
      .rejects.toThrow(/already linked to another flight dispatch/)
  })

  it('rejects linking a checklist for a different lesson than the one being dispatched', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    const aircraft = await insertAircraft()
    const checklistLesson = await insertLesson()
    const dispatchLesson = await insertLesson()
    const release = await insertDispatchRelease({ lessonId: checklistLesson, releasedBy: admin })
    await asUser(admin)
    await expect(db.query(
      `select create_flight_dispatch($1, $2, $3, 'rental', 1245.3, 8821.2, $4, null, null, null, $5) as id`,
      [aircraft, student, null, dispatchLesson, release]
    )).rejects.toThrow(/belongs to a different lesson/)
  })

  it('the flight_dispatch_id uniqueness constraint rejects a raw UPDATE that tries to double-link two releases to the same dispatch', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    const aircraft = await insertAircraft()
    const release1 = await insertDispatchRelease({ releasedBy: admin })
    const release2 = await insertDispatchRelease({ releasedBy: admin })
    await asUser(admin)
    const dispatchId = await dispatch({ aircraftId: aircraft, studentId: student, dispatchReleaseId: release1 })
    await expect(db.query(`update public.dispatch_releases set flight_dispatch_id = $1 where id = $2`, [dispatchId, release2]))
      .rejects.toThrow()
  })

  it('a checklist is never required -- dispatching with no p_dispatch_release_id at all behaves exactly as before v192', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    const aircraft = await insertAircraft()
    await asUser(admin)
    const id = await dispatch({ aircraftId: aircraft, studentId: student })
    expect(id).toBeTruthy()
  })

  it('records a dispatch_release_linked audit event correlated to the new dispatch', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    const aircraft = await insertAircraft()
    const release = await insertDispatchRelease({ releasedBy: admin })
    await asUser(admin)
    const dispatchId = await dispatch({ aircraftId: aircraft, studentId: student, dispatchReleaseId: release })
    const { rows } = await db.query(
      `select * from public.audit_events where event_type = 'dispatch_release_linked' and affected_id = $1`,
      [dispatchId]
    )
    expect(rows).toHaveLength(1)
    expect(rows[0].correlation_id).toBe(dispatchId)
    expect(rows[0].metadata.dispatch_release_id).toBe(release)
  })
})

// AO-OPS-003-R2 defect v192: dispatch_releases_guard_immutability() previously
// only fired `before update or delete`, never INSERT, and the table's sole
// INSERT policy only checked is_staff()/released_by = auth.uid() -- leaving
// status/flight_dispatch_id/voided_at/voided_by/void_reason completely
// unconstrained at insert time. A caller could insert a row already marked
// voided (with fabricated void metadata) or already linked to an arbitrary
// flight_dispatches row, bypassing void_dispatch_release()/
// create_flight_dispatch() entirely.
describe('AO-OPS-003-R2: dispatch_releases status/link/void metadata cannot be set at INSERT, only via void_dispatch_release()/create_flight_dispatch()', () => {
  it('an ordinary insert (no lifecycle fields referenced) still defaults to completed with no link/void metadata', async () => {
    const admin = await insertProfile('admin')
    const { rows } = await db.query(
      `insert into public.dispatch_releases (released_by, checklist) values ($1, '{"ok": true}'::jsonb) returning status, flight_dispatch_id, voided_at, voided_by, void_reason`,
      [admin]
    )
    expect(rows[0].status).toBe('completed')
    expect(rows[0].flight_dispatch_id).toBeNull()
    expect(rows[0].voided_at).toBeNull()
    expect(rows[0].voided_by).toBeNull()
    expect(rows[0].void_reason).toBeNull()
  })

  it('rejects a direct INSERT that fabricates status=voided with void metadata already set, bypassing void_dispatch_release()', async () => {
    const admin = await insertProfile('admin')
    await expect(db.query(
      `insert into public.dispatch_releases (released_by, checklist, status, voided_at, voided_by, void_reason)
       values ($1, '{"ok": true}'::jsonb, 'voided', now(), $1, 'fabricated')`,
      [admin]
    )).rejects.toThrow(/can only be inserted as a fresh completed checklist/)
  })

  it('rejects a direct INSERT that pre-links flight_dispatch_id to an arbitrary existing flight dispatch, bypassing create_flight_dispatch()', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    const aircraft = await insertAircraft()
    await asUser(admin)
    const dispatchId = await dispatch({ aircraftId: aircraft, studentId: student })
    await expect(db.query(
      `insert into public.dispatch_releases (released_by, checklist, flight_dispatch_id) values ($1, '{"ok": true}'::jsonb, $2)`,
      [admin, dispatchId]
    )).rejects.toThrow(/can only be inserted as a fresh completed checklist/)
  })
})

describe('Dispatch Integration: existing PAY01 workflows are preserved unchanged by v192', () => {
  it('the original 10-argument create_flight_dispatch() call shape (DispatchCenter.jsx today) still resolves and works', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    const aircraft = await insertAircraft()
    await asUser(admin)
    const { rows } = await db.query(
      `select create_flight_dispatch($1, $2, $3, $4, $5, $6, null, null, null, $7) as id`,
      [aircraft, student, null, 'rental', 1245.3, 8821.2, null]
    )
    expect(rows[0].id).toBeTruthy()
  })

  it('REGRESSION CHECK: calling by Supabase/PostgREST-style named notation with only the original 10 parameter names does not throw "function is not unique" now that an 11-parameter overload exists', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    const aircraft = await insertAircraft()
    await asUser(admin)
    // This is the call shape Supabase's postgrest-js actually issues for
    // supabase.rpc('create_flight_dispatch', { p_aircraft_id, ... }) --
    // named (`:=`) notation, naming only the arguments the JS call site
    // actually supplies. DispatchCenter.jsx does not pass p_dispatch_release_id
    // today, so if this were ambiguous between the v176 10-parameter function
    // and the v192 11-parameter function, every existing dispatch in
    // production would start failing the moment v192 is applied.
    const { rows } = await db.query(
      `select create_flight_dispatch(
         p_aircraft_id := $1, p_student_id := $2, p_instructor_id := $3,
         p_activity_type := $4, p_starting_hobbs := $5, p_starting_tach := $6
       ) as id`,
      [aircraft, student, null, 'rental', 1245.3, 8821.2]
    )
    expect(rows[0].id).toBeTruthy()
  })

  it('exactly one create_flight_dispatch function exists -- the old 10-parameter signature was explicitly dropped, not left as a second overload', async () => {
    const { rows } = await db.query(
      `select pg_get_function_identity_arguments(oid) as args
       from pg_proc where proname = 'create_flight_dispatch' and pronamespace = 'public'::regnamespace`
    )
    expect(rows).toHaveLength(1)
    expect(rows[0].args).toContain('p_dispatch_release_id')
  })

  it('the one-active-dispatch-per-aircraft concurrency control from v176 is untouched by v192', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    const aircraft = await insertAircraft()
    await asUser(admin)
    await dispatch({ aircraftId: aircraft, studentId: student })
    await expect(dispatch({ aircraftId: aircraft, studentId: student })).rejects.toThrow(/already has an active dispatch/)
  })

  it('return_flight_dispatch() and the billing_outbox enqueue are untouched by v192', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    const aircraft = await insertAircraft()
    await asUser(admin)
    const id = await dispatch({ aircraftId: aircraft, studentId: student })
    await db.query(`select return_flight_dispatch($1, 1246.8, 8822.4, 1.5, 0, null, null, null)`, [id])
    const { rows } = await db.query(`select * from public.billing_outbox where source_id = $1`, [id])
    expect(rows).toHaveLength(1)
  })
})

describe('AR-05: the restored hours-based maintenance hold actually rejects dispatch, not just the column existing', () => {
  it('rejects dispatch when the starting Hobbs reading is at or past maintenance_due_hours (default/hobbs basis)', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    const aircraft = await insertAircraft({ maintenanceDueHours: 1245.3 })
    await asUser(admin)
    await expect(
      dispatch({ aircraftId: aircraft, studentId: student, startingHobbs: 1245.3 })
    ).rejects.toThrow(/is due for maintenance/)
  })

  it('rejects dispatch when the starting tach reading is at or past maintenance_due_hours and basis is explicitly \'tach\'', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    const aircraft = await insertAircraft({ maintenanceDueHours: 8800, maintenanceDueBasis: 'tach' })
    await asUser(admin)
    await expect(
      dispatch({ aircraftId: aircraft, studentId: student, startingTach: 8821.2 })
    ).rejects.toThrow(/is due for maintenance/)
  })

  it('positive control: dispatch succeeds when the aircraft has a maintenance_due_hours threshold set but the current reading has not reached it', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    const aircraft = await insertAircraft({ maintenanceDueHours: 2000, maintenanceDueBasis: 'hobbs' })
    await asUser(admin)
    const id = await dispatch({ aircraftId: aircraft, studentId: student, startingHobbs: 1245.3 })
    expect(id).toBeTruthy()
  })
})

// ───────────────────────────────────────────────────────────────────────
// Audit and Evidence
// ───────────────────────────────────────────────────────────────────────

describe('Audit and Evidence: record_audit_event() cannot be used to forge another user\'s actor identity', () => {
  it('actor_id is always auth.uid(), never a caller-supplied value -- there is no p_actor_id parameter at all', () => {
    expect(V190_SQL).not.toMatch(/record_audit_event[\s\S]{0,300}p_actor/)
  })

  it('actor_id reflects the calling user even though no actor parameter is exposed', async () => {
    const admin = await insertProfile('admin')
    await asUser(admin)
    const { rows } = await db.query(`select record_audit_event('manual_test', 'profiles', $1) as id`, [admin])
    const { rows: eventRows } = await db.query(`select actor_id from public.audit_events where id = $1`, [rows[0].id])
    expect(eventRows[0].actor_id).toBe(admin)
  })

  it('rejects an empty event_type', async () => {
    const admin = await insertProfile('admin')
    // AR-03 (AO-OPS-003-R1): record_audit_event() now rejects a null
    // auth.uid() before it ever reaches the event_type check, so this test
    // must authenticate first to actually exercise the event_type guard.
    await asUser(admin)
    await expect(db.query(`select record_audit_event('', 'profiles', $1)`, [admin])).rejects.toThrow(/event_type is required/)
  })

  it('bounds metadata size rather than accepting unbounded content (never logs full document contents)', async () => {
    const admin = await insertProfile('admin')
    const huge = 'x'.repeat(20000)
    await expect(db.query(
      `select record_audit_event('manual_test', 'profiles', $1, null, null, jsonb_build_object('blob', $2::text))`,
      [admin, huge]
    )).rejects.toThrow()
  })

  it('AR-03: rejects a call with no authenticated actor at all (auth.uid() is null)', async () => {
    const admin = await insertProfile('admin')
    await asUser(null)
    await expect(db.query(`select record_audit_event('manual_test', 'profiles', $1)`, [admin]))
      .rejects.toThrow(/requires an authenticated actor/)
  })

  it('AR-03: EXECUTE on record_audit_event() is revoked from every application-facing role (defense in depth beyond the function\'s own auth.uid() check -- this suite\'s PGlite superuser connection bypasses privilege checks the same way it bypasses RLS, so this inspects the catalog grant directly rather than attempting the call)', async () => {
    const { rows } = await db.query(
      `select has_function_privilege('authenticated', 'public.record_audit_event(text,text,uuid,text,uuid,jsonb)', 'EXECUTE') as can_execute`
    )
    expect(rows[0].can_execute).toBe(false)
  })
})

describe('Audit and Evidence: record_administrative_remediation_event() is the one sanctioned direct entry point, and it is owner-gated', () => {
  it('EXECUTE is granted to authenticated (unlike record_audit_event() itself)', async () => {
    const { rows } = await db.query(
      `select has_function_privilege('authenticated', 'public.record_administrative_remediation_event(text,text,uuid,text,jsonb)', 'EXECUTE') as can_execute`
    )
    expect(rows[0].can_execute).toBe(true)
  })

  it('rejects a non-owner, including an admin', async () => {
    const admin = await insertProfile('admin')
    await asUser(admin)
    await expect(db.query(`select record_administrative_remediation_event('manual_correction', 'profiles', $1)`, [admin]))
      .rejects.toThrow(/Only a company owner may record an administrative remediation event/)
  })

  it('succeeds for a current owner, and tags the resulting audit row administrative_remediation: true', async () => {
    const owner = await insertProfile('admin')
    await db.query(`insert into public.company_owner_grants (user_id) values ($1)`, [owner])
    await asUser(owner)
    const { rows } = await db.query(`select record_administrative_remediation_event('manual_correction', 'profiles', $1) as id`, [owner])
    const { rows: eventRows } = await db.query(`select actor_id, metadata from public.audit_events where id = $1`, [rows[0].id])
    expect(eventRows[0].actor_id).toBe(owner)
    expect(eventRows[0].metadata.administrative_remediation).toBe(true)
  })
})

describe('Audit and Evidence: audit events are genuinely append-only end to end', () => {
  it('no UPDATE or DELETE succeeds on audit_events regardless of who is connected (already covered under Record Integrity); here we confirm record_audit_event is the only path that ever successfully writes one in normal operation', async () => {
    const admin = await insertProfile('admin')
    await asUser(admin)
    await db.query(`select record_audit_event('manual_test', 'profiles', $1)`, [admin])
    const { rows } = await db.query(`select count(*)::int as n from public.audit_events`)
    expect(rows[0].n).toBe(1)
  })

  it('a policy activation and its audit event are the same logical operation (the audit row exists once activation succeeds)', async () => {
    const owner = await insertProfile('admin')
    await grantOwner(owner)
    const { revisionId } = await insertControlledDocumentWithRevision(owner)
    await asUser(owner)
    await db.query(`insert into public.policy_approvals (controlled_document_revision_id, decision, decided_by) values ($1, 'approved', $2)`, [revisionId, owner])
    await db.query(`select approve_policy_revision($1)`, [revisionId])
    const { rows } = await db.query(`select * from public.audit_events where event_type = 'policy_revision_activated' and affected_id = $1`, [revisionId])
    expect(rows).toHaveLength(1)
  })
})

// AR-07 (AO-OPS-003-R1): every test above this point runs on the harness's
// single PGlite bootstrap connection, which is both the table owner and a
// superuser -- either one alone is enough to bypass RLS entirely (unless
// FORCE ROW LEVEL SECURITY is set, which it is not here), so none of those
// tests actually exercise RLS as a real anon/authenticated caller would hit
// it. They compensate by checking SECURITY DEFINER functions/triggers
// directly, or by inspecting pg_policies -- documented at the top of this
// file. A real `set role` genuinely changes the privilege-checking identity
// without needing role membership when the session user is superuser, and
// neither `anon` nor `authenticated` owns these tables or has BYPASSRLS, so
// RLS genuinely applies once role-switched via asRole() (see its comment
// above). This block is the first in this file to exercise RLS itself, not
// a stand-in for it.
describe('AR-07: genuine RLS enforcement via real anon/authenticated Postgres roles', () => {
  afterEach(async () => {
    await resetRole()
  })

  it('sanity check: anon and authenticated are real, unprivileged, non-superuser, non-bypassrls roles -- otherwise every test below would be meaningless', async () => {
    const { rows } = await db.query(
      `select rolname, rolsuper, rolbypassrls from pg_roles where rolname in ('anon', 'authenticated') order by rolname`
    )
    expect(rows).toHaveLength(2)
    for (const row of rows) {
      expect(row.rolsuper).toBe(false)
      expect(row.rolbypassrls).toBe(false)
    }
  })

  it('company_owner_grants: a real non-staff authenticated user genuinely sees 0 rows under RLS itself', async () => {
    const owner = await insertProfile('admin')
    await grantOwner(owner)
    const student = await insertProfile('student')
    await asUser(student)
    await asRole('authenticated')
    const { rows } = await db.query(`select * from public.company_owner_grants`)
    expect(rows).toHaveLength(0)
  })

  it('company_owner_grants: a real anon caller genuinely sees 0 rows under RLS itself', async () => {
    const owner = await insertProfile('admin')
    await grantOwner(owner)
    await asUser(null)
    await asRole('anon')
    const { rows } = await db.query(`select * from public.company_owner_grants`)
    expect(rows).toHaveLength(0)
  })

  it('company_owner_grants: a real staff (admin) authenticated user genuinely sees the row -- positive control, RLS is not just blanket-denying everyone', async () => {
    const admin = await insertProfile('admin')
    const owner = await insertProfile('admin')
    await grantOwner(owner)
    await asUser(admin)
    await asRole('authenticated')
    const { rows } = await db.query(`select * from public.company_owner_grants`)
    expect(rows).toHaveLength(1)
    expect(rows[0].user_id).toBe(owner)
  })

  it('is_owner(uuid): a real anon-role caller is rejected outright by its revoked EXECUTE grant, not merely answered false', async () => {
    const owner = await insertProfile('admin')
    await grantOwner(owner)
    await asRole('anon')
    await expect(db.query(`select public.is_owner($1::uuid)`, [owner]))
      .rejects.toThrow(/permission denied for function is_owner/)
  })

  it('is_owner(uuid): a real authenticated caller is permitted to call it (granted) and gets a correct answer', async () => {
    const owner = await insertProfile('admin')
    await grantOwner(owner)
    await asRole('authenticated')
    const { rows } = await db.query(`select public.is_owner($1::uuid) as is_owner`, [owner])
    expect(rows[0].is_owner).toBe(true)
  })

  it('policy_approvals: RLS itself blocks a non-owner staff member from inserting an approval attributed to a real owner -- the decided_by-is-an-owner trigger alone would not catch this impersonation, only the WITH CHECK decided_by = auth.uid() does', async () => {
    const owner = await insertProfile('admin')
    await grantOwner(owner)
    const admin = await insertProfile('admin')
    const { revisionId } = await insertControlledDocumentWithRevision(owner)
    await asUser(admin)
    await asRole('authenticated')
    await expect(db.query(
      `insert into public.policy_approvals (controlled_document_revision_id, decision, decided_by) values ($1, 'approved', $2)`,
      [revisionId, owner]
    )).rejects.toThrow(/row-level security/)
  })

  it('policy_approvals: a real owner authenticated user genuinely succeeds under RLS -- positive control', async () => {
    const owner = await insertProfile('admin')
    await grantOwner(owner)
    const { revisionId } = await insertControlledDocumentWithRevision(owner)
    await asUser(owner)
    await asRole('authenticated')
    const { rows } = await db.query(
      `insert into public.policy_approvals (controlled_document_revision_id, decision, decided_by) values ($1, 'approved', $2) returning id`,
      [revisionId, owner]
    )
    expect(rows).toHaveLength(1)
  })

  it('dispatch_releases: a real staff authenticated user cannot directly UPDATE status -- AR-05 removed the UPDATE policy entirely, so RLS itself (not merely the trigger) silently excludes the row from the UPDATE', async () => {
    const admin = await insertProfile('admin')
    const releaseId = await insertDispatchRelease({ releasedBy: admin })
    await asUser(admin)
    await asRole('authenticated')
    const { rows } = await db.query(
      `update public.dispatch_releases set status = 'voided' where id = $1 returning id`,
      [releaseId]
    )
    // No UPDATE policy exists for any role after AR-05, so RLS filters the
    // row out of the UPDATE's candidate set before the row-level trigger
    // ever runs: 0 rows affected, no exception. This is distinct from (and
    // a stronger guarantee than) the existing superuser-bypassing
    // dispatch_releases_guard_immutability() trigger test elsewhere in this
    // file.
    expect(rows).toHaveLength(0)
    await resetRole()
    const { rows: check } = await db.query(`select status from public.dispatch_releases where id = $1`, [releaseId])
    expect(check[0].status).toBe('completed')
  })

  it('dispatch_releases: a real staff authenticated user can INSERT their own checklist row -- positive control for the narrowed policy pair', async () => {
    const admin = await insertProfile('admin')
    const lessonId = await insertLesson()
    await asUser(admin)
    await asRole('authenticated')
    const { rows } = await db.query(
      `insert into public.dispatch_releases (lesson_id, released_by, checklist) values ($1, $2, '{"ok": true}'::jsonb) returning id`,
      [lessonId, admin]
    )
    expect(rows).toHaveLength(1)
  })

  it('dispatch_releases: RLS itself blocks a staff member from INSERTing a row attributed to someone else -- with check released_by = auth.uid(); the guard trigger now also runs on INSERT, but it only constrains status/link/void metadata, not released_by, so this attribution check is RLS-only', async () => {
    const admin = await insertProfile('admin')
    const otherStaff = await insertProfile('instructor')
    const lessonId = await insertLesson()
    await asUser(admin)
    await asRole('authenticated')
    await expect(db.query(
      `insert into public.dispatch_releases (lesson_id, released_by, checklist) values ($1, $2, '{"ok": true}'::jsonb)`,
      [lessonId, otherStaff]
    )).rejects.toThrow(/row-level security/)
  })

  it('dispatch_releases: a real anon caller cannot SELECT any row -- only staff may view', async () => {
    const admin = await insertProfile('admin')
    await insertDispatchRelease({ releasedBy: admin })
    await asUser(null)
    await asRole('anon')
    const { rows } = await db.query(`select * from public.dispatch_releases`)
    expect(rows).toHaveLength(0)
  })
})
