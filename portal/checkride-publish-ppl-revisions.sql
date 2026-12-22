-- Copies instructor-APPROVED Private Pilot revisions onto the live question
-- bank, keeping question ids so student progress still applies.
--
-- NOT PART OF ANY MIGRATION. Run by the owner, after V194, when approved
-- revisions should reach current customers. Safe to re-run.
begin;

create table if not exists public.dpe_question_revision_backup (
  id bigint generated always as identity primary key,
  question_id text not null,
  replaced_at timestamptz not null default now(),
  applied_item_id uuid not null unique,
  previous jsonb not null
);
alter table public.dpe_question_revision_backup enable row level security;
revoke all on public.dpe_question_revision_backup from anon, authenticated;

with approved as (
  select id as item_id, body, acs_codes, body->>'revises' as question_id
  from public.checkride_content_items
  where certificate_key = 'private_airplane' and collection = 'questions'
    and status = 'approved' and body ? 'revises'
),
backed_up as (
  insert into public.dpe_question_revision_backup (question_id, applied_item_id, previous)
  select q.id, a.item_id, to_jsonb(q)
  from approved a
  join public.dpe_questions q on q.id = a.question_id and q.exam_type = 'private_pilot'
  on conflict (applied_item_id) do nothing
  returning applied_item_id
)
update public.dpe_questions q set
  question = a.body->>'question',
  model_answer = a.body->>'model_answer',
  common_mistakes = (select string_agg(m, ' ') from jsonb_array_elements_text(a.body->'common_mistakes') m),
  dpe_evaluating = a.body->>'dpe_evaluating',
  real_world_application = a.body->>'real_world',
  acs_reference = 'FAA-S-ACS-6C: ' || array_to_string(a.acs_codes, ', ')
from approved a
join backed_up b on b.applied_item_id = a.item_id
where q.id = a.question_id and q.exam_type = 'private_pilot';

commit;
