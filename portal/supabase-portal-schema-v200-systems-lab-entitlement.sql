-- MEM-036 Systems Lab premium entitlement (additive). Applied to production 2026-12-30
-- as migration 20261230161732_v200_systems_lab_entitlement.
-- v200 is intentional: v199 is reserved by AO-OPS-004 independent-client scheduling.
-- Reconciles safely whether or not the v197 membership foundation has already
-- been applied. If v197 is absent, membership access remains false until its
-- subscription tables/function are installed; explicit grants still work.
-- Existing progress and standalone/admin access remain intact.

create table if not exists public.capability_catalog (
  resource_key          text primary key,
  resource_kind         text not null default 'content',
  title                 text not null default '',
  description           text not null default '',
  released_at           timestamptz,
  member_eligible       boolean not null default false,
  standalone_capability text,
  updated_at            timestamptz not null default now()
);

alter table public.capability_catalog enable row level security;
drop policy if exists "Released catalog rows are readable" on public.capability_catalog;
create policy "Released catalog rows are readable"
  on public.capability_catalog for select to authenticated
  using (released_at is not null and released_at <= now());
drop policy if exists "Admins read the whole catalog" on public.capability_catalog;
create policy "Admins read the whole catalog"
  on public.capability_catalog for select to authenticated
  using (exists (select 1 from public.profiles where id = auth.uid() and role = 'admin'));
revoke insert, update, delete on public.capability_catalog from anon, authenticated;

insert into public.capability_catalog
  (resource_key, resource_kind, title, description, released_at, member_eligible, standalone_capability)
values
  ('systems_lab', 'systems_lab', 'Systems Lab',
   'Released Systems Lab interactive learning.', now(), true, null)
on conflict (resource_key) do update set
  resource_kind = excluded.resource_kind,
  title = excluded.title,
  description = excluded.description,
  released_at = excluded.released_at,
  member_eligible = excluded.member_eligible,
  updated_at = now();

-- Explicit Systems Lab ownership/grants only. This table starts empty: an
-- ordinary portal account or unrelated Checkride Prep purchase is not
-- grandfathered. Any verified historical Systems Lab purchase or owner grant
-- must be inserted through an approved operator path with a reason.
create table if not exists public.systems_lab_grants (
  profile_id  uuid primary key references public.profiles(id) on delete cascade,
  grant_reason text not null check (char_length(grant_reason) between 1 and 240),
  granted_at  timestamptz not null default now(),
  revoked_at  timestamptz
);
alter table public.systems_lab_grants enable row level security;
revoke all on public.systems_lab_grants from public, anon, authenticated;

create or replace function public.systems_lab_can_access(p_profile_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_allowed boolean := false;
begin
  if not (p_profile_id = auth.uid() or exists (
    select 1 from public.profiles admin_profile
    where admin_profile.id = auth.uid() and admin_profile.role = 'admin'
  )) then
    return false;
  end if;

  -- Admin preview is role-based and never needs a commercial membership. It
  -- applies to the admin's own account only, not to other profiles' rows.
  if exists (select 1 from public.profiles where id = p_profile_id and role = 'admin') then
    return true;
  end if;

  select exists (
    select 1 from public.systems_lab_grants g
    where g.profile_id = p_profile_id and g.revoked_at is null
  ) into v_allowed;
  if v_allowed then return true; end if;

  -- Dynamic lookup keeps this migration executable before v197 without
  -- turning an absent membership foundation into an application-time error.
  if to_regprocedure('public.member_has_active_membership(uuid)') is not null
     and to_regclass('public.member_subscriptions') is not null then
    execute $query$
      select public.member_has_active_membership($1)
        and exists (
          select 1 from public.capability_catalog
          where resource_key = 'systems_lab'
            and member_eligible
            and released_at is not null
            and released_at <= now()
        )
    $query$ into v_allowed using p_profile_id;
  end if;
  return coalesce(v_allowed, false);
end;
$$;
revoke all on function public.systems_lab_can_access(uuid) from public, anon;
grant execute on function public.systems_lab_can_access(uuid) to authenticated;

-- The lab progress namespace is server-authoritative and future-extensible:
-- lab-<lab-id> is used for exposure and lab-<lab-id>/<item> for guided work.
-- Other portal lesson ids remain outside this gate.
create or replace function public.is_systems_lab_progress_lesson(p_lesson_id text)
returns boolean
language sql
immutable
set search_path = public
as $$
  select coalesce(p_lesson_id ~ '^lab-[a-z0-9][a-z0-9-]*(/[^/]+)?$', false)
$$;
revoke all on function public.is_systems_lab_progress_lesson(text) from public, anon;
grant execute on function public.is_systems_lab_progress_lesson(text) to authenticated;

-- Add restrictive policies rather than removing the historical policies. This
-- preserves unrelated portal lesson semantics while intersecting all existing
-- Systems Lab reads/writes with the entitlement decision.
create policy "Systems Lab entitlement gate" on public.systems_lab_attempts
  as restrictive for all using (
    public.systems_lab_can_access(profile_id)
    or exists (select 1 from public.profiles where id = auth.uid() and role = 'admin')
  ) with check (public.systems_lab_can_access(profile_id));

create policy "Systems Lab progress entitlement gate" on public.portal_lesson_progress
  as restrictive for all using (
    not public.is_systems_lab_progress_lesson(lesson_id)
    or public.systems_lab_can_access(profile_id)
    or exists (select 1 from public.profiles where id = auth.uid() and role = 'admin')
  ) with check (
    not public.is_systems_lab_progress_lesson(lesson_id)
    or public.systems_lab_can_access(profile_id)
  );

comment on function public.systems_lab_can_access(uuid) is
  'Server-authoritative Systems Lab access: active All-Access, explicit historical purchase/admin grant; preserves progress but denies new direct reads/writes for free, expired, and revoked users.';
