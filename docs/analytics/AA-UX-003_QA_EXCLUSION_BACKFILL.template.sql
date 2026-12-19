-- AA-UX-003: backfill template for public.analytics_excluded_profiles (v188).
--
-- OWNER-CONFIRMED IDS ONLY. Nobody may guess which accounts are test
-- accounts. The owner fills in the list below privately (it is NOT to be
-- committed with real ids), runs it in the SQL editor, and keeps the
-- filled-in copy out of git. The guard refuses to run while placeholders
-- remain, and every id must already exist as a profile.
--
-- Staff roles (admin, instructor, office_manager) are excluded
-- automatically by analytics_is_excluded(); list only STUDENT-role accounts
-- used for QA, demos or family testing.
--
-- reason: 'owner' | 'staff' | 'qa_test' | 'demo' | 'family_test' | 'other'

begin;

create temporary table pending_exclusions (profile_id uuid primary key, reason text not null, note text) on commit drop;

insert into pending_exclusions (profile_id, reason, note) values
  ('REPLACE-WITH-CONFIRMED-PROFILE-ID'::text::uuid, 'qa_test', 'REPLACE: short non-identifying note')
;

do $$
declare missing int;
begin
  select count(*) into missing from pending_exclusions pe
  where not exists (select 1 from public.profiles p where p.id = pe.profile_id);
  if missing > 0 then
    raise exception 'Refusing: % id(s) are not existing profiles', missing;
  end if;
  if exists (select 1 from pending_exclusions where note like 'REPLACE%') then
    raise exception 'Refusing: placeholder rows remain';
  end if;
end $$;

insert into public.analytics_excluded_profiles (profile_id, reason, note, added_by)
select profile_id, reason, note, null from pending_exclusions
on conflict (profile_id) do update set reason = excluded.reason, note = excluded.note;

-- Aggregate confirmation only.
select reason, count(*) from public.analytics_excluded_profiles group by 1 order by 1;

commit;
