-- AO-OPS-004 Phase 1: independent-client flight lesson scheduling.
--
-- STATUS: NOT APPLIED. Requires owner approval. Apply BEFORE deploying the
-- portal build that reads lessons.independent_client_id.
-- v190-v193 are reserved by PR #414, v196 by APEX-ACS-002, and v198 is a
-- candidate on main. This takes v199.
--
-- Additive only. Existing lessons become client_type = 'student' and are
-- otherwise untouched. create_flight_dispatch() and every other AO-OPS-003
-- guard are NOT redefined; the dispatch rules below are extra triggers.

begin;

create table public.independent_clients (
  id          uuid primary key default gen_random_uuid(),
  full_name   text not null check (btrim(full_name) <> ''),
  email       text,
  phone       text,
  created_by  uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now()
);

comment on table public.independent_clients is
  'People scheduled for one-off instruction who have no portal account. Not a login, membership or billing record.';

alter table public.independent_clients enable row level security;

create policy "Admins manage independent clients"
  on public.independent_clients for all
  using (public.is_admin(auth.uid()))
  with check (public.is_admin(auth.uid()));

create policy "Instructors view independent clients"
  on public.independent_clients for select
  using (exists (select 1 from public.profiles where id = auth.uid() and role = 'instructor'));

create policy "Instructors add independent clients"
  on public.independent_clients for insert
  with check (
    created_by = auth.uid()
    and exists (select 1 from public.profiles where id = auth.uid() and role = 'instructor')
  );

revoke all on public.independent_clients from anon;
grant select, insert, update, delete on public.independent_clients to authenticated;

alter table public.lessons
  add column independent_client_id uuid references public.independent_clients(id) on delete restrict,
  add column client_type text not null default 'student';

-- A lesson never has both a student and an independent client. Legacy
-- student lessons with no student_id remain valid.
alter table public.lessons
  add constraint lessons_client_exclusivity check (
    (client_type = 'student' and independent_client_id is null)
    or (client_type = 'independent_client' and independent_client_id is not null and student_id is null)
  );

create index lessons_independent_client_idx
  on public.lessons (independent_client_id) where independent_client_id is not null;

-- Dispatch safety: an independent-client lesson cannot be used to dispatch,
-- log a ground session or sign a release, even by a direct API call.
create or replace function public.block_independent_client_lesson_link()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.lesson_id is not null and exists (
    select 1 from public.lessons
    where id = new.lesson_id and independent_client_id is not null
  ) then
    raise exception 'Independent-client lessons cannot be dispatched; a student record is required';
  end if;
  return new;
end;
$$;

create trigger flight_dispatches_block_independent_client
  before insert or update of lesson_id on public.flight_dispatches
  for each row execute function public.block_independent_client_lesson_link();

create trigger ground_sessions_block_independent_client
  before insert or update of lesson_id on public.ground_instruction_sessions
  for each row execute function public.block_independent_client_lesson_link();

-- dispatch_releases predates the tracked migrations, so attach only if present.
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'dispatch_releases' and column_name = 'lesson_id'
  ) then
    create trigger dispatch_releases_block_independent_client
      before insert or update of lesson_id on public.dispatch_releases
      for each row execute function public.block_independent_client_lesson_link();
  end if;
end;
$$;

-- The reverse direction: a lesson already tied to an operational record
-- cannot be reassigned to an independent client.
create or replace function public.block_dispatched_lesson_client_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.independent_client_id is not null and old.independent_client_id is null and (
    exists (select 1 from public.flight_dispatches where lesson_id = new.id)
    or exists (select 1 from public.ground_instruction_sessions where lesson_id = new.id)
  ) then
    raise exception 'This lesson already has a dispatch or ground session and cannot be moved to an independent client';
  end if;
  return new;
end;
$$;

create trigger lessons_block_dispatched_client_change
  before update of independent_client_id on public.lessons
  for each row execute function public.block_dispatched_lesson_client_change();

commit;
