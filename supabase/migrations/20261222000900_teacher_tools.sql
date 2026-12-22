-- Phase 4: what the teacher pages need from the database.

-- ---------------------------------------------------------------- change log
-- Teachers may read the change log of their own classes (marks, attendance, sheet status).
create policy "teachers read change log of own classes" on public.audit_log for select to authenticated using (
  (table_name = 'marks' and app.teaches(app.section_of_assessment(record->>'assessment_id')))
  or (table_name in ('attendance', 'sections') and app.teaches(record->>'section_id'))
);

-- ---------------------------------------------------------------- no future attendance
create or replace function app.attendance_not_future() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if current_setting('app.bulk_import', true) = 'on' then return new; end if;
  if new.date > app.today() then
    raise exception 'Attendance can''t be marked for a future date' using errcode = '23514';
  end if;
  return new;
end $$;

create trigger attendance_not_future before insert or update on public.attendance
  for each row execute function app.attendance_not_future();

-- ---------------------------------------------------------------- save a whole class's attendance
-- p_rows: [{"reg_no": "...", "status": "P" | "A" | "L"}, ...] for EVERY student in the class.
-- Runs as the caller (security invoker), so row level security still decides who may write.
-- Saving a date that already has records needs a reason, which goes into the change log.
create or replace function public.save_attendance(p_section text, p_date date, p_rows jsonb, p_reason text default null)
returns integer
language plpgsql security invoker set search_path = '' as $$
declare n integer; already integer; reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  if not (app.teaches(p_section) or app.is_admin()) then
    raise exception 'You can only mark attendance for your own classes' using errcode = '42501';
  end if;
  if jsonb_typeof(p_rows) is distinct from 'array' then
    raise exception 'Attendance list is missing' using errcode = '22023';
  end if;
  if (select count(*) from jsonb_array_elements(p_rows)) <> (select count(distinct r->>'reg_no') from jsonb_array_elements(p_rows) r)
     or exists (select 1 from jsonb_array_elements(p_rows) r
                where not exists (select 1 from public.enrolments e where e.section_id = p_section and e.reg_no = r->>'reg_no'))
     or exists (select 1 from public.enrolments e
                where e.section_id = p_section
                  and not exists (select 1 from jsonb_array_elements(p_rows) r where r->>'reg_no' = e.reg_no)) then
    raise exception 'The list of students doesn''t match the class' using errcode = '22023';
  end if;
  select count(*) into already from public.attendance where section_id = p_section and date = p_date;
  if already > 0 then
    if reason is null then
      raise exception 'Changing saved attendance needs a reason' using errcode = '23514';
    end if;
    perform set_config('app.reason', left(reason, 500), true);
  end if;
  insert into public.attendance as a (section_id, date, reg_no, status, marked_by)
  select p_section, p_date, r->>'reg_no', r->>'status', auth.uid() from jsonb_array_elements(p_rows) r
  on conflict (section_id, date, reg_no) do update set status = excluded.status
  where a.status is distinct from excluded.status;
  get diagnostics n = row_count;
  return n;
end $$;

-- ---------------------------------------------------------------- save one assessment's marks
-- p_rows: [{"reg_no": "...", "obtained": 7.5 | null, "remarks": "..." | null}, ...]
-- obtained null removes that student's mark. All or nothing: one bad row and nothing is saved.
create or replace function public.save_marks(p_assessment text, p_rows jsonb, p_reason text default null)
returns integer
language plpgsql security invoker set search_path = '' as $$
declare n integer := 0; d integer; sec text := app.section_of_assessment(p_assessment);
        reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  if sec is null or not (app.teaches(sec) or app.is_admin()) then
    raise exception 'You can only enter marks for your own classes' using errcode = '42501';
  end if;
  if jsonb_typeof(p_rows) is distinct from 'array' then
    raise exception 'Marks list is missing' using errcode = '22023';
  end if;
  if (select count(*) from jsonb_array_elements(p_rows)) <> (select count(distinct r->>'reg_no') from jsonb_array_elements(p_rows) r) then
    raise exception 'A student appears twice' using errcode = '22023';
  end if;
  if reason is not null then perform set_config('app.reason', left(reason, 500), true); end if;

  delete from public.marks m using jsonb_array_elements(p_rows) r
   where m.assessment_id = p_assessment and m.reg_no = r->>'reg_no'
     and coalesce(jsonb_typeof(r->'obtained'), 'null') = 'null';
  get diagnostics d = row_count;

  insert into public.marks as m (assessment_id, reg_no, obtained, remarks)
  select p_assessment, r->>'reg_no', (r->>'obtained')::numeric, nullif(btrim(coalesce(r->>'remarks', '')), '')
    from jsonb_array_elements(p_rows) r
   where coalesce(jsonb_typeof(r->'obtained'), 'null') <> 'null'
  on conflict (assessment_id, reg_no) do update
     set obtained = excluded.obtained, remarks = excluded.remarks, updated_at = now()
   where (m.obtained, m.remarks) is distinct from (excluded.obtained, excluded.remarks);
  get diagnostics n = row_count;
  return n + d;
