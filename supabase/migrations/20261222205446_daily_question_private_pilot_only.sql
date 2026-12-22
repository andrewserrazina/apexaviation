-- Applied to production 2026-12-22 (stage 0 of the checkride prep plan).
-- get_daily_question() accepted any p_exam_type and is executable by anon, so
-- it returned rows from the unreleased instrument bank. Same signature, grants
-- and Private Pilot behaviour; any other p_exam_type returns no rows.
-- V195 repeats this statement, which is safe.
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
