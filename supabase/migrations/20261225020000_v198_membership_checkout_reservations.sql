-- APEX-MEM-011 candidate v198: checkout reservation hardening.
-- NOT APPLIED. This is required because the v197 reservation block was added
-- after production v197 was reported applied at 20261225012822. Do not treat
-- the modified local v197 file as evidence that these objects exist remotely.
--
-- Additive and independently ordered: creates only the reservation table and
-- its service-role RPCs. No customer rows, Stripe objects, flags, or billing
-- state are touched. Re-verify the remote migration ledger, prerequisite
-- profiles table, recovery point, and exact checksum before any application.

create table if not exists public.membership_checkout_reservations (
  id                uuid primary key default gen_random_uuid(),
  profile_id        uuid not null references public.profiles(id) on delete cascade,
  reservation_key   text not null,
  status            text not null check (status in ('pending', 'completed', 'failed')),
  stripe_session_id text,
  checkout_url      text,
  expires_at        timestamptz not null,
  failure_code      text,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  completed_at      timestamptz,
  unique (profile_id)
);
alter table public.membership_checkout_reservations enable row level security;
revoke all on public.membership_checkout_reservations from anon, authenticated;

create or replace function public.reserve_membership_checkout(
  p_profile_id uuid, p_reservation_key text, p_now timestamptz, p_expires_at timestamptz
) returns table(status text, reservation_key text, stripe_session_id text,
  checkout_url text, expires_at timestamptz, acquired boolean,
  replaced_session_id text)
language plpgsql security definer set search_path = public as $$
declare
  v_acquired boolean := false;
  v_replaced_session_id text;
begin
  select r.stripe_session_id into v_replaced_session_id
    from public.membership_checkout_reservations r
   where r.profile_id = p_profile_id
     and (r.status = 'failed'
       or (r.status = 'pending' and r.expires_at <= p_now));

  insert into public.membership_checkout_reservations
    (profile_id, reservation_key, status, expires_at)
  values (p_profile_id, p_reservation_key, 'pending', p_expires_at)
  on conflict (profile_id) do update set
    reservation_key = excluded.reservation_key,
    status = 'pending',
    stripe_session_id = null,
    checkout_url = null,
    expires_at = excluded.expires_at,
    failure_code = null,
    completed_at = null,
    updated_at = now()
   where membership_checkout_reservations.status = 'failed'
      or (membership_checkout_reservations.status = 'pending'
        and membership_checkout_reservations.expires_at <= p_now)
  returning true into v_acquired;

  return query
  select r.status, r.reservation_key, r.stripe_session_id, r.checkout_url,
         r.expires_at, v_acquired, v_replaced_session_id
    from public.membership_checkout_reservations r
   where r.profile_id = p_profile_id;
end; $$;
revoke all on function public.reserve_membership_checkout(uuid, text, timestamptz, timestamptz)
  from public, anon, authenticated;
grant execute on function public.reserve_membership_checkout(uuid, text, timestamptz, timestamptz)
  to service_role;

create or replace function public.save_membership_checkout(
  p_profile_id uuid, p_reservation_key text, p_session_id text, p_checkout_url text
) returns boolean language sql security definer set search_path = public as $$
  update public.membership_checkout_reservations
     set stripe_session_id = p_session_id, checkout_url = p_checkout_url, updated_at = now()
   where profile_id = p_profile_id and reservation_key = p_reservation_key and status = 'pending'
  returning true
$$;
revoke all on function public.save_membership_checkout(uuid, text, text, text)
  from public, anon, authenticated;
grant execute on function public.save_membership_checkout(uuid, text, text, text)
  to service_role;

create or replace function public.finish_membership_checkout(
  p_profile_id uuid, p_session_id text
) returns boolean language sql security definer set search_path = public as $$
  update public.membership_checkout_reservations
     set status = 'completed', completed_at = now(), updated_at = now()
   where profile_id = p_profile_id and status = 'pending'
     and (stripe_session_id is null or stripe_session_id = p_session_id)
  returning true
$$;
revoke all on function public.finish_membership_checkout(uuid, text)
  from public, anon, authenticated;
grant execute on function public.finish_membership_checkout(uuid, text)
  to service_role;

create or replace function public.fail_membership_checkout(
  p_profile_id uuid, p_reservation_key text, p_failure_code text
) returns boolean language sql security definer set search_path = public as $$
  update public.membership_checkout_reservations
     set status = 'failed', failure_code = left(p_failure_code, 80), updated_at = now()
   where profile_id = p_profile_id and reservation_key = p_reservation_key and status = 'pending'
  returning true
$$;
revoke all on function public.fail_membership_checkout(uuid, text, text)
  from public, anon, authenticated;
grant execute on function public.fail_membership_checkout(uuid, text, text)
  to service_role;
