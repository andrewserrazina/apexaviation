-- MEM-036 Systems Lab premium entitlement (additive; NOT APPLIED).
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

  select exists (
    select 1 from public.profiles p
    where p.id = p_profile_id
      and (p.role = 'admin' or p.checkride_prep_unlocked = true)
  ) into v_allowed;
  if v_allowed then return true; end if;

  select exists (
    select 1 from public.portal_access_purchases pap
    where pap.profile_id = p_profile_id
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
    lesson_id not in ('lab-pitot-static/guided', 'lab-o360-four-stroke/guided', 'lab-pitot-static', 'lab-o360-four-stroke')
    or public.systems_lab_can_access(profile_id)
    or exists (select 1 from public.profiles where id = auth.uid() and role = 'admin')
  ) with check (
    lesson_id not in ('lab-pitot-static/guided', 'lab-o360-four-stroke/guided', 'lab-pitot-static', 'lab-o360-four-stroke')
    or public.systems_lab_can_access(profile_id)
  );

comment on function public.systems_lab_can_access(uuid) is
  'Server-authoritative Systems Lab access: active All-Access, explicit historical purchase/admin grant; preserves progress but denies new direct reads/writes for free, expired, and revoked users.';
