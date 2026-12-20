-- ============================================================================
-- v193: N3939K Status Remediation (SEPARATELY REVIEWABLE -- NOT APPLIED)
-- ============================================================================
--
-- AO-OPS-003 "Digital Operational Records Foundation" (Decision A)
--
-- ****************************************************************************
-- *  DO NOT RUN THIS FILE AGAINST PRODUCTION WITHOUT SEPARATE, EXPLICIT       *
-- *  OWNER AUTHORIZATION. It is prepared and tested in isolation only, per    *
-- *  AO-OPS-003 Section 1 ("Production deployment ... expressly prohibited")  *
-- *  and Section 7 ("The immediate N3939K correction must remain an          *
-- *  UNAPPLIED production remediation artifact"). This file has NOT been     *
-- *  executed against the production Supabase project (wqzfhcjsfzwrimvsudxy) *
-- *  at any point during AO-OPS-003.                                         *
-- ****************************************************************************
--
-- Finding (confirmed read-only against production, 2026-12-20): aircraft row
-- id 01fc7326-80b2-481a-bed4-710a2381307a, tail_number N3939K, currently has
-- status = 'available', grounded_until = null, grounded_reason = null,
-- created_at = 2026-11-09 (i.e. added to the fleet roughly six weeks before
-- this investigation). Per AO-OPS-003 Decision A, N3939K has not completed
-- formal aircraft acceptance and this 'available' status is incorrect --
-- an aircraft that has not been formally accepted must not be operationally
-- available. This file corrects ONLY that one data-quality issue: it does
-- not delete or recreate the aircraft row, does not alter its hours/meter
-- history (both are already null), and does not implement or activate any
-- part of the OPS-001 acceptance workflow itself (that remains PR3 scope,
-- Section 7) -- it only prevents the aircraft from appearing operationally
-- available until that workflow formally accepts it.
--
-- Scope boundary this file enforces: moving an aircraft to 'unavailable' via
-- this script is NOT equivalent to completing OPS-001 acceptance, and the
-- eventual OPS-001 workflow (PR3) must still independently gate the reverse
-- transition (unavailable -> available) behind a real acceptance record --
-- this file does not and cannot build that gate; it only fixes today's
-- incorrect value and records why.
--
-- Mechanics:
--   - Reads the current row with FOR UPDATE and aborts (RAISE EXCEPTION) if
--     tail_number N3939K does not have status = 'available' at the moment
--     this is run -- i.e. this script refuses to run a second time or run
--     against a row someone has since corrected a different way, rather
--     than silently no-op or silently reapply.
--   - Preserves the row (UPDATE, never DELETE+INSERT) so its id and full
--     history are unchanged.
--   - Writes one aircraft_status_event row (from v191) documenting the
--     correction: previous_status, new_status, reason, and who authorized
--     running this script.
--   - Writes one audit_events row (from v190) via record_audit_event() for
--     the same correction, so it appears in the general operational audit
--     trail as well as the aircraft-specific history table.
--
-- AR-03 (AO-OPS-003-R1) reassessment: v190 revoked EXECUTE on
-- record_audit_event() from PUBLIC and `authenticated`, so no ordinary
-- application-facing caller can invoke it directly any more -- only the
-- other SECURITY DEFINER protected-operation functions (which run as the
-- function's owner) and the new owner-gated
-- record_administrative_remediation_event() wrapper can. This script does
-- NOT need that wrapper: it is run directly in the Supabase SQL editor with
-- the database superuser/connection-owner role, which always retains an
-- implicit, ungrantable EXECUTE on every function regardless of any REVOKE
-- -- ordinary Postgres privilege semantics, not a gap or a workaround. Its
-- audit attribution is therefore exactly v_authorized_by (the real operator
-- who replaced the placeholder, not a generic service identity), and its
-- preconditions -- the FOR UPDATE row lock, the "must currently be
-- 'available'" guard, and the refusal to run with the placeholder UUID
-- left in place -- are unchanged and still independently enforced by this
-- script itself, not by record_audit_event()'s own (now-revoked-from-PUBLIC)
-- access path.
--
-- Before running, the operator (running this via the Supabase SQL editor
-- with direct database access -- never from within the application) MUST
-- replace the placeholder UUID below with their own auth.users.id. The
-- script deliberately refuses to run with the placeholder left in place.
--
-- Run this in the Supabase SQL editor, after v190/v191/v192, and only once
-- separate owner authorization to apply it has been explicitly given.
-- ============================================================================

do $$
declare
  v_authorized_by uuid := '00000000-0000-0000-0000-000000000000'; -- REPLACE before running
  v_aircraft_id uuid;
  v_previous_status text;
begin
  if v_authorized_by = '00000000-0000-0000-0000-000000000000' then
    raise exception 'Replace the v_authorized_by placeholder with the executing operator''s auth.users.id before running this remediation';
  end if;

  select id, status into v_aircraft_id, v_previous_status
  from public.aircraft
  where tail_number = 'N3939K'
  for update;

  if v_aircraft_id is null then
    raise exception 'Aircraft N3939K not found -- aborting (this script must not create a new row)';
  end if;

  if v_previous_status <> 'available' then
    raise exception 'N3939K status is already %, not ''available'' -- aborting to avoid masking an unexpected prior change. Investigate before re-running.', v_previous_status;
  end if;

  update public.aircraft
  set status = 'unavailable',
      grounded_reason = 'AO-OPS-003 Decision A: N3939K has not completed formal aircraft acceptance (OPS-001) and is not operationally available. This correction does not itself constitute acceptance -- the aircraft remains unavailable until the OPS-001 acceptance workflow (PR3) formally accepts it.'
  where id = v_aircraft_id;

  insert into public.aircraft_status_event (
    aircraft_id, event_type, previous_status, new_status, reason, recorded_by
  ) values (
    v_aircraft_id, 'status_correction', v_previous_status, 'unavailable',
    'AO-OPS-003 Decision A data-quality correction: aircraft had not completed formal acceptance but was reported available in production. Corrected to unavailable pending OPS-001 acceptance (PR3). Not an acceptance or grounding decision in itself.',
    v_authorized_by
  );

  perform public.record_audit_event(
    'aircraft_status_corrected', 'aircraft', v_aircraft_id,
    v_previous_status || ' -> unavailable', null,
    jsonb_build_object('ticket', 'AO-OPS-003', 'decision', 'A', 'tail_number', 'N3939K')
  );
end;
$$;
