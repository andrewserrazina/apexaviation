-- PAY01-D — Apex Ops Stripe customer + saved payment methods (v179)
--
-- Confirmed in PAY01-A discovery: no flight-school-scoped Stripe
-- customer mapping exists today -- member_subscriptions.stripe_
-- customer_id is Apex Advantage (the education platform) only, a
-- completely separate product/Stripe relationship. This is that
-- mapping for Apex Ops (the flight school), kept as its own table
-- rather than overloading member_subscriptions, since a person can
-- plausibly be an Apex Advantage member AND an Apex Ops flight
-- student with no reason those two Stripe customer records should be
-- the same one.
--
-- Run this in the Supabase SQL editor, after supabase-portal-schema-v178.
-- NOT APPLIED. Apply only with owner approval.

create table public.billing_customers (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null unique references public.profiles(id),
  stripe_customer_id text not null unique,
  created_at timestamptz not null default now()
);

alter table public.billing_customers enable row level security;

create policy "Admins manage billing customers"
  on public.billing_customers for all
  using (public.is_admin(auth.uid()))
  with check (public.is_admin(auth.uid()));

create policy "Students view their own billing customer record"
  on public.billing_customers for select
  using (profile_id = auth.uid());
-- No student INSERT/UPDATE policy: the stripe_customer_id mapping is
-- created only by create-setup-intent (service-role Edge Function,
-- bypasses RLS) the first time a student enrolls a payment method,
-- never directly by the client.

create table public.payment_methods (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id),
  stripe_payment_method_id text not null unique,
  type text not null check (type in ('card', 'us_bank_account')),
  brand text,
  last4 text,
  is_default boolean not null default false,
  status text not null default 'active' check (status in ('active', 'detached')),
  created_at timestamptz not null default now(),
  detached_at timestamptz
);

create unique index payment_methods_one_default_per_profile
  on public.payment_methods (profile_id)
  where is_default and status = 'active';

create index payment_methods_profile_idx on public.payment_methods (profile_id) where status = 'active';

alter table public.payment_methods enable row level security;

create policy "Admins manage payment methods"
  on public.payment_methods for all
  using (public.is_admin(auth.uid()))
  with check (public.is_admin(auth.uid()));

create policy "Students view their own payment methods"
  on public.payment_methods for select
  using (profile_id = auth.uid());
-- Same reasoning as billing_customers: written only by the setup_
-- intent.succeeded webhook handler (service role) and detach_payment_
-- method() below, never directly by the client.

-- ─────────────────────────────────────────────────────────────────
-- detach_payment_method() -- a student may remove a saved payment
-- method themselves (unlike billing_customers/payment_methods'
-- creation, which stays service-role-only). Marks it detached rather
-- than deleting the row, so a later Stripe webhook referencing it by
-- stripe_payment_method_id still resolves to something, and so the
-- history of what was once on file isn't silently erased.
-- ─────────────────────────────────────────────────────────────────
create or replace function public.detach_payment_method(p_payment_method_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_pm record;
begin
  select * into v_pm from public.payment_methods where id = p_payment_method_id for update;
  if v_pm is null then
    raise exception 'Payment method not found';
  end if;
  -- PAY01-R2 #10 (independent security review) -- `<>` against
  -- auth.uid() is null-unsafe: for an unauthenticated (anon) caller,
  -- auth.uid() is null, "<>" against null evaluates to null rather
  -- than true, and `if null then` is treated as false in PL/pgSQL --
  -- so the exception was silently never raised and any anonymous
  -- caller who knew/guessed a payment_method_id could detach it.
  -- Confirmed live against the isolated test stack (anon call
  -- returned 204 success) before this fix; `is distinct from` is
  -- null-safe and closes it. Caught before this migration was ever
  -- applied to production.
  if v_pm.profile_id is distinct from auth.uid() and not public.is_admin(auth.uid()) then
    raise exception 'Not authorized to remove this payment method';
  end if;
  if v_pm.status = 'detached' then
    return; -- already detached, no-op
  end if;

  update public.payment_methods set status = 'detached', detached_at = now(), is_default = false where id = p_payment_method_id;
end;
$$;

grant execute on function public.detach_payment_method(uuid) to authenticated;
