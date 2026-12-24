-- Applied to production 2026-12-23 with owner approval.
-- get_challenge_day_questions(): the free 7-day challenge preview.
-- Cap it to what the portal asks for (3 per challenge category), and require a
create or replace function public.get_challenge_day_questions(p_category text, p_limit int default 3)
returns table (id text, question text, model_answer text, dpe_evaluating text,
  real_world_application text, category text, category_label text)
language sql
security definer
set search_path = public
stable
as $$
  select q.id, q.question, q.model_answer, q.dpe_evaluating, q.real_world_application,
    q.category, c.label as category_label
  from public.dpe_questions q
  join public.dpe_categories c on c.id = q.category
  where q.exam_type = 'private_pilot' and q.category = p_category
    and p_category in ('eligibility', 'airworthiness', 'weather', 'airspace', 'performance', 'emergency')
  order by q.sort_order
  limit least(greatest(coalesce(p_limit, 3), 1), 3);
$$;

revoke all on function public.get_challenge_day_questions(text, int) from public, anon;
grant execute on function public.get_challenge_day_questions(text, int) to authenticated;
