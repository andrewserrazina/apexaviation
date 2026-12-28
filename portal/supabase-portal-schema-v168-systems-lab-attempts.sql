-- v168: Systems Lab self-check results (docs/PROGRESS_INTEGRATION_PLAN.md, step P3).
--
-- Historical schema created Systems Lab progress before premium entitlement enforcement. The v200
-- Systems Lab eligibility migration now gates access server-side while preserving existing rows, so this
-- table is per-member RLS with no entitlement check.
--
-- These results are SELF-CHECKS: the knowledge check is scored in the student's browser. They are
-- therefore NOT ACS evidence. Nothing here writes task_evidence, and compute_readiness_snapshot() must
-- never read this table (guarded by portal/test/labEvidenceIsolation.test.js). Making lab questions count
-- toward readiness would need server-scored delivery and an owner/instructor decision.
--
-- Additive and safe to apply before or after the lab code ships: the labs insert best-effort and ignore
-- failure, so until this runs a lab simply saves nothing (as today).
--
-- NOT APPLIED. Apply only with owner approval.

create table if not exists public.systems_lab_attempts (
  id            uuid primary key default gen_random_uuid(),
  profile_id    uuid not null references public.profiles(id) on delete cascade,
  lab_id        text not null check (lab_id in ('pitot-static', 'o360-four-stroke')),
  lab_version   text not null check (char_length(lab_version) between 1 and 32),
  attempt_type  text not null default 'knowledge_check' check (attempt_type in ('knowledge_check')),
  results       jsonb not null default '[]'::jsonb,   -- [{id, correct, answered}] per question
  score         integer not null check (score >= 0),
  total         integer not null check (total > 0 and score <= total),
  passed        boolean not null,
  completed_at  timestamptz not null default now()
);

create index if not exists systems_lab_attempts_profile_lab_idx
  on public.systems_lab_attempts (profile_id, lab_id, completed_at desc);

alter table public.systems_lab_attempts enable row level security;

-- Append-only history: members insert and read their own rows; no update or delete policy.
drop policy if exists "Members insert their own lab attempts" on public.systems_lab_attempts;
create policy "Members insert their own lab attempts" on public.systems_lab_attempts
  for insert with check (auth.uid() = profile_id);

drop policy if exists "Members read their own lab attempts" on public.systems_lab_attempts;
create policy "Members read their own lab attempts" on public.systems_lab_attempts
  for select using (auth.uid() = profile_id);

drop policy if exists "Admins read lab attempts" on public.systems_lab_attempts;
create policy "Admins read lab attempts" on public.systems_lab_attempts
  for select using (exists (select 1 from public.profiles where id = auth.uid() and role = 'admin'));

comment on table public.systems_lab_attempts is
  'Systems Lab knowledge-check results. Browser-scored self-checks: NOT ACS evidence; never read by readiness.';
