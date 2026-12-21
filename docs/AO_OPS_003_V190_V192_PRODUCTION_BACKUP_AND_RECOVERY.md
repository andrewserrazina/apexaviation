# AO-OPS-003: Pre-Execution Backup & Recovery Record (v190–v192)

**Scope:** Owner-authorized controlled production application of v190, v191, v192 only.
**Date captured:** 2026-12-21
**Production project:** `wqzfhcjsfzwrimvsudxy` ("ApexAdvantage"), Supabase org `ApexAviation`
(`lqrqlhwxfhpujwvogtfx`), free plan, region us-east-2, Postgres 17.6.1.127.

## 1. Why this document exists (backup-waiver substitute)

The owner's authorization required "create and verify a fresh production database backup
before executing any migration. Stop if a usable backup cannot be obtained."

Investigation confirmed:

- The project is on the Supabase **free** plan. Automatic daily backups and PITR are
  Pro-plan-and-above features; this project has neither.
- No Management API token (`SUPABASE_ACCESS_TOKEN`) is available in this session, so the
  platform backup/restore-PITR REST endpoints are unreachable even if they existed for this plan.
- No MCP tool in this session creates an on-demand platform backup (`apply_migration`,
  `execute_sql`, `create_branch`, `create_project`, `restore_project` and others were enumerated;
  `restore_project` is restore-only and requires a backup that does not exist).

The owner was presented with this finding and explicitly approved a substitute "usable backup"
(decision recorded in-session): a full schema-level capture plus a pre-change row-count
baseline, **excluding any dump of sensitive row data** (not needed — every table/column these
migrations touch has zero existing rows, and dumping `profiles`/`payment_methods`/
`internal_admin_secrets` row contents would itself create a new exposure).

This document, together with:

- the full set of tracked migration files already committed in `supabase/migrations/`
  (v1xx onward, replayable against a fresh Postgres to reproduce the schema as of just before
  this change), and
- the literal "before" object definitions captured below,

constitutes that approved substitute.

## 2. Pre-migration row-count baseline (drift check)

Captured via `pg_stat_user_tables` immediately before this migration sequence. Full manifest
(non-zero tables only; omitted tables are 0 rows):

| table | approx. rows |
|---|---|
| analytics_events | 21,607 |
| portal_email_log | 2,544 |
| portal_events | 2,193 |
| admin_broadcast_recipients | 1,584 |
| content_acs_mappings | 897 |
| xp_ledger | 599 |
| portal_study_activity | 471 |
| dpe_questions | 464 |
| module_quiz_questions | 384 |
| profiles | 312 |
| internal_admin_secrets | 1 |
| *(remaining ~130 tables: 1 row or 0 rows each; see production for exact counts)* |

Specifically confirmed relevant to this change:

- `public.dispatch_releases`: **0 rows**
- `public.flight_dispatches`: **0 rows**
- `public.payment_methods`: **0 rows**

No row data from any table — sensitive or otherwise — is reproduced in this document.

## 3. Objects v192 touches — exact "before" state

### 3.1 `public.create_flight_dispatch()` — current (pre-v192) definition, verbatim

10-parameter signature, captured via `pg_get_functiondef`:

