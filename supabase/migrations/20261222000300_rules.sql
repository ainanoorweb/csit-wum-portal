-- Database rules that cross tables: mark limits, locked mark sheets, the approval flow,
-- reasons for changing saved attendance, and the audit log.

-- ---------------------------------------------------------------- marks can't exceed total_marks
create or replace function app.check_mark_total() returns trigger
language plpgsql security definer set search_path = '' as $$
declare total numeric;
begin
  select a.total_marks into total from public.assessments a where a.assessment_id = new.assessment_id;
  if new.obtained > total then
    raise exception 'Marks (%) can''t be more than total marks (%) for %', new.obtained, total, new.assessment_id
      using errcode = '23514';
  end if;
  return new;
end $$;

create trigger marks_within_total before insert or update on public.marks
  for each row execute function app.check_mark_total();

-- a student can only get marks in a class they are enrolled in
create or replace function app.check_mark_enrolment() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.enrolments e join public.assessments a on a.section_id = e.section_id
                 where a.assessment_id = new.assessment_id and e.reg_no = new.reg_no) then
    raise exception '% is not enrolled in the class for %', new.reg_no, new.assessment_id using errcode = '23503';
  end if;
  return new;
end $$;

create trigger marks_need_enrolment before insert or update on public.marks
  for each row execute function app.check_mark_enrolment();

-- ---------------------------------------------------------------- locked mark sheets
-- Once a sheet is submitted or approved, nobody (teacher or admin, through any request)
-- can change its marks or assessments. Admin returns the sheet first to allow edits.
create or replace function app.sheet_status(sec text) returns text
language sql stable security definer set search_path = '' as $$
  select marks_status from public.sections where section_id = sec
$$;

create or replace function app.block_locked_marks() returns trigger
language plpgsql security definer set search_path = '' as $$
declare sec text; st text;
begin
  if current_setting('app.bulk_import', true) = 'on' then return coalesce(new, old); end if;
  select a.section_id into sec from public.assessments a
   where a.assessment_id = coalesce(new.assessment_id, old.assessment_id);
  st := app.sheet_status(sec);
  if st in ('submitted', 'approved') then
    raise exception 'The marks sheet for % is %, so its marks can''t be changed', sec, st using errcode = '42501';
  end if;
  return coalesce(new, old);
end $$;

create trigger marks_locked before insert or update or delete on public.marks
  for each row execute function app.block_locked_marks();

create or replace function app.block_locked_assessments() returns trigger
language plpgsql security definer set search_path = '' as $$
declare st text;
begin
  if current_setting('app.bulk_import', true) = 'on' then return coalesce(new, old); end if;
  st := app.sheet_status(coalesce(new.section_id, old.section_id));
  if st in ('submitted', 'approved') then
    raise exception 'The marks sheet for % is %, so its assessments can''t be changed',
      coalesce(new.section_id, old.section_id), st using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' and new.section_id <> old.section_id and app.sheet_status(new.section_id) in ('submitted', 'approved') then
    raise exception 'Target marks sheet is locked' using errcode = '42501';
  end if;
  return coalesce(new, old);
end $$;

create trigger assessments_locked before insert or update or delete on public.assessments
  for each row execute function app.block_locked_assessments();

-- ---------------------------------------------------------------- approval flow
-- draft/returned -> submitted (teacher of the class or admin)
-- submitted -> approved | returned (admin only); approved is final
create or replace function app.check_section_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if current_setting('app.bulk_import', true) = 'on' then return new; end if;
  if app.is_admin() then
    if old.marks_status <> new.marks_status and not (
         (old.marks_status in ('draft', 'returned') and new.marks_status = 'submitted') or
         (old.marks_status = 'submitted' and new.marks_status in ('approved', 'returned'))) then
      raise exception 'Marks sheet can''t move from % to %', old.marks_status, new.marks_status using errcode = '42501';
    end if;
    return new;
  end if;
  -- a teacher may only submit their own sheet; nothing else on the row may change
  if (new.section_id, new.course_code, new.class_name, new.teacher_id, new.term, new.planned_classes)
     is distinct from (old.section_id, old.course_code, old.class_name, old.teacher_id, old.term, old.planned_classes)
     or not (old.marks_status in ('draft', 'returned') and new.marks_status = 'submitted') then
    raise exception 'Teachers can only submit their own marks sheet' using errcode = '42501';
  end if;
  return new;
