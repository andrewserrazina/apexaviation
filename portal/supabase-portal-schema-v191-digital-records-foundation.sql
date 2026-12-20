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

-- AR-04 (AO-OPS-003-R1): historical version integrity. A completed
-- form_submission permanently references the exact form_definitions row it
-- was answered under, which in turn permanently references the exact
-- controlled_document_revisions row it was drafted against
-- (form_definitions.controlled_document_revision_id). That chain is only
-- meaningful if revision_label, the Drive source references, and
-- effective_date never change underneath an already-referenced revision --
-- otherwise a long-completed record would silently come to describe a
-- different revision than the one actually in force when it was completed.
-- Fields are frozen once the revision has left 'draft' OR is already
-- referenced by any form_definitions row, whichever comes first (a revision
-- can be referenced while still nominally 'draft', e.g. a form being
-- authored against it before either is published) -- while neither
-- condition holds, it is still being authored and may be corrected freely.
-- Deletion is never permitted: a referenced revision must outlive every
-- record that cites it, and an unreferenced draft is retired, not deleted,
-- to keep provenance fully reconstructable.
create or replace function public.controlled_document_revisions_guard_immutability()
returns trigger
language plpgsql
as $$
declare
  v_locked boolean;
begin
  if tg_op = 'DELETE' then
    raise exception 'controlled_document_revisions rows cannot be deleted -- retire the revision instead';
  end if;

  if new.controlled_document_id is distinct from old.controlled_document_id
     or new.created_by is distinct from old.created_by
     or new.created_at is distinct from old.created_at then
    raise exception 'controlled_document_revisions identity/provenance fields cannot be changed once recorded';
  end if;

  v_locked := old.state <> 'draft' or exists (
    select 1 from public.form_definitions where controlled_document_revision_id = old.id
  );
  if v_locked
     and (new.revision_label is distinct from old.revision_label
          or new.source_drive_file_id is distinct from old.source_drive_file_id
          or new.source_drive_revision_id is distinct from old.source_drive_revision_id
          or new.effective_date is distinct from old.effective_date) then
    raise exception 'controlled_document_revisions revision_label/source references/effective_date are frozen once the revision is referenced or leaves draft -- create a new revision instead';
  end if;

  -- Forward-only lifecycle: draft -> active -> superseded, or draft/active
  -- -> retired. Never back to draft, and never resurrected from a terminal
  -- state.
  if new.state is distinct from old.state
     and not (
       (old.state = 'draft' and new.state in ('active', 'retired'))
       or (old.state = 'active' and new.state in ('superseded', 'retired'))
     ) then
    raise exception 'invalid controlled_document_revisions state transition: % -> %', old.state, new.state;
  end if;

  return new;
end;
$$;

drop trigger if exists controlled_document_revisions_guard_immutability_trigger on public.controlled_document_revisions;
create trigger controlled_document_revisions_guard_immutability_trigger
  before update or delete on public.controlled_document_revisions
  for each row execute function public.controlled_document_revisions_guard_immutability();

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

-- AR-04 (AO-OPS-003-R1): historical version integrity, mirroring
-- controlled_document_revisions_guard_immutability() above. A completed
-- form_submission permanently references this exact form_definitions row
-- (form_submissions.form_definition_id) as the exact form it was answered
-- under, so schema, form_code, version, and controlled_document_revision_id
-- must never change underneath that historical reference -- a correction is
-- a new version row (table comment above), never an edit in place. Fields
-- are frozen once the version has left 'draft' OR is already referenced by
-- any form_submissions row, whichever comes first (a submission can be
-- started against a still-draft version before either is formally
-- activated). Deletion is never permitted for the same reason.
create or replace function public.form_definitions_guard_immutability()
returns trigger
language plpgsql
as $$
declare
  v_locked boolean;
begin
  if tg_op = 'DELETE' then
    raise exception 'form_definitions rows cannot be deleted -- retire the version instead';
  end if;

  if new.created_by is distinct from old.created_by
     or new.created_at is distinct from old.created_at then
    raise exception 'form_definitions provenance fields cannot be changed once recorded';
  end if;

  v_locked := old.state <> 'draft' or exists (
    select 1 from public.form_submissions where form_definition_id = old.id
  );
  if v_locked
     and (new.schema is distinct from old.schema
          or new.form_code is distinct from old.form_code
          or new.version is distinct from old.version
          or new.controlled_document_revision_id is distinct from old.controlled_document_revision_id) then
    raise exception 'form_definitions schema/form_code/version/controlled_document_revision_id are frozen once the version is referenced or leaves draft -- create a new version instead';
  end if;

  if new.state is distinct from old.state
     and not (
       (old.state = 'draft' and new.state in ('active', 'retired'))
       or (old.state = 'active' and new.state in ('superseded', 'retired'))
     ) then
    raise exception 'invalid form_definitions state transition: % -> %', old.state, new.state;
  end if;

  return new;
