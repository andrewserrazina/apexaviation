-- =====================================================================
-- v189 -- automated 14-month retention for raw analytics events
--         (AA-UX-003, issue #404; owner decision 2026-12-19)
-- =====================================================================
-- STATUS: PREPARED, NOT APPLIED. Apply by hand after v187 and v188, the
-- same way (not through the Supabase GitHub integration). Independent of
-- both. Rollback: supabase-portal-schema-v189-analytics-retention.rollback.sql
--
-- WHY
-- The owner approved keeping raw engagement analytics for 14 months, but
-- the privacy policy can't promise that until an automated deletion job
-- exists. Today nothing deletes analytics_events or analytics_identity_map
-- rows (oldest row: 2026-07-27, so the first rows expire around
-- 2027-09-27; until then each run deletes nothing).
--
-- WHAT
--   * public.purge_expired_analytics_events(): deletes
--       - analytics_events rows older than 14 months (in batches), and
--       - analytics_identity_map links older than 14 months whose browser
--         id has no event left in the retention window (a link that is
--         still in use is kept with its events).
--     Records each run in public.analytics_retention_runs, so the job is
--     provably running (counts only; no ids).
--   * pg_cron job 'purge-expired-analytics-events', daily at 04:17 UTC.
--     The migration FAILS if pg_cron is missing rather than leaving the
--     policy promise without a mechanism. (pg_cron 1.6.4 is installed in
--     production, already running send-lifecycle-emails-daily.)
--   * An index on analytics_events(created_at) so the purge is a range scan.
--
-- WHAT IT DOES NOT TOUCH
--   Business records (payments, entitlements, practice attempts, readiness
--   evidence, lifecycle send logs, profiles). Only the two raw analytics
--   tables. Reporting RPCs keep working; their long-range totals simply
--   stop at 14 months, as approved. No edge function reads these tables.
--
-- Function EXECUTE: service_role only (and the cron owner). Clients can't
-- call it.
-- =====================================================================

begin;

create index if not exists analytics_events_created_at_idx on public.analytics_events (created_at);

create table if not exists public.analytics_retention_runs (
  id              bigint generated always as identity primary key,
  ran_at          timestamptz not null default now(),
  cutoff          timestamptz not null,
  events_deleted  bigint not null,
  links_deleted   bigint not null
);

comment on table public.analytics_retention_runs is
  'AA-UX-003 (v189): one row per automated analytics retention run (counts only). Admin-readable proof the 14-month purge runs.';

alter table public.analytics_retention_runs enable row level security;
drop policy if exists "Admins read analytics retention runs" on public.analytics_retention_runs;
create policy "Admins read analytics retention runs"
  on public.analytics_retention_runs for select
  to authenticated
  using (public.is_admin());
revoke all on public.analytics_retention_runs from anon, authenticated;
grant select on public.analytics_retention_runs to authenticated;

create or replace function public.purge_expired_analytics_events(p_batch integer default 5000)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_cutoff constant timestamptz := now() - interval '14 months';
  v_events bigint := 0;
  v_links  bigint := 0;
  v_n      bigint;
begin
  if p_batch is null or p_batch < 1 then
    raise exception 'purge_expired_analytics_events: batch must be positive';
  end if;

  loop
    delete from public.analytics_events
    where id in (select id from public.analytics_events where created_at < v_cutoff limit p_batch);
    get diagnostics v_n = row_count;
    v_events := v_events + v_n;
    exit when v_n < p_batch;
  end loop;

  delete from public.analytics_identity_map m
  where m.linked_at < v_cutoff
    and not exists (select 1 from public.analytics_events e where e.anon_id = m.anon_id);
  get diagnostics v_links = row_count;

  insert into public.analytics_retention_runs (cutoff, events_deleted, links_deleted)
  values (v_cutoff, v_events, v_links);

  return jsonb_build_object('cutoff', v_cutoff, 'events_deleted', v_events, 'links_deleted', v_links);
end;
$$;

comment on function public.purge_expired_analytics_events(integer) is
  'AA-UX-003 (v189): deletes raw analytics older than 14 months (events, and unused identity links). Run daily by pg_cron job purge-expired-analytics-events.';

revoke all on function public.purge_expired_analytics_events(integer) from public, anon, authenticated;
grant execute on function public.purge_expired_analytics_events(integer) to service_role;

do $$
begin
  if to_regprocedure('cron.schedule(text,text,text)') is null then
    raise exception 'v189: pg_cron is not installed; the retention promise needs an automated job, so this migration refuses to apply without it';
  end if;
  -- cron.schedule with an existing job name updates that job, so re-running is safe.
  perform cron.schedule('purge-expired-analytics-events', '17 4 * * *', 'select public.purge_expired_analytics_events()');
end
$$;

commit;