end $$;

-- ---------------------------------------------------------------- advisees' attendance
-- An advisor needs each advisee's attendance in every course this term, including other
-- teachers' classes, but not the individual records. Only counts, only for own advisees.
create or replace function public.advisee_attendance()
returns table (reg_no text, section_id text, course_title text, present integer, absent integer, on_leave integer, planned integer)
language sql stable security definer set search_path = '' as $$
  select a.reg_no, a.section_id, c.title,
         count(*) filter (where a.status = 'P')::int,
         count(*) filter (where a.status = 'A')::int,
         count(*) filter (where a.status = 'L')::int,
         s.planned_classes
    from public.attendance a
    join public.students st on st.reg_no = a.reg_no
    join public.sections s on s.section_id = a.section_id
    join public.courses c on c.course_code = s.course_code
   where st.advisor_id = app.my_employee_id()
     and a.date <= app.today()
     and s.term = (select value from public.settings where key = 'current_term')
   group by a.reg_no, a.section_id, c.title, s.planned_classes
$$;

-- ---------------------------------------------------------------- ids for new rows
create sequence if not exists app.assessment_seq;
create sequence if not exists app.announcement_seq;
select setval('app.assessment_seq',
  coalesce((select max(substring(assessment_id from '^AS-(\d+)$')::int) from public.assessments), 0) + 1, false);
select setval('app.announcement_seq',
  coalesce((select max(substring(id from '^AN-(\d+)$')::int) from public.announcements), 0) + 1, false);

create or replace function app.next_assessment_id() returns text
language plpgsql volatile security definer set search_path = '' as $$
declare n bigint; v text;
begin
  loop
    n := nextval('app.assessment_seq');
    v := 'AS-' || case when n < 1000 then lpad(n::text, 3, '0') else n::text end;
    exit when not exists (select 1 from public.assessments where assessment_id = v);
  end loop;
  return v;
end $$;

create or replace function app.next_announcement_id() returns text
language plpgsql volatile security definer set search_path = '' as $$
declare n bigint; v text;
begin
  loop
    n := nextval('app.announcement_seq');
    v := 'AN-' || case when n < 100 then lpad(n::text, 2, '0') else n::text end;
    exit when not exists (select 1 from public.announcements where id = v);
  end loop;
  return v;
end $$;

alter table public.assessments alter column assessment_id set default app.next_assessment_id();
alter table public.announcements alter column id set default app.next_announcement_id();

-- ---------------------------------------------------------------- permissions
revoke all on function public.save_attendance(text, date, jsonb, text) from public, anon;
revoke all on function public.save_marks(text, jsonb, text) from public, anon;
revoke all on function public.advisee_attendance() from public, anon;
grant execute on function public.save_attendance(text, date, jsonb, text) to authenticated;
grant execute on function public.save_marks(text, jsonb, text) to authenticated;
grant execute on function public.advisee_attendance() to authenticated;
revoke all on function app.next_assessment_id() from public;
revoke all on function app.next_announcement_id() from public;
grant execute on function app.next_assessment_id(), app.next_announcement_id() to authenticated;