end;
$$;

drop trigger if exists form_definitions_guard_immutability_trigger on public.form_definitions;
create trigger form_definitions_guard_immutability_trigger
  before update or delete on public.form_definitions
  for each row execute function public.form_definitions_guard_immutability();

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

-- AR-02 (AO-OPS-003-R1): required-answer validation for an authorized
-- draft -> submitted transition. Reads directly from the form_definition's
-- own schema (the "required" flag already defined per question, Section
-- 5.2) rather than inventing any form-specific rule of its own -- a
-- question is required if and only if its own schema says so, and an
-- answer counts only if it is present and not a json null.
create or replace function public.form_submission_missing_required_answers(p_submission_id uuid)
returns text[]
language sql
stable
as $$
  select coalesce(array_agg(q.key), array[]::text[])
  from public.form_submissions fs
  join public.form_definitions fd on fd.id = fs.form_definition_id
  cross join lateral jsonb_array_elements(coalesce(fd.schema -> 'sections', '[]'::jsonb)) as section(elem)
  cross join lateral jsonb_array_elements(coalesce(section.elem -> 'questions', '[]'::jsonb)) as question(elem)
  cross join lateral (
    select question.elem ->> 'key' as key,
           coalesce((question.elem ->> 'required')::boolean, false) as required
  ) as q
  where fs.id = p_submission_id
    and q.key is not null
    and q.required
    and not exists (
      select 1 from public.form_answers fa
      where fa.form_submission_id = p_submission_id
        and fa.question_key = q.key
        and fa.answer_value is not null
        and fa.answer_value <> 'null'::jsonb
    );
$$;

revoke execute on function public.form_submission_missing_required_answers(uuid) from public;
grant execute on function public.form_submission_missing_required_answers(uuid) to authenticated;

-- Immutability: once a submission leaves 'draft', its identity/content
-- fields are frozen -- only the forward-moving status/review columns may
-- still change. This is the "provenance immutable, lifecycle mutable"
-- pattern used by billing_outbox_guard_immutability() in v176.
--
-- AR-02 (AO-OPS-003-R1) hardening on top of that existing design: the
-- previous version of this trigger left status itself completely
-- unrestricted once a caller was otherwise authorized to UPDATE the row
-- (submitter-while-draft, or any staff member thereafter) -- nothing
-- stopped a direct UPDATE from moving status backward to 'draft', skipping
-- a stage, setting reviewed_by to an arbitrary uid, or finalizing a
-- submission with required questions left unanswered. This version adds:
-- a forward-only status state machine; server-derived reviewed_by/
-- reviewed_at (the caller's submitted values are discarded in favor of the
-- real actor and transaction time); those two columns locked once set; and
-- the required-answer check above, enforced at the one authorized
-- draft -> submitted transition. SECURITY DEFINER only so this trigger can
-- still call record_audit_event() after AR-03 revoked EXECUTE on that
-- function from every application-facing role (only a caller owned by the
-- same role that owns record_audit_event retains the implicit,
-- un-revocable EXECUTE Postgres grants an object's owner on its own
-- functions) -- every authorization decision below still rests on
-- auth.uid() and the RLS policies gating this UPDATE in the first place,
-- so this grants no caller any privilege they did not already have.
create or replace function public.form_submissions_guard_immutability()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_missing text[];
begin
  if tg_op = 'INSERT' then
    if new.reviewed_by is not null or new.reviewed_at is not null then
      raise exception 'form_submissions.reviewed_by/reviewed_at cannot be set at insert -- they are recorded only by an authorized review transition';
    end if;
    return new;
  end if;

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

  -- AO-OPS-003-R2 (reviewer authenticity, UPDATE path): the INSERT-time fix
  -- above only closed the bypass at row creation. As long as old.reviewed_by
  -- was still null, nothing stopped a direct UPDATE -- a submitter editing
  -- their own still-draft row, or any status transition other than the one
  -- authorized submitted -> reviewed step -- from setting reviewed_by/
  -- reviewed_at to an arbitrary caller-supplied value, since the
  -- "already recorded" lock further below only fires once old.reviewed_by is
  -- non-null. reviewed_by/reviewed_at may now change on an UPDATE only as
  -- part of the one authorized submitted -> reviewed transition (which
  -- derives them server-side immediately below, discarding whatever the
  -- caller supplied); every other attempt to touch either column is rejected
  -- outright, before that transition's own server-side assignment runs.
  if (new.reviewed_by is distinct from old.reviewed_by or new.reviewed_at is distinct from old.reviewed_at)
     and not (old.status = 'submitted' and new.status = 'reviewed') then
    raise exception 'form_submissions.reviewed_by/reviewed_at can only be set by the authorized submitted -> reviewed transition, never by an ordinary update';
  end if;

  if new.status is distinct from old.status then
    if not (
      (old.status = 'draft' and new.status = 'submitted')
      or (old.status = 'submitted' and new.status = 'reviewed')
      or (old.status = 'reviewed' and new.status = 'approved')
      or (old.status in ('submitted', 'reviewed', 'approved') and new.status = 'superseded')
    ) then
      raise exception 'invalid form_submissions status transition: % -> %', old.status, new.status;
    end if;

    if old.status = 'draft' and new.status = 'submitted' then
      v_missing := public.form_submission_missing_required_answers(new.id);
      if array_length(v_missing, 1) is not null then
        raise exception 'Cannot submit: missing required answers for %', array_to_string(v_missing, ', ');
      end if;
    end if;

    if new.status = 'reviewed' then
      new.reviewed_by := auth.uid();
      new.reviewed_at := now();
    end if;

    perform public.record_audit_event(
      'form_submission_status_changed', 'form_submissions', new.id,
      old.status || ' -> ' || new.status, null,
      jsonb_build_object('form_definition_id', new.form_definition_id)
    );
  end if;

  if old.reviewed_by is not null
     and (new.reviewed_by is distinct from old.reviewed_by or new.reviewed_at is distinct from old.reviewed_at) then
    raise exception 'form_submissions.reviewed_by/reviewed_at cannot be changed once recorded';
  end if;

  return new;
