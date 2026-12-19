-- Rollback for v189 (AA-UX-003): stops the automated analytics purge.
-- Rows already purged are gone (that is the point of retention). The run
-- log is dropped with it. If the privacy policy already promises 14-month
-- retention, re-apply v189 or change the policy first.

begin;

do $$
begin
  if to_regprocedure('cron.unschedule(text)') is not null
     and exists (select 1 from cron.job where jobname = 'purge-expired-analytics-events') then
    perform cron.unschedule('purge-expired-analytics-events');
  end if;
end
$$;

drop function if exists public.purge_expired_analytics_events(integer);
drop table if exists public.analytics_retention_runs;
drop index if exists public.analytics_events_created_at_idx;

commit;