```sql
CREATE OR REPLACE FUNCTION public.create_flight_dispatch(p_aircraft_id uuid, p_student_id uuid, p_instructor_id uuid, p_activity_type text, p_starting_hobbs numeric, p_starting_tach numeric, p_lesson_id uuid DEFAULT NULL::uuid, p_private_instruction_booking_id uuid DEFAULT NULL::uuid, p_fuel_at_dispatch_gal numeric DEFAULT NULL::numeric, p_starting_meter_discrepancy_explanation text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_aircraft record;
  v_new_id uuid;
  v_hobbs_mismatch boolean;
  v_tach_mismatch boolean;
  v_current_maintenance_reading numeric;
begin
  if not (public.is_admin(auth.uid()) or exists (
    select 1 from public.profiles where id = auth.uid() and role = 'instructor'
  )) then
    raise exception 'Not authorized to dispatch an aircraft';
  end if;

  if p_lesson_id is not null and p_private_instruction_booking_id is not null then
    raise exception 'A dispatch may reference at most one of lesson_id or private_instruction_booking_id, not both';
  end if;

  select * into v_aircraft from public.aircraft where id = p_aircraft_id for update;
  if v_aircraft is null then
    raise exception 'Aircraft not found';
  end if;

  -- Authoritative grounding holds -- billing/payment status is never
  -- consulted here and never can bypass this (PAY01 §13).
  if v_aircraft.status = 'unavailable' then
    raise exception 'Aircraft % is marked unavailable and cannot be dispatched', v_aircraft.tail_number;
  end if;
  if v_aircraft.grounded_until is not null and v_aircraft.grounded_until > now() then
    raise exception 'Aircraft % is grounded until % (%)', v_aircraft.tail_number, v_aircraft.grounded_until, coalesce(v_aircraft.grounded_reason, 'no reason recorded');
  end if;

  -- Hours-based maintenance hold (v181): the same authority as the
  -- holds above, checked against whichever meter the aircraft's own
  -- maintenance schedule is tracked on, using the STARTING reading
  -- being entered now, not a possibly-stale aircraft.current_* value.
  if v_aircraft.maintenance_due_hours is not null then
    v_current_maintenance_reading := case v_aircraft.maintenance_due_basis when 'tach' then p_starting_tach else p_starting_hobbs end;
    if v_current_maintenance_reading >= v_aircraft.maintenance_due_hours then
      raise exception 'Aircraft % is due for maintenance at % % and cannot be dispatched until record_maintenance_event() clears it', v_aircraft.tail_number, v_aircraft.maintenance_due_hours, v_aircraft.maintenance_due_basis;
    end if;
  end if;

  -- Unexpected starting-meter change requires an explicit explanation.
  -- A small epsilon (0.05 hr) absorbs ordinary reading-entry rounding,
  -- not real discrepancies.
  v_hobbs_mismatch := v_aircraft.current_hobbs is not null and abs(v_aircraft.current_hobbs - p_starting_hobbs) > 0.05;
  v_tach_mismatch := v_aircraft.current_tach is not null and abs(v_aircraft.current_tach - p_starting_tach) > 0.05;
  if (v_hobbs_mismatch or v_tach_mismatch) and (p_starting_meter_discrepancy_explanation is null or btrim(p_starting_meter_discrepancy_explanation) = '') then
    raise exception 'Starting reading does not match the aircraft''s last known reading (Hobbs % -> %, tach % -> %) -- an explanation is required before dispatch', v_aircraft.current_hobbs, p_starting_hobbs, v_aircraft.current_tach, p_starting_tach;
  end if;

  insert into public.flight_dispatches (
    aircraft_id, lesson_id, private_instruction_booking_id, student_id, instructor_id,
    activity_type, dispatched_by, starting_hobbs, starting_tach,
    fuel_at_dispatch_gal, starting_meter_discrepancy_explanation
  ) values (
    p_aircraft_id, p_lesson_id, p_private_instruction_booking_id, p_student_id, p_instructor_id,
    p_activity_type, auth.uid(), p_starting_hobbs, p_starting_tach,
    p_fuel_at_dispatch_gal, p_starting_meter_discrepancy_explanation
  )
  returning id into v_new_id;

  return v_new_id;
exception
  when unique_violation then
    raise exception 'Aircraft % already has an active dispatch -- return it before dispatching again', v_aircraft.tail_number;
end;
$function$
```

### 3.2 `dispatch_releases` RLS policy — current (pre-v192), verbatim

Exactly one policy exists today:

```sql
create policy "Staff can manage dispatch releases"
  on public.dispatch_releases
  for all
  to public
  using (is_staff())
  with check (is_staff());
```

### 3.3 `flight_dispatches` RLS policies — current, verbatim (v192 does NOT touch these)

```sql
create policy "Admins manage all flight dispatches"
  on public.flight_dispatches for all to public
  using (is_admin(auth.uid())) with check (is_admin(auth.uid()));

create policy "Instructors view dispatches they are assigned to"
  on public.flight_dispatches for select to public
  using (instructor_id = auth.uid());

create policy "Students view their own dispatches"
  on public.flight_dispatches for select to public
  using (student_id = auth.uid());
```

