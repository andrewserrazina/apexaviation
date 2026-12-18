-- Project Takeoff Phase B, B2.2: get_flight_training_funnel_stats(),
-- the local Central Texas acquisition funnel's counterpart to
-- get_readiness_funnel_stats() (v85/v98/v163) and the other funnel RPCs
-- MarketingFunnel.jsx already calls (get_marketing_executive_funnel,
-- get_checkride_prep_funnel_stats, get_ground_school_funnel_stats, ...).
-- Same signature, same security-definer/is_admin gate, same
-- resolve_analytics_identity()-deduped cohort pattern -- an existing,
-- proven reporting architecture, extended rather than a new dashboard
-- built from scratch (per the directive's "use existing reporting
-- components where possible, do not undertake a comprehensive dashboard
-- redesign").
--
-- Cohort anchor is landing_page_viewed WHERE properties carries a
-- landing_page key specifically -- that event name is also fired by
-- Apex Advantage product pages with an unrelated {product:...} shape
-- (site/analytics-events.js), which must never inflate this funnel's
-- numbers. waitlist_form_started / landing_page_lead_submitted /
-- flight_training_lead_created (all added this same Phase B pass) carry
-- the same landing_page property by construction (script.js's
-- submitWaitlistForm()/wireWaitlistFormStarted()), so the same filter
-- applies uniformly.
--
-- leads-table figures (total/pipeline/segment breakdown) are a
-- completely separate, non-anonymous data source -- real CRM rows, one
-- per lead by construction, no identity-resolution dedup needed or
-- applicable. Always all-time (not range-filtered): the CRM's current
-- state, not a historical cohort.
--
-- NOT APPLIED to the live project in this pass -- see
-- docs/project-takeoff/RELEASE_AND_ROLLBACK_PLAN.md. Prepared for
-- review; apply via the Supabase dashboard/CLI once approved.

create or replace function public.get_flight_training_funnel_stats(p_start timestamptz default null, p_end timestamptz default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_result jsonb;
begin
  if not public.is_admin(auth.uid()) then
    raise exception 'Admin access required';
  end if;

  with cohort as (
    select distinct public.resolve_analytics_identity(anon_id, profile_id) as uid
    from public.analytics_events
    where event_name = 'landing_page_viewed'
      and properties ? 'landing_page'
      and (p_start is null or created_at >= p_start)
      and (p_end is null or created_at < p_end)
  ),
  ev as (
    select public.resolve_analytics_identity(anon_id, profile_id) as uid, event_name
    from public.analytics_events
    where event_name in ('waitlist_form_started', 'landing_page_lead_submitted', 'flight_training_lead_created')
      and properties ? 'landing_page'
      and public.resolve_analytics_identity(anon_id, profile_id) in (select uid from cohort)
  ),
  pipeline_counts as (
    select coalesce(pipeline_stage, 'unknown') as k, count(*) as cnt
    from public.leads
    group by 1
  ),
  segment_counts as (
    select coalesce(location_segment, 'unclassified') as k, count(*) as cnt
    from public.leads
    group by 1
  )
  select jsonb_build_object(
    'landing_page_views', (select count(*) from cohort),
    'waitlist_started', (select count(distinct uid) from ev where event_name = 'waitlist_form_started'),
    'waitlist_submitted', (select count(distinct uid) from ev where event_name = 'landing_page_lead_submitted'),
    'leads_created', (select count(distinct uid) from ev where event_name = 'flight_training_lead_created'),
    'total_leads_all_time', (select count(*) from public.leads),
    'pipeline_breakdown', (select coalesce(jsonb_object_agg(k, cnt), '{}'::jsonb) from pipeline_counts),
    'segment_breakdown', (select coalesce(jsonb_object_agg(k, cnt), '{}'::jsonb) from segment_counts)
  ) into v_result;

  return v_result;
end;
$$;

grant execute on function public.get_flight_training_funnel_stats(timestamptz, timestamptz) to authenticated;
