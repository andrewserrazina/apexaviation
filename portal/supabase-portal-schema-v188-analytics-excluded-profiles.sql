-- =====================================================================
-- v188 -- protected QA / staff exclusion registry for analytics reporting
--         (AA-UX-003, issue #404, deliverable 3)
-- =====================================================================
-- STATUS: PREPARED, NOT APPLIED. Do not run against production until the
-- owner separately approves it. Independent of v187 (either order works).
-- Rollback: supabase-portal-schema-v188-analytics-excluded-profiles.rollback.sql
--
-- WHY
-- Cohort and funnel numbers (AA-UX-002) cannot tell owner/staff/QA/family
-- test accounts from real students: there is no is_test flag, and an
-- inline VALUES list in a query file would put profile ids in the repo.
--
-- DESIGN
--   * public.analytics_excluded_profiles: one row per OWNER-CONFIRMED
--     profile. Server-side only: no client code reads it, anon has no
--     access, and only admins can read or change it (RLS). It holds
--     profile ids plus a reason category -- never emails or names.
--   * public.analytics_is_excluded(profile_id): true for registry rows
--     AND for any non-student role (admin, instructor, office_manager),
--     so staff are excluded automatically without being listed.
--   * public.analytics_is_excluded_anon(anon_id): true when the browser
--     id was linked (analytics_identity_map) to an excluded profile, so a
--     tester's signed-out page views are excluded too.
--   Both functions are SECURITY DEFINER for use inside the admin-gated
--   reporting RPCs and owner SQL; EXECUTE is not granted to anon or
--   authenticated, so neither can probe whether an id is excluded.
--   * Nothing is backfilled here. Rows are added only from a list the
--     owner confirms (docs/analytics/AA-UX-003_QA_EXCLUSIONS.md).
-- =====================================================================

begin;

create table if not exists public.analytics_excluded_profiles (
  profile_id  uuid primary key references public.profiles(id) on delete cascade,
  reason      text not null check (reason in ('owner', 'staff', 'qa_test', 'demo', 'family_test', 'other')),
  note        text check (note is null or char_length(note) <= 200),
  added_by    uuid default auth.uid(),
  added_at    timestamptz not null default now()
);

comment on table public.analytics_excluded_profiles is
  'AA-UX-003 (v188): owner-confirmed profiles excluded from analytics/cohort reporting (QA, staff, family test accounts). Server-side only; admins manage via RLS. Never store emails or names here.';

alter table public.analytics_excluded_profiles enable row level security;

drop policy if exists "Admins read analytics exclusions" on public.analytics_excluded_profiles;
create policy "Admins read analytics exclusions"
  on public.analytics_excluded_profiles for select
  to authenticated
  using (public.is_admin());

drop policy if exists "Admins add analytics exclusions" on public.analytics_excluded_profiles;
create policy "Admins add analytics exclusions"
  on public.analytics_excluded_profiles for insert
  to authenticated
  with check (public.is_admin() and added_by = auth.uid());

drop policy if exists "Admins remove analytics exclusions" on public.analytics_excluded_profiles;
create policy "Admins remove analytics exclusions"
  on public.analytics_excluded_profiles for delete
  to authenticated
  using (public.is_admin());

revoke all on public.analytics_excluded_profiles from anon, authenticated;
grant select, insert, delete on public.analytics_excluded_profiles to authenticated;

create or replace function public.analytics_is_excluded(p_profile_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select p_profile_id is not null and (
    exists (select 1 from public.analytics_excluded_profiles x where x.profile_id = p_profile_id)
    or exists (select 1 from public.profiles p where p.id = p_profile_id and p.role <> 'student')
  )
$$;

create or replace function public.analytics_is_excluded_anon(p_anon_id text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select p_anon_id is not null and exists (
    select 1 from public.analytics_identity_map m
    where m.anon_id = p_anon_id and public.analytics_is_excluded(m.profile_id)
  )
$$;

revoke all on function public.analytics_is_excluded(uuid) from public, anon, authenticated;
revoke all on function public.analytics_is_excluded_anon(text) from public, anon, authenticated;
grant execute on function public.analytics_is_excluded(uuid) to service_role;
grant execute on function public.analytics_is_excluded_anon(text) to service_role;

comment on function public.analytics_is_excluded(uuid) is
  'AA-UX-003 (v188): true for owner-confirmed exclusions and every non-student role. Use in reporting: and not public.analytics_is_excluded(profile_id).';
comment on function public.analytics_is_excluded_anon(text) is
  'AA-UX-003 (v188): true when an anon browser id was linked to an excluded profile (analytics_identity_map).';

commit;
