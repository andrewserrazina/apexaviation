-- PAY01-E — payment collection + reconciliation ledger (v180)
--
-- record_invoice_payment() must NEVER be callable by a logged-in
-- student or instructor -- its only legitimate caller is the
-- stripe-webhook Edge Function (the service-role client). It trusts its
-- caller completely and does zero amount/ownership verification of its
-- own, exactly because its real caller already verified, with Stripe,
-- via a signature-verified event, that the charge actually happened
-- before ever calling this -- so if an ordinary user could call it
-- directly, they could mark ANY invoice paid for free with a made-up
-- payment_intent id.
--
-- IMPORTANT, confirmed against this project directly (2026-12-12):
-- simply never writing a `grant execute ... to authenticated` line is
-- NOT sufficient here. This project's default privileges already grant
-- EXECUTE on every newly created function to anon, authenticated AND
-- service_role automatically (`select has_function_privilege
-- ('authenticated', 'public.is_admin(uuid)', 'execute')` returns true
-- despite no migration ever granting it) -- the "admin-only" functions
-- throughout v176-v179 are safe only because each one checks
-- is_admin(auth.uid())/auth.uid() internally, not because of any grant
-- or its absence. record_invoice_payment() and record_invoice_payment_
-- failure() below have no such internal check (by design -- there is
-- no "invoice owner" check that would make sense for a payment the
-- webhook already confirmed happened), so for these two specifically
-- the REVOKE statements right after each one are not documentation --
-- they are the actual, load-bearing security boundary.
--
-- Run this in the Supabase SQL editor, after supabase-portal-schema-v179.
-- NOT APPLIED. Apply only with owner approval.

alter table public.invoices
  add column if not exists stripe_payment_intent_id text;

create unique index if not exists invoices_stripe_payment_intent_id_uidx
  on public.invoices (stripe_payment_intent_id) where stripe_payment_intent_id is not null;

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.invoices(id),
  stripe_payment_intent_id text not null unique,
  amount_cents integer not null check (amount_cents > 0),
  stripe_fee_cents integer,
  net_cents integer,
  status text not null check (status in ('succeeded', 'failed', 'refunded')),
  failure_reason text,
  paid_at timestamptz,
  created_at timestamptz not null default now()
);

create index payments_invoice_idx on public.payments (invoice_id);

alter table public.payments enable row level security;

create policy "Admins manage payments"
  on public.payments for all
  using (public.is_admin(auth.uid()))
  with check (public.is_admin(auth.uid()));

create policy "Students view payments on their own invoices"
  on public.payments for select
  using (exists (select 1 from public.invoices i where i.id = payments.invoice_id and i.student_id = auth.uid()));

-- A payment record, once written, is never edited or deleted -- same
-- permanent-ledger reasoning as aircraft_meter_replacements and
-- billing_outbox. A refund is a NEW event (PAY01-F/webhook, not built
-- in this pass), never a rewrite of what already happened.
create or replace function public.payments_guard_immutability()
returns trigger
language plpgsql
as $$
begin
  raise exception 'payments rows are a permanent record and cannot be changed or deleted';
end;
$$;

create trigger payments_guard_immutability_trigger
  before update or delete on public.payments
  for each row execute function public.payments_guard_immutability();

-- ─────────────────────────────────────────────────────────────────
-- record_invoice_payment() -- the only place a finalized invoice gets
-- marked paid through this new path, and the only place a payments
-- row is created. Mirrors handlePayInvoice()'s atomic, race-safe
-- UPDATE ... WHERE status <> 'paid' pattern for the legacy Checkout
-- flow exactly, so the two payment paths can never both succeed
-- against the same invoice (PAY01-R1 Fix 7's requirement that PAY01-E
-- share, not duplicate, the legacy flow's guard).
-- ─────────────────────────────────────────────────────────────────
create or replace function public.record_invoice_payment(
  p_invoice_id uuid,
  p_stripe_payment_intent_id text,
  p_amount_cents integer,
  p_stripe_fee_cents integer default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_updated record;
begin
  if p_amount_cents is null or p_amount_cents <= 0 then
    raise exception 'record_invoice_payment: amount_cents must be positive, got %', p_amount_cents;
  end if;

  update public.invoices
  set status = 'paid', stripe_payment_intent_id = p_stripe_payment_intent_id
  where id = p_invoice_id and status <> 'paid'
  returning id, amount_cents into v_updated;

  if v_updated is null then
    -- Already paid (a retried webhook delivery, or the two payment
    -- paths racing) -- not an error, just nothing further to do. Never
    -- insert a second payments row either (its own unique constraint
    -- on stripe_payment_intent_id would catch an exact retry, but a
    -- second PaymentIntent for an already-paid invoice is simply not
    -- recorded at all, matching handlePayInvoice()'s own no-op-on-
    -- already-processed behavior).
    return;
  end if;

  if v_updated.amount_cents <> p_amount_cents then
    raise exception 'record_invoice_payment: PaymentIntent % charged % cents but invoice % is for % cents -- refusing to mark it paid', p_stripe_payment_intent_id, p_amount_cents, p_invoice_id, v_updated.amount_cents;
  end if;

  insert into public.payments (invoice_id, stripe_payment_intent_id, amount_cents, stripe_fee_cents, net_cents, status, paid_at)
  values (
    p_invoice_id, p_stripe_payment_intent_id, p_amount_cents, p_stripe_fee_cents,
    case when p_stripe_fee_cents is not null then p_amount_cents - p_stripe_fee_cents else null end,
    'succeeded', now()
  );
end;
$$;

-- The actual security boundary (see the header comment) -- this
-- project's default privileges grant anon/authenticated EXECUTE on
-- every new function regardless of whether a migration ever says so;
-- only an explicit REVOKE removes it. service_role is untouched by
-- this (it is not named here), so the webhook keeps working.
revoke all on function public.record_invoice_payment(uuid, text, integer, integer) from public, anon, authenticated;

-- ─────────────────────────────────────────────────────────────────
-- record_invoice_payment_failure() -- durable record of a failed
-- attempt, same not-callable-by-an-ordinary-user trust boundary as
-- record_invoice_payment() above, enforced the same way (REVOKE, not
-- the absence of a GRANT). Does not touch invoices.status (a failed
-- PaymentIntent leaves the invoice exactly as payable as it was before
-- the attempt).
-- ─────────────────────────────────────────────────────────────────
create or replace function public.record_invoice_payment_failure(
  p_invoice_id uuid,
  p_stripe_payment_intent_id text,
  p_amount_cents integer,
  p_failure_reason text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.payments (invoice_id, stripe_payment_intent_id, amount_cents, status, failure_reason)
  values (p_invoice_id, p_stripe_payment_intent_id, p_amount_cents, 'failed', p_failure_reason)
  on conflict (stripe_payment_intent_id) do nothing; -- a retried failure event for the same PaymentIntent
end;
$$;

revoke all on function public.record_invoice_payment_failure(uuid, text, integer, text) from public, anon, authenticated;
