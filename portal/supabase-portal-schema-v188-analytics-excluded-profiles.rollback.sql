-- Rollback for supabase-portal-schema-v188-analytics-excluded-profiles.sql
-- (AA-UX-003, issue #404). Removes the registry and its helpers. The
-- registry's rows (owner-confirmed ids) are lost: export them first if the
-- list should be kept:
--   select profile_id, reason from public.analytics_excluded_profiles;

begin;
drop function if exists public.analytics_is_excluded_anon(text);
drop function if exists public.analytics_is_excluded(uuid);
drop table if exists public.analytics_excluded_profiles;
commit;
