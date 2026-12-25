-- V196: APEX-ACS-002 integrated ACS learning (practice evidence, bookmarks,
-- knowledge-test deficiencies, instructor assessments, element guides).
--
-- STATUS: NOT APPLIED. Do not apply to production without owner approval
-- (docs/acs-002/DATABASE_AND_RECOVERY.md). Identifier check, 2026-12-22:
-- V190-V193 reserved by PR #414, V194 and V195 applied; no branch or open
-- PR claims V196.
--
-- Depends on V195 (checkride_products, checkride_content_items,
-- can_use_checkride_prep) and the existing is_admin(uuid) / is_staff().
--
-- Additive only. No existing table, policy, function, entitlement or
-- student record is altered, except that checkride_content_items gains one
-- allowed collection value ('element_guides'); every existing row remains
-- valid. Student data access uses the same rule as V195: released and
-- entitled, or an admin previewing. While every product is unreleased
-- (is_public = false) only admins can write or read these records.

begin;

-- ─── Element guides: original Apex instruction per ACS element ─────────
-- Stored as ordinary versioned checkride content, so they get the existing
-- draft -> in_review -> approved workflow and draft isolation for free.
alter table public.checkride_content_items
  drop constraint if exists checkride_content_items_collection_check;
alter table public.checkride_content_items
  add constraint checkride_content_items_collection_check check (collection in
    ('questions', 'scenarios', 'oral_flows', 'quick_reference', 'binder', 'readiness',
     'study_recommendations', 'element_guides'));

-- Item keys and ACS codes must belong to the certificate's own prefixes.
create or replace function public.acs_item_prefix(p_certificate_key text)
returns text language sql immutable set search_path = public as $$
  select case p_certificate_key
    when 'private_airplane' then 'PPL-'
    when 'instrument_airplane' then 'IRA-'
    when 'commercial_asel' then 'CAS-'
  end
$$;

create or replace function public.acs_code_prefix(p_certificate_key text)
returns text language sql immutable set search_path = public as $$
  select case p_certificate_key
    when 'private_airplane' then 'PA.'
    when 'instrument_airplane' then 'IR.'
    when 'commercial_asel' then 'CA.'
  end
$$;

-- ─── Practice attempts (append-only evidence) ──────────────────────────
-- Outcomes are the student's own grading against the model answer or
-- strong response. They are labelled self-graded everywhere they appear.
create table if not exists public.acs_practice_attempts (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  certificate_key text not null references public.checkride_products(certificate_key),
  item_key text not null,
  item_version integer check (item_version is null or item_version >= 1),
  collection text not null check (collection in ('questions', 'scenarios', 'oral_flows')),
  acs_codes text[] not null check (cardinality(acs_codes) between 1 and 20),
  outcome text not null check (outcome in ('correct', 'partial', 'incorrect')),
  confidence smallint check (confidence is null or confidence between 1 and 3),
  session_id text check (session_id is null or length(session_id) <= 64),
  created_at timestamptz not null default now(),
  check (item_key like public.acs_item_prefix(certificate_key) || '%'),
  check (acs_codes[1] like public.acs_code_prefix(certificate_key) || '%')
);
create index if not exists acs_practice_attempts_profile
  on public.acs_practice_attempts (profile_id, certificate_key, created_at desc);

-- ─── Bookmarks / review queue ──────────────────────────────────────────
create table if not exists public.acs_bookmarks (
  profile_id uuid not null references public.profiles(id) on delete cascade,
  certificate_key text not null references public.checkride_products(certificate_key),
  target_type text not null check (target_type in ('element', 'item')),
  target_key text not null check (length(target_key) <= 64),
  created_at timestamptz not null default now(),
  primary key (profile_id, certificate_key, target_type, target_key),
  check (
    (target_type = 'element' and target_key like public.acs_code_prefix(certificate_key) || '%')
    or (target_type = 'item' and target_key like public.acs_item_prefix(certificate_key) || '%')
  )
);

