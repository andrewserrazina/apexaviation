-- AA-UX-003 (#404): post-apply verification for v187.
--
-- Run it in the Supabase SQL editor (as postgres) right after v187, and
-- again after any rollback (where it must FAIL at check 1).
--
-- IT WRITES NOTHING. Every probe runs inside one transaction that ends in
-- ROLLBACK, so probe rows, sequence-free uuids and index entries all vanish.
-- It prints no profile ids. It picks existing profiles by role only to act
-- as them, the same way PostgREST does: SET ROLE plus request.jwt.claims.
--
-- Success is the notice "v187 verify: all N checks passed". A failure
-- raises "v187 verify FAIL <n>: ..." and the transaction is aborted. Either
-- way, nothing is kept.

begin;

do $verify$
declare
  v_student uuid;
  v_other   uuid;
  v_staff   uuid;
  v_tag     text := 'v187-verify-' || md5(random()::text || clock_timestamp()::text);
  v_checks  int := 0;
  v_row     record;
begin
  select id into v_student from public.profiles where role = 'student' order by created_at limit 1;
  select id into v_other   from public.profiles where role = 'student' and id <> v_student order by created_at limit 1;
  select id into v_staff   from public.profiles where role = 'instructor' order by created_at limit 1;
  if v_student is null or v_other is null then
    raise exception 'v187 verify FAIL 0: needs two student profiles to act as';
  end if;

  -- 1. Structure: the open policy is gone, the new one exists, excess grants are revoked.
  if exists (select 1 from pg_policy where polrelid = 'public.analytics_events'::regclass and polname = 'Anyone can log an analytics event')
     or not exists (select 1 from pg_policy where polrelid = 'public.analytics_events'::regclass and polname = 'Clients log analytics events without impersonation') then
    raise exception 'v187 verify FAIL 1: insert policy is not the v187 policy';
  end if;
  if has_table_privilege('anon', 'public.analytics_events', 'SELECT')
     or has_table_privilege('anon', 'public.analytics_events', 'UPDATE')
     or has_table_privilege('anon', 'public.analytics_events', 'DELETE')
     or has_table_privilege('anon', 'public.analytics_events', 'TRUNCATE')
     or has_table_privilege('authenticated', 'public.analytics_events', 'UPDATE')
     or has_table_privilege('authenticated', 'public.analytics_events', 'DELETE')
     or has_table_privilege('authenticated', 'public.analytics_events', 'TRUNCATE')
     or not has_table_privilege('anon', 'public.analytics_events', 'INSERT')
     or not has_table_privilege('authenticated', 'public.analytics_events', 'INSERT') then
    raise exception 'v187 verify FAIL 1: table grants are not the v187 grants';
  end if;
  if not exists (select 1 from pg_trigger where tgrelid = 'public.analytics_events'::regclass and tgname = 'analytics_events_normalize_client_row')
     or not exists (select 1 from pg_indexes where tablename = 'analytics_events' and indexname = 'analytics_events_client_event_id_unique') then
    raise exception 'v187 verify FAIL 1: trigger or client_event_id index missing';
  end if;
  v_checks := v_checks + 1;

  -- 2. Signed out: a forged profile is dropped, the row still lands, backdating is ignored.
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  execute 'set local role anon';
  insert into public.analytics_events (event_name, anon_id, profile_id, properties, created_at)
    values ('v187_verify_forged', v_tag, v_student, jsonb_build_object('profile_id', v_student, 'probe', 2), '2020-01-01');
  insert into public.analytics_events (event_name, anon_id, properties) values ('v187_verify_page', v_tag, '{"probe":2}');
  v_checks := v_checks + 1;

  -- 3. Signed out: server-only events and malformed rows are refused.
  begin
    insert into public.analytics_events (event_name, anon_id, profile_id) values ('activation_email_1_sent', v_tag, null);
    raise exception 'v187 verify FAIL 3: a signed-out client wrote a server-only event';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.analytics_events (event_name, anon_id) values ('Bad Name!', v_tag);
    raise exception 'v187 verify FAIL 3: a malformed event name was accepted';
  exception when insufficient_privilege then null;
  end;
  v_checks := v_checks + 1;

  -- 4. Signed-in student: own events keep the profile, claiming another student is dropped.
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', v_student, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  insert into public.analytics_events (event_name, anon_id, profile_id, properties)
    values ('v187_verify_own', v_tag, v_student, jsonb_build_object('profile_id', v_student, 'probe', 4));
  insert into public.analytics_events (event_name, anon_id, profile_id, properties)
    values ('v187_verify_other', v_tag, v_other, '{"probe":4}');
  insert into public.analytics_events (event_name, anon_id, profile_id, properties)
    values ('mock_oral_session_started', v_tag, v_other, '{"probe":4}');
  v_checks := v_checks + 1;

  -- 5. Idempotency: a repeated client_event_id is a unique violation (the client treats it as delivered).
  insert into public.analytics_events (event_name, anon_id, profile_id, properties)
    values ('v187_verify_dedupe', v_tag, v_student, jsonb_build_object('client_event_id', v_tag));
  begin
    insert into public.analytics_events (event_name, anon_id, profile_id, properties)
      values ('v187_verify_dedupe', v_tag, v_student, jsonb_build_object('client_event_id', v_tag));
    raise exception 'v187 verify FAIL 5: duplicate client_event_id accepted';
  exception when unique_violation then null;
  end;
  v_checks := v_checks + 1;

  -- 6. Instructor: mock oral for a student keeps the student; anything else for them is dropped.
  execute 'reset role';
  if v_staff is not null then
    perform set_config('request.jwt.claims', json_build_object('sub', v_staff, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    insert into public.analytics_events (event_name, anon_id, profile_id, properties)
      values ('mock_oral_session_completed', v_tag, v_student, '{"probe":6}');
    insert into public.analytics_events (event_name, anon_id, profile_id, properties)
      values ('v187_verify_staff_other', v_tag, v_student, '{"probe":6}');
    execute 'reset role';
    v_checks := v_checks + 1;
  else
    raise notice 'v187 verify: no instructor profile, check 6 skipped';
  end if;

  -- 7. Trusted server writer: rows land exactly as written, including created_at.
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  execute 'set local role service_role';
  insert into public.analytics_events (event_name, anon_id, profile_id, properties, created_at)
    values ('activation_email_1_sent', v_tag, v_student, '{"probe":7}', '2026-01-01T00:00:00Z');
  execute 'reset role';
  perform set_config('request.jwt.claims', '', true);
  v_checks := v_checks + 1;

  -- Read the probes back as the table owner and compare with what v187 promises.
  for v_row in select event_name, profile_id, properties, created_at from public.analytics_events where anon_id = v_tag loop
    if v_row.event_name = 'v187_verify_forged' and (v_row.profile_id is not null or v_row.properties ? 'profile_id'
        or (v_row.properties->>'profile_claim_dropped') is distinct from 'true' or v_row.created_at < now() - interval '1 hour') then
      raise exception 'v187 verify FAIL 2: forged signed-out claim was not neutralised';
    elsif v_row.event_name = 'v187_verify_own' and v_row.profile_id is distinct from v_student then
      raise exception 'v187 verify FAIL 4: a student lost attribution of their own event';
    elsif v_row.event_name in ('v187_verify_other', 'v187_verify_staff_other') and v_row.profile_id is not null then
      raise exception 'v187 verify FAIL 4/6: a claim on another profile was kept';
    elsif v_row.event_name = 'mock_oral_session_started' and v_row.profile_id is not null then
      raise exception 'v187 verify FAIL 4: a student logged mock oral for another student';
    elsif v_row.event_name = 'mock_oral_session_completed' and v_row.profile_id is distinct from v_student then
      raise exception 'v187 verify FAIL 6: instructor mock oral attribution was lost';
    elsif v_row.event_name = 'activation_email_1_sent' and (v_row.profile_id is distinct from v_student or v_row.created_at <> '2026-01-01T00:00:00Z'::timestamptz) then
      raise exception 'v187 verify FAIL 7: a trusted server row was rewritten';
    end if;
  end loop;
  if (select count(*) from public.analytics_events where anon_id = v_tag) <> (case when v_staff is null then 7 else 9 end) then
    raise exception 'v187 verify FAIL 8: unexpected number of probe rows';
  end if;
  v_checks := v_checks + 1;

  raise notice 'v187 verify: all % checks passed (probe rows will be rolled back)', v_checks;
end
$verify$;

rollback;
