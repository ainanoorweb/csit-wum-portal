-- Phase 5: what the HOD pages need from the database.

-- ---------------------------------------------------------------- approvals
-- Approve or return a submitted marks sheet. Returning needs a note for the teacher,
-- which is saved in the change log with the status change.
create or replace function public.decide_sheet(p_section text, p_decision text, p_note text default null)
returns void
language plpgsql security invoker set search_path = '' as $$
declare note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if not app.is_admin() then
    raise exception 'Only the HOD can approve or return marks sheets' using errcode = '42501';
  end if;
  if p_decision not in ('approved', 'returned') then
    raise exception 'Decision must be approved or returned' using errcode = '22023';
  end if;
  if p_decision = 'returned' and note is null then
    raise exception 'Please write what the teacher should fix' using errcode = '23514';
  end if;
  if note is not null then perform set_config('app.reason', left(note, 500), true); end if;
  update public.sections set marks_status = p_decision where section_id = p_section and marks_status = 'submitted';
  if not found then
    raise exception 'This sheet is not waiting for approval' using errcode = '22023';
  end if;
end $$;

-- ---------------------------------------------------------------- workbook import
-- Saves a whole checked workbook in one transaction: all or nothing.
-- p_data: {"settings": [{...}, ...], "students": [...], ...} with the workbook's columns.
-- Rows in the file are added or updated; rows that are not in the file are removed.
-- Login accounts, requests and submissions are kept: if the file would remove a student,
-- teacher, class or assessment they still point to, nothing is saved.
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
        delete from public.materials m where not exists (select 1 from _in_materials x where (x.section_id, x.week, x.title) = (m.section_id, m.week, m.title));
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
      if jsonb_array_length(p_data->t) = 0 then execute format('delete from public.%I where true', t); end if;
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

revoke all on function public.decide_sheet(text, text, text) from public, anon;
revoke all on function public.import_workbook(jsonb) from public, anon;
grant execute on function public.decide_sheet(text, text, text) to authenticated;
grant execute on function public.import_workbook(jsonb) to authenticated;