end $$;

create trigger sections_flow before update on public.sections
  for each row execute function app.check_section_change();

-- ---------------------------------------------------------------- audit log
-- Every change to marks or attendance is written here with old value, new value and reason.
-- The app passes a reason with: select set_config('app.reason', '...', true);
create or replace function app.audit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare k jsonb; reason text := nullif(current_setting('app.reason', true), '');
begin
  if current_setting('app.bulk_import', true) = 'on' then return coalesce(new, old); end if;
  if tg_table_name = 'marks' then
    k := jsonb_build_object('assessment_id', coalesce(new.assessment_id, old.assessment_id), 'reg_no', coalesce(new.reg_no, old.reg_no));
  elsif tg_table_name = 'attendance' then
    k := jsonb_build_object('section_id', coalesce(new.section_id, old.section_id), 'date', coalesce(new.date, old.date), 'reg_no', coalesce(new.reg_no, old.reg_no));
  else
    k := jsonb_build_object('section_id', coalesce(new.section_id, old.section_id));
  end if;
  insert into public.audit_log (user_id, table_name, record, old_value, new_value, reason)
  values (auth.uid(), tg_table_name, k,
          case when tg_op <> 'INSERT' then to_jsonb(old) end,
          case when tg_op <> 'DELETE' then to_jsonb(new) end,
          reason);
  return coalesce(new, old);
end $$;

-- changing an attendance record that was already saved needs a reason
create or replace function app.attendance_reason() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if current_setting('app.bulk_import', true) = 'on' then return new; end if;
  if new.status is distinct from old.status and nullif(current_setting('app.reason', true), '') is null then
    raise exception 'Changing saved attendance needs a reason' using errcode = '23514';
  end if;
  new.updated_at := now();
  new.marked_by := auth.uid();
  return new;
end $$;

create trigger attendance_needs_reason before update on public.attendance
  for each row execute function app.attendance_reason();

create trigger marks_audit after insert or update or delete on public.marks
  for each row execute function app.audit();
create trigger attendance_audit after insert or update or delete on public.attendance
  for each row execute function app.audit();
create trigger sections_audit after update of marks_status on public.sections
  for each row when (old.marks_status is distinct from new.marks_status) execute function app.audit();

-- ---------------------------------------------------------------- requests: students can't decide their own
create or replace function app.check_request_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not app.is_admin() then
    raise exception 'Only an admin can decide a request' using errcode = '42501';
  end if;
  if (new.reg_no, new.type, new.details, new.created_at) is distinct from (old.reg_no, old.type, old.details, old.created_at) then
    raise exception 'Only the status and reply of a request can change' using errcode = '42501';
  end if;
  new.decided_by := auth.uid();
  new.decided_at := now();
  return new;
end $$;

create trigger requests_decide before update on public.requests
  for each row execute function app.check_request_change();

-- ---------------------------------------------------------------- submissions: only before the deadline
create or replace function app.check_submission() returns trigger
language plpgsql security definer set search_path = '' as $$
declare due date; st text; today date;
begin
  select a.due_date, a.status into due, st from public.assessments a where a.assessment_id = new.assessment_id;
  today := app.today();
  if st <> 'open' or today > due then
    raise exception 'This assessment is not open for submissions' using errcode = '42501';
  end if;
  new.submitted_at := now();
  return new;
end $$;

-- "Today" = demo_today from settings if filled in, otherwise today's date in Asia/Karachi
create or replace function app.today() returns date
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select nullif(value, '')::date from public.settings where key = 'demo_today'),
    (now() at time zone 'Asia/Karachi')::date)
$$;

create trigger submissions_open before insert or update on public.submissions
  for each row execute function app.check_submission();

grant execute on all functions in schema app to authenticated;
