-- v172: Systems Lab v0.2 progress (docs/systems-lab-v0.2/PROGRESS_AND_MASTERY_DESIGN.md).
--
-- Renumbered 2026-12-06: first prepared on branch claude/systems-lab-v0.2 as v169. Project Takeoff Stage 1
-- (PR #361) then applied v169-v171 to production; production migration history ended at
-- v171_geographic_qualification when checked read-only, so this is v172. SQL unchanged by the renumbering.
--
-- Two additions, both additive:
--   1. portal_lesson_progress gains step_index and content_version so a guided lesson
--      (lesson_id 'lab-<lab>/<lesson>') can resume where the member left it. Existing rows keep NULLs and
--      behave exactly as before; the existing member-own-row policy already covers the upsert.
--   2. systems_lab_attempts accepts attempt_type 'diagnostic_scenario', with item_id (the scenario id) and
--      client_attempt_id (a browser-generated UUID) so a retried insert after a network failure cannot
--      create a duplicate row (unique per member; the lab treats 23505 as success).
--
-- Like v168, these are SELF-CHECKS scored in the member's browser. They are NOT ACS evidence: nothing here
-- writes task_evidence, and compute_readiness_snapshot() must never read these tables (guarded by
-- portal/test/labEvidenceIsolation.test.js). No trigger, no function, no member update/delete policy.
--
-- Safe before or after the v0.2 lab code ships: the labs write best-effort, keep a local copy of lesson
-- position, and ignore failures, so until this runs diagnostic attempts and server-side resume are simply
-- not saved. Requires v168.
--
-- NOT APPLIED. Apply only with owner approval.

-- 1. Guided-lesson position -------------------------------------------------------------------------------
alter table public.portal_lesson_progress
  add column if not exists step_index      integer,
  add column if not exists content_version text;

alter table public.portal_lesson_progress
  drop constraint if exists portal_lesson_progress_step_index_check;
alter table public.portal_lesson_progress
  add constraint portal_lesson_progress_step_index_check check (step_index is null or step_index between 0 and 999);

alter table public.portal_lesson_progress
  drop constraint if exists portal_lesson_progress_content_version_check;
alter table public.portal_lesson_progress
  add constraint portal_lesson_progress_content_version_check
  check (content_version is null or char_length(content_version) between 1 and 32);

-- 2. Diagnostic scenario attempts --------------------------------------------------------------------------
alter table public.systems_lab_attempts
  add column if not exists item_id           text,
  add column if not exists client_attempt_id uuid;

-- v168 created this check with the default name (verified in information_schema before writing this file).
alter table public.systems_lab_attempts
  drop constraint if exists systems_lab_attempts_attempt_type_check;
alter table public.systems_lab_attempts
  add constraint systems_lab_attempts_attempt_type_check
  check (attempt_type in ('knowledge_check', 'diagnostic_scenario'));

alter table public.systems_lab_attempts
  drop constraint if exists systems_lab_attempts_item_id_check;
alter table public.systems_lab_attempts
  add constraint systems_lab_attempts_item_id_check
  check (
    (attempt_type = 'knowledge_check' and item_id is null)
    or (attempt_type = 'diagnostic_scenario' and item_id is not null and item_id ~ '^[a-z0-9][a-z0-9-]{1,63}$')
  );
-- (A CHECK that evaluates to NULL passes, hence the explicit "is not null"; the PGlite test covers it.)

create unique index if not exists systems_lab_attempts_client_attempt_uidx
  on public.systems_lab_attempts (profile_id, client_attempt_id)
  where client_attempt_id is not null;

comment on column public.portal_lesson_progress.step_index is
  'Systems Lab guided lessons: zero-based step to resume at. NULL for every other lesson.';
comment on column public.portal_lesson_progress.content_version is
  'Systems Lab guided lessons: lesson content version the step_index refers to (resume resets on mismatch).';
comment on column public.systems_lab_attempts.item_id is
  'Diagnostic scenario id (e.g. ps-dx-02). NULL for knowledge checks.';
comment on column public.systems_lab_attempts.client_attempt_id is
  'Browser-generated idempotency key: a retried insert hits the unique index instead of duplicating.';
comment on table public.systems_lab_attempts is
  'Systems Lab knowledge checks and diagnostic scenarios. Browser-scored self-checks: NOT ACS evidence; never read by readiness.';
