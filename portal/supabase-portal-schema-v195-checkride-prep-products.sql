-- V195: multi-certificate Checkride Prep (Private, Instrument, Commercial ASEL).
--
-- Applied to production 2026-12-23 as migration 20261223015721 (see
-- docs/checkride-prep/DEPLOYMENT_PLAN.md).
--
-- Isolation by construction: new and revised content lives in new tables
-- that no existing function, page or app reads. Nothing here inserts into
-- dpe_questions, changes profiles.checkride_prep_unlocked, or writes
-- portal_access_purchases.
--
-- Also closes one existing exposure: get_daily_question() accepted any
-- p_exam_type and is executable by anon, so it returned rows (with model
-- answers) from the unreleased instrument bank.

-- ─── Products ──────────────────────────────────────────────────────────
create table if not exists public.checkride_products (
  certificate_key text primary key
    check (certificate_key in ('private_airplane', 'instrument_airplane', 'commercial_asel')),
  title text not null,
  acs_document text not null,
  item_prefix text not null unique,
  is_public boolean not null default false,
  created_at timestamptz not null default now()
);

insert into public.checkride_products (certificate_key, title, acs_document, item_prefix) values
  ('private_airplane', 'Private Pilot Checkride Prep', 'FAA-S-ACS-6C', 'PPL'),
  ('instrument_airplane', 'Instrument Rating Checkride Prep', 'FAA-S-ACS-8C', 'IRA'),
  ('commercial_asel', 'Commercial Pilot Checkride Prep (ASEL)', 'FAA-S-ACS-7B', 'CAS')
on conflict (certificate_key) do nothing;

-- ─── Versioned content with review states ──────────────────────────────
create table if not exists public.checkride_content_items (
  id uuid primary key default gen_random_uuid(),
  certificate_key text not null references public.checkride_products(certificate_key),
  collection text not null check (collection in
    ('questions', 'scenarios', 'oral_flows', 'quick_reference', 'binder', 'readiness', 'study_recommendations')),
  item_key text not null,
  version integer not null check (version >= 1),
  status text not null default 'draft'
    check (status in ('draft', 'in_review', 'changes_requested', 'approved', 'retired')),
  body jsonb not null,
  acs_codes text[] not null default '{}',
  content_hash text not null,
  created_at timestamptz not null default now(),
  reviewed_by uuid references public.profiles(id),
  reviewed_at timestamptz,
  review_notes text,
  unique (item_key, version)
);

create unique index if not exists checkride_content_one_approved_per_key
  on public.checkride_content_items (item_key) where status = 'approved';
create index if not exists checkride_content_by_cert_status
  on public.checkride_content_items (certificate_key, status, collection);

create table if not exists public.checkride_content_review_events (
  id bigint generated always as identity primary key,
  item_id uuid not null references public.checkride_content_items(id),
  from_status text not null,
  to_status text not null,
  actor_id uuid not null references public.profiles(id),
  notes text,
  created_at timestamptz not null default now()
);
create index if not exists checkride_review_events_item on public.checkride_content_review_events (item_id);

-- New rows are always drafts, their key must belong to their certificate,
-- and the authored text of a version never changes: edits are new versions.
create or replace function public.checkride_content_guard()
returns trigger language plpgsql set search_path = public as $$
declare
  v_prefix text;
begin
  if tg_op = 'INSERT' then
    select item_prefix into v_prefix from public.checkride_products where certificate_key = new.certificate_key;
    if new.item_key not like v_prefix || '-%' then
      raise exception 'item_key % does not belong to %', new.item_key, new.certificate_key;
    end if;
    new.status := 'draft';
    new.reviewed_by := null;
    new.reviewed_at := null;
    new.review_notes := null;
    return new;
  end if;
  if tg_op = 'DELETE' then
    if old.status <> 'draft' then
      raise exception 'Only never-reviewed drafts may be deleted';
    end if;
    return old;
  end if;
  if new.certificate_key is distinct from old.certificate_key
     or new.collection is distinct from old.collection
     or new.item_key is distinct from old.item_key
     or new.version is distinct from old.version
     or new.body is distinct from old.body
     or new.acs_codes is distinct from old.acs_codes
     or new.content_hash is distinct from old.content_hash then
    raise exception 'Content versions are immutable; insert a new version';
  end if;
  if (new.status is distinct from old.status
      or new.reviewed_by is distinct from old.reviewed_by
      or new.reviewed_at is distinct from old.reviewed_at
      or new.review_notes is distinct from old.review_notes)
     and coalesce(current_setting('checkride.review', true), '') <> 'on' then
    raise exception 'Review state changes only through review_checkride_content()';
  end if;
  return new;
end;
$$;

drop trigger if exists checkride_content_guard_trigger on public.checkride_content_items;
create trigger checkride_content_guard_trigger
  before insert or update or delete on public.checkride_content_items
  for each row execute function public.checkride_content_guard();

