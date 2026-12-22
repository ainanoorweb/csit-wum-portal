-- Phase 7: NSCT practice, final year project hub, anonymous teacher evaluation, email alerts.

-- ================================================================ NSCT practice
-- Students can't read the answers or explanations in advance: an answer is checked by nsct_answer().
revoke select on public.nsct_questions from authenticated;
grant select (id, topic, question, option_a, option_b, option_c, option_d) on public.nsct_questions to authenticated;

create table public.nsct_answers (
  id          bigint generated always as identity primary key,
  reg_no      text not null references public.students (reg_no) on delete cascade,
  question_id text not null references public.nsct_questions (id) on delete cascade,
  choice      char(1) not null check (choice in ('A', 'B', 'C', 'D')),
  correct     boolean not null,
  answered_at timestamptz not null default now()
);
create index on public.nsct_answers (reg_no);
alter table public.nsct_answers enable row level security;
create policy "students read own nsct answers" on public.nsct_answers for select to authenticated
  using (reg_no = app.my_reg_no() or app.is_admin());
grant select on public.nsct_answers to authenticated;
revoke insert, update, delete on public.nsct_answers from anon, authenticated; -- rows come only from nsct_answer()

create or replace function public.nsct_answer(p_question text, p_choice text)
returns table (correct boolean, answer text, explanation text)
language plpgsql security definer set search_path = '' as $$
declare q record; me text := app.my_reg_no();
begin
  if me is null then raise exception 'Only students can practise' using errcode = '42501'; end if;
  if p_choice not in ('A', 'B', 'C', 'D') then raise exception 'Choose A, B, C or D' using errcode = '22023'; end if;
  select n.answer, n.explanation into q from public.nsct_questions n where n.id = p_question;
  if not found then raise exception 'Question not found' using errcode = 'P0002'; end if;
  insert into public.nsct_answers (reg_no, question_id, choice, correct) values (me, p_question, p_choice, p_choice = q.answer);
  return query select p_choice = q.answer, q.answer::text, q.explanation;
end $$;

-- ================================================================ final year project hub
create table public.fyp_groups (
  id                bigint generated always as identity primary key,
  title             text not null check (length(title) between 2 and 200),
  supervisor_id     text references public.teachers (employee_id),
  term              text not null,
  status            text not null default 'active' check (status in ('active', 'completed')),
  proposal_status   text not null default 'none' check (proposal_status in ('none', 'submitted', 'approved', 'returned')),
  proposal_abstract text check (length(proposal_abstract) <= 3000),
  proposal_file     text,
  proposal_file_name text,
  proposal_note     text check (length(proposal_note) <= 1000),
  created_at        timestamptz not null default now()
);
create table public.fyp_members (
  group_id bigint not null references public.fyp_groups (id) on delete cascade,
  reg_no   text not null unique references public.students (reg_no), -- a student is in one group
  primary key (group_id, reg_no)
);
create table public.fyp_milestones (
  id           bigint generated always as identity primary key,
  group_id     bigint not null references public.fyp_groups (id) on delete cascade,
  title        text not null check (length(title) between 2 and 120),
  due_date     date not null,
  status       text not null default 'pending' check (status in ('pending', 'submitted', 'approved', 'returned')),
  file_path    text,
  file_name    text,
  note         text check (length(note) <= 1000),
  submitted_at timestamptz
);
create index on public.fyp_milestones (group_id);

create or replace function app.fyp_member(g bigint) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.fyp_members m where m.group_id = g and m.reg_no = app.my_reg_no())
$$;
create or replace function app.fyp_supervisor(g bigint) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.fyp_groups f where f.id = g and f.supervisor_id = app.my_employee_id())
$$;

alter table public.fyp_groups enable row level security;
alter table public.fyp_members enable row level security;
alter table public.fyp_milestones enable row level security;
create policy "read own fyp group" on public.fyp_groups for select to authenticated
  using (app.fyp_member(id) or app.fyp_supervisor(id) or app.is_admin());
create policy "admins manage fyp groups" on public.fyp_groups for all to authenticated using (app.is_admin()) with check (app.is_admin());
create policy "read fyp members" on public.fyp_members for select to authenticated
  using (app.fyp_member(group_id) or app.fyp_supervisor(group_id) or app.is_admin());
