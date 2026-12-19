-- AA-UX-002: read-only baseline and cohort queries (issue #401).
--
-- READ ONLY. Every statement is a SELECT. Run with a read-only role or inside
--   begin transaction read only; ... ; rollback;
-- Paste aggregates only into issues/PRs: never row-level data.
--
-- Conventions
--   * Windows are rolling from now(); change the interval in the params CTE.
--   * "Students" = profiles.role = 'student' minus excluded_profiles.
--   * excluded_profiles is owner-maintained (QA, staff, family test accounts).
--     There is no is_test column; edit the VALUES list, never guess.
--     Once v188 (AA-UX-003, PR #406) is applied, replace each excluded_profiles
--     CTE with:  excluded_profiles(profile_id) as (select profile_id from public.analytics_excluded_profiles)
--     or filter with  not public.analytics_is_excluded(profile_id)  (docs/analytics/AA-UX-003_REPORTING_FILTERS.sql).
--     Never commit real ids to this file (a test checks).
--   * Every query declares its scope; portal/test/engagementTracking.test.js checks
--     that every 'students' query applies the exclusion.
--   * Counts below a cohort of 30 are reported as counts, not rates.
--   * Client events in analytics_events are forgeable (INSERT WITH CHECK (true));
--     money, completion and evidence come from server tables only.

-- Q0. Exclusion template, reused by every cohort query below.
--   with excluded_profiles(profile_id) as (values (null::uuid)
--        -- , ('00000000-0000-0000-0000-000000000000'::uuid)  -- add QA ids here
--   ),
--   students as (
--     select p.id, p.created_at, p.checkride_prep_unlocked from public.profiles p
--     where p.role = 'student' and p.id not in (select profile_id from excluded_profiles where profile_id is not null)
--   )

-- Q1. Raw record counts (reproduces the 2026-12-18 baseline). NOT users, NOT DAU/MAU.
--     scope: raw (all rows by design (record counts, integrity or contamination view))
with params as (select interval '30 days' as w)
select 'profiles_created' metric, count(*) n from public.profiles, params where created_at > now() - w
union all select 'analytics_events', count(*) from public.analytics_events, params where created_at > now() - w
union all select 'analytics_events_distinct_profile', count(distinct profile_id) from public.analytics_events, params where created_at > now() - w
union all select 'analytics_events_distinct_anon_browser_ids', count(distinct anon_id) from public.analytics_events, params where created_at > now() - w
union all select 'portal_events', count(*) from public.portal_events, params where created_at > now() - w
union all select 'daily_drills_created', count(*) from public.daily_drills, params where created_at > now() - w
union all select 'practice_attempts_started', count(*) from public.portal_practice_attempts, params where started_at > now() - w
union all select 'portal_access_purchases', count(*) from public.portal_access_purchases, params where created_at > now() - w;

-- Q2. What identified analytics activity really is: student behaviour vs system/email rows.
--     scope: raw (all rows by design (record counts, integrity or contamination view))
with params as (select interval '30 days' as w),
classified as (
  select e.event_name, e.profile_id, coalesce(p.role, '(none)') as role,
         case
           when e.event_name ~ '^(activation_email_|checkout_recovery_\d+_sent|seven_day_active_user|checkout_abandoned)' then 'system_or_email'
           else 'client_behaviour'
         end as kind
  from public.analytics_events e
  left join public.profiles p on p.id = e.profile_id, params
  where e.created_at > now() - w and e.profile_id is not null
)
select kind, role, count(*) events, count(distinct profile_id) profiles
from classified group by 1, 2 order by 1, 2;

-- Q3. Active students from server truth (7 d and 30 d). Any of: evidence, completed practice,
--     scope: students (real students only: role = student minus excluded_profiles)
--     completed drill, saved module quiz, study-activity row.
with params as (select interval '7 days' as w7, interval '30 days' as w30),
excluded_profiles(profile_id) as (values (null::uuid)),
students as (
  select id from public.profiles
  where role = 'student' and id not in (select profile_id from excluded_profiles where profile_id is not null)
),
activity as (
  select profile_id, recorded_at as at from public.task_evidence_sources
  union all select profile_id, completed_at from public.portal_practice_attempts where completed_at is not null
  union all select profile_id, completed_at from public.daily_drills where status = 'completed'
  union all select profile_id, completed_at from public.module_quiz_attempts where completed_at is not null
  union all select profile_id, activity_date::timestamptz from public.portal_study_activity where seconds > 0
)
select
  count(distinct a.profile_id) filter (where a.at > now() - w7)  as active_students_7d,
  count(distinct a.profile_id) filter (where a.at > now() - w30) as active_students_30d
from activity a join students s on s.id = a.profile_id, params;

-- Q4. Daily Drill funnel by ISO week: offered (row created on Home fetch) -> started -> completed.
--     scope: raw (all rows by design (record counts, integrity or contamination view))
select date_trunc('week', d.created_at)::date as week,
       count(*)                                          as offered,
       count(*) filter (where d.started_at is not null)  as started,
       count(*) filter (where d.status = 'completed')    as completed,
       count(distinct d.profile_id)                      as profiles,
       count(distinct d.profile_id) filter (where p.role <> 'student') as non_student_profiles
from public.daily_drills d join public.profiles p on p.id = d.profile_id
where d.created_at > now() - interval '12 weeks'
group by 1 order by 1;

-- Q5. Practice attempts: completion and an approximate platform split.
--     scope: raw (all rows by design (record counts, integrity or contamination view))
--     Web inserts the attempt at the END of a session (duration ~0 s); native inserts at start.
--     The split is a heuristic until practice_session_* events carry platform.
select date_trunc('week', started_at)::date as week, mode,
       count(*) attempts,
       count(completed_at) completed,
       count(*) filter (where completed_at is not null and completed_at - started_at < interval '10 seconds') as likely_web,
       count(*) filter (where completed_at is null or completed_at - started_at >= interval '10 seconds') as likely_native
from public.portal_practice_attempts
where started_at > now() - interval '12 weeks'
group by 1, 2 order by 1, 2;

-- Q6. Signup cohort funnel (stages 1-5 of AA-UX-002_ENGAGEMENT_EVENT_DICTIONARY.md) by signup month.
--     scope: students (real students only: role = student minus excluded_profiles)
with excluded_profiles(profile_id) as (values (null::uuid)),
cohort as (
  select id, created_at from public.profiles
  where role = 'student' and created_at > now() - interval '6 months'
    and id not in (select profile_id from excluded_profiles where profile_id is not null)
),
learning as (
  select profile_id, recorded_at as at from public.task_evidence_sources
  union all select profile_id, completed_at from public.portal_practice_attempts where completed_at is not null
  union all select profile_id, completed_at from public.daily_drills where status = 'completed'
  union all select profile_id, completed_at from public.module_quiz_attempts where completed_at is not null
  union all select profile_id, activity_date::timestamptz from public.portal_study_activity where seconds > 0
),
practice as (
  select profile_id, completed_at as at from public.portal_practice_attempts where completed_at is not null
  union all select profile_id, completed_at from public.daily_drills where status = 'completed'
),
paid as (
  select profile_id, completed_at as at from public.checkout_session_attempts
    where completed_at is not null and purpose like '%checkride-prep%' and profile_id is not null
  union all select profile_id, created_at from public.portal_access_purchases where profile_id is not null
  union all select profile_id, purchase_date from public.apple_iap_transactions
    where environment = 'Production' and revoked_at is null and profile_id is not null
),
per_student as (
  select c.id, date_trunc('month', c.created_at)::date as month,
    (select min(l.at) from learning l where l.profile_id = c.id and l.at between c.created_at and c.created_at + interval '7 days') as first_learning,
    exists (select 1 from learning l where l.profile_id = c.id
              and l.at::date > (select min(l2.at)::date from learning l2 where l2.profile_id = c.id and l2.at >= c.created_at)
              and l.at <= c.created_at + interval '14 days') as returned,
    exists (select 1 from practice x where x.profile_id = c.id and x.at between c.created_at and c.created_at + interval '30 days') as practised,
    exists (select 1 from paid y where y.profile_id = c.id and y.at between c.created_at - interval '1 hour' and c.created_at + interval '30 days') as paid_30d
  from cohort c
)
select month,
       count(*)                                       as signups,
       count(*) filter (where first_learning is not null) as learned_7d,
       count(*) filter (where returned)               as returned_14d,
       count(*) filter (where practised)              as practice_completed_30d,
       count(*) filter (where paid_30d)               as paid_30d
from per_student group by 1 order by 1;

-- Q7. Verified purchases by source and month (server truth; Sandbox excluded and shown separately).
--     scope: raw (all rows by design (record counts, integrity or contamination view))
select 'stripe_checkout' source, purpose detail, date_trunc('month', completed_at)::date month, count(*) n
from public.checkout_session_attempts where completed_at is not null group by 1, 2, 3
union all
select 'portal_access_purchases', tier, date_trunc('month', created_at)::date, count(*) from public.portal_access_purchases group by 1, 2, 3
union all
select 'apple_iap', environment || case when revoked_at is null then '' else ' (revoked)' end,
       date_trunc('month', purchase_date)::date, count(*) from public.apple_iap_transactions group by 1, 2, 3
order by 1, 3, 2;

-- Q8. Contamination check: share of 30-day rows from non-students.
--     scope: raw (all rows by design (record counts, integrity or contamination view))
select coalesce(p.role, case when e.profile_id is null then '(anonymous browser ids)' else '(no profile)' end) who,
       count(*) events, count(distinct e.profile_id) profiles, count(distinct e.anon_id) browser_ids
from public.analytics_events e left join public.profiles p on p.id = e.profile_id
where e.created_at > now() - interval '30 days'
group by 1 order by 2 desc;

-- ---------------------------------------------------------------------------
-- After AA-UX-002 instrumentation is switched on (rows carry schema_version)
-- ---------------------------------------------------------------------------

-- Q9. Coverage and integrity: rows per event and platform, duplicate deliveries, signed-out leaks.
--     scope: raw (all rows by design (record counts, integrity or contamination view))
select event_name, properties->>'platform' platform,
       count(*) rows,
       count(distinct properties->>'client_event_id') distinct_events,
       count(*) - count(distinct properties->>'client_event_id') duplicate_deliveries,
       count(*) filter (where profile_id is null) rows_without_profile
from public.analytics_events
where properties ? 'schema_version' and created_at > now() - interval '7 days'
group by 1, 2 order by 1, 2;

-- Q10. Volume guard: sessions near the 200-event cap (possible loops) and properties size.
--     scope: raw (all rows by design (record counts, integrity or contamination view))
select properties->>'platform' platform,
       count(*) sessions,
       max(n) max_events_in_session,
       count(*) filter (where n >= 150) sessions_over_150
from (select properties->>'session_id' s, properties->>'platform', count(*) n
      from public.analytics_events
      where properties ? 'schema_version' and created_at > now() - interval '7 days'
      group by 1, 2) t(session_id, platform, n)
group by 1;

-- Q11. Next-action acceptance by rule (deduped deliveries).
--     scope: students (real students only: role = student minus excluded_profiles)
with excluded_profiles(profile_id) as (values (null::uuid)),
students as (
  select id from public.profiles
  where role = 'student' and id not in (select profile_id from excluded_profiles where profile_id is not null)
),
ev as (
  select distinct on (properties->>'client_event_id') event_name, profile_id, properties
  from public.analytics_events
  where event_name in ('next_action_shown', 'next_action_clicked') and created_at > now() - interval '14 days'
    and profile_id in (select id from students)
)
select properties->>'rule_id' rule_id,
       count(distinct profile_id) filter (where event_name = 'next_action_shown')   as students_shown,
       count(distinct profile_id) filter (where event_name = 'next_action_clicked') as students_clicked
from ev group by 1 order by 2 desc;

-- Q12. Daily Drill, last 30 days: offered (server) -> shown (client, AA-UX-003) -> started -> completed (server).
--     scope: students (real students only: role = student minus excluded_profiles)
--     "shown" is the only client-sourced stage; started/completed come from daily_drills.
with excluded_profiles(profile_id) as (values (null::uuid)),
students as (
  select id from public.profiles
  where role = 'student' and id not in (select profile_id from excluded_profiles where profile_id is not null)
),
shown as (
  select distinct (properties->>'drill_id')::uuid as drill_id
  from public.analytics_events
  where event_name = 'daily_drill_shown' and created_at > now() - interval '30 days'
)
select count(*) as offered,
       count(*) filter (where s.drill_id is not null) as shown,
       count(*) filter (where d.started_at is not null) as started,
       count(*) filter (where d.status = 'completed') as completed,
       count(*) filter (where d.started_at is not null and s.drill_id is null) as started_without_impression
from public.daily_drills d
join students st on st.id = d.profile_id
left join shown s on s.drill_id = d.id
where d.created_at > now() - interval '30 days';
