-- Phase 6: files.
-- One private bucket. Paths say what a file belongs to, and the rules below read them:
--   sub/<section_id>/<assessment_id>/<reg_no>/<random>.<ext>   assignment submissions
--   mat/<section_id>/<random>.<ext>                            course materials
-- Files open only through short-lived signed links made for a signed-in user who may read them.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('portal-files', 'portal-files', false, 10485760, array[
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/zip', 'image/jpeg', 'image/png'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- an assignment that is open for uploads today
create or replace function app.open_assignment(p_section text, p_assessment text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.assessments a
    where a.assessment_id = p_assessment and a.section_id = p_section
      and a.type = 'Assignment' and a.status = 'open' and app.today() <= a.due_date)
$$;

create or replace function app.can_read_file(p_name text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare f text[] := string_to_array(p_name, '/');
begin
  if app.is_admin() then return true; end if;
  if f[1] = 'sub' and cardinality(f) = 5 then
    return app.teaches(f[2]) or f[4] = app.my_reg_no();
  elsif f[1] = 'mat' and cardinality(f) = 3 then
    return app.teaches(f[2]) or app.enrolled(f[2]);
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
  end if;
  return false;
end $$;

-- a file still used by a submission or a material can't be removed
create or replace function app.can_remove_file(p_name text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare f text[] := string_to_array(p_name, '/');
begin
  if exists (select 1 from public.submissions s where s.file_path = p_name)
     or exists (select 1 from public.materials m where m.file_path = p_name) then
    return false;
  end if;
  if app.is_admin() then return true; end if;
  if f[1] = 'sub' and cardinality(f) = 5 then
    return f[4] = app.my_reg_no() and app.open_assignment(f[2], f[3]);
  elsif f[1] = 'mat' and cardinality(f) = 3 then
    return app.teaches(f[2]);
  end if;
  return false;
end $$;

revoke all on function app.open_assignment(text, text), app.can_read_file(text), app.can_add_file(text), app.can_remove_file(text) from public;
grant execute on function app.open_assignment(text, text), app.can_read_file(text), app.can_add_file(text), app.can_remove_file(text) to authenticated;

-- No update policy: a file is never overwritten. Replacing uploads a new file and removes the old one.
drop policy if exists "portal files: read" on storage.objects;
drop policy if exists "portal files: add" on storage.objects;
drop policy if exists "portal files: remove" on storage.objects;
create policy "portal files: read" on storage.objects for select to authenticated
  using (bucket_id = 'portal-files' and app.can_read_file(name));
create policy "portal files: add" on storage.objects for insert to authenticated
  with check (bucket_id = 'portal-files' and app.can_add_file(name));
create policy "portal files: remove" on storage.objects for delete to authenticated
  using (bucket_id = 'portal-files' and app.can_remove_file(name));

-- submissions: only to an open assignment, and only a file in the student's own folder for it
create or replace function app.check_submission() returns trigger
language plpgsql security definer set search_path = '' as $$
declare sec text; prefix text;
begin
  sec := app.section_of_assessment(new.assessment_id);
  if not app.open_assignment(sec, new.assessment_id) then
    raise exception 'This assignment is not open for submissions' using errcode = '42501';
  end if;
  prefix := format('sub/%s/%s/%s/', sec, new.assessment_id, new.reg_no);
  if left(new.file_path, length(prefix)) <> prefix or position('/' in substr(new.file_path, length(prefix) + 1)) > 0 then
    raise exception 'The file is not in this student''s folder' using errcode = '42501';
  end if;
  new.submitted_at := now();
  return new;
end $$;

-- materials: a file must be in the folder of the material's own class
alter table public.materials drop constraint if exists materials_type_check;
alter table public.materials add constraint materials_type_check check (type in ('Slides', 'PDF', 'Video', 'Link', 'File'));

create or replace function app.check_material_file() returns trigger
language plpgsql security definer set search_path = '' as $$
declare prefix text := format('mat/%s/', new.section_id);
begin
  if new.file_path is not null and (tg_op = 'INSERT' or new.file_path is distinct from old.file_path or new.section_id is distinct from old.section_id)
     and (left(new.file_path, length(prefix)) <> prefix or position('/' in substr(new.file_path, length(prefix) + 1)) > 0) then
    raise exception 'The file is not in this class''s folder' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists materials_file on public.materials;
create trigger materials_file before insert or update on public.materials
  for each row execute function app.check_material_file();

-- Import: uploaded materials are kept even when the workbook doesn't list them.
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