create policy "admins manage fyp members" on public.fyp_members for all to authenticated using (app.is_admin()) with check (app.is_admin());
create policy "read fyp milestones" on public.fyp_milestones for select to authenticated
  using (app.fyp_member(group_id) or app.fyp_supervisor(group_id) or app.is_admin());
create policy "admins manage fyp milestones" on public.fyp_milestones for all to authenticated using (app.is_admin()) with check (app.is_admin());
grant select on public.fyp_groups, public.fyp_members, public.fyp_milestones to authenticated;
grant insert, update, delete on public.fyp_groups, public.fyp_members, public.fyp_milestones to authenticated; -- RLS: HOD only

-- a file for a group must be in fyp/<group id>/
create or replace function app.fyp_file_ok(g bigint, p text) returns boolean
language sql immutable set search_path = '' as $$
  select p is null or (left(p, length('fyp/' || g || '/')) = 'fyp/' || g || '/'
    and position('/' in substr(p, length('fyp/' || g || '/') + 1)) = 0)
$$;

-- Students and supervisors change a group only through these functions, which check who may do what.
create or replace function public.fyp_submit_proposal(p_group bigint, p_title text, p_abstract text, p_file text, p_file_name text)
returns void language plpgsql security definer set search_path = '' as $$
declare st text; old_file text;
begin
  if not app.fyp_member(p_group) then raise exception 'Only group members can send the proposal' using errcode = '42501'; end if;
  select proposal_status, proposal_file into st, old_file from public.fyp_groups where id = p_group and status = 'active';
  if st is null then raise exception 'This project is closed' using errcode = '42501'; end if;
  if st = 'approved' then raise exception 'The proposal is already approved' using errcode = '42501'; end if;
  if length(coalesce(trim(p_title), '')) < 2 or length(coalesce(trim(p_abstract), '')) < 20 then
    raise exception 'Give a title and an abstract of at least 20 characters' using errcode = '22023';
  end if;
  if not app.fyp_file_ok(p_group, p_file) then raise exception 'The file is not in this group''s folder' using errcode = '42501'; end if;
  update public.fyp_groups set title = trim(p_title), proposal_abstract = trim(p_abstract),
    proposal_file = coalesce(p_file, old_file), proposal_file_name = case when p_file is null then proposal_file_name else p_file_name end,
    proposal_status = 'submitted' where id = p_group;
end $$;

