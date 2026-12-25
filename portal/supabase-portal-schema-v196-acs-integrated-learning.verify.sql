-- Read-only verification for V196 (APEX-ACS-002). Every row should report ok = true.
select 'four tables with RLS' as check, count(*) = 4 as ok
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relrowsecurity
  and c.relname in ('acs_practice_attempts', 'acs_bookmarks', 'acs_deficiency_entries', 'acs_instructor_assessments')
union all
select 'anon has no table privileges',
  not exists (
    select 1 from information_schema.role_table_grants
    where grantee = 'anon' and table_schema = 'public'
      and table_name in ('acs_practice_attempts', 'acs_bookmarks', 'acs_deficiency_entries', 'acs_instructor_assessments'))
union all
select 'students cannot update attempts or assessments',
  not has_table_privilege('authenticated', 'public.acs_practice_attempts', 'update')
  and not has_table_privilege('authenticated', 'public.acs_instructor_assessments', 'update')
union all
select 'element_guides allowed',
  pg_get_constraintdef((select oid from pg_constraint where conname = 'checkride_content_items_collection_check')) like '%element_guides%'
union all
select 'products still unreleased', not exists (select 1 from public.checkride_products where is_public)
union all
select 'no new element guide is approved', not exists (
  select 1 from public.checkride_content_items where collection = 'element_guides' and status = 'approved');
