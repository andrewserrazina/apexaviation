-- Rollback for v199. Refuses to run while independent-client lessons exist,
-- because dropping the columns would erase who those lessons were for.
-- Redeploy the previous portal build first.

begin;

do $$
begin
  if exists (select 1 from public.lessons where independent_client_id is not null) then
    raise exception 'Rollback refused: independent-client lessons exist. Reassign or remove them first.';
  end if;
end;
$$;

drop trigger if exists lessons_block_dispatched_client_change on public.lessons;
drop trigger if exists flight_dispatches_block_independent_client on public.flight_dispatches;
drop trigger if exists ground_sessions_block_independent_client on public.ground_instruction_sessions;
do $$
begin
  if to_regclass('public.dispatch_releases') is not null then
    drop trigger if exists dispatch_releases_block_independent_client on public.dispatch_releases;
  end if;
end;
$$;
drop function if exists public.block_dispatched_lesson_client_change();
drop function if exists public.block_independent_client_lesson_link();

alter table public.lessons
  drop constraint if exists lessons_client_exclusivity,
  drop column if exists independent_client_id,
  drop column if exists client_type;

drop table if exists public.independent_clients;

commit;
