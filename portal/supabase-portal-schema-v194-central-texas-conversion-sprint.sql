-- APEX-MKT Central Texas Conversion Sprint
-- Migration identifier: v194
-- Prepared for review only. Do not apply without owner approval.
-- v190-v193 are reserved by AO-OPS-003 (PR #414); this marketing
-- migration intentionally uses the next available nonconflicting version.
-- Adds lead attribution compatibility and exactly-once local conversion identity.
-- Canonical email identity is lower(trim(email)); this migration does not
-- rewrite existing lead rows, so production preflight must run first.

begin;

alter table public.leads
  add column if not exists first_touch_attribution jsonb,
  add column if not exists conversion_touch_attribution jsonb;

comment on column public.leads.first_touch_attribution is
  'Write-once-compatible first-touch acquisition snapshot for the lead. Contains normalized source/medium/campaign/content/term, landing page, timestamp, referrer, and click IDs; never customer PII.';
comment on column public.leads.conversion_touch_attribution is
  'Conversion-touch acquisition snapshot captured at the interest-list submission. Contains normalized source/medium/campaign/content/term, landing page, timestamp, referrer, and click IDs; never customer PII.';

create index if not exists leads_first_touch_source_idx
  on public.leads ((first_touch_attribution->>'source'));
create index if not exists leads_conversion_touch_source_idx
  on public.leads ((conversion_touch_attribution->>'source'));

-- Required for concurrent submissions to converge on the existing lead
-- instead of creating two rows. Apply only after the owner verifies that
-- current production email values are already deduplicated.
create unique index if not exists leads_normalized_email_unique
  on public.leads ((lower(trim(email))))
  where email is not null;

-- The client sends this only after the CRM insert is confirmed and derives
-- it from the persisted lead UUID. The existing v187 analytics ingestion
-- guard makes retries harmless and keeps the event row free of email/name.
create unique index if not exists analytics_events_flight_training_lead_created_unique
  on public.analytics_events ((properties->>'client_event_id'))
  where event_name = 'flight_training_lead_created'
    and properties->>'client_event_id' like 'flight-training-lead:%';

commit;

-- Rollback (review only; run only after dependency review):
-- begin;
-- drop index if exists public.analytics_events_flight_training_lead_created_unique;
-- drop index if exists public.leads_normalized_email_unique;
-- drop index if exists public.leads_conversion_touch_source_idx;
-- drop index if exists public.leads_first_touch_source_idx;
-- alter table public.leads
--   drop column if exists conversion_touch_attribution,
--   drop column if exists first_touch_attribution;
-- commit;