-- ─── Knowledge test deficiency codes and self-reported remediation ─────
create table if not exists public.acs_deficiency_entries (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  certificate_key text not null references public.checkride_products(certificate_key),
  acs_document text not null check (length(acs_document) <= 32),
  raw_code text not null check (length(raw_code) between 1 and 32),
  element_code text check (element_code is null or element_code like public.acs_code_prefix(certificate_key) || '%'),
  resolution_status text not null check (resolution_status in
    ('resolved', 'resolved_parent', 'task_level', 'other_publication', 'not_in_publication',
     'legacy_format', 'outside_program_scope', 'unknown_publication', 'invalid')),
  remediation_status text not null default 'open'
    check (remediation_status in ('open', 'studying', 'self_reported_complete')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((resolution_status in ('resolved', 'resolved_parent')) = (element_code is not null))
);
create unique index if not exists acs_deficiency_entries_unique
  on public.acs_deficiency_entries (profile_id, certificate_key, upper(raw_code));

-- ─── Instructor-observed assessments ───────────────────────────────────
-- Written only by staff (admin or instructor). A student can read their own
-- but never write one, so self-assessment cannot become instructor evidence.
create table if not exists public.acs_instructor_assessments (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles(id) on delete cascade,
  certificate_key text not null references public.checkride_products(certificate_key),
  acs_document text not null check (length(acs_document) <= 32),
  element_code text not null check (element_code like public.acs_code_prefix(certificate_key) || '%'),
  result text not null check (result in ('proficient', 'not_yet')),
  method text not null check (method in ('flight', 'simulator', 'ground_scenario', 'oral', 'document_review')),
  notes text check (notes is null or length(notes) <= 2000),
  assessor_id uuid not null references public.profiles(id),
  assessed_at timestamptz not null default now(),
  check (assessor_id <> student_id)
);
create index if not exists acs_instructor_assessments_student
  on public.acs_instructor_assessments (student_id, certificate_key, element_code, assessed_at desc);

-- Assessor and time are set by the database, never by the client.
create or replace function public.acs_instructor_assessment_guard()
returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.assessor_id := auth.uid();
    new.assessed_at := now();
    return new;
  end if;
  raise exception 'Instructor assessments are append-only; record a new assessment instead';
end;
$$;
drop trigger if exists acs_instructor_assessment_guard_trigger on public.acs_instructor_assessments;
create trigger acs_instructor_assessment_guard_trigger
  before insert or update on public.acs_instructor_assessments
  for each row execute function public.acs_instructor_assessment_guard();

create or replace function public.acs_touch_updated_at()
returns trigger language plpgsql set search_path = public as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
drop trigger if exists acs_deficiency_touch on public.acs_deficiency_entries;
create trigger acs_deficiency_touch before update on public.acs_deficiency_entries
  for each row execute function public.acs_touch_updated_at();

-- ─── RLS and grants ────────────────────────────────────────────────────
alter table public.acs_practice_attempts enable row level security;
alter table public.acs_bookmarks enable row level security;
alter table public.acs_deficiency_entries enable row level security;
alter table public.acs_instructor_assessments enable row level security;

revoke all on public.acs_practice_attempts, public.acs_bookmarks,
  public.acs_deficiency_entries, public.acs_instructor_assessments from anon, authenticated;

-- Attempts are append-only for students: no update; delete only own.
grant select, insert, delete on public.acs_practice_attempts to authenticated;
grant select, insert, delete on public.acs_bookmarks to authenticated;
grant select, insert, update, delete on public.acs_deficiency_entries to authenticated;
grant select, insert on public.acs_instructor_assessments to authenticated;

drop policy if exists "Own ACS practice attempts" on public.acs_practice_attempts;
create policy "Own ACS practice attempts" on public.acs_practice_attempts
  for all to authenticated
  using (profile_id = auth.uid() and public.can_use_checkride_prep(certificate_key))
  with check (profile_id = auth.uid() and public.can_use_checkride_prep(certificate_key));

drop policy if exists "Own ACS bookmarks" on public.acs_bookmarks;
create policy "Own ACS bookmarks" on public.acs_bookmarks
  for all to authenticated
  using (profile_id = auth.uid() and public.can_use_checkride_prep(certificate_key))
  with check (profile_id = auth.uid() and public.can_use_checkride_prep(certificate_key));

drop policy if exists "Own ACS deficiency entries" on public.acs_deficiency_entries;
create policy "Own ACS deficiency entries" on public.acs_deficiency_entries
  for all to authenticated
  using (profile_id = auth.uid() and public.can_use_checkride_prep(certificate_key))
  with check (profile_id = auth.uid() and public.can_use_checkride_prep(certificate_key));

drop policy if exists "Students read own instructor assessments" on public.acs_instructor_assessments;
create policy "Students read own instructor assessments" on public.acs_instructor_assessments
  for select to authenticated
  using ((student_id = auth.uid() and public.can_use_checkride_prep(certificate_key)) or public.is_staff());

drop policy if exists "Staff record instructor assessments" on public.acs_instructor_assessments;
create policy "Staff record instructor assessments" on public.acs_instructor_assessments
  for insert to authenticated
  with check (public.is_staff() and student_id <> auth.uid());

revoke all on function public.acs_item_prefix(text) from public, anon, authenticated;
revoke all on function public.acs_code_prefix(text) from public, anon, authenticated;
revoke all on function public.acs_instructor_assessment_guard() from public, anon, authenticated;
revoke all on function public.acs_touch_updated_at() from public, anon, authenticated;
-- Check constraints run as the writing role, so the prefix helpers must be executable.
grant execute on function public.acs_item_prefix(text) to authenticated;
grant execute on function public.acs_code_prefix(text) to authenticated;

commit;
