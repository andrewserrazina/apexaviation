-- APEX-MEM-001 v197 -- All-Access membership foundation (additive; NOT APPLIED).
--
-- Identifier check: v190-v193 reserved by AO-OPS-003 (PR #414), v194 and v195
-- are applied/recorded, v196 is claimed by APEX-ACS-002. v197 is the next free
-- identifier. Re-verify against the live migration history before applying.
--
-- Additive only. Nothing is dropped. Existing standalone purchase tables,
-- profiles flags, v195 checkride_entitlements and get_member_capabilities()
-- are untouched. The one replaced function (member_has_active_membership)
-- keeps its signature and only becomes stricter about revoked / grace state.
--
-- Contents
--   1. member_subscriptions: grace, revoke and event-ordering columns
--   2. membership_events: provider-event-unique ledger (idempotency)
--   3. capability_catalog: which released resources members receive
--   4. member_has_active_membership(): honours revoke + bounded grace
--   5. member_can_access_resource(): RLS-friendly resource check
--   6. record_membership_event(): atomic idempotent, ordered apply (service role)
--
-- Rollback: supabase-portal-schema-v197-all-access-membership-foundation.rollback.sql

-- 1 ---------------------------------------------------------------------
alter table public.member_subscriptions
  add column if not exists grace_until   timestamptz,
  add column if not exists revoked_at    timestamptz,
  add column if not exists revoked_reason text,
  add column if not exists last_event_at timestamptz;

do $$ begin
  alter table public.member_subscriptions
    add constraint member_subscriptions_revoked_reason_check
    check (revoked_reason is null or revoked_reason in ('refunded', 'disputed'));
exception when duplicate_object then null; end $$;

-- 2 ---------------------------------------------------------------------
-- One row per provider event ever applied. The unique key is the idempotency
-- guarantee: a redelivered event cannot be applied twice. Holds ids and event
-- types only; no email, name or payment detail.
create table if not exists public.membership_events (
  id                      uuid primary key default gen_random_uuid(),
  provider                text not null check (provider in ('stripe')),
  provider_event_id       text not null,
  event_type              text not null,
  provider_subscription_id text,
  occurred_at             timestamptz not null,
  outcome                 text not null check (outcome in ('applied', 'stale', 'ignored')),
  created_at              timestamptz not null default now(),
  unique (provider, provider_event_id)
);
create index if not exists membership_events_subscription_idx
  on public.membership_events (provider_subscription_id);

alter table public.membership_events enable row level security;
-- No policy for anon/authenticated: service role (which bypasses RLS) only.
revoke all on public.membership_events from anon, authenticated;

-- 3 ---------------------------------------------------------------------
-- Catalog configuration: member access to a resource is a row here, not a row
-- per subscriber. Releasing a resource or marking it member_eligible makes it
-- available to every active member with no per-user write. Only verified
-- released resources are seeded below; unreleased ACS work remains closed.
create table if not exists public.capability_catalog (
  resource_key          text primary key,
  resource_kind         text not null default 'content',
  title                 text not null default '',
  description           text not null default '',
  released_at           timestamptz,           -- null = unreleased
  member_eligible       boolean not null default false,
  standalone_capability text,                  -- capability that opens it by purchase
  updated_at            timestamptz not null default now()
);

alter table public.capability_catalog enable row level security;

drop policy if exists "Released catalog rows are readable" on public.capability_catalog;
create policy "Released catalog rows are readable"
  on public.capability_catalog for select to authenticated
  using (released_at is not null and released_at <= now());

drop policy if exists "Admins read the whole catalog" on public.capability_catalog;
create policy "Admins read the whole catalog"
  on public.capability_catalog for select to authenticated
  using (exists (select 1 from public.profiles where id = auth.uid() and role = 'admin'));
-- No insert/update/delete policy: catalog changes ship through migrations or
-- the service role.
revoke insert, update, delete on public.capability_catalog from anon, authenticated;

-- Verified released resource: the existing Private Pilot Checkride Prep
-- purchase path is already live. Instrument and Commercial ACS content is
-- intentionally not claimed here until its separate review/release gate.
insert into public.capability_catalog
  (resource_key, resource_kind, title, description, released_at, member_eligible, standalone_capability)
values
  ('checkride:private_airplane', 'checkride_prep', 'Private Pilot Checkride Prep',
   'The released Private Pilot Checkride Prep resource.', now(), true, 'private_checkride_pack')
on conflict (resource_key) do update set
  resource_kind = excluded.resource_kind, title = excluded.title,
  description = excluded.description, released_at = excluded.released_at,
  member_eligible = excluded.member_eligible,
  standalone_capability = excluded.standalone_capability, updated_at = now();

-- 4 ---------------------------------------------------------------------
-- Same signature and return type as v51. Differences: a revoked (refunded /
-- disputed) row never grants; past_due grants only inside grace_until; an
-- active rows may remain open for at most 24 hours after period end while
-- Stripe finalizes a successful renewal; cancellation is explicitly excluded.
create or replace function public.member_has_active_membership(p_profile_id uuid)
returns boolean
language sql
stable
set search_path = public
as $$
  select exists (
    select 1 from public.member_subscriptions
    where profile_id = p_profile_id
      and revoked_at is null
      and (
        (status in ('active', 'trialing')
          and (current_period_end is null
            or current_period_end > now()
            or (not cancel_at_period_end
              and current_period_end + interval '24 hours' > now())))
        or (status = 'past_due' and grace_until is not null and grace_until > now())
      )
  )
$$;

-- 5 ---------------------------------------------------------------------
-- SECURITY INVOKER on purpose: member_subscriptions and capability_catalog RLS
-- apply, so a caller can only ever learn about their own membership. Usable
-- inside other tables' RLS policies.
create or replace function public.member_can_access_resource(p_resource_key text)
returns boolean
language sql
stable
set search_path = public
as $$
  select public.member_has_active_membership(auth.uid())
    and exists (
      select 1 from public.capability_catalog
      where resource_key = p_resource_key
        and member_eligible
        and released_at is not null and released_at <= now()
    )
$$;
grant execute on function public.member_can_access_resource(text) to authenticated;

-- 6 ---------------------------------------------------------------------
-- Atomic, idempotent, ordered application of one already-reduced lifecycle
-- event. The TypeScript reducer (_shared/entitlements.ts) decides the next
-- state; this function only persists it safely.
--   'duplicate' provider event already recorded: nothing changes
--   'stale'     event older than the row's last_event_at: recorded, no change
--   'ignored'   no matching subscription row: recorded, no change
--   'applied'   row updated
create or replace function public.record_membership_event(
  p_provider text,
  p_event_id text,
  p_event_type text,
  p_subscription_id text,
  p_occurred_at timestamptz,
  p_status text,
  p_current_period_end timestamptz,
  p_cancel_at_period_end boolean,
  p_grace_until timestamptz,
  p_revoked_at timestamptz,
  p_revoked_reason text
) returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_inserted int;
  v_outcome text;
  v_row public.member_subscriptions%rowtype;
begin
  select * into v_row from public.member_subscriptions
    where stripe_subscription_id = p_subscription_id for update;

  if not found then
    v_outcome := 'ignored';
  elsif v_row.last_event_at is not null and p_occurred_at < v_row.last_event_at then
    v_outcome := 'stale';
  else
    v_outcome := 'applied';
  end if;

  insert into public.membership_events
    (provider, provider_event_id, event_type, provider_subscription_id, occurred_at, outcome)
  values (p_provider, p_event_id, p_event_type, p_subscription_id, p_occurred_at, v_outcome)
  on conflict (provider, provider_event_id) do nothing;
  get diagnostics v_inserted = row_count;
  if v_inserted = 0 then return 'duplicate'; end if;

  if v_outcome = 'applied' then
    update public.member_subscriptions set
      -- Apply only fields owned by this event. The row lock serializes events,
      -- so a renewal computed before a concurrent refund cannot overwrite the
      -- refund's revocation or a cancellation event's flag.
      status = case when p_event_type in ('subscription_activated', 'subscription_renewed', 'payment_recovered', 'payment_failed', 'subscription_ended') then p_status else status end,
      current_period_end = case when p_event_type in ('subscription_activated', 'subscription_renewed', 'payment_recovered') then p_current_period_end else current_period_end end,
      cancel_at_period_end = case when p_event_type in ('subscription_activated', 'subscription_renewed', 'payment_recovered', 'cancellation_scheduled', 'cancellation_reverted') then p_cancel_at_period_end else cancel_at_period_end end,
      grace_until = case when p_event_type in ('subscription_activated', 'subscription_renewed', 'payment_recovered', 'payment_failed', 'subscription_ended') then p_grace_until else grace_until end,
      -- Only a won dispute lifts a dispute revocation. A refund is permanent.
      revoked_at = case
        when p_event_type = 'dispute_won' and revoked_reason = 'disputed' then p_revoked_at
        when p_event_type in ('payment_refunded', 'dispute_opened') then coalesce(p_revoked_at, revoked_at)
        else revoked_at end,
      revoked_reason = case
        when p_event_type = 'dispute_won' and revoked_reason = 'disputed' then p_revoked_reason
        when p_event_type in ('payment_refunded', 'dispute_opened') then coalesce(p_revoked_reason, revoked_reason)
        else revoked_reason end,
      last_event_at = p_occurred_at,
      last_webhook_event = p_event_type,
      updated_at = now()
    where stripe_subscription_id = p_subscription_id;
  end if;
  return v_outcome;
end;
$$;
revoke all on function public.record_membership_event(text, text, text, text, timestamptz, text, timestamptz, boolean, timestamptz, timestamptz, text) from public, anon, authenticated;
grant execute on function public.record_membership_event(text, text, text, text, timestamptz, text, timestamptz, boolean, timestamptz, timestamptz, text) to service_role;

-- 7 ---------------------------------------------------------------------
-- Durable checkout coordination. The profile is the ownership key; email is
-- deliberately absent. A pending row blocks other instances until it expires.
-- The saved URL lets retries succeed after Stripe's idempotency retention ends.
create table if not exists public.membership_checkout_reservations (
  id              uuid primary key default gen_random_uuid(),
  profile_id      uuid not null references public.profiles(id) on delete cascade,
  reservation_key text not null,
  status          text not null check (status in ('pending', 'completed', 'failed')),
  stripe_session_id text,
  checkout_url    text,
  expires_at      timestamptz not null,
  failure_code    text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  completed_at    timestamptz,
  unique (profile_id)
);
alter table public.membership_checkout_reservations enable row level security;
revoke all on public.membership_checkout_reservations from anon, authenticated;

create or replace function public.reserve_membership_checkout(
  p_profile_id uuid, p_reservation_key text, p_now timestamptz, p_expires_at timestamptz
) returns table(status text, reservation_key text, stripe_session_id text, checkout_url text, expires_at timestamptz, acquired boolean, replaced_session_id text)
language plpgsql security definer set search_path = public as $$
declare v_acquired boolean := false; v_replaced_session_id text;
begin
  select r.stripe_session_id into v_replaced_session_id from public.membership_checkout_reservations r
    where r.profile_id = p_profile_id and (r.status = 'failed' or (r.status = 'pending' and r.expires_at <= p_now));
  insert into public.membership_checkout_reservations (profile_id, reservation_key, status, expires_at)
  values (p_profile_id, p_reservation_key, 'pending', p_expires_at)
  on conflict (profile_id) do update set
    reservation_key = excluded.reservation_key, status = 'pending', stripe_session_id = null,
    checkout_url = null, expires_at = excluded.expires_at, failure_code = null,
    completed_at = null, updated_at = now()
  where membership_checkout_reservations.status = 'failed'
     or (membership_checkout_reservations.status = 'pending' and membership_checkout_reservations.expires_at <= p_now)
  returning true into v_acquired;
  return query select r.status, r.reservation_key, r.stripe_session_id, r.checkout_url, r.expires_at, v_acquired, v_replaced_session_id
    from public.membership_checkout_reservations r where r.profile_id = p_profile_id;
end; $$;
revoke all on function public.reserve_membership_checkout(uuid, text, timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public.reserve_membership_checkout(uuid, text, timestamptz, timestamptz) to service_role;

create or replace function public.save_membership_checkout(
  p_profile_id uuid, p_reservation_key text, p_session_id text, p_checkout_url text
) returns boolean language sql security definer set search_path = public as $$
  update public.membership_checkout_reservations
     set stripe_session_id = p_session_id, checkout_url = p_checkout_url, updated_at = now()
   where profile_id = p_profile_id and reservation_key = p_reservation_key and status = 'pending'
  returning true
$$;
revoke all on function public.save_membership_checkout(uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.save_membership_checkout(uuid, text, text, text) to service_role;

create or replace function public.finish_membership_checkout(
  p_profile_id uuid, p_session_id text
) returns boolean language sql security definer set search_path = public as $$
  update public.membership_checkout_reservations
     set status = 'completed', completed_at = now(), updated_at = now()
   where profile_id = p_profile_id and status = 'pending'
     and (stripe_session_id is null or stripe_session_id = p_session_id)
  returning true
$$;
revoke all on function public.finish_membership_checkout(uuid, text) from public, anon, authenticated;
grant execute on function public.finish_membership_checkout(uuid, text) to service_role;

create or replace function public.fail_membership_checkout(
  p_profile_id uuid, p_reservation_key text, p_failure_code text
) returns boolean language sql security definer set search_path = public as $$
  update public.membership_checkout_reservations
     set status = 'failed', failure_code = left(p_failure_code, 80), updated_at = now()
   where profile_id = p_profile_id and reservation_key = p_reservation_key and status = 'pending'
  returning true
$$;
revoke all on function public.fail_membership_checkout(uuid, text, text) from public, anon, authenticated;
grant execute on function public.fail_membership_checkout(uuid, text, text) to service_role;
