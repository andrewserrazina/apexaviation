-- APEX-MEM-001 follow-up: record a membership purchase when the database first
-- shows the subscription active, i.e. after the verified Stripe webhook (or
-- reconciliation). One row per subscription. Never blocks billing writes.
create or replace function public.record_membership_purchase()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_touch jsonb;
  v_anon text;
begin
  if tg_op = 'UPDATE' then
    if old.status = 'active' then return new; end if;
  end if;
  begin
    -- Campaign attribution comes from this member's own checkout click.
    select properties, anon_id into v_touch, v_anon
      from public.analytics_events
     where profile_id = new.profile_id and event_name = 'checkout_started'
       and properties->>'product' = 'membership'
     order by created_at desc limit 1;

    insert into public.analytics_events (event_name, anon_id, profile_id, properties)
    values ('purchase_completed', coalesce(v_anon, 'server'), new.profile_id,
      jsonb_strip_nulls(jsonb_build_object(
        'traffic_source', v_touch->'traffic_source', 'traffic_medium', v_touch->'traffic_medium',
        'campaign', v_touch->'campaign', 'traffic_content', v_touch->'traffic_content',
        'traffic_term', v_touch->'traffic_term', 'click_ids', v_touch->'click_ids',
        'device_type', v_touch->'device_type'))
      || jsonb_build_object('product', 'membership', 'tier', new.tier, 'price', 19.99,
        'session_id', 'membership_' || new.id, 'source', 'server', 'profile_id', new.profile_id))
    on conflict do nothing;
  exception when others then
    raise warning 'membership purchase tracking failed: %', sqlerrm;
  end;
  return new;
end;
$$;

revoke all on function public.record_membership_purchase() from public, anon, authenticated;

drop trigger if exists member_subscriptions_record_purchase on public.member_subscriptions;
create trigger member_subscriptions_record_purchase
  after insert or update of status on public.member_subscriptions
  for each row when (new.status = 'active')
  execute function public.record_membership_purchase();

-- What the signed-in member's browser needs to report the same purchase to ad
-- pixels once, keyed by the same id.
create or replace function public.membership_purchase_confirmation()
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select jsonb_build_object('id', 'membership_' || id, 'tier', tier, 'price', 19.99)
    from public.member_subscriptions
   where profile_id = auth.uid() and status = 'active' and revoked_at is null
     and created_at > now() - interval '24 hours'
   order by created_at desc
   limit 1
$$;

revoke all on function public.membership_purchase_confirmation() from public, anon;
grant execute on function public.membership_purchase_confirmation() to authenticated;
