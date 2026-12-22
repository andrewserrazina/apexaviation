-- Rollback for V194. Destroys checkride_* review history and student records
-- created under the new tables; export them first if any exist.
-- Deliberately does NOT restore the previous get_daily_question(), which
-- exposed unreleased content. Existing tables are untouched by V194.
begin;
drop table if exists public.checkride_oral_sessions;
drop table if exists public.checkride_binder_entries;
drop table if exists public.checkride_item_progress;
drop function if exists public.can_use_checkride_prep(text);
drop function if exists public.has_checkride_prep_access(text);
drop function if exists public.review_checkride_content(uuid, text, text);
drop table if exists public.checkride_entitlements;
drop table if exists public.checkride_content_review_events;
drop table if exists public.checkride_content_items;
drop function if exists public.checkride_content_guard();
drop table if exists public.checkride_products;
commit;
