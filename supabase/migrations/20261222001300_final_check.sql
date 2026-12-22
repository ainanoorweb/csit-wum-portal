-- Phase 8: speed fixes from the Supabase performance advisor. No change to who can see what.

-- Indexes for links between tables that had none.
create index if not exists announcements_section_idx   on public.announcements (section_id);
create index if not exists attendance_reg_section_idx  on public.attendance (reg_no, section_id);
create index if not exists courses_prerequisite_idx    on public.courses (prerequisite);
create index if not exists evaluation_answers_sec_idx  on public.evaluation_answers (section_id);
create index if not exists evaluation_done_sec_idx     on public.evaluation_done (section_id);
create index if not exists fyp_groups_supervisor_idx   on public.fyp_groups (supervisor_id);
create index if not exists nsct_answers_question_idx   on public.nsct_answers (question_id);
create index if not exists past_results_course_idx     on public.past_results (course_code);
create index if not exists past_results_grade_idx      on public.past_results (grade);
create index if not exists requests_section_idx        on public.requests (section_id);
create index if not exists sections_course_idx         on public.sections (course_code);
create index if not exists submissions_reg_idx         on public.submissions (reg_no);

-- Same rule as before, but the signed-in user is looked up once per query, not once per row.
drop policy if exists "own profile" on public.profiles;
create policy "own profile" on public.profiles for select to authenticated
  using (user_id = (select auth.uid()) or app.is_admin());
