-- v203: email alerts for "Ask Andrew about this question" (portal_question_discussions).
-- Additive. Apply manually, then deploy the cfi-question-alerts function and
-- schedule it (portal/supabase/functions/cfi-question-alerts/schedule.sql).

alter table public.portal_question_discussions
  add column if not exists owner_notified_at timestamptz,
  add column if not exists owner_reminded_at timestamptz,
  add column if not exists owner_overdue_at timestamptz;

-- Questions that predate this file are already in the admin inbox; do not
-- email a backlog with a 24-hour deadline they were never promised.
update public.portal_question_discussions
   set owner_notified_at = now(), owner_reminded_at = now(), owner_overdue_at = now()
 where owner_notified_at is null;

-- The v5 moderation lock only covers UPDATE, so a student could INSERT a row
-- already marked answered. It would also skip the alert. Lock both paths.
create or replace function public.lock_question_discussion_alerts()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null
     or exists (select 1 from public.profiles where id = auth.uid() and role = 'admin') then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.status := 'open';
    new.answer := null;
    new.answered_at := null;
    new.created_at := now();
    new.owner_notified_at := null;
    new.owner_reminded_at := null;
    new.owner_overdue_at := null;
  else
    new.created_at := old.created_at;
    new.owner_notified_at := old.owner_notified_at;
    new.owner_reminded_at := old.owner_reminded_at;
    new.owner_overdue_at := old.owner_overdue_at;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_lock_question_discussion_alerts on public.portal_question_discussions;
create trigger trg_lock_question_discussion_alerts
  before insert or update on public.portal_question_discussions
  for each row execute procedure public.lock_question_discussion_alerts();

-- Chat follow-ups are private to the student. DPE question answers stay a shared FAQ.
drop policy if exists "Any authenticated user can view answered discussions (FAQ)" on public.portal_question_discussions;
create policy "Any authenticated user can view answered discussions (FAQ)"
  on public.portal_question_discussions for select to authenticated
  using (status = 'answered' and question_id <> 'ask_andrew');
