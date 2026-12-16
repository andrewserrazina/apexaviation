-- Verbatim copy of supabase/migrations/20261214191000_v186_systems_lab_guided_progress.sql
-- as of PR #385, commit 8813b31619a9c6dee8d6e759c6d381d47f929b48.
--
-- This file is not a migration on its own and is never applied to
-- production by anything in this repo. It exists only so
-- gate2-03-v186-rollback-rehearsal.ps1 can apply the REAL migration SQL to
-- a disposable local stack without hand-retyping it (and without this
-- script needing a checkout of PR #385's branch, which this branch does
-- not carry — v186 is tracked only on that PR until it merges).
--
-- If PR #385 changes v186's SQL before merging, re-copy it here (do not
-- hand-edit this file to "fix" anything — fixes belong in the real
-- migration file, reviewed through the PR).

-- MOB03B-R2 v186. Forward-only reconciliation after v185. Requires v168.
-- Incorporates the unapplied v172 DDL. Do not also run the historical draft.
-- No changes to RLS, grants on tables, eligibility or readiness.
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

-- Scope the invariant to the two registered guided lesson keys only. Exposure
-- markers and other portal lessons retain their existing write semantics.
-- Use server time as an opaque compare-and-swap revision. Never order device
-- events by wall clock. Older clients may still send unconditional upserts.
create or replace function public.guard_systems_lab_guided_progress()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  new.updated_at := clock_timestamp();
  if tg_op = 'UPDATE' and old.lesson_id = new.lesson_id and old.profile_id = new.profile_id then
    new.completed := old.completed or new.completed;
    if new.updated_at = old.updated_at then
      new.updated_at := old.updated_at + interval '1 microsecond';
    end if;
    -- A still-open tab on an older release can contribute completion but
    -- cannot restore obsolete step numbering over a newer content release.
    if old.content_version ~ '^[0-9]+[.][0-9]+[.][0-9]+$'
       and (new.content_version is null or
         (new.content_version ~ '^[0-9]+[.][0-9]+[.][0-9]+$' and
          string_to_array(new.content_version, '.')::numeric[] <
          string_to_array(old.content_version, '.')::numeric[])) then
      new.step_index := old.step_index;
      new.content_version := old.content_version;
    end if;
  end if;
  new.last_viewed_at := new.updated_at;
  return new;
end;
$$;
revoke all on function public.guard_systems_lab_guided_progress() from public;

drop trigger if exists guard_systems_lab_guided_progress on public.portal_lesson_progress;
create trigger guard_systems_lab_guided_progress
before insert or update on public.portal_lesson_progress
for each row when (new.lesson_id in ('lab-pitot-static/guided','lab-o360-four-stroke/guided'))
execute function public.guard_systems_lab_guided_progress();
