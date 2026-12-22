-- Class average per assessment, for the student "My courses" page.
-- Students can't read each other's marks, so this returns only the average and the count,
-- only for a class the caller is enrolled in or teaches (or any class for an admin),
-- and only when at least 3 students have marks, so one student's mark can't be worked out.

create or replace function public.class_averages(p_section text)
returns table (assessment_id text, average numeric, marked integer)
language sql stable security definer set search_path = '' as $$
  select m.assessment_id, round(avg(m.obtained), 2), count(*)::int
  from public.marks m
  join public.assessments a on a.assessment_id = m.assessment_id
  where a.section_id = p_section
    and (app.enrolled(p_section) or app.teaches(p_section) or app.is_admin())
  group by m.assessment_id
  having count(*) >= 3
$$;

revoke all on function public.class_averages(text) from public, anon;
grant execute on function public.class_averages(text) to authenticated;
