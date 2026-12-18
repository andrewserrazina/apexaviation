-- PAY01-R2 #3 — isolated PAY01 webhook idempotency table (v182)
--
-- Supports moving setup_intent.succeeded/payment_intent.succeeded/
-- payment_intent.payment_failed off the combined Apex Advantage
-- stripe-webhook endpoint and onto a dedicated pay01-stripe-webhook
-- endpoint, with its own signing secret and now its own idempotency
-- ledger too -- not a shared row in stripe_webhook_events (the
-- Apex Advantage table, v3). Genuine isolation means the flight-school
-- payment path's retry/dedupe state is never interleaved with the
-- unrelated digital-product path's, not just a different URL.
--
-- Run this in the Supabase SQL editor, after supabase-portal-schema-v181.
-- NOT APPLIED. Apply only with owner approval.

create table public.pay01_webhook_events (
  event_id      text primary key,
  event_type    text not null,
  status        text not null default 'processing' check (status in ('processing', 'processed', 'failed')),
  attempt_count integer not null default 1,
  last_error    text,
  processed_at  timestamptz,
  created_at    timestamptz not null default now()
);

alter table public.pay01_webhook_events enable row level security;

create policy "Admins can view all PAY01 webhook events"
  on public.pay01_webhook_events for select
  using (public.is_admin(auth.uid()));
