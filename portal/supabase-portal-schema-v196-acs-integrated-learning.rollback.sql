-- Rollback for V196 (APEX-ACS-002). Run only after reviewing
-- docs/acs-002/DATABASE_AND_RECOVERY.md. Dropping these tables deletes
-- student practice history, bookmarks, deficiency entries and instructor
-- assessments; export them first if the migration has been used.
--
-- The collection constraint can only be restored if no element_guides rows
-- exist. Draft guides may be deleted (V195 allows deleting never-reviewed
-- drafts); reviewed guides must be handled by the owner first.

begin;

drop table if exists public.acs_instructor_assessments;
drop table if exists public.acs_deficiency_entries;
drop table if exists public.acs_bookmarks;
drop table if exists public.acs_practice_attempts;
drop function if exists public.acs_instructor_assessment_guard();
drop function if exists public.acs_touch_updated_at();
drop function if exists public.acs_item_prefix(text);
drop function if exists public.acs_code_prefix(text);

do $$
begin
  if exists (select 1 from public.checkride_content_items where collection = 'element_guides') then
    raise exception 'element_guides rows exist; resolve them before restoring the V195 collection constraint';
  end if;
end $$;

alter table public.checkride_content_items
  drop constraint if exists checkride_content_items_collection_check;
alter table public.checkride_content_items
  add constraint checkride_content_items_collection_check check (collection in
    ('questions', 'scenarios', 'oral_flows', 'quick_reference', 'binder', 'readiness', 'study_recommendations'));

commit;
