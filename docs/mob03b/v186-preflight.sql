-- Read-only inventory. Run on the intended project before approval and compare after deployment.
-- Do not run the migration from this script. Capture recovery evidence separately.
begin read only;
select current_database(), current_user, now(), current_setting('transaction_read_only');
select version, name from supabase_migrations.schema_migrations
where version >= '20261214160754' or name ~* 'v(168|172|185|186)(_|$)'
   or name ilike '%systems_lab%' order by version;
select table_name, column_name, data_type, is_nullable
from information_schema.columns where table_schema='public'
and table_name in ('portal_lesson_progress','systems_lab_attempts') order by table_name, ordinal_position;
select oid::regclass, relrowsecurity, relforcerowsecurity,
  has_table_privilege('authenticated',oid,'SELECT') as member_select,
  has_table_privilege('authenticated',oid,'INSERT') as member_insert,
  has_table_privilege('authenticated',oid,'UPDATE') as member_update
from pg_class where oid in ('public.portal_lesson_progress'::regclass,'public.systems_lab_attempts'::regclass);
select tablename, policyname, roles, cmd, qual, with_check from pg_policies where schemaname='public'
and tablename in ('portal_lesson_progress','systems_lab_attempts') order by tablename,policyname;
select table_name,grantee,privilege_type from information_schema.table_privileges where table_schema='public'
and table_name in ('portal_lesson_progress','systems_lab_attempts') order by 1,2,3;
select conrelid::regclass, conname, convalidated, pg_get_constraintdef(oid)
from pg_constraint where conrelid in ('public.portal_lesson_progress'::regclass,'public.systems_lab_attempts'::regclass);
select tablename,indexname,indexdef from pg_indexes where schemaname='public'
and (tablename in ('portal_lesson_progress','systems_lab_attempts') or indexname='systems_lab_attempts_client_attempt_uidx');
select tgrelid::regclass,tgenabled,pg_get_triggerdef(oid) from pg_trigger where not tgisinternal
and tgrelid in ('public.portal_lesson_progress'::regclass,'public.systems_lab_attempts'::regclass);
select pg_get_functiondef(to_regprocedure('public.guard_systems_lab_guided_progress()'));
select attempt_type,count(*) from public.systems_lab_attempts group by attempt_type;
rollback;
