-- =====================================================================
-- v187 -- analytics_events ingestion hardening (AA-UX-003, issue #404)
-- =====================================================================
-- STATUS: PREPARED, NOT APPLIED. Do not run against production until
-- the owner separately approves it (issue #404). Rollback:
-- supabase-portal-schema-v187-analytics-events-ingestion-hardening.rollback.sql
--
-- WHY
-- The live INSERT policy on public.analytics_events (v39) is
--   "Anyone can log an analytics event" ... WITH CHECK (true)
-- for role public. With the public anon key anyone can insert a row with
-- ANY profile_id (impersonation), any created_at (backdating), and the
-- server-only email/recovery events that the activation and recovery
-- KPI RPCs count (activation_email_N_sent, checkout_recovery_N_sent,
-- checkout_abandoned, checkout_recovered, seven_day_active_user).
-- anon and authenticated also hold the Supabase-default UPDATE, DELETE,
-- TRUNCATE, REFERENCES and TRIGGER grants. RLS has no UPDATE/DELETE
-- policy, so those are denied today, but TRUNCATE is not governed by RLS
-- at all; it is only unreachable because PostgREST does not expose it.
--
-- LEGITIMATE WRITERS THIS MUST KEEP WORKING (audited 2026-12-19)
--   Server, service_role (bypasses RLS; trigger skips it):
--     create-free-account   activation_email_1_sent
--     send-lifecycle-emails activation_email_N_sent, checkout_abandoned,
--                           checkout_recovery_N_sent, seven_day_active_user
--     stripe-webhook        checkout_recovered
--     create-checkout-session checkout_session_create_failed (no profile)
--   Client, anon key:
--     site/analytics-events.js apexTrack(): ~150 funnel events; profile_id
--       comes from the caller and is the signed-in member's own id, except
--       portal-login.html registration_completed, which is sent right after
--       create-free-account returns and BEFORE any session exists.
--     Systems Lab on web (via apexTrack) and native (progress.ts, with its
--       own verified session id), AA-UX-002 engagement events (own id).
--     portal/src/pages/MockOralAssessment.jsx: an INSTRUCTOR/ADMIN logs
--       mock_oral_session_started/completed with the STUDENT's profile_id.
--     purchase_completed is sent from the browser success page; it is an
--       intent signal only (v153 sources revenue from payment tables) and
--       v146's unique index on its session_id dedupes reloads. Kept.
--   No database function writes to analytics_events.
--
-- WHAT CHANGES
--   1. A BEFORE INSERT trigger normalises rows written by anon/authenticated
--      (no effect on service_role or owner): created_at is forced to now();
--      a profile_id the caller may not claim is DROPPED (row kept,
--      properties.profile_claim_dropped = true) rather than rejected, so a
--      tracking call never errors; properties.profile_id is made to match.
--   2. The INSERT policy is replaced by one for anon, authenticated that
--      also enforces the same claim rule (defence in depth, in case the
--      trigger is ever disabled), rejects server-only event names, and caps
--      sizes (current production max: event 39 chars, anon_id 36,
--      properties 813 bytes).
--   3. Claim rule (public.analytics_profile_claim_allowed): a client may
--      attach profile_id only when it is
--        a) its own auth.uid(), or
--        b) a staff member (is_staff: admin/instructor) logging one of the
--           two mock_oral_session_* events, or
--        c) the one anonymous registration_completed sent right after
--           signup: no session, a student profile created in the last
--           15 minutes, and no registration_completed row for it yet.
--   4. Excess grants are revoked from anon/authenticated. anon keeps INSERT
--      only; authenticated keeps INSERT and SELECT (the admin dashboards
--      read through the existing admin-only SELECT policy).
--   5. A partial unique index on properties->>'client_event_id' gives the
--      AA-UX-002 engagement events server-enforced idempotency (offline
--      replay can never double count). No current row carries that key.
--
-- WHAT DOES NOT CHANGE
--   Reporting RPCs, the admin SELECT policy, service-role writers,
--   readiness/entitlement/ACS tables. Server-truth metrics still come from
--   payment, practice, drill and evidence tables, never from client events.
-- =====================================================================

begin;

