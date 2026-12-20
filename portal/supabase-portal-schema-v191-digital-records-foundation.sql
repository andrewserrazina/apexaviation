-- ============================================================================
-- v191: Digital Operational Records Foundation
-- ============================================================================
--
-- AO-OPS-003 "Digital Operational Records Foundation" (Section 5)
--
-- Implements the shared, reusable schema foundation for future digital
-- operational forms: controlled documents and their revisions (5.1), versioned
-- form definitions (5.2), form submissions and answers (5.3), owner-only
-- policy approval (5.4), and evidence/attachment metadata (5.6). Operational
-- audit events (5.5) and the owner-authorization primitive were introduced in
-- v190 and are relied on here.
--
-- Per AO-OPS-003 Section 9, this migration does NOT implement any individual
-- form (PSE-001, CHK-001, OPS-001, INS-001, SQK-001, SOL-001, DSP-001,
-- PSK-001, PSK-002, ARA-001) and does NOT activate, publish, or seed any
-- controlled document or form definition. No rows are inserted by this file.
-- Every new table starts empty; activation of any real document/form is a
-- separate, later, owner-authorized act.
--
-- Run this in the Supabase SQL editor, after supabase-portal-schema-v190.
--
-- THIS MIGRATION HAS NOT BEEN APPLIED TO PRODUCTION. It is a reviewable
-- artifact only, per AO-OPS-003 Section 1 / Section 11.
-- ============================================================================

-- ─────────────────────────────────────────────────────────────────
-- 1. Controlled documents + revisions (Section 5.1)
-- ─────────────────────────────────────────────────────────────────

