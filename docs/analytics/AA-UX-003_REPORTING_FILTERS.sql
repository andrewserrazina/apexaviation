-- AA-UX-003: standard reporting filters for QA/staff exclusion (issue #404).
-- READ ONLY. Requires v188 (public.analytics_excluded_profiles and helpers).
-- Run as the owner in the SQL editor, or inside an admin-gated SECURITY
-- DEFINER reporting RPC. Paste aggregates only, never row-level data.

-- F1. Real students: the base of every cohort.
--     Non-student roles are excluded automatically; the registry adds the
--     owner-confirmed QA / family / demo student accounts.
with students as (
  select p.id, p.created_at
  from public.profiles p
  where p.role = 'student'
    and not public.analytics_is_excluded(p.id)
)
select count(*) as students from students;

-- F2. Client analytics rows that count: identified rows from real students,
--     plus anonymous rows whose browser was never linked to an excluded
--     profile. Rows whose profile claim v187 dropped are anonymous by then.
select count(*) as countable_events
from public.analytics_events e
where e.created_at > now() - interval '30 days'
  and not public.analytics_is_excluded(e.profile_id)
  and not public.analytics_is_excluded_anon(e.anon_id);

-- F3. Server-truth tables: filter on the owning profile the same way.
select count(distinct pa.profile_id) as practising_students_30d
from public.portal_practice_attempts pa
where pa.completed_at > now() - interval '30 days'
  and not public.analytics_is_excluded(pa.profile_id);

-- F4. Coverage check: how much each filter removes (aggregate only).
select
  count(*) filter (where p.role <> 'student')                               as excluded_by_role,
  count(*) filter (where p.role = 'student' and x.profile_id is not null)  as excluded_by_registry,
  count(*) filter (where p.role = 'student' and x.profile_id is null)      as counted_students
from public.profiles p
left join public.analytics_excluded_profiles x on x.profile_id = p.id;