create or replace function public.review_checkride_content(p_item_id uuid, p_decision text, p_notes text default null)
returns public.checkride_content_items
language plpgsql security definer set search_path = public as $$
declare
  v_item public.checkride_content_items;
  v_from text;
  v_old record;
begin
  if auth.uid() is null or not public.is_admin(auth.uid()) then
    raise exception 'Only an admin may review checkride content';
  end if;

  select * into v_item from public.checkride_content_items where id = p_item_id for update;
  if not found then
    raise exception 'Content item not found';
  end if;
  v_from := v_item.status;

  if not (
    (p_decision = 'in_review' and v_from in ('draft', 'changes_requested'))
    or (p_decision in ('approved', 'changes_requested') and v_from = 'in_review')
    or (p_decision = 'retired' and v_from = 'approved')
  ) then
    raise exception 'Cannot move content from % to %', v_from, p_decision;
  end if;
  if p_decision = 'changes_requested' and coalesce(btrim(p_notes), '') = '' then
    raise exception 'Notes are required when requesting changes';
  end if;

  perform set_config('checkride.review', 'on', true);

  if p_decision = 'approved' then
    for v_old in
      select id from public.checkride_content_items
      where item_key = v_item.item_key and status = 'approved' and id <> p_item_id
      for update
    loop
      update public.checkride_content_items set status = 'retired' where id = v_old.id;
      insert into public.checkride_content_review_events (item_id, from_status, to_status, actor_id, notes)
      values (v_old.id, 'approved', 'retired', auth.uid(), 'Superseded by version ' || v_item.version);
    end loop;
  end if;

  update public.checkride_content_items
  set status = p_decision, reviewed_by = auth.uid(), reviewed_at = now(), review_notes = p_notes
  where id = p_item_id
  returning * into v_item;

  insert into public.checkride_content_review_events (item_id, from_status, to_status, actor_id, notes)
  values (p_item_id, v_from, p_decision, auth.uid(), p_notes);

  perform set_config('checkride.review', 'off', true);
  return v_item;
end;
$$;

-- ─── Entitlements ──────────────────────────────────────────────────────
-- Private Pilot keeps its existing, unchanged rule. Rows here can only
-- grant the new products, so there is one source of truth per product.
create table if not exists public.checkride_entitlements (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  certificate_key text not null references public.checkride_products(certificate_key)
    check (certificate_key <> 'private_airplane'),
  source text not null check (source in ('stripe', 'apple', 'admin_grant')),
  source_ref text,
  granted_at timestamptz not null default now(),
  revoked_at timestamptz
);
create unique index if not exists checkride_entitlements_one_active
  on public.checkride_entitlements (profile_id, certificate_key, source) where revoked_at is null;
create index if not exists checkride_entitlements_profile on public.checkride_entitlements (profile_id);

create or replace function public.has_checkride_prep_access(p_certificate_key text)
returns boolean language sql stable security definer set search_path = public as $$
  select case
    when auth.uid() is null then false
    when p_certificate_key = 'private_airplane' then
      coalesce((select checkride_prep_unlocked from public.profiles where id = auth.uid()), false)
      or exists (select 1 from public.portal_access_purchases where profile_id = auth.uid())
    else exists (
      select 1 from public.checkride_entitlements
      where profile_id = auth.uid() and certificate_key = p_certificate_key and revoked_at is null
    )
  end
$$;

-- Student data access: entitled and released, or an admin previewing.
create or replace function public.can_use_checkride_prep(p_certificate_key text)
returns boolean language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and (
    public.is_admin(auth.uid())
    or (
      coalesce((select is_public from public.checkride_products where certificate_key = p_certificate_key), false)
      and public.has_checkride_prep_access(p_certificate_key)
    )
  )
$$;

-- ─── Per-certificate student records ───────────────────────────────────
create table if not exists public.checkride_item_progress (
  profile_id uuid not null references public.profiles(id) on delete cascade,
  certificate_key text not null references public.checkride_products(certificate_key),
  item_key text not null,
  self_rating text not null check (self_rating in ('needs_work', 'partial', 'confident')),
  times_practiced integer not null default 1 check (times_practiced >= 1),
  updated_at timestamptz not null default now(),
  primary key (profile_id, certificate_key, item_key),
  check (item_key like case certificate_key
    when 'private_airplane' then 'PPL-%'
    when 'instrument_airplane' then 'IRA-%'
    else 'CAS-%' end)
);

create table if not exists public.checkride_binder_entries (
  profile_id uuid not null references public.profiles(id) on delete cascade,
  certificate_key text not null references public.checkride_products(certificate_key),
  section_key text not null,
  entry_key text not null,
  value text not null default '' check (length(value) <= 4000),
  updated_at timestamptz not null default now(),
  primary key (profile_id, certificate_key, section_key, entry_key),
  check (section_key like case certificate_key
    when 'private_airplane' then 'PPL-B-%'
    when 'instrument_airplane' then 'IRA-B-%'
    else 'CAS-B-%' end)
);

