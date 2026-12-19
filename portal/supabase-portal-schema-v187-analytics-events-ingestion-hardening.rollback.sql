-- Rollback for supabase-portal-schema-v187-analytics-events-ingestion-hardening.sql
-- (AA-UX-003, issue #404). Restores the exact pre-v187 state verified in
-- production on 2026-12-19: the v39 "Anyone can log an analytics event"
-- policy (WITH CHECK true, role public) and the Supabase-default grants.
-- Rows written while v187 was live are left as they are.
-- Run only if v187 was applied and must be reverted, with owner approval.

begin;

drop index if exists public.analytics_events_client_event_id_unique;

drop trigger if exists analytics_events_normalize_client_row on public.analytics_events;
drop function if exists public.analytics_events_normalize_client_row();

drop policy if exists "Clients log analytics events without impersonation" on public.analytics_events;
drop policy if exists "Anyone can log an analytics event" on public.analytics_events;
create policy "Anyone can log an analytics event"
  on public.analytics_events for insert
  with check (true);

drop function if exists public.analytics_profile_claim_allowed(text, uuid);

grant select, insert, update, delete, truncate, references, trigger on public.analytics_events to anon, authenticated;

commit;
