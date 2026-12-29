-- v202 -- default-off membership analytics remediation candidate.
--
-- Review-only candidate. Do not apply, migrate, deploy, activate, schedule,
-- bill, or publish from this file. It introduces no membership or checkout
-- behavior and does not modify the released membership implementation.
--
-- Contract:
--   * explicit admin authorization gates every report read;
--   * service_role is the only event-writer grant;
--   * only server-owned, verified billing rows supply revenue;
--   * every public result is aggregate-only and identifier-free;
--   * no cross-account selector or caller-supplied profile identity exists;
--   * the feature remains disabled by a literal false result.

create table if not exists public.membership_analytics_events (
  id uuid primary key default gen_random_uuid(),
  event_key text not null,
  event_type text not null check (event_type in (
    'acquisition', 'checkout_started', 'activation', 'renewal',
    'engagement', 'cancellation', 'churn'
  )),
  occurred_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (event_key)
);

alter table public.membership_analytics_events enable row level security;
revoke all on public.membership_analytics_events from public, anon, authenticated;

comment on table public.membership_analytics_events is
  'v202 review candidate: server-owned, deduplicated, aggregate-only lifecycle ledger. No profile, email, payment, or content identifiers.';

create or replace function public.record_membership_analytics_event(
  p_event_key text,
  p_event_type text,
  p_occurred_at timestamptz default now()
) returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Server-only analytics writer';
  end if;
  if p_event_key is null or length(p_event_key) < 1 or length(p_event_key) > 200
     or p_event_key !~ '^[a-z0-9:_-]+$' then
    raise exception 'Invalid analytics event key';
  end if;
  insert into public.membership_analytics_events (event_key, event_type, occurred_at)
  values (p_event_key, p_event_type, coalesce(p_occurred_at, now()))
  on conflict (event_key) do nothing;
  return found;
end;
$$;
revoke all on function public.record_membership_analytics_event(text, text, timestamptz) from public, anon, authenticated;
grant execute on function public.record_membership_analytics_event(text, text, timestamptz) to service_role;

create or replace function public.get_membership_analytics_v202(
  p_start timestamptz default null,
  p_end timestamptz default null
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
stable
as $$
declare
  v_result jsonb;
  v_start timestamptz := coalesce(p_start, now() - interval '30 days');
  v_end timestamptz := coalesce(p_end, now());
begin
  if coalesce(auth.role(), '') <> 'authenticated' or not public.is_admin(auth.uid()) then
    raise exception 'Explicit admin authorization required';
  end if;
  if v_end <= v_start then
    raise exception 'Invalid analytics range';
  end if;

  with memberships as (
    select ms.profile_id, ms.status, ms.created_at, ms.updated_at,
           ms.current_period_end, ms.cancel_at_period_end
    from public.member_subscriptions ms
    where ms.created_at < v_end
  ),
  verified_revenue as (
    select count(*)::bigint as purchase_count,
           coalesce(sum(vp.amount_cents), 0)::bigint as revenue_cents
    from public.verified_purchases vp
    where vp.paid_at >= v_start and vp.paid_at < v_end
      and vp.product in ('membership', 'membership_monthly', 'membership_annual')
  ),
  meaningful_activity as (
    select distinct activity.profile_id, activity.occurred_at::date as activity_date
    from (
      select profile_id, updated_at as occurred_at
      from public.portal_question_progress
      where answered_count > 0 or completed
      union all
      select profile_id, updated_at
      from public.portal_scenario_progress
      where completed
      union all
      select profile_id, started_at
      from public.portal_practice_attempts
      union all
      select profile_id, started_at
      from public.ai_dpe_sessions
    ) activity
    where activity.occurred_at >= v_start and activity.occurred_at < v_end
  ),
  event_counts as (
    select event_type, count(*)::bigint as n
    from public.membership_analytics_events
    where occurred_at >= v_start and occurred_at < v_end
    group by event_type
  ),
  lifecycle as (
    select
      count(*) filter (where ms.created_at >= v_start and ms.created_at < v_end
                       and ms.status in ('active', 'trialing', 'past_due'))::bigint as activated,
      count(*) filter (where ms.updated_at >= v_start and ms.updated_at < v_end
                       and (ms.cancel_at_period_end or ms.status = 'canceled'))::bigint as cancellations,
      count(*) filter (where ms.updated_at >= v_start and ms.updated_at < v_end
                       and ms.status = 'canceled' and ms.current_period_end < v_end)::bigint as churned
    from memberships ms
  )
  select jsonb_build_object(
    'enabled', false,
    'window_start', v_start,
    'window_end', v_end,
    'acquisition_count', coalesce((select n from event_counts where event_type = 'acquisition'), 0),
    'checkout_started_count', coalesce((select n from event_counts where event_type = 'checkout_started'), 0),
    'activation_count', (select activated from lifecycle),
    'recurring_revenue_cents', (select revenue_cents from verified_revenue),
    'recurring_purchase_count', (select purchase_count from verified_revenue),
    'active_member_count', (
      select count(distinct ms.profile_id)::bigint from memberships ms
      where ms.status in ('active', 'trialing', 'past_due')
        and (ms.current_period_end is null or ms.current_period_end >= v_start)
    ),
    'engaged_member_count', (
      select count(distinct ma.profile_id)::bigint
      from meaningful_activity ma
      join memberships ms on ms.profile_id = ma.profile_id
      where ms.status in ('active', 'trialing', 'past_due')
    ),
    'cancellation_count', (select cancellations from lifecycle),
    'churn_count', (select churned from lifecycle),
    'deduplicated_event_count', (
      select count(*)::bigint from public.membership_analytics_events
      where occurred_at >= v_start and occurred_at < v_end
    ),
    'privacy_mode', 'count_only'
  ) into v_result;
  return v_result;
end;
$$;
revoke all on function public.get_membership_analytics_v202(timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public.get_membership_analytics_v202(timestamptz, timestamptz) to authenticated;

comment on function public.get_membership_analytics_v202(timestamptz, timestamptz) is
  'v202 review candidate: explicit admin-only, server-authoritative, aggregate-only membership analytics. Default-off; not a billing, entitlement, communication, scheduler, or activation control.';