create table if not exists public.checkride_oral_sessions (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  certificate_key text not null references public.checkride_products(certificate_key),
  flow_key text,
  status text not null default 'in_progress' check (status in ('in_progress', 'completed')),
  transcript jsonb not null default '[]'::jsonb,
  questions_asked integer not null default 0,
  debrief jsonb,
  created_at timestamptz not null default now(),
  ended_at timestamptz
);
create index if not exists checkride_oral_sessions_profile
  on public.checkride_oral_sessions (profile_id, certificate_key, created_at desc);

-- ─── RLS and grants ────────────────────────────────────────────────────
alter table public.checkride_products enable row level security;
alter table public.checkride_content_items enable row level security;
alter table public.checkride_content_review_events enable row level security;
alter table public.checkride_entitlements enable row level security;
alter table public.checkride_item_progress enable row level security;
alter table public.checkride_binder_entries enable row level security;
alter table public.checkride_oral_sessions enable row level security;

revoke all on public.checkride_products, public.checkride_content_items,
  public.checkride_content_review_events, public.checkride_entitlements,
  public.checkride_item_progress, public.checkride_binder_entries,
  public.checkride_oral_sessions from anon, authenticated;

grant select on public.checkride_products to authenticated;
-- Students never read content rows directly; the Edge Function serves
-- approved content with the service role. These grants are for admin review.
grant select on public.checkride_content_items, public.checkride_content_review_events to authenticated;
grant select on public.checkride_entitlements to authenticated;
grant select, insert, update, delete on public.checkride_item_progress, public.checkride_binder_entries to authenticated;
grant select on public.checkride_oral_sessions to authenticated;

drop policy if exists "Signed-in users see the product catalog" on public.checkride_products;
create policy "Signed-in users see the product catalog" on public.checkride_products
  for select to authenticated using (is_public or public.is_admin(auth.uid()));

drop policy if exists "Admins review content" on public.checkride_content_items;
create policy "Admins review content" on public.checkride_content_items
  for select to authenticated using (public.is_admin(auth.uid()));

drop policy if exists "Admins see review history" on public.checkride_content_review_events;
create policy "Admins see review history" on public.checkride_content_review_events
  for select to authenticated using (public.is_admin(auth.uid()));

drop policy if exists "Users see their own checkride entitlements" on public.checkride_entitlements;
create policy "Users see their own checkride entitlements" on public.checkride_entitlements
  for select to authenticated using (profile_id = auth.uid() or public.is_admin(auth.uid()));

drop policy if exists "Users manage their own checkride progress" on public.checkride_item_progress;
create policy "Users manage their own checkride progress" on public.checkride_item_progress
  for all to authenticated
  using (profile_id = auth.uid() and public.can_use_checkride_prep(certificate_key))
  with check (profile_id = auth.uid() and public.can_use_checkride_prep(certificate_key));

drop policy if exists "Users manage their own checkride binder entries" on public.checkride_binder_entries;
create policy "Users manage their own checkride binder entries" on public.checkride_binder_entries
  for all to authenticated
  using (profile_id = auth.uid() and public.can_use_checkride_prep(certificate_key))
  with check (profile_id = auth.uid() and public.can_use_checkride_prep(certificate_key));

drop policy if exists "Users read their own checkride oral sessions" on public.checkride_oral_sessions;
create policy "Users read their own checkride oral sessions" on public.checkride_oral_sessions
  for select to authenticated
  using (profile_id = auth.uid() and public.can_use_checkride_prep(certificate_key));

-- Supabase grants EXECUTE on new functions to anon and authenticated
-- directly, so "from public" alone is not enough.
revoke all on function public.checkride_content_guard() from public, anon, authenticated;
revoke all on function public.review_checkride_content(uuid, text, text) from public, anon, authenticated;
revoke all on function public.has_checkride_prep_access(text) from public, anon, authenticated;
revoke all on function public.can_use_checkride_prep(text) from public, anon, authenticated;
grant execute on function public.review_checkride_content(uuid, text, text) to authenticated;
grant execute on function public.has_checkride_prep_access(text) to authenticated;
grant execute on function public.can_use_checkride_prep(text) to authenticated;

-- ─── Close the daily-question exposure ─────────────────────────────────
-- Same signature, grants and Private Pilot behaviour; any other
-- p_exam_type now returns no rows.
create or replace function public.get_daily_question(p_exam_type text default 'private_pilot')
returns table (id text, question text, model_answer text, dpe_evaluating text,
               real_world_application text, category text, category_label text)
language sql stable security definer set search_path = public as $$
  select
    q.id, q.question, q.model_answer, q.dpe_evaluating, q.real_world_application,
    q.category, c.label as category_label
  from public.dpe_questions q
  join public.dpe_categories c on c.id = q.category
  where p_exam_type = 'private_pilot' and q.exam_type = 'private_pilot'
  order by q.sort_order
  offset (
    extract(doy from now())::int
    % greatest((select count(*) from public.dpe_questions where exam_type = 'private_pilot'), 1)
  )
  limit 1;
$$;
