-- PAY01-R2 §5 — external (non-Stripe) payment recording.
--
-- record_invoice_payment() (v180) is deliberately webhook-only: it
-- trusts its caller completely because the only legitimate caller
-- already verified a real Stripe charge happened. An admin recording
-- that a student paid by check or cash has no Stripe confirmation to
-- trust -- it needs its OWN function, with its OWN explicit
-- is_admin(auth.uid()) check (not a REVOKE-based trust boundary),
-- exactly the way void_invoice()/finalize_invoice() already work.
--
-- payments.stripe_payment_intent_id was `not null unique` (v180),
-- which structurally cannot represent a non-Stripe payment at all --
-- this relaxes it to nullable and moves the uniqueness constraint to a
-- partial index (where stripe_payment_intent_id is not null), so two
-- external payments (which have no PaymentIntent id) don't collide on
-- a shared NULL the way a plain unique constraint would still have
-- allowed anyway (NULL <> NULL in a plain unique index already) --
-- made a partial index regardless, to say that explicitly rather than
-- rely on that implicit behavior.
--
-- Run this in the Supabase SQL editor, after supabase-portal-schema-v184.
-- NOT APPLIED. Apply only with owner approval.

alter table public.payments
  alter column stripe_payment_intent_id drop not null,
  add column if not exists method text not null default 'stripe'
    check (method in ('stripe', 'cash', 'check', 'external_ach', 'other')),
  add column if not exists external_reference text,
  add column if not exists recorded_by uuid references public.profiles(id),
  add column if not exists note text;

alter table public.payments drop constraint if exists payments_stripe_payment_intent_id_key;
drop index if exists payments_stripe_payment_intent_id_key;
create unique index if not exists payments_stripe_payment_intent_id_uidx
  on public.payments (stripe_payment_intent_id) where stripe_payment_intent_id is not null;

alter table public.payments
  drop constraint if exists payments_external_reference_required,
  add constraint payments_external_reference_required check (
    method = 'stripe' or (external_reference is not null and btrim(external_reference) <> '')
  );

comment on column public.payments.method is
  'stripe: recorded only by the pay01-stripe-webhook, via record_invoice_payment()/record_invoice_payment_failure() -- always has a stripe_payment_intent_id. Any other value: recorded by an admin via record_external_invoice_payment() -- always has an external_reference (check #, cash receipt #, ACH trace #) instead.';

-- ─────────────────────────────────────────────────────────────────
-- record_external_invoice_payment() -- the only sanctioned way to
-- record a payment Apex collected OUTSIDE Stripe (a check, cash, or
-- an ACH handled manually rather than through create-payment-intent).
-- Mirrors record_invoice_payment()'s atomic
-- `UPDATE ... WHERE status <> 'paid'` guard exactly, so this can never
-- double-mark an invoice paid alongside a legitimate Stripe payment
-- racing it -- but unlike record_invoice_payment(), this is NOT
-- webhook-only: it has its own real is_admin(auth.uid()) check,
-- because nothing outside this call has already verified the money
-- actually changed hands. That verification is the admin's own
-- responsibility (seeing the check, depositing it) -- this function
-- only makes the record permanent, same as record_instructor_payout().
-- ─────────────────────────────────────────────────────────────────
create or replace function public.record_external_invoice_payment(
  p_invoice_id uuid,
  p_amount_cents integer,
  p_method text,
  p_external_reference text,
  p_note text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_updated record;
  v_new_id uuid;
begin
  if not public.is_admin(auth.uid()) then
    raise exception 'Not authorized to record an external payment';
  end if;
  if p_amount_cents is null or p_amount_cents <= 0 then
    raise exception 'record_external_invoice_payment: amount_cents must be positive, got %', p_amount_cents;
  end if;
  if p_method not in ('cash', 'check', 'external_ach', 'other') then
    raise exception 'record_external_invoice_payment: method must be cash, check, external_ach, or other -- got %. A Stripe payment is recorded only by the webhook.', p_method;
  end if;
  if p_external_reference is null or btrim(p_external_reference) = '' then
    raise exception 'An external_reference (check #, receipt #, ACH trace #) is required';
  end if;

  update public.invoices
  set status = 'paid'
  where id = p_invoice_id and status <> 'paid' and invoice_status = 'finalized'
  returning id into v_updated;

  if v_updated is null then
    raise exception 'Invoice % is not a finalized, unpaid invoice -- cannot record an external payment against it', p_invoice_id;
  end if;

  insert into public.payments (invoice_id, amount_cents, net_cents, status, method, external_reference, note, recorded_by, paid_at)
  values (p_invoice_id, p_amount_cents, p_amount_cents, 'succeeded', p_method, p_external_reference, p_note, auth.uid(), now())
  returning id into v_new_id;

  return v_new_id;
end;
$$;

grant execute on function public.record_external_invoice_payment(uuid, integer, text, text, text) to authenticated;
