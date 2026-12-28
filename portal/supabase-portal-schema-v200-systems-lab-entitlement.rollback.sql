-- Rollback for v200 Systems Lab entitlement. Run only after dependent code is
-- rolled back and after confirming no approved Systems Lab grants must remain.
drop function if exists public.is_systems_lab_progress_lesson(text);
drop function if exists public.systems_lab_can_access(uuid);
drop table if exists public.systems_lab_grants;
drop policy if exists "Systems Lab entitlement gate" on public.systems_lab_attempts;
drop policy if exists "Systems Lab progress entitlement gate" on public.portal_lesson_progress;
delete from public.capability_catalog where resource_key = 'systems_lab';