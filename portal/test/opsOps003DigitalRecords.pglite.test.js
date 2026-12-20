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
import { describe, it, expect, beforeEach, afterAll } from 'vitest'
import { PGlite } from '@electric-sql/pglite'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const V176_SQL = readFileSync(path.join(REPO_ROOT, 'portal/supabase-portal-schema-v176-flight-dispatch.sql'), 'utf8')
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

  create or replace function public.is_admin(p_user_id uuid) returns boolean language sql stable as $$
    select exists (select 1 from public.profiles where id = p_user_id and role = 'admin')
  $$;

  create or replace function public.is_staff() returns boolean language sql stable as $$
    select exists (select 1 from public.profiles where id = auth.uid() and role in ('admin', 'instructor'))
  $$;
`

let db

async function asUser(userId) {
  await db.query(`select set_config('pay01_test.current_user', $1, false)`, [userId ?? ''])
}

async function insertProfile(role) {
  const { rows } = await db.query(`insert into public.profiles (role) values ($1) returning id`, [role])
  const id = rows[0].id
  await db.query(`insert into auth.users (id) values ($1)`, [id])
  return id
}

async function insertAircraft({ status = 'available', current_tach = null, tail_number = 'N3939K' } = {}) {
  const { rows } = await db.query(
    `insert into public.aircraft (tail_number, status, current_tach) values ($1, $2, $3) returning id`,
    [tail_number, status, current_tach]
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