end;
$$;

drop trigger if exists form_submissions_guard_immutability_trigger on public.form_submissions;
create trigger form_submissions_guard_immutability_trigger
  before insert or update or delete on public.form_submissions
  for each row execute function public.form_submissions_guard_immutability();

create or replace function public.form_answers_guard_immutability()
returns trigger
language plpgsql
as $$
declare
  v_status text;
begin
  -- AR-02 (AO-OPS-003-R1): FOR SHARE locks the parent form_submissions row
  -- for the rest of this transaction, so this check is fully serialized
  -- against a concurrent submit (the status-changing UPDATE on
  -- form_submissions holds its own row lock until it commits or rolls
  -- back) -- an answer write can never observe a stale 'draft' status
  -- while that same row is mid-transition to 'submitted' in another,
  -- not-yet-committed transaction.
  select status into v_status from public.form_submissions
  where id = coalesce(new.form_submission_id, old.form_submission_id)
  for share;
  if v_status is distinct from 'draft' then
    raise exception 'form_answers on a non-draft submission are immutable';
  end if;

  -- form_submission_id is this row's identity, set once at insert -- it is
  -- never reassigned to a different (e.g. unrelated) submission, even
  -- while the current submission is still in draft.
  if tg_op = 'UPDATE' and new.form_submission_id is distinct from old.form_submission_id then
    raise exception 'form_answers.form_submission_id cannot be changed once recorded';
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
  'principle as the lock-before-check ordering documented in record_meter_replacement in v176). '
  'AR-06 (AO-OPS-003-R1): three distinct times are in play and must not be conflated. decided_at is the '
  'approval DECISION time -- when the owner recorded this row, always now() at insert and never editable. '
  'effective_at is the owner-AUTHORIZED effective time -- when the owner intends the revision to take effect; '
  'NULL means "effective as soon as approved" (i.e. treated as decided_at by approve_policy_revision() below), '
  'a future timestamp means the revision is not yet effective even though it is already approved. The ACTUAL '
  'activation time is whenever approve_policy_revision() actually runs and is never recorded on this table at '
  'all -- it is simply now() at that call, and approve_policy_revision() refuses to run while '
  'coalesce(effective_at, decided_at) is still in the future, so a future-effective revision can never '
  'prematurely supersede the currently active one.';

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
--
-- AR-06 (AO-OPS-003-R1): this function previously took its own
-- p_effective_at parameter, decoupled entirely from anything the owner
-- actually recorded in policy_approvals -- a caller could activate a
-- revision "as of" any timestamp it liked, regardless of what was
-- authorized. The authorized effective time must come from the approval
-- record itself. The parameter is removed; the authorized effective time
-- is now read from the governing policy_approvals row's effective_at (or,
-- if that is null, its decided_at -- see the table comment), and
-- activation is refused outright while that authorized time is still in
-- the future, so a future-effective revision can never prematurely
-- supersede the currently active one. All existing call sites pass only
-- p_revision_id already (confirmed repo-wide), so removing the parameter
-- does not break any caller.
create or replace function public.approve_policy_revision(p_revision_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_latest_decision text;
  v_effective_at timestamptz;
  v_document_id uuid;
begin
  if not public.is_owner(auth.uid()) then
    raise exception 'Only a company owner may activate a controlled document revision';
  end if;

  -- The MOST RECENT decision governs, not merely "an approval exists
  -- somewhere in history" -- an owner can reverse an earlier approval by
  -- recording a later 'rejected' decision (policy_approvals is append-only;
  -- see its table comment), and that later rejection must block activation
  -- even though an earlier 'approved' row still exists.
  select decision, coalesce(effective_at, decided_at)
  into v_latest_decision, v_effective_at
  from public.policy_approvals
  where controlled_document_revision_id = p_revision_id
  order by decided_at desc, created_at desc
  limit 1;

  if v_latest_decision is distinct from 'approved' then
    raise exception 'No current approved policy_approvals record exists for revision %', p_revision_id;
  end if;

  -- The authorized effective time (AR-06) must have actually arrived --
  -- the actual activation time (now(), implicitly) may never precede it.
  if v_effective_at > now() then
    raise exception 'Revision % is not yet effective: its authorized effective time (%) has not arrived', p_revision_id, v_effective_at;
  end if;

  select controlled_document_id into v_document_id
  from public.controlled_document_revisions
  where id = p_revision_id;

  -- AR-06: serialize concurrent activation attempts for the SAME document
  -- (e.g. two revisions of one document both being approved/activated at
  -- once) by locking every revision row for that document before reading
  -- or changing which one is active, so two concurrent calls cannot both
  -- observe the same "currently active" row and race to supersede/activate
  -- it -- the partial unique index on (controlled_document_id) where
  -- state = 'active' remains as an independent backstop regardless.
  perform 1 from public.controlled_document_revisions
  where controlled_document_id = v_document_id
  for update;

  perform set_config('app.policy_approval_in_progress', 'on', true);

  update public.controlled_document_revisions
  set state = 'superseded'
  where controlled_document_id = v_document_id
  and state = 'active';

  update public.controlled_document_revisions
  set state = 'active', effective_date = coalesce(effective_date, v_effective_at::date)
  where id = p_revision_id;

  perform public.record_audit_event(
    'policy_revision_activated', 'controlled_document_revisions', p_revision_id,
    'draft_or_superseded -> active', null,
    jsonb_build_object('effective_at', v_effective_at)
  );
end;
$$;

comment on function public.approve_policy_revision(uuid) is
  'Owner-only. The sole path by which a controlled_document_revisions row may move to state = active. Requires a '
  'pre-existing approved policy_approvals row for the same revision, and refuses to run until that row''s '
  'authorized effective time (effective_at, or decided_at if effective_at is null) has arrived (AR-06). Not '
  'called by this migration or by any seed data -- no revision is activated as part of AO-OPS-003.';

-- AR-03: defense in depth -- remove the implicit PUBLIC execute grant
-- Postgres applied at CREATE FUNCTION time. The is_owner() check inside
-- already rejects a non-owner, but anon/PUBLIC should not be able to
-- reach this function's body at all.
revoke execute on function public.approve_policy_revision(uuid) from public;
grant execute on function public.approve_policy_revision(uuid) to authenticated;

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

  -- AR-02 (AO-OPS-003-R1): form_submission_id is this row's identity, set
  -- once at insert -- it is never reassigned to a different (unrelated)
  -- submission, at any point in the row's life, finalized or not. The
  -- previous version of this check only protected it once is_finalized was
  -- already true, leaving pre-finalization evidence reassignable.
  if new.form_submission_id is distinct from old.form_submission_id then
    raise exception 'form_evidence.form_submission_id cannot be changed once recorded';
  end if;

  if old.is_finalized then
    if new.storage_bucket is distinct from old.storage_bucket
       or new.storage_path is distinct from old.storage_path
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