create or replace function public.fyp_decide_proposal(p_group bigint, p_decision text, p_note text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not app.fyp_supervisor(p_group) then raise exception 'Only the supervisor can decide' using errcode = '42501'; end if;
  if p_decision not in ('approved', 'returned') then raise exception 'Choose approve or return' using errcode = '22023'; end if;
  if p_decision = 'returned' and length(coalesce(trim(p_note), '')) < 3 then raise exception 'Please write a note when returning' using errcode = '22023'; end if;
  update public.fyp_groups set proposal_status = p_decision, proposal_note = nullif(trim(p_note), '')
   where id = p_group and proposal_status = 'submitted' and status = 'active';
  if not found then raise exception 'The proposal is not waiting for a decision' using errcode = '42501'; end if;
end $$;

create or replace function public.fyp_add_milestone(p_group bigint, p_title text, p_due date)
returns bigint language plpgsql security definer set search_path = '' as $$
declare nid bigint;
begin
  if not (app.fyp_supervisor(p_group) or app.is_admin()) then raise exception 'Only the supervisor can add milestones' using errcode = '42501'; end if;
  if not exists (select 1 from public.fyp_groups where id = p_group and status = 'active') then raise exception 'This project is closed' using errcode = '42501'; end if;
  insert into public.fyp_milestones (group_id, title, due_date) values (p_group, trim(p_title), p_due) returning id into nid;
  return nid;
end $$;

create or replace function public.fyp_submit_milestone(p_milestone bigint, p_file text, p_file_name text)
returns void language plpgsql security definer set search_path = '' as $$
declare g bigint; st text; old_file text;
begin
  select m.group_id, m.status, m.file_path into g, st, old_file from public.fyp_milestones m
    join public.fyp_groups f on f.id = m.group_id and f.status = 'active' where m.id = p_milestone;
  if g is null or not app.fyp_member(g) then raise exception 'Only group members can submit' using errcode = '42501'; end if;
  if st = 'approved' then raise exception 'This milestone is already approved' using errcode = '42501'; end if;
  if p_file is null or not app.fyp_file_ok(g, p_file) then raise exception 'The file is not in this group''s folder' using errcode = '42501'; end if;
  update public.fyp_milestones set file_path = p_file, file_name = p_file_name, status = 'submitted', submitted_at = now() where id = p_milestone;
end $$;

create or replace function public.fyp_review_milestone(p_milestone bigint, p_decision text, p_note text)
returns void language plpgsql security definer set search_path = '' as $$
declare g bigint;
begin
  select group_id into g from public.fyp_milestones where id = p_milestone;
  if g is null or not app.fyp_supervisor(g) then raise exception 'Only the supervisor can review' using errcode = '42501'; end if;
  if p_decision not in ('approved', 'returned') then raise exception 'Choose approve or return' using errcode = '22023'; end if;
  if p_decision = 'returned' and length(coalesce(trim(p_note), '')) < 3 then raise exception 'Please write a note when returning' using errcode = '22023'; end if;
  update public.fyp_milestones set status = p_decision, note = nullif(trim(p_note), '') where id = p_milestone and status = 'submitted';
  if not found then raise exception 'Nothing is waiting for review' using errcode = '42501'; end if;
end $$;

-- names of a group's members, for its members, its supervisor and the HOD (students can't read other students' rows)
create or replace function public.fyp_people(p_group bigint)
returns table (reg_no text, name text)
language sql stable security definer set search_path = '' as $$
  select s.reg_no, s.name from public.fyp_members m join public.students s on s.reg_no = m.reg_no
   where m.group_id = p_group and (app.fyp_member(p_group) or app.fyp_supervisor(p_group) or app.is_admin())
   order by s.name
$$;

-- the archive: finished projects, readable by everyone signed in (title, abstract, supervisor, member names only)
create or replace function public.fyp_archive()
returns table (id bigint, title text, abstract text, term text, supervisor text, members text)
language sql stable security definer set search_path = '' as $$
  select f.id, f.title, f.proposal_abstract, f.term, t.name,
         (select string_agg(s.name, ', ' order by s.name) from public.fyp_members m join public.students s using (reg_no) where m.group_id = f.id)
    from public.fyp_groups f left join public.teachers t on t.employee_id = f.supervisor_id
   where f.status = 'completed' and auth.uid() is not null
   order by f.term desc, f.title
$$;

-- ================================================================ anonymous teacher evaluation
-- Who has answered and what they answered are kept in two tables with no link between them,
-- and the answers carry no time, so nobody (not even the HOD) can tell who wrote what.
create table public.evaluation_done (
  reg_no     text not null references public.students (reg_no) on delete cascade,
  section_id text not null references public.sections (section_id) on delete cascade,
  primary key (reg_no, section_id)
);
create table public.evaluation_answers (
  id         uuid primary key default gen_random_uuid(),
  section_id text not null references public.sections (section_id) on delete cascade,
  q1 smallint not null check (q1 between 1 and 5), q2 smallint not null check (q2 between 1 and 5),
  q3 smallint not null check (q3 between 1 and 5), q4 smallint not null check (q4 between 1 and 5),
  q5 smallint not null check (q5 between 1 and 5),
  comment    text check (length(comment) <= 1000)
);
alter table public.evaluation_done enable row level security;
alter table public.evaluation_answers enable row level security; -- no policies: read only through evaluation_results()
create policy "students see which classes they rated" on public.evaluation_done for select to authenticated using (reg_no = app.my_reg_no());
grant select on public.evaluation_done to authenticated;
revoke insert, update, delete on public.evaluation_done from anon, authenticated;
revoke all on public.evaluation_answers from anon, authenticated;

create or replace function public.submit_evaluation(p_section text, p_scores int[], p_comment text)
returns void language plpgsql security definer set search_path = '' as $$
declare me text := app.my_reg_no();
begin
  if me is null or not app.enrolled(p_section) then raise exception 'You can only rate your own classes' using errcode = '42501'; end if;
  if not exists (select 1 from public.sections s where s.section_id = p_section
                   and s.term = (select value from public.settings where key = 'current_term')) then
    raise exception 'Only this term''s classes can be rated' using errcode = '42501';
  end if;
  if cardinality(p_scores) <> 5 or exists (select 1 from unnest(p_scores) x where x is null or x not between 1 and 5) then
    raise exception 'Answer every question from 1 to 5' using errcode = '22023';
  end if;
  insert into public.evaluation_done (reg_no, section_id) values (me, p_section); -- fails if already rated
  insert into public.evaluation_answers (section_id, q1, q2, q3, q4, q5, comment)
  values (p_section, p_scores[1], p_scores[2], p_scores[3], p_scores[4], p_scores[5], nullif(trim(p_comment), ''));
exception when unique_violation then
  raise exception 'You have already rated this class' using errcode = '23505';
end $$;

-- Results only when at least 5 students answered, so no single answer can be singled out.
-- A teacher sees her own classes; the HOD sees all.
create or replace function public.evaluation_results()
returns table (section_id text, responses int, q1 numeric, q2 numeric, q3 numeric, q4 numeric, q5 numeric, comments text[])
language sql stable security definer set search_path = '' as $$
  select a.section_id, count(*)::int,
    case when count(*) >= 5 then round(avg(a.q1), 2) end, case when count(*) >= 5 then round(avg(a.q2), 2) end,
    case when count(*) >= 5 then round(avg(a.q3), 2) end, case when count(*) >= 5 then round(avg(a.q4), 2) end,
    case when count(*) >= 5 then round(avg(a.q5), 2) end,
    case when count(*) >= 5 then array_remove(array_agg(a.comment order by md5(a.id::text)), null) end
  from public.evaluation_answers a
  where app.is_admin() or app.teaches(a.section_id)
  group by a.section_id
$$;

-- ================================================================ email alerts
-- One row per alert sent, so the same alert is never sent twice (ref is e.g. the class and week).
create table public.alert_log (
  id      bigint generated always as identity primary key,
  kind    text not null check (kind in ('low_attendance', 'deadline')),
  reg_no  text not null,
  ref     text not null,
  sent_at timestamptz not null default now(),
  unique (kind, reg_no, ref)
);
alter table public.alert_log enable row level security;
create policy "admins read and write alert log" on public.alert_log for all to authenticated using (app.is_admin()) with check (app.is_admin());
revoke all on public.alert_log from anon, authenticated;
grant select, insert on public.alert_log to authenticated;

-- ================================================================ files for project groups: fyp/<group id>/<random>.<ext>
create or replace function app.can_read_file(p_name text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare f text[] := string_to_array(p_name, '/');
begin
  if app.is_admin() then return true; end if;
  if f[1] = 'sub' and cardinality(f) = 5 then
    return app.teaches(f[2]) or f[4] = app.my_reg_no();
  elsif f[1] = 'mat' and cardinality(f) = 3 then
    return app.teaches(f[2]) or app.enrolled(f[2]);
  elsif f[1] = 'fyp' and cardinality(f) = 3 and f[2] ~ '^[0-9]+$' then
    return app.fyp_member(f[2]::bigint) or app.fyp_supervisor(f[2]::bigint);
  end if;
  return false;
end $$;

create or replace function app.can_add_file(p_name text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare f text[] := string_to_array(p_name, '/');
begin
  if f[1] = 'sub' and cardinality(f) = 5 then
    return f[4] = app.my_reg_no() and app.enrolled(f[2]) and app.open_assignment(f[2], f[3]);
  elsif f[1] = 'mat' and cardinality(f) = 3 then
    return app.teaches(f[2]) or app.is_admin();
  elsif f[1] = 'fyp' and cardinality(f) = 3 and f[2] ~ '^[0-9]+$' then
    return app.fyp_member(f[2]::bigint) and exists (select 1 from public.fyp_groups g where g.id = f[2]::bigint and g.status = 'active');
  end if;
  return false;
end $$;

create or replace function app.can_remove_file(p_name text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare f text[] := string_to_array(p_name, '/');
begin
  if exists (select 1 from public.submissions s where s.file_path = p_name)
     or exists (select 1 from public.materials m where m.file_path = p_name)
     or exists (select 1 from public.fyp_groups g where g.proposal_file = p_name)
     or exists (select 1 from public.fyp_milestones m where m.file_path = p_name) then
    return false;
  end if;
  if app.is_admin() then return true; end if;
  if f[1] = 'sub' and cardinality(f) = 5 then
    return f[4] = app.my_reg_no() and app.open_assignment(f[2], f[3]);
  elsif f[1] = 'mat' and cardinality(f) = 3 then
    return app.teaches(f[2]);
  elsif f[1] = 'fyp' and cardinality(f) = 3 and f[2] ~ '^[0-9]+$' then
    return app.fyp_member(f[2]::bigint);
  end if;
  return false;
end $$;

revoke all on function app.fyp_member(bigint), app.fyp_supervisor(bigint), app.fyp_file_ok(bigint, text) from public;
grant execute on function app.fyp_member(bigint), app.fyp_supervisor(bigint), app.fyp_file_ok(bigint, text) to authenticated;
revoke all on function public.nsct_answer(text, text), public.fyp_submit_proposal(bigint, text, text, text, text),
  public.fyp_decide_proposal(bigint, text, text), public.fyp_add_milestone(bigint, text, date),
  public.fyp_submit_milestone(bigint, text, text), public.fyp_review_milestone(bigint, text, text),
  public.fyp_archive(), public.fyp_people(bigint), public.submit_evaluation(text, int[], text), public.evaluation_results() from public, anon;
grant execute on function public.nsct_answer(text, text), public.fyp_submit_proposal(bigint, text, text, text, text),
  public.fyp_decide_proposal(bigint, text, text), public.fyp_add_milestone(bigint, text, date),
  public.fyp_submit_milestone(bigint, text, text), public.fyp_review_milestone(bigint, text, text),
  public.fyp_archive(), public.fyp_people(bigint), public.submit_evaluation(text, int[], text), public.evaluation_results() to authenticated;

-- ================================================================ import: keep project groups working
create or replace function public.import_workbook(p_data jsonb)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  -- table, key columns (empty = replace all rows), in parent-to-child order
  tabs constant text[][] := array[
    ['settings', 'key'], ['grading', 'grade'], ['teachers', 'employee_id'], ['students', 'reg_no'],
    ['courses', 'course_code'], ['sections', 'section_id'], ['enrolments', 'reg_no,section_id'],
    ['timetable', ''], ['attendance', 'section_id,date,reg_no'], ['assessments', 'assessment_id'],
    ['marks', 'assessment_id,reg_no'], ['past_results', 'reg_no,term,course_code'], ['fees', 'challan_no'],
    ['materials', ''], ['announcements', 'id'], ['nsct_questions', 'id']];
  t text; keys text[]; cols text[]; sets text; keymatch text; n int; i int;
  counts jsonb := '{}'; bad text;
begin
  if not app.is_admin() then
    raise exception 'Only the HOD can import data' using errcode = '42501';
  end if;
  if jsonb_typeof(p_data) is distinct from 'object' then
    raise exception 'Import data is missing' using errcode = '22023';
  end if;
  perform set_config('app.bulk_import', 'on', true); -- skip lock, flow and audit triggers inside this import only

  -- 1. load every sheet into a temporary table and check its columns
  for i in 1 .. array_length(tabs, 1) loop
    t := tabs[i][1];
    if jsonb_typeof(p_data->t) is distinct from 'array' then
      raise exception 'Sheet for % is missing', t using errcode = '22023';
    end if;
    execute format('create temp table %I on commit drop as select * from jsonb_populate_recordset(null::public.%I, $1)', '_in_' || t, t)
      using p_data->t;
  end loop;

  -- 2. refuse if kept records would lose what they point to
  select string_agg(x, '; ') into bad from (
    select format('login account for student %s', p.reg_no) x from public.profiles p
     where p.reg_no is not null and not exists (select 1 from _in_students s where s.reg_no = p.reg_no)
    union all
    select format('login account for teacher %s', p.employee_id) from public.profiles p
     where p.employee_id is not null and not exists (select 1 from _in_teachers s where s.employee_id = p.employee_id)
    union all
    select format('request %s from %s', r.id, r.reg_no) from public.requests r
     where not exists (select 1 from _in_students s where s.reg_no = r.reg_no)
        or (r.section_id is not null and not exists (select 1 from _in_sections s where s.section_id = r.section_id))
    union all
    select format('submitted file for %s by %s', sb.assessment_id, sb.reg_no) from public.submissions sb
     where not exists (select 1 from _in_assessments a where a.assessment_id = sb.assessment_id)
        or not exists (select 1 from _in_students s where s.reg_no = sb.reg_no)
    union all
    select format('project group member %s', m.reg_no) from public.fyp_members m
     where not exists (select 1 from _in_students s where s.reg_no = m.reg_no)
    union all
    select format('project supervisor %s', g.supervisor_id) from public.fyp_groups g
     where g.supervisor_id is not null and not exists (select 1 from _in_teachers s where s.employee_id = g.supervisor_id)
    limit 6) z;
  if bad is not null then
    raise exception 'Nothing was saved. The file removes rows that are still in use: %', bad using errcode = '23503';
  end if;

  -- 3. add or update, parents first. ("where true" on whole-table deletes: Supabase refuses a DELETE without WHERE.)
  for i in 1 .. array_length(tabs, 1) loop
    t := tabs[i][1];
    keys := string_to_array(nullif(tabs[i][2], ''), ',');
    select array_agg(quote_ident(k.name)) into cols from jsonb_object_keys(coalesce(p_data->t->0, '{}')) as k(name);
    if cols is null then continue; end if; -- empty sheet: rows are removed in step 4
    -- only real columns of the table
    if exists (select 1 from unnest(cols) c where trim(both '"' from c) not in
               (select column_name from information_schema.columns where table_schema = 'public' and table_name = t)) then
      raise exception 'Unknown column in sheet %', t using errcode = '22023';
    end if;
    if keys is null then
      if t = 'materials' then
        -- keep uploaded files: match on class, week and title
        delete from public.materials m where m.file_path is null and not exists (select 1 from _in_materials x where (x.section_id, x.week, x.title) = (m.section_id, m.week, m.title));
        update public.materials m set type = x.type, link = x.link from _in_materials x where (x.section_id, x.week, x.title) = (m.section_id, m.week, m.title);
        insert into public.materials (section_id, week, title, type, link)
          select x.section_id, x.week, x.title, x.type, x.link from _in_materials x
           where not exists (select 1 from public.materials m where (x.section_id, x.week, x.title) = (m.section_id, m.week, m.title));
      else
        execute format('delete from public.%I where true', t);
        execute format('insert into public.%I (%s) select %s from %I', t, array_to_string(cols, ','), array_to_string(cols, ','), '_in_' || t);
      end if;
    else
      select string_agg(format('%s = excluded.%s', c, c), ', ') into sets from unnest(cols) c
       where trim(both '"' from c) <> all (keys);
      execute format('insert into public.%I (%s) select %s from %I on conflict (%s) do %s',
        t, array_to_string(cols, ','), array_to_string(cols, ','), '_in_' || t,
        (select string_agg(quote_ident(k), ',') from unnest(keys) k),
        case when sets is null then 'nothing' else 'update set ' || sets end);
    end if;
  end loop;

  -- 4. remove rows that are not in the file, children first
  for i in reverse array_length(tabs, 1) .. 1 loop
    t := tabs[i][1];
    keys := string_to_array(nullif(tabs[i][2], ''), ',');
    if keys is null then
      if jsonb_array_length(p_data->t) = 0 then
        -- an empty sheet empties the table, but uploaded materials stay
        execute format('delete from public.%I where %s', t, case when t = 'materials' then 'file_path is null' else 'true' end);
      end if;
      continue;
    end if;
    select string_agg(format('x.%1$I = r.%1$I', k), ' and ') into keymatch from unnest(keys) k;
    execute format('delete from public.%I r where not exists (select 1 from %I x where %s)', t, '_in_' || t, keymatch);
  end loop;

  for i in 1 .. array_length(tabs, 1) loop
    t := tabs[i][1];
    execute format('select count(*) from public.%I', t) into n;
    counts := counts || jsonb_build_object(t, n);
  end loop;

  -- one line in the change log for the whole import
  insert into public.audit_log (user_id, table_name, record, new_value, reason)
  values (auth.uid(), 'import', '{}'::jsonb, counts, 'Workbook imported');
  return counts;
end $$;

revoke all on function public.import_workbook(jsonb) from public, anon;
grant execute on function public.import_workbook(jsonb) to authenticated;