### 3.4 Triggers on `dispatch_releases` / `flight_dispatches` — current

**None.** `pg_trigger` returns zero rows for both tables. The v192 trigger
(`dispatch_releases_guard_immutability_trigger`) is entirely new, not a replacement.

### 3.5 `dispatch_releases` columns — current (pre-v192)

`id uuid pk default gen_random_uuid()`, `lesson_id uuid`, `released_by uuid`,
`checklist jsonb`, `created_at timestamptz default now()`. (5 columns.)

### 3.6 `dispatch_releases` constraints — current (pre-v192)

`dispatch_releases_pkey` (pk on id), `dispatch_releases_lesson_id_fkey`
(fk → lessons(id) on delete cascade), `dispatch_releases_released_by_fkey`
(fk → profiles(id)). **No check constraints.**

### 3.7 `dispatch_releases` indexes — current (pre-v192)

Only `dispatch_releases_pkey` (unique btree on `id`).

### 3.8 Grants on both tables — current

Standard full CRUD (`SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER`) to
`anon`, `authenticated`, `postgres`, `service_role` — unaffected by v192 (access is controlled
by RLS, not these table-level grants).

## 4. Recovery SQL (if a rollback is required after any step)

### 4.1 Rollback v192 (run only if v192 was applied and needs reverting)

```sql
-- Drop v192's new RLS policies, restore the original blanket policy
drop policy if exists "Staff can view dispatch releases" on public.dispatch_releases;
drop policy if exists "Staff can record their own dispatch release checklist" on public.dispatch_releases;
create policy "Staff can manage dispatch releases"
  on public.dispatch_releases for all
  using (is_staff()) with check (is_staff());

-- Drop v192's new trigger + guard function
drop trigger if exists dispatch_releases_guard_immutability_trigger on public.dispatch_releases;
drop function if exists public.dispatch_releases_guard_immutability();

-- Drop v192's void_dispatch_release()
drop function if exists public.void_dispatch_release(uuid, text);

-- Restore create_flight_dispatch() to the exact pre-v192 10-parameter version,
-- dropping the 11-parameter overload v192 added
drop function if exists public.create_flight_dispatch(uuid, uuid, uuid, text, numeric, numeric, uuid, uuid, numeric, text, uuid);
-- (re-run section 3.1's CREATE OR REPLACE FUNCTION verbatim here to restore the 10-param version)

-- Drop v192's new columns/constraints/indexes on dispatch_releases
drop index if exists public.dispatch_releases_one_live_per_lesson;
drop index if exists public.dispatch_releases_flight_dispatch_idx;
alter table public.dispatch_releases
  drop column if exists status,
  drop column if exists flight_dispatch_id,
  drop column if exists voided_at,
  drop column if exists voided_by,
  drop column if exists void_reason;
```

### 4.2 Rollback v191 (run only if v191 was applied and needs reverting; run after 4.1)

```sql
drop table if exists public.aircraft_status_event;
drop table if exists public.form_evidence;
drop table if exists public.form_answers;
drop table if exists public.form_submissions;
drop table if exists public.policy_approvals;
drop function if exists public.approve_policy_revision(uuid);
drop function if exists public.form_submission_missing_required_answers(uuid);
drop table if exists public.form_definitions;
drop table if exists public.controlled_document_revisions;
drop table if exists public.controlled_documents;
```

### 4.3 Rollback v190 (run only if v190 was applied and needs reverting; run after 4.2)

```sql
drop function if exists public.record_administrative_remediation_event(text, text, uuid, text, jsonb);
drop function if exists public.record_audit_event(text, text, uuid, text, uuid, jsonb);
drop table if exists public.audit_events;
drop function if exists public.is_owner();
drop function if exists public.is_owner(uuid);
drop table if exists public.company_owner_grants;
```

All three rollback sections are safe given the row-count baseline in Section 2: every table
and column touched has zero existing rows, so no data loss is possible from any of these
`DROP`/`ALTER` statements as long as they are run before any new row is written against the
new schema.

## 5. Execution record

See `AO_OPS_003_V190_V192_PRODUCTION_EXECUTION_REPORT.md` (written after execution) for the
actual results of applying v190–v192.