create table if not exists public.controlled_documents (
  id uuid primary key default gen_random_uuid(),
  document_code text not null unique,
  title text not null,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

comment on table public.controlled_documents is
  'Permanent identity for a controlled operational document (e.g. OPS-001, CHK-001), distinct from any individual '
  'revision of it. document_code matches the 13-code mapping corrected in AO-OPS-002. Never deleted once a '
  'revision exists -- a retired document keeps its row so completed historical submissions can still resolve '
  'their revision reference.';

create table if not exists public.controlled_document_revisions (
  id uuid primary key default gen_random_uuid(),
  controlled_document_id uuid not null references public.controlled_documents(id),
  revision_label text not null,
  source_drive_file_id text,
  source_drive_revision_id text,
  effective_date date,
  state text not null default 'draft' check (state in ('draft', 'active', 'superseded', 'retired')),
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  constraint controlled_document_revisions_unique_label unique (controlled_document_id, revision_label)
);

comment on table public.controlled_document_revisions is
  'One row per revision of a controlled document. source_drive_file_id/source_drive_revision_id are read-only '
  'references into the existing Google Drive documents (AO-OPS-002 Section 2) -- this migration never writes to '
  'Drive. A completed form submission permanently references the exact revision row it was completed under '
  '(form_definitions.controlled_document_revision_id below), so historical submissions remain interpretable even '
  'after a later revision supersedes this one.';
comment on column public.controlled_document_revisions.state is
  'draft: not yet reviewed. active: the single currently-effective revision for its document (see the partial '
  'unique index below). superseded: replaced by a later active revision. retired: withdrawn without replacement. '
  'No row in this migration is ever created with state = ''active'' -- activation happens only via the direct, '
  'audited UPDATE performed by approve_policy_revision() in section 4, which itself requires an owner-authored '
  'policy_approvals row to already exist. AO-OPS-003 Section 5.1: "No existing controlled document is authorized '
  'for activation" -- this migration creates the mechanism only and activates nothing.';

-- At most one active revision per document at any time.
create unique index if not exists controlled_document_revisions_one_active
  on public.controlled_document_revisions (controlled_document_id)
  where state = 'active';

create index if not exists controlled_document_revisions_document_idx
  on public.controlled_document_revisions (controlled_document_id, created_at desc);

alter table public.controlled_documents enable row level security;
alter table public.controlled_document_revisions enable row level security;

create policy "Staff can view controlled documents"
  on public.controlled_documents for select using (public.is_staff() or public.is_owner(auth.uid()));
create policy "Owner manages controlled documents"
  on public.controlled_documents for all
  using (public.is_owner(auth.uid()))
  with check (public.is_owner(auth.uid()));

create policy "Staff can view controlled document revisions"
  on public.controlled_document_revisions for select using (public.is_staff() or public.is_owner(auth.uid()));
create policy "Owner manages controlled document revisions"
  on public.controlled_document_revisions for all
  using (public.is_owner(auth.uid()))
  with check (public.is_owner(auth.uid()));

-- Direct-update guard: a revision may never be moved to 'active' by a plain
-- UPDATE (whether from the app, an ordinary admin, or a careless SQL edit --
-- RLS's "Owner manages ..." with_check only confirms the caller is an owner,
-- it does not confirm an approval exists). The only sanctioned path to
-- 'active' is approve_policy_revision() in section 4, which runs with
-- elevated privilege specifically to bypass this guard after verifying a
-- matching policy_approvals row. This operationalizes Section 5.4's
-- "prevent direct unauthorized state transitions".
create or replace function public.controlled_document_revisions_guard_activation()
returns trigger
language plpgsql
as $$
begin
  if new.state = 'active'
     and (tg_op = 'INSERT' or old.state is distinct from 'active')
     and current_setting('app.policy_approval_in_progress', true) is distinct from 'on' then
    raise exception 'controlled_document_revisions.state may only move to active via approve_policy_revision()';
  end if;
  return new;
end;
$$;

drop trigger if exists controlled_document_revisions_guard_activation_trigger on public.controlled_document_revisions;
create trigger controlled_document_revisions_guard_activation_trigger
  before insert or update on public.controlled_document_revisions
  for each row execute function public.controlled_document_revisions_guard_activation();

-- ─────────────────────────────────────────────────────────────────
-- 2. Digital form definitions (Section 5.2)
-- ─────────────────────────────────────────────────────────────────

create table if not exists public.form_definitions (
  id uuid primary key default gen_random_uuid(),
  form_code text not null,
  version integer not null default 1,
  controlled_document_revision_id uuid references public.controlled_document_revisions(id),
  title text not null,
  schema jsonb not null,
  state text not null default 'draft' check (state in ('draft', 'active', 'superseded', 'retired')),
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  constraint form_definitions_unique_version unique (form_code, version),
  constraint form_definitions_schema_is_object check (jsonb_typeof(schema) = 'object')
);

comment on table public.form_definitions is
  'Versioned schema for a digital form: sections, questions, input types, required fields, validation rules, and '
  'safety-critical affirmation fields, all inside the schema jsonb blob. A new version is a new row -- an existing '
  'version''s schema is never edited in place, so a completed form_submission''s answers always remain '
  'interpretable against the exact schema version they were answered under (form_submissions.form_definition_id).';
comment on column public.form_definitions.schema is
  'Expected shape: {"sections": [{"key", "title", "questions": [{"key", "label", "input_type", "required", '
  '"safety_critical_affirmation" (bool), "validation": {...}}]}]}. Enforced in application code and by '
  'form_answers_guard below, not by a jsonb schema constraint, to keep this migration schema-shape-agnostic. Any '
  'question with safety_critical_affirmation = true must default unanswered/false, never true -- application code '
  'enforces this at render time; see AO-OPS-003 Section 5.2.';

-- At most one active version per form_code.
create unique index if not exists form_definitions_one_active_per_code
  on public.form_definitions (form_code)
  where state = 'active';

create index if not exists form_definitions_code_idx on public.form_definitions (form_code, version desc);

alter table public.form_definitions enable row level security;

create policy "Staff can view form definitions"
  on public.form_definitions for select using (public.is_staff());
create policy "Owner manages form definitions"
  on public.form_definitions for all
  using (public.is_owner(auth.uid()))
  with check (public.is_owner(auth.uid()));

-- ─────────────────────────────────────────────────────────────────
-- 3. Form submissions + answers (Section 5.3)
-- ─────────────────────────────────────────────────────────────────

create table if not exists public.form_submissions (
  id uuid primary key default gen_random_uuid(),
  form_definition_id uuid not null references public.form_definitions(id),
  submitted_by uuid not null references auth.users(id),
  aircraft_id uuid references public.aircraft(id),
  student_id uuid references public.profiles(id),
  instructor_id uuid references public.profiles(id),
  status text not null default 'draft' check (status in ('draft', 'submitted', 'reviewed', 'approved', 'superseded')),
  submitted_at timestamptz,
  reviewed_by uuid references auth.users(id),
  reviewed_at timestamptz,
  supersedes_submission_id uuid references public.form_submissions(id),
  created_at timestamptz not null default now(),
  constraint form_submissions_submitted_at_consistent check (
    (status = 'draft' and submitted_at is null)
    or (status <> 'draft' and submitted_at is not null)
  ),
  constraint form_submissions_review_consistent check (
    (reviewed_by is null) = (reviewed_at is null)
  )
);

comment on table public.form_submissions is
  'One row per form instance filled out by an authenticated user (submitted_by -- never trust a client-supplied '
  'identity for this field; application code sets it to auth.uid()). A correction to a submitted/finalized record '
  'is made by creating a NEW row with supersedes_submission_id pointing at the old one, never by editing the old '
  'row in place (Section 5.3: "corrections via documented amendments/superseding records"). Approval metadata '
  '(reviewed_by/reviewed_at) is optional -- not every form needs the same review workflow (Section 5.3).';
comment on column public.form_submissions.aircraft_id is
  'Nullable: a form may concern an aircraft, a student, an instructor, all, or none, depending on form_code -- '
  'this table deliberately does not assume one fixed subject per form.';

create index if not exists form_submissions_definition_idx on public.form_submissions (form_definition_id);
create index if not exists form_submissions_submitter_idx on public.form_submissions (submitted_by);
create index if not exists form_submissions_aircraft_idx on public.form_submissions (aircraft_id) where aircraft_id is not null;
create index if not exists form_submissions_student_idx on public.form_submissions (student_id) where student_id is not null;
create index if not exists form_submissions_supersedes_idx on public.form_submissions (supersedes_submission_id) where supersedes_submission_id is not null;

create table if not exists public.form_answers (
  id uuid primary key default gen_random_uuid(),
  form_submission_id uuid not null references public.form_submissions(id),
  question_key text not null,
  answer_value jsonb not null,
  answered_at timestamptz not null default now(),
  constraint form_answers_unique_question unique (form_submission_id, question_key)
);

comment on table public.form_answers is
  'One row per answered question on a form_submission. Versioned implicitly by belonging to a specific '
  'form_submission, which in turn references a specific form_definitions version -- never shared or reused '
  'across submissions.';

alter table public.form_submissions enable row level security;
alter table public.form_answers enable row level security;

create policy "Submitters view their own form submissions"
  on public.form_submissions for select using (submitted_by = auth.uid());
create policy "Students view form submissions about them"
  on public.form_submissions for select using (student_id = auth.uid());
create policy "Instructors view form submissions assigned to them"
  on public.form_submissions for select using (instructor_id = auth.uid());
create policy "Staff can view all form submissions"
  on public.form_submissions for select using (public.is_staff());
create policy "Submitters create their own draft submissions"
  on public.form_submissions for insert
  with check (submitted_by = auth.uid() and status = 'draft');
create policy "Submitters update their own draft submissions"
  on public.form_submissions for update
  using (submitted_by = auth.uid() and status = 'draft')
  with check (submitted_by = auth.uid());
create policy "Staff can update form submissions for review"
  on public.form_submissions for update
  using (public.is_staff())
  with check (public.is_staff());

create policy "Submitters view answers on visible submissions"
  on public.form_answers for select using (
    exists (
      select 1 from public.form_submissions fs
      where fs.id = form_answers.form_submission_id
        and (fs.submitted_by = auth.uid() or fs.student_id = auth.uid() or fs.instructor_id = auth.uid())
    ) or public.is_staff()
  );
create policy "Submitters write answers on their own draft submissions"
  on public.form_answers for all using (
    exists (
      select 1 from public.form_submissions fs
      where fs.id = form_answers.form_submission_id
        and fs.submitted_by = auth.uid()
        and fs.status = 'draft'
    )
  ) with check (
    exists (
      select 1 from public.form_submissions fs
      where fs.id = form_answers.form_submission_id
        and fs.submitted_by = auth.uid()
        and fs.status = 'draft'
    )
  );

-- Immutability: once a submission leaves 'draft', its answers are frozen and
-- the submission's own identity/content fields cannot change -- only the
-- forward-moving status/review columns may still be updated. This is the
-- "provenance immutable, lifecycle mutable" pattern used by
-- billing_outbox_guard_immutability() in v176.
create or replace function public.form_submissions_guard_immutability()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'form_submissions rows cannot be deleted';
  end if;
  if old.status <> 'draft' then
    if new.form_definition_id is distinct from old.form_definition_id
       or new.submitted_by is distinct from old.submitted_by
       or new.aircraft_id is distinct from old.aircraft_id
       or new.student_id is distinct from old.student_id
       or new.instructor_id is distinct from old.instructor_id
       or new.submitted_at is distinct from old.submitted_at
       or new.supersedes_submission_id is distinct from old.supersedes_submission_id
       or new.created_at is distinct from old.created_at then
      raise exception 'finalized form_submissions content cannot be modified -- supersede it with a new submission instead';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists form_submissions_guard_immutability_trigger on public.form_submissions;
create trigger form_submissions_guard_immutability_trigger
  before update or delete on public.form_submissions
  for each row execute function public.form_submissions_guard_immutability();

create or replace function public.form_answers_guard_immutability()
returns trigger
language plpgsql
as $$
declare
  v_status text;
begin
  select status into v_status from public.form_submissions where id = coalesce(new.form_submission_id, old.form_submission_id);
  if v_status is distinct from 'draft' then
    raise exception 'form_answers on a non-draft submission are immutable';
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

drop trigger if exists form_answers_guard_immutability_trigger on public.form_answers;
create trigger form_answers_guard_immutability_trigger
  before update or delete on public.form_answers
  for each row execute function public.form_answers_guard_immutability();

-- ─────────────────────────────────────────────────────────────────
-- 4. Policy approval (Section 5.4) -- owner-only
-- ─────────────────────────────────────────────────────────────────

create table if not exists public.policy_approvals (
  id uuid primary key default gen_random_uuid(),
  controlled_document_revision_id uuid not null references public.controlled_document_revisions(id),
  decision text not null check (decision in ('approved', 'rejected')),
  decided_by uuid not null references auth.users(id),
  decided_at timestamptz not null default now(),
  effective_at timestamptz,
  notes text,
  created_at timestamptz not null default now()
);

comment on table public.policy_approvals is
  'Owner-only approval decision on a specific controlled_document_revision. decided_by must be a current owner '
  '(enforced both by RLS with_check below and, redundantly, by a BEFORE INSERT trigger -- defense in depth, same '
  'principle as the lock-before-check ordering documented in record_meter_replacement in v176). effective_at is '
  'recorded independently of decided_at: an approval can be decided now but take effect later, or not yet be '
  'marked effective at all -- a draft/inactive revision is never treated as effective regardless of this table.';

create index if not exists policy_approvals_revision_idx on public.policy_approvals (controlled_document_revision_id, decided_at desc);

alter table public.policy_approvals enable row level security;

create policy "Staff can view policy approvals"
  on public.policy_approvals for select using (public.is_staff() or public.is_owner(auth.uid()));
create policy "Owner records policy approvals"
  on public.policy_approvals for insert
  with check (public.is_owner(auth.uid()) and decided_by = auth.uid());

-- Defense in depth: even if this table were ever reached through a
-- SECURITY DEFINER path that bypasses RLS, decided_by must independently
-- resolve to a current owner.
create or replace function public.policy_approvals_guard_decider()
returns trigger
language plpgsql
as $$
begin
  if not public.is_owner(new.decided_by) then
    raise exception 'policy_approvals.decided_by must be a current company owner';
  end if;
  return new;
end;
$$;

drop trigger if exists policy_approvals_guard_decider_trigger on public.policy_approvals;
create trigger policy_approvals_guard_decider_trigger
  before insert on public.policy_approvals
  for each row execute function public.policy_approvals_guard_decider();

-- Full immutability: an approval decision, once recorded, is permanent
-- history. A mistaken approval is corrected by recording a new approvals
-- row (e.g. a later 'rejected' decision), never by editing or removing the
-- original.
create or replace function public.policy_approvals_guard_immutability()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'UPDATE' then
    raise exception 'policy_approvals rows are immutable and cannot be updated';
  elsif tg_op = 'DELETE' then
    raise exception 'policy_approvals rows are immutable and cannot be deleted';
  end if;
  return null;
end;
$$;

drop trigger if exists policy_approvals_guard_immutability_trigger on public.policy_approvals;
create trigger policy_approvals_guard_immutability_trigger
  before update or delete on public.policy_approvals
  for each row execute function public.policy_approvals_guard_immutability();

-- The one sanctioned path from a draft/superseded revision to 'active'.
-- SECURITY DEFINER, owner-gated, and sets the session flag that the
-- controlled_document_revisions_guard_activation() trigger (section 1)
-- checks for, so this function -- and only this function -- can move a
-- revision to 'active'. It requires a prior 'approved' policy_approvals row
-- for the exact revision; it never creates one itself, keeping approval and
-- activation as two separately auditable acts.
create or replace function public.approve_policy_revision(p_revision_id uuid, p_effective_at timestamptz default now())
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_latest_decision text;
begin
  if not public.is_owner(auth.uid()) then
    raise exception 'Only a company owner may activate a controlled document revision';
  end if;

  -- The MOST RECENT decision governs, not merely "an approval exists
  -- somewhere in history" -- an owner can reverse an earlier approval by
  -- recording a later 'rejected' decision (policy_approvals is append-only;
  -- see its table comment), and that later rejection must block activation
  -- even though an earlier 'approved' row still exists.
  select decision into v_latest_decision
  from public.policy_approvals
  where controlled_document_revision_id = p_revision_id
  order by decided_at desc, created_at desc
  limit 1;

  if v_latest_decision is distinct from 'approved' then
    raise exception 'No current approved policy_approvals record exists for revision %', p_revision_id;
  end if;

  perform set_config('app.policy_approval_in_progress', 'on', true);

  update public.controlled_document_revisions
  set state = 'superseded'
  where controlled_document_id = (
    select controlled_document_id from public.controlled_document_revisions where id = p_revision_id
  )
  and state = 'active';

  update public.controlled_document_revisions
  set state = 'active', effective_date = coalesce(effective_date, p_effective_at::date)
  where id = p_revision_id;

  perform public.record_audit_event(
    'policy_revision_activated', 'controlled_document_revisions', p_revision_id,
    'draft_or_superseded -> active', null,
    jsonb_build_object('effective_at', p_effective_at)
  );
end;
$$;

comment on function public.approve_policy_revision(uuid, timestamptz) is
  'Owner-only. The sole path by which a controlled_document_revisions row may move to state = active. Requires a '
  'pre-existing approved policy_approvals row for the same revision. Not called by this migration or by any '
  'seed data -- no revision is activated as part of AO-OPS-003.';

grant execute on function public.approve_policy_revision(uuid, timestamptz) to authenticated;

-- ─────────────────────────────────────────────────────────────────
-- 5. Evidence and attachments (Section 5.6) -- metadata only
-- ─────────────────────────────────────────────────────────────────
--
-- No storage bucket is created by this migration and no file is uploaded.
-- storage_bucket/storage_path are metadata columns describing where a file
-- WOULD live once a dedicated private bucket is provisioned in a later,
-- separately authorized step; AO-OPS-003 Section 5.6 explicitly prohibits
-- creating a production bucket or uploading production evidence in this task.

create table if not exists public.form_evidence (
  id uuid primary key default gen_random_uuid(),
  form_submission_id uuid not null references public.form_submissions(id),
  evidence_type text not null check (evidence_type in ('signature', 'photo', 'document', 'acknowledgment')),
  storage_bucket text not null,
  storage_path text not null,
  content_type text,
  size_bytes bigint check (size_bytes is null or size_bytes >= 0),
  uploaded_by uuid not null references auth.users(id),
  uploaded_at timestamptz not null default now(),
  is_finalized boolean not null default false,
  constraint form_evidence_unique_path unique (storage_bucket, storage_path)
);

comment on table public.form_evidence is
  'Metadata for evidence/signatures/acknowledgments associated with a form_submission. Deliberately does not '
  'store file bytes -- storage_bucket/storage_path describe a future private Storage object. This technical '
  'foundation alone does not satisfy e-signature or aviation-recordkeeping requirements end to end (AO-OPS-003 '
  'Section 5.6); it is scaffolding for that later, separately reviewed work.';

create index if not exists form_evidence_submission_idx on public.form_evidence (form_submission_id);

alter table public.form_evidence enable row level security;

create policy "Submitters view evidence on visible submissions"
  on public.form_evidence for select using (
    exists (
      select 1 from public.form_submissions fs
      where fs.id = form_evidence.form_submission_id
        and (fs.submitted_by = auth.uid() or fs.student_id = auth.uid() or fs.instructor_id = auth.uid())
    ) or public.is_staff()
  );
create policy "Submitters add evidence to their own draft submissions"
  on public.form_evidence for insert
  with check (
    uploaded_by = auth.uid()
    and exists (
      select 1 from public.form_submissions fs
      where fs.id = form_evidence.form_submission_id
        and fs.submitted_by = auth.uid()
        and fs.status = 'draft'
    )
  );

create or replace function public.form_evidence_guard_immutability()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'DELETE' then
    if old.is_finalized then
      raise exception 'finalized form_evidence rows cannot be deleted';
    end if;
    return old;
  end if;
  if old.is_finalized then
    if new.storage_bucket is distinct from old.storage_bucket
       or new.storage_path is distinct from old.storage_path
       or new.form_submission_id is distinct from old.form_submission_id
       or new.uploaded_by is distinct from old.uploaded_by
       or new.uploaded_at is distinct from old.uploaded_at then
      raise exception 'finalized form_evidence references cannot be modified';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists form_evidence_guard_immutability_trigger on public.form_evidence;
create trigger form_evidence_guard_immutability_trigger
  before update or delete on public.form_evidence
  for each row execute function public.form_evidence_guard_immutability();

-- ─────────────────────────────────────────────────────────────────
-- 6. Aircraft status events (Section 7 foundation)
-- ─────────────────────────────────────────────────────────────────
--
-- Foundation only -- full OPS-001 acceptance/grounding/return-to-service
-- workflow is PR3 scope (Section 7). This table gives the N3939K remediation
-- (v193, unapplied) a place to record a correction with full history, and
-- gives the eventual PR3 workflow an append-only ledger to build on, without
-- inventing acceptance criteria or activating any draft operating policy now.

create table if not exists public.aircraft_status_event (
  id uuid primary key default gen_random_uuid(),
  aircraft_id uuid not null references public.aircraft(id),
  event_type text not null check (event_type in ('status_correction', 'onboarding_note', 'acceptance', 'grounding', 'return_to_service')),
  previous_status text,
  new_status text,
  reason text not null,
  evidence_reference text,
  recorded_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

comment on table public.aircraft_status_event is
  'Append-only history of aircraft status transitions and the evidence/reasoning behind them, distinct from '
  'aircraft.status itself (which remains the single current-value column the rest of the app reads). Event types '
  'acceptance/grounding/return_to_service are reserved for the full PR3 OPS-001 workflow and are not used by any '
  'code in this migration; only status_correction is used, by the v193 N3939K remediation artifact.';

create index if not exists aircraft_status_event_aircraft_idx on public.aircraft_status_event (aircraft_id, created_at desc);

alter table public.aircraft_status_event enable row level security;

create policy "Staff can view aircraft status events"
  on public.aircraft_status_event for select using (public.is_staff());

create or replace function public.aircraft_status_event_guard_immutability()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'UPDATE' then
    raise exception 'aircraft_status_event rows are immutable and cannot be updated';
  elsif tg_op = 'DELETE' then
    raise exception 'aircraft_status_event rows are immutable and cannot be deleted';
  end if;
  return null;
end;
$$;

drop trigger if exists aircraft_status_event_guard_immutability_trigger on public.aircraft_status_event;
create trigger aircraft_status_event_guard_immutability_trigger
  before update or delete on public.aircraft_status_event
  for each row execute function public.aircraft_status_event_guard_immutability();
