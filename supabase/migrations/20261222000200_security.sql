-- Row level security: every table. Helpers run as the table owner so policies don't recurse.
-- Students see only their own rows; teachers only their own sections and advisees; admins everything.

create or replace function app.uid() returns uuid
language sql stable as $$ select auth.uid() $$;

create or replace function app.my_profile() returns public.profiles
language sql stable security definer set search_path = '' as $$
  select p.* from public.profiles p where p.user_id = auth.uid() and p.active
$$;

create or replace function app.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select p.role = 'admin' from public.profiles p where p.user_id = auth.uid() and p.active), false)
$$;

create or replace function app.my_reg_no() returns text
language sql stable security definer set search_path = '' as $$
  select p.reg_no from public.profiles p where p.user_id = auth.uid() and p.active and p.role = 'student'
$$;

create or replace function app.my_employee_id() returns text
language sql stable security definer set search_path = '' as $$
  select p.employee_id from public.profiles p where p.user_id = auth.uid() and p.active and p.role = 'teacher'
$$;

create or replace function app.teaches(sec text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.sections s where s.section_id = sec and s.teacher_id = app.my_employee_id())
$$;

create or replace function app.enrolled(sec text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.enrolments e where e.section_id = sec and e.reg_no = app.my_reg_no())
$$;

-- a teacher may see a student who is in one of their classes or is their advisee
create or replace function app.can_see_student(r text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.students s where s.reg_no = r and s.advisor_id = app.my_employee_id())
      or exists (select 1 from public.enrolments e join public.sections s using (section_id)
                 where e.reg_no = r and s.teacher_id = app.my_employee_id())
$$;

create or replace function app.advises(r text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.students s where s.reg_no = r and s.advisor_id = app.my_employee_id())
$$;

create or replace function app.section_of_assessment(a text) returns text
language sql stable security definer set search_path = '' as $$
  select section_id from public.assessments where assessment_id = a
$$;

revoke all on schema app from public;
grant usage on schema app to authenticated;
grant execute on all functions in schema app to authenticated;

-- No public access at all: the anon role gets nothing.
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;

-- Turn RLS on for every table. The API roles (anon, authenticated) are always subject to it.
do $$
declare t text;
begin
  foreach t in array array['settings','grading','teachers','students','profiles','courses','sections','enrolments',
    'timetable','attendance','assessments','marks','past_results','fees','materials','announcements',
    'nsct_questions','submissions','requests','audit_log'] loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- ---------------------------------------------------------------- shared reference data
create policy "signed-in users read settings" on public.settings for select to authenticated using (true);
create policy "admins manage settings" on public.settings for all to authenticated using (app.is_admin()) with check (app.is_admin());

create policy "signed-in users read grading" on public.grading for select to authenticated using (true);
create policy "admins manage grading" on public.grading for all to authenticated using (app.is_admin()) with check (app.is_admin());

create policy "signed-in users read courses" on public.courses for select to authenticated using (true);
create policy "admins manage courses" on public.courses for all to authenticated using (app.is_admin()) with check (app.is_admin());

-- teacher directory (name, office, office hours) is visible to everyone signed in
create policy "signed-in users read teachers" on public.teachers for select to authenticated using (true);
create policy "admins manage teachers" on public.teachers for all to authenticated using (app.is_admin()) with check (app.is_admin());

create policy "signed-in users read nsct questions" on public.nsct_questions for select to authenticated using (true);
create policy "admins manage nsct questions" on public.nsct_questions for all to authenticated using (app.is_admin()) with check (app.is_admin());

-- ---------------------------------------------------------------- people
create policy "own profile" on public.profiles for select to authenticated using (user_id = auth.uid() or app.is_admin());
create policy "admins manage profiles" on public.profiles for all to authenticated using (app.is_admin()) with check (app.is_admin());

create policy "read students" on public.students for select to authenticated
  using (reg_no = app.my_reg_no() or app.can_see_student(reg_no) or app.is_admin());
create policy "admins manage students" on public.students for all to authenticated using (app.is_admin()) with check (app.is_admin());

-- ---------------------------------------------------------------- classes
create policy "read sections" on public.sections for select to authenticated
  using (app.enrolled(section_id) or teacher_id = app.my_employee_id() or app.is_admin());
create policy "admins manage sections" on public.sections for all to authenticated using (app.is_admin()) with check (app.is_admin());
-- a teacher may only move their own sheet to 'submitted' (checked column by column in 0300)
create policy "teachers submit own sheet" on public.sections for update to authenticated
  using (teacher_id = app.my_employee_id()) with check (teacher_id = app.my_employee_id());

create policy "read enrolments" on public.enrolments for select to authenticated
  using (reg_no = app.my_reg_no() or app.teaches(section_id) or app.is_admin());
create policy "admins manage enrolments" on public.enrolments for all to authenticated using (app.is_admin()) with check (app.is_admin());

create policy "read timetable" on public.timetable for select to authenticated
  using (app.enrolled(section_id) or app.teaches(section_id) or app.is_admin());
