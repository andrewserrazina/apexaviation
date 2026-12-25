-- Rollback for APEX-MEM-001 v197. Restores the v51 member_has_active_membership
-- and removes only objects v197 created. Standalone purchase data is untouched.
-- Dropping the member_subscriptions columns discards grace/revoke state; take a
-- copy first if any production rows were written after v197 was applied.
drop function if exists public.record_membership_event(text, text, text, text, timestamptz, text, timestamptz, boolean, timestamptz, timestamptz, text);
drop function if exists public.member_can_access_resource(text);

create or replace function public.member_has_active_membership(p_profile_id uuid)
returns boolean
language sql
stable
set search_path = public
as $$
  select exists (
    select 1 from public.member_subscriptions
    where profile_id = p_profile_id and status in ('active', 'trialing', 'past_due')
  )
$$;

drop table if exists public.capability_catalog;
drop table if exists public.membership_events;
alter table public.member_subscriptions drop constraint if exists member_subscriptions_revoked_reason_check;
alter table public.member_subscriptions
  drop column if exists grace_until,
  drop column if exists revoked_at,
  drop column if exists revoked_reason,
  drop column if exists last_event_at;

drop function if exists public.fail_membership_checkout(uuid, text, text);
drop function if exists public.finish_membership_checkout(uuid, text);
drop function if exists public.save_membership_checkout(uuid, text, text, text);
drop function if exists public.reserve_membership_checkout(uuid, text, timestamptz, timestamptz);
drop table if exists public.membership_checkout_reservations;