-- 3. Claim rule ---------------------------------------------------------
-- SECURITY DEFINER so it can read profiles/analytics_events, which anon
-- cannot. It only answers "may the CURRENT caller attach this profile_id
-- to this event"; it returns no data.
create or replace function public.analytics_profile_claim_allowed(p_event_name text, p_profile_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  -- coalesce: for anonymous callers auth.uid() is NULL, and NULL must mean
  -- "not allowed", never "unknown" (which would skip the trigger's drop).
  select coalesce(
    p_profile_id is null
    or p_profile_id = auth.uid()
    or (
      p_event_name in ('mock_oral_session_started', 'mock_oral_session_completed')
      and public.is_staff()
    )
    or (
      p_event_name = 'registration_completed'
      and auth.uid() is null
      and exists (
        select 1 from public.profiles p
        where p.id = p_profile_id
          and p.role = 'student'
          and p.created_at > now() - interval '15 minutes'
      )
      and not exists (
        select 1 from public.analytics_events ae
        where ae.event_name = 'registration_completed'
          and ae.profile_id = p_profile_id
      )
    ),
    false)
$$;

revoke all on function public.analytics_profile_claim_allowed(text, uuid) from public;
grant execute on function public.analytics_profile_claim_allowed(text, uuid) to anon, authenticated, service_role;

comment on function public.analytics_profile_claim_allowed(text, uuid) is
  'AA-UX-003 (v187): may the current caller attach p_profile_id to an analytics event? Own id; staff for mock_oral_session_*; or the single anonymous registration_completed within 15 min of a student signup.';

-- 1. Normalising trigger -------------------------------------------------
-- SECURITY INVOKER on purpose: current_user is then the role PostgREST
-- switched to (anon/authenticated), or service_role/postgres for trusted
-- writers, which are left untouched.
create or replace function public.analytics_events_normalize_client_row()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if current_user not in ('anon', 'authenticated') then
    return new;
  end if;

  new.created_at := now();
  new.properties := coalesce(new.properties, '{}'::jsonb);

  if new.profile_id is not null
     and not public.analytics_profile_claim_allowed(new.event_name, new.profile_id) then
    new.profile_id := null;
    if jsonb_typeof(new.properties) = 'object' then
      new.properties := new.properties || jsonb_build_object('profile_claim_dropped', true);
    end if;
  end if;

  if jsonb_typeof(new.properties) = 'object' and new.properties ? 'profile_id' then
    if new.profile_id is null then
      new.properties := new.properties - 'profile_id';
    else
      new.properties := jsonb_set(new.properties, '{profile_id}', to_jsonb(new.profile_id::text));
    end if;
  end if;

  return new;
end;
$$;

revoke all on function public.analytics_events_normalize_client_row() from public;

drop trigger if exists analytics_events_normalize_client_row on public.analytics_events;
create trigger analytics_events_normalize_client_row
  before insert on public.analytics_events
  for each row execute function public.analytics_events_normalize_client_row();

-- 2. Insert policy -------------------------------------------------------
drop policy if exists "Anyone can log an analytics event" on public.analytics_events;
drop policy if exists "Clients log analytics events without impersonation" on public.analytics_events;

create policy "Clients log analytics events without impersonation"
  on public.analytics_events for insert
  to anon, authenticated
  with check (
    event_name ~ '^[a-z0-9_]{1,64}$'
    and event_name !~ '^(activation_email_[0-9]+_sent|checkout_recovery_[0-9]+_sent|checkout_abandoned|checkout_recovered|seven_day_active_user|purchase_verified)$'
    and (anon_id is null or length(anon_id) <= 64)
    and jsonb_typeof(properties) = 'object'
    and octet_length(properties::text) <= 4096
    and public.analytics_profile_claim_allowed(event_name, profile_id)
  );

-- 4. Least-privilege grants ----------------------------------------------
revoke update, delete, truncate, references, trigger on public.analytics_events from anon, authenticated;
revoke select on public.analytics_events from anon;
grant insert on public.analytics_events to anon, authenticated;
grant select on public.analytics_events to authenticated;

-- 5. Engagement idempotency ----------------------------------------------
create unique index if not exists analytics_events_client_event_id_unique
  on public.analytics_events ((properties->>'client_event_id'))
  where properties ? 'client_event_id';

commit;