create policy "admins manage timetable" on public.timetable for all to authenticated using (app.is_admin()) with check (app.is_admin());

-- ---------------------------------------------------------------- attendance
create policy "read attendance" on public.attendance for select to authenticated
  using (reg_no = app.my_reg_no() or app.teaches(section_id) or app.is_admin());
create policy "teachers mark own classes" on public.attendance for insert to authenticated
  with check (app.teaches(section_id) or app.is_admin());
create policy "teachers change own classes" on public.attendance for update to authenticated
  using (app.teaches(section_id) or app.is_admin()) with check (app.teaches(section_id) or app.is_admin());
create policy "admins delete attendance" on public.attendance for delete to authenticated using (app.is_admin());

-- ---------------------------------------------------------------- assessments and marks
create policy "read assessments" on public.assessments for select to authenticated
  using (app.enrolled(section_id) or app.teaches(section_id) or app.is_admin());
create policy "teachers manage own assessments" on public.assessments for all to authenticated
  using (app.teaches(section_id) or app.is_admin()) with check (app.teaches(section_id) or app.is_admin());

create policy "read marks" on public.marks for select to authenticated
  using (reg_no = app.my_reg_no() or app.teaches(app.section_of_assessment(assessment_id)) or app.is_admin());
create policy "teachers manage own marks" on public.marks for all to authenticated
  using (app.teaches(app.section_of_assessment(assessment_id)) or app.is_admin())
  with check (app.teaches(app.section_of_assessment(assessment_id)) or app.is_admin());

-- ---------------------------------------------------------------- results, fees
create policy "read past results" on public.past_results for select to authenticated
  using (reg_no = app.my_reg_no() or app.advises(reg_no) or app.is_admin());
create policy "admins manage past results" on public.past_results for all to authenticated using (app.is_admin()) with check (app.is_admin());

create policy "read own fees" on public.fees for select to authenticated using (reg_no = app.my_reg_no() or app.is_admin());
create policy "admins manage fees" on public.fees for all to authenticated using (app.is_admin()) with check (app.is_admin());

-- ---------------------------------------------------------------- materials, notices
create policy "read materials" on public.materials for select to authenticated
  using (app.enrolled(section_id) or app.teaches(section_id) or app.is_admin());
create policy "teachers manage own materials" on public.materials for all to authenticated
  using (app.teaches(section_id) or app.is_admin()) with check (app.teaches(section_id) or app.is_admin());

create policy "read notices" on public.announcements for select to authenticated
  using (section_id is null or app.enrolled(section_id) or app.teaches(section_id) or app.is_admin());
create policy "teachers post to own classes" on public.announcements for insert to authenticated
  with check ((section_id is not null and app.teaches(section_id) and posted_by = app.my_employee_id()) or app.is_admin());
create policy "teachers edit own notices" on public.announcements for update to authenticated
  using ((posted_by = app.my_employee_id() and app.teaches(section_id)) or app.is_admin())
  with check ((posted_by = app.my_employee_id() and app.teaches(section_id)) or app.is_admin());
create policy "delete notices" on public.announcements for delete to authenticated
  using ((posted_by = app.my_employee_id() and app.teaches(section_id)) or app.is_admin());

-- ---------------------------------------------------------------- submissions, requests
create policy "read submissions" on public.submissions for select to authenticated
  using (reg_no = app.my_reg_no() or app.teaches(app.section_of_assessment(assessment_id)) or app.is_admin());
create policy "students submit own work" on public.submissions for insert to authenticated
  with check (reg_no = app.my_reg_no() and app.enrolled(app.section_of_assessment(assessment_id)));
create policy "students replace own work" on public.submissions for update to authenticated
  using (reg_no = app.my_reg_no()) with check (reg_no = app.my_reg_no());

create policy "read requests" on public.requests for select to authenticated
  using (reg_no = app.my_reg_no() or app.is_admin());
create policy "students make requests" on public.requests for insert to authenticated
  with check (reg_no = app.my_reg_no() and status = 'pending' and decided_by is null and reply is null);
create policy "admins decide requests" on public.requests for update to authenticated
  using (app.is_admin()) with check (app.is_admin());

-- ---------------------------------------------------------------- audit log: admins read; rows come only from triggers
create policy "admins read audit log" on public.audit_log for select to authenticated using (app.is_admin());

-- Table privileges for signed-in users (RLS above decides which rows)
grant select on all tables in schema public to authenticated;
grant insert, update, delete on public.settings, public.grading, public.courses, public.teachers, public.nsct_questions,
  public.profiles, public.students, public.sections, public.enrolments, public.timetable, public.attendance,
  public.assessments, public.marks, public.past_results, public.fees, public.materials, public.announcements
  to authenticated;
grant insert, update on public.submissions, public.requests to authenticated;
revoke insert, update, delete on public.audit_log from authenticated;
grant usage on all sequences in schema public to authenticated;
