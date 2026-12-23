-- NSCT preparation area: syllabus, topic notes, a question bank with difficulty and thinking skill,
-- adaptive practice, timed mock tests, progress, Part B prompt-writing practice.
-- Students never read answers: every answer is checked inside a function. The old workbook table
-- nsct_questions is left as it is (the HOD's workbook import replaces it fully).

-- ================================================================ syllabus
create table public.nsct_courses (
  code    text primary key,
  title   text not null,
  section text not null check (section in ('core', 'domain')),
  program text check (program in ('BSCS', 'BSIT')),          -- domain courses: whose degree
  sort    int not null,
  check ((section = 'core') = (program is null))
);
create table public.nsct_topics (
  id          text primary key,
  course_code text not null references public.nsct_courses (code) on delete cascade,
  sort        int not null,
  title       text not null
);
create index on public.nsct_topics (course_code);

-- one short note per topic, in sections (see lib/nsct/types.ts)
create table public.nsct_notes (
  topic_id   text primary key references public.nsct_topics (id) on delete cascade,
  content    jsonb not null check (jsonb_typeof(content) = 'object'),
  updated_by text,
  updated_at timestamptz not null default now()
);

-- ================================================================ question bank
create sequence public.nsct_item_seq;
create table public.nsct_items (
  id          text primary key default ('Q' || lpad(nextval('public.nsct_item_seq')::text, 5, '0')),
  topic_id    text not null references public.nsct_topics (id),
  difficulty  smallint not null check (difficulty between 1 and 3),   -- 1 easy, 2 moderate, 3 hard
  skill       text not null check (skill in ('understand', 'apply', 'analyze', 'evaluate')),
  stem        text not null check (length(stem) between 5 and 2000),
  code        text check (length(code) <= 3000),                      -- optional code shown with the stem
  option_a    text not null check (length(option_a) <= 500),
  option_b    text not null check (length(option_b) <= 500),
  option_c    text not null check (length(option_c) <= 500),
  option_d    text not null check (length(option_d) <= 500),
  answer      char(1) not null check (answer in ('A', 'B', 'C', 'D')),
  explanation text not null check (length(explanation) between 5 and 2000),
  status      text not null default 'active' check (status in ('active', 'retired')),
  updated_by  text,
  updated_at  timestamptz not null default now()
);
create index on public.nsct_items (topic_id) where status = 'active';

-- ================================================================ student activity
create table public.nsct_reads (
  reg_no   text not null references public.students (reg_no) on delete cascade,
  topic_id text not null references public.nsct_topics (id) on delete cascade,
  read_at  timestamptz not null default now(),
  primary key (reg_no, topic_id)
);

create table public.nsct_sessions (
  id          uuid primary key default gen_random_uuid(),
  reg_no      text not null references public.students (reg_no) on delete cascade,
  kind        text not null check (kind in ('practice', 'mock')),
  course_code text references public.nsct_courses (code),
  topic_id    text references public.nsct_topics (id),
  size        int not null check (size between 1 and 60),
  level       smallint not null default 2 check (level between 1 and 3), -- practice: current difficulty
  run         smallint not null default 0,                                 -- +right / -wrong in a row
  started_at  timestamptz not null default now(),
  ends_at     timestamptz,                                                 -- mock only
  finished_at timestamptz
);
create index on public.nsct_sessions (reg_no, started_at desc);

create table public.nsct_session_items (
  session_id  uuid not null references public.nsct_sessions (id) on delete cascade,
  pos         int not null,
  item_id     text not null references public.nsct_items (id),
  choice      char(1) check (choice in ('A', 'B', 'C', 'D')),
  correct     boolean,                 -- practice: set on answer; mock: set when the mock ends
  answered_at timestamptz,
  primary key (session_id, pos),
  unique (session_id, item_id)
);
create index on public.nsct_session_items (item_id);

-- ================================================================ Part B
create table public.nsct_scenarios (
  id      text primary key,
  area    text not null,
  title   text not null,
  teaser  text not null,
  problem text not null,
  sort    int not null default 0
);
create table public.nsct_partb (
  id           bigint generated always as identity primary key,
  reg_no       text not null references public.students (reg_no) on delete cascade,
  scenario_id  text not null references public.nsct_scenarios (id),
  prompt       text not null check (length(prompt) between 1 and 12000),
  checks       jsonb not null default '[]'::jsonb check (jsonb_typeof(checks) = 'array'),
  self_score   int check (self_score between 0 and 100),
  seconds_used int check (seconds_used between 0 and 7200),
  submitted_at timestamptz not null default now()
);
create index on public.nsct_partb (reg_no, submitted_at desc);

-- ================================================================ who may do what
create or replace function app.nsct_staff() returns boolean
language sql stable security definer set search_path = '' as $$
  select app.is_admin() or app.my_employee_id() is not null
$$;

alter table public.nsct_courses enable row level security;
alter table public.nsct_topics enable row level security;
alter table public.nsct_notes enable row level security;
alter table public.nsct_items enable row level security;
alter table public.nsct_reads enable row level security;
alter table public.nsct_sessions enable row level security;
alter table public.nsct_session_items enable row level security;
alter table public.nsct_scenarios enable row level security;
alter table public.nsct_partb enable row level security;

create policy "read nsct courses" on public.nsct_courses for select to authenticated using (true);
create policy "read nsct topics" on public.nsct_topics for select to authenticated using (true);
create policy "read nsct notes" on public.nsct_notes for select to authenticated using (true);
create policy "staff write nsct notes" on public.nsct_notes for insert to authenticated with check (app.nsct_staff());
create policy "staff change nsct notes" on public.nsct_notes for update to authenticated using (app.nsct_staff()) with check (app.nsct_staff());
-- questions with their answers: teachers and the HOD only; students get them through the functions below
create policy "staff read nsct items" on public.nsct_items for select to authenticated using (app.nsct_staff());
create policy "staff add nsct items" on public.nsct_items for insert to authenticated with check (app.nsct_staff());
create policy "staff change nsct items" on public.nsct_items for update to authenticated using (app.nsct_staff()) with check (app.nsct_staff());
create policy "own nsct reads" on public.nsct_reads for select to authenticated using (reg_no = app.my_reg_no());
create policy "add own nsct reads" on public.nsct_reads for insert to authenticated with check (reg_no = app.my_reg_no());
create policy "remove own nsct reads" on public.nsct_reads for delete to authenticated using (reg_no = app.my_reg_no());
create policy "own nsct sessions" on public.nsct_sessions for select to authenticated using (reg_no = app.my_reg_no());
create policy "own nsct session items" on public.nsct_session_items for select to authenticated
  using (exists (select 1 from public.nsct_sessions s where s.id = session_id and s.reg_no = app.my_reg_no()));
create policy "read nsct scenarios" on public.nsct_scenarios for select to authenticated using (true);
create policy "own part b" on public.nsct_partb for select to authenticated using (reg_no = app.my_reg_no());
create policy "add own part b" on public.nsct_partb for insert to authenticated with check (reg_no = app.my_reg_no());

grant select on public.nsct_courses, public.nsct_topics, public.nsct_notes, public.nsct_scenarios to authenticated;
grant insert, update on public.nsct_notes to authenticated;
grant select, insert, update on public.nsct_items to authenticated;
grant usage on sequence public.nsct_item_seq to authenticated;
grant select, insert, delete on public.nsct_reads to authenticated;
grant select on public.nsct_sessions, public.nsct_session_items to authenticated;
grant select, insert on public.nsct_partb to authenticated;
revoke insert, update, delete on public.nsct_sessions, public.nsct_session_items from anon, authenticated; -- only through the functions

-- who changed a note or question, and when
create or replace function app.nsct_stamp() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.updated_at := now();
  if current_setting('app.nsct_loading', true) = 'on' then return new; end if; -- the content loader is not an edit
  new.updated_by := coalesce(app.my_employee_id(), case when app.is_admin() then 'HOD' end, new.updated_by);
  return new;
end $$;
create trigger nsct_notes_stamp before insert or update on public.nsct_notes for each row execute function app.nsct_stamp();
create trigger nsct_items_stamp before insert or update on public.nsct_items for each row execute function app.nsct_stamp();

-- ================================================================ practice (adaptive)
-- what a student may see of a question: everything but the answer and explanation
create or replace function app.nsct_public(i public.nsct_items, p int)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('pos', p, 'id', i.id, 'topic_id', i.topic_id, 'difficulty', i.difficulty, 'skill', i.skill,
    'stem', i.stem, 'code', i.code, 'a', i.option_a, 'b', i.option_b, 'c', i.option_c, 'd', i.option_d)
$$;

-- p_scope: a course code or a topic id. Returns the new session id.
create or replace function public.nsct_practice_start(p_scope text, p_size int)
returns uuid language plpgsql security definer set search_path = '' as $$
declare me text := app.my_reg_no(); v_course text; v_topic text; v_id uuid;
begin
  if me is null then raise exception 'Only students can practise' using errcode = '42501'; end if;
  if p_size not in (5, 8, 10, 20) then raise exception 'Choose 5, 8, 10 or 20 questions' using errcode = '22023'; end if;
  if exists (select 1 from public.nsct_topics where id = p_scope) then v_topic := p_scope;
  elsif exists (select 1 from public.nsct_courses where code = p_scope) then v_course := p_scope;
  else raise exception 'Unknown course or topic' using errcode = 'P0002'; end if;
  insert into public.nsct_sessions (reg_no, kind, course_code, topic_id, size)
    values (me, 'practice', v_course, v_topic, p_size) returning id into v_id;
  return v_id;
end $$;

-- the next question at the session's level; the open one again if it isn't answered yet
create or replace function public.nsct_practice_next(p_session uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare me text := app.my_reg_no(); s public.nsct_sessions; it public.nsct_items; v_pos int; v_done int; v_item text;
begin
  select * into s from public.nsct_sessions where id = p_session and reg_no = me and kind = 'practice';
  if not found then raise exception 'Practice set not found' using errcode = 'P0002'; end if;
  select si.pos, si.item_id into v_pos, v_item from public.nsct_session_items si
    where si.session_id = s.id and si.choice is null order by si.pos limit 1;
  if found then
    select * into it from public.nsct_items where id = v_item;
    return app.nsct_public(it, v_pos);
  end if;
  select count(*) into v_done from public.nsct_session_items where session_id = s.id;
  if v_done >= s.size or s.finished_at is not null then
    update public.nsct_sessions set finished_at = coalesce(finished_at, now()) where id = s.id;
    return null;
  end if;
  select i.* into it from public.nsct_items i join public.nsct_topics t on t.id = i.topic_id
   where i.status = 'active'
     and (i.topic_id = s.topic_id or t.course_code = s.course_code)
     and not exists (select 1 from public.nsct_session_items x where x.session_id = s.id and x.item_id = i.id)
   order by abs(i.difficulty - s.level),
            -- questions this student has not yet got right come first
            exists (select 1 from public.nsct_session_items y join public.nsct_sessions z on z.id = y.session_id
                     where z.reg_no = me and y.item_id = i.id and y.correct),
            random()
   limit 1;
  if not found then
    update public.nsct_sessions set finished_at = now(), size = v_done where id = s.id;
    return null;
  end if;
  insert into public.nsct_session_items (session_id, pos, item_id) values (s.id, v_done + 1, it.id);
  return app.nsct_public(it, v_done + 1);
end $$;

create or replace function public.nsct_practice_answer(p_session uuid, p_item text, p_choice text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare me text := app.my_reg_no(); s public.nsct_sessions; it public.nsct_items; ok boolean; v_run int; v_level int;
begin
  if p_choice not in ('A', 'B', 'C', 'D') then raise exception 'Choose A, B, C or D' using errcode = '22023'; end if;
  select * into s from public.nsct_sessions where id = p_session and reg_no = me and kind = 'practice' for update;
  if not found then raise exception 'Practice set not found' using errcode = 'P0002'; end if;
  if not exists (select 1 from public.nsct_session_items where session_id = s.id and item_id = p_item and choice is null) then
    raise exception 'This question is already answered' using errcode = '22023';
  end if;
  select * into it from public.nsct_items where id = p_item;
  ok := p_choice = it.answer;
  update public.nsct_session_items set choice = p_choice, correct = ok, answered_at = now() where session_id = s.id and item_id = p_item;
  -- 2 right in a row: harder; 2 wrong in a row: easier
  v_run := case when ok then greatest(s.run, 0) + 1 else least(s.run, 0) - 1 end;
  v_level := s.level;
  if v_run >= 2 then v_level := least(3, v_level + 1); v_run := 0;
  elsif v_run <= -2 then v_level := greatest(1, v_level - 1); v_run := 0; end if;
  update public.nsct_sessions set run = v_run, level = v_level,
    finished_at = case when (select count(*) from public.nsct_session_items where session_id = s.id and choice is not null) >= s.size then now() end
   where id = s.id;
  return jsonb_build_object('correct', ok, 'answer', it.answer, 'explanation', it.explanation, 'level', v_level);
end $$;

-- ================================================================ mock test: 60 questions, 2 hours
create or replace function public.nsct_mock_start()
returns uuid language plpgsql security definer set search_path = '' as $$
declare me text := app.my_reg_no(); v_prog text; v_id uuid; v_pos int := 0; c record; r record; v_n int; v_extra text[];
begin
  if me is null then raise exception 'Only students can take a mock' using errcode = '42501'; end if;
  -- an unfinished mock that still has time carries on
  select id into v_id from public.nsct_sessions where reg_no = me and kind = 'mock' and finished_at is null and ends_at > now()
    order by started_at desc limit 1;
  if found then return v_id; end if;
  select program into v_prog from public.students where reg_no = me;
  insert into public.nsct_sessions (reg_no, kind, size, ends_at) values (me, 'mock', 60, now() + interval '2 hours') returning id into v_id;
  -- 45 core (5 courses give 5, the other 5 give 4, chosen at random) and 15 domain (5 from each of the 3)
  select array_agg(code) into v_extra from (select code from public.nsct_courses where section = 'core' order by random() limit 5) x;
  for c in select code, section from public.nsct_courses where section = 'core' or program = v_prog order by random() loop
    v_n := case when c.section = 'domain' then 5 when c.code = any (v_extra) then 5 else 4 end;
    for r in select i.id from public.nsct_items i join public.nsct_topics t on t.id = i.topic_id
              where i.status = 'active' and t.course_code = c.code order by random() limit v_n loop
      v_pos := v_pos + 1;
      insert into public.nsct_session_items (session_id, pos, item_id) values (v_id, v_pos, r.id);
    end loop;
  end loop;
  if v_pos = 0 then raise exception 'There are no questions for a mock yet' using errcode = 'P0002'; end if;
  -- shuffle the order
  update public.nsct_session_items si set pos = 1000 + x.n from (
    select item_id, row_number() over (order by random()) n from public.nsct_session_items where session_id = v_id) x
   where si.session_id = v_id and si.item_id = x.item_id;
  update public.nsct_session_items set pos = pos - 1000 where session_id = v_id;
  update public.nsct_sessions set size = v_pos where id = v_id;
  return v_id;
end $$;

-- ends a mock: marks every answer. Called by finish, and by the read functions once time is up.
create or replace function app.nsct_mock_close(p_session uuid) returns void
language sql security definer set search_path = '' as $$
  update public.nsct_session_items si set correct = (si.choice is not null and si.choice = i.answer)
    from public.nsct_items i where i.id = si.item_id and si.session_id = p_session and si.correct is null;
  update public.nsct_sessions set finished_at = least(now(), ends_at) where id = p_session and finished_at is null;
$$;

-- the questions of a mock (no answers while it runs), with the student's saved choices
create or replace function public.nsct_mock_paper(p_session uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare me text := app.my_reg_no(); s public.nsct_sessions;
begin
  select * into s from public.nsct_sessions where id = p_session and reg_no = me and kind = 'mock';
  if not found then raise exception 'Mock not found' using errcode = 'P0002'; end if;
  if s.finished_at is null and s.ends_at <= now() then perform app.nsct_mock_close(s.id); s.finished_at := s.ends_at; end if;
  return jsonb_build_object('ends_at', s.ends_at, 'finished', s.finished_at is not null, 'now', now(),
    'items', (select jsonb_agg(app.nsct_public(i, si.pos) || jsonb_build_object('choice', si.choice) order by si.pos)
                from public.nsct_session_items si join public.nsct_items i on i.id = si.item_id where si.session_id = s.id));
end $$;

create or replace function public.nsct_mock_save(p_session uuid, p_item text, p_choice text)
returns void language plpgsql security definer set search_path = '' as $$
declare me text := app.my_reg_no(); s public.nsct_sessions;
begin
  if p_choice is not null and p_choice not in ('A', 'B', 'C', 'D') then raise exception 'Choose A, B, C or D' using errcode = '22023'; end if;
  select * into s from public.nsct_sessions where id = p_session and reg_no = me and kind = 'mock';
  if not found then raise exception 'Mock not found' using errcode = 'P0002'; end if;
  if s.finished_at is not null or s.ends_at <= now() then raise exception 'This mock has ended' using errcode = '22023'; end if;
  update public.nsct_session_items set choice = p_choice, answered_at = now() where session_id = s.id and item_id = p_item;
  if not found then raise exception 'This question is not in the mock' using errcode = 'P0002'; end if;
end $$;

create or replace function public.nsct_mock_finish(p_session uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.nsct_sessions where id = p_session and reg_no = app.my_reg_no() and kind = 'mock') then
    raise exception 'Mock not found' using errcode = 'P0002';
  end if;
  perform app.nsct_mock_close(p_session);
end $$;

-- the full result, with answers, once the mock has ended
create or replace function public.nsct_mock_result(p_session uuid)
returns table (pos int, item_id text, course_code text, section text, topic_id text, topic text, skill text, difficulty smallint,
               stem text, code text, a text, b text, c text, d text, choice text, answer text, correct boolean, explanation text)
language plpgsql security definer set search_path = '' as $$
declare s public.nsct_sessions;
begin
  select * into s from public.nsct_sessions x where x.id = p_session and x.reg_no = app.my_reg_no() and x.kind = 'mock';
  if not found then raise exception 'Mock not found' using errcode = 'P0002'; end if;
  if s.finished_at is null then
    if s.ends_at > now() then raise exception 'Finish the mock to see the answers' using errcode = '22023'; end if;
    perform app.nsct_mock_close(s.id);
  end if;
  return query select si.pos, i.id, t.course_code, co.section, t.id, t.title, i.skill, i.difficulty, i.stem, i.code,
      i.option_a, i.option_b, i.option_c, i.option_d, si.choice::text, i.answer::text, si.correct, i.explanation
    from public.nsct_session_items si join public.nsct_items i on i.id = si.item_id
    join public.nsct_topics t on t.id = i.topic_id join public.nsct_courses co on co.code = t.course_code
   where si.session_id = s.id order by si.pos;
end $$;

-- ================================================================ progress
-- one row per topic: answers, right answers, different questions got right, questions in the bank
create or replace function public.nsct_my_progress()
returns table (topic_id text, answered int, right_answers int, distinct_right int, bank int)
language sql stable security definer set search_path = '' as $$
  select t.id,
    count(si.*) filter (where si.correct is not null)::int,
    count(si.*) filter (where si.correct)::int,
    count(distinct si.item_id) filter (where si.correct)::int,
    (select count(*) from public.nsct_items b where b.topic_id = t.id and b.status = 'active')::int
  from public.nsct_topics t
  left join public.nsct_items i on i.topic_id = t.id
  left join public.nsct_session_items si on si.item_id = i.id
   and si.session_id in (select id from public.nsct_sessions where reg_no = app.my_reg_no())
  group by t.id
$$;

-- class readiness for teachers (students in their classes) and the HOD (everyone): per course, no names
create or replace function public.nsct_readiness()
returns table (program text, course_code text, students int, answered int, right_answers int)
language sql stable security definer set search_path = '' as $$
  with who as (
    select st.reg_no, st.program from public.students st
     where app.is_admin()
        or exists (select 1 from public.enrolments e join public.sections x on x.section_id = e.section_id
                    where e.reg_no = st.reg_no and x.teacher_id = app.my_employee_id())
  )
  select w.program, t.course_code, count(distinct w.reg_no)::int, count(*)::int, count(*) filter (where si.correct)::int
    from who w join public.nsct_sessions s on s.reg_no = w.reg_no
    join public.nsct_session_items si on si.session_id = s.id and si.correct is not null
    join public.nsct_items i on i.id = si.item_id join public.nsct_topics t on t.id = i.topic_id
   group by w.program, t.course_code
$$;

revoke all on function public.nsct_practice_start(text, int), public.nsct_practice_next(uuid), public.nsct_practice_answer(uuid, text, text),
  public.nsct_mock_start(), public.nsct_mock_paper(uuid), public.nsct_mock_save(uuid, text, text), public.nsct_mock_finish(uuid),
  public.nsct_mock_result(uuid), public.nsct_my_progress(), public.nsct_readiness() from public, anon;
grant execute on function public.nsct_practice_start(text, int), public.nsct_practice_next(uuid), public.nsct_practice_answer(uuid, text, text),
  public.nsct_mock_start(), public.nsct_mock_paper(uuid), public.nsct_mock_save(uuid, text, text), public.nsct_mock_finish(uuid),
  public.nsct_mock_result(uuid), public.nsct_my_progress(), public.nsct_readiness() to authenticated;
revoke all on function app.nsct_public(public.nsct_items, int), app.nsct_mock_close(uuid) from public, anon, authenticated;

-- ================================================================ syllabus (HEC NSCT 2027 topics, BSCS and BSIT)
insert into public.nsct_courses (code, title, section, program, sort) values
  ('PF', 'Programming Fundamentals', 'core', null, 1),
  ('OOP', 'Object Oriented Programming', 'core', null, 2),
  ('DB', 'Database Systems', 'core', null, 3),
  ('DS', 'Data Structures', 'core', null, 4),
  ('IS', 'Information Security', 'core', null, 5),
  ('AI', 'Artificial Intelligence', 'core', null, 6),
  ('CN', 'Computer Networks', 'core', null, 7),
  ('SE', 'Software Engineering', 'core', null, 8),
  ('OS', 'Operating Systems', 'core', null, 9),
  ('AA', 'Analysis of Algorithms', 'core', null, 10),
  ('TA', 'Theory of Automata & Formal Languages', 'domain', 'BSCS', 11),
  ('CA', 'Computer Architecture', 'domain', 'BSCS', 12),
  ('PDC', 'Parallel & Distributed Computing', 'domain', 'BSCS', 13),
  ('WT', 'Web Technologies', 'domain', 'BSIT', 14),
  ('DBA', 'DB Administration & Management', 'domain', 'BSIT', 15),
  ('SNA', 'System & Network Administration', 'domain', 'BSIT', 16);

insert into public.nsct_topics (id, course_code, sort, title) values
  ('PF01', 'PF', 1, 'Problem solving, Von Neumann architecture, compilers, linkers and algorithms'),
  ('PF02', 'PF', 2, 'Basic data types, variables and input/output'),
  ('PF03', 'PF', 3, 'Arithmetic, comparison and logical operators'),
  ('PF04', 'PF', 4, 'Conditional statements and their execution flow'),
  ('PF05', 'PF', 5, 'Repetitive statements and their execution flow'),
  ('PF06', 'PF', 6, 'Lists, multi-dimensional lists and their memory organization'),
  ('PF07', 'PF', 7, 'Modular programming, functions and stack rolling/unrolling'),
  ('PF08', 'PF', 8, 'Strings and string operations'),
  ('PF09', 'PF', 9, 'Pointers/references, static and dynamic memory allocation'),
  ('PF10', 'PF', 10, 'File I/O operations'),
  ('OOP01', 'OOP', 1, 'Object oriented design: history, advantages and concepts'),
  ('OOP02', 'OOP', 2, 'Classes, objects and data encapsulation'),
  ('OOP03', 'OOP', 3, 'Constructors, destructors and access modifiers'),
  ('OOP04', 'OOP', 4, 'Const vs non-const functions, static data members and functions'),
  ('OOP05', 'OOP', 5, 'Function and operator overloading'),
  ('OOP06', 'OOP', 6, 'Identifying classes and relationships: composition and aggregation'),
  ('OOP07', 'OOP', 7, 'Inheritance and multiple inheritance'),
  ('OOP08', 'OOP', 8, 'Polymorphism, abstract classes and interfaces'),
  ('OOP09', 'OOP', 9, 'Generic programming, function and class templates, standard template library'),
  ('OOP10', 'OOP', 10, 'Object streams and data/object serialization'),
  ('OOP11', 'OOP', 11, 'Exception handling'),
  ('DB01', 'DB', 1, 'Database concepts, database approach vs file-based systems, architecture'),
  ('DB02', 'DB', 2, 'Three-level schema architecture and data independence'),
  ('DB03', 'DB', 3, 'Relational data model: attributes, schemas, tuples, domains and keys'),
  ('DB04', 'DB', 4, 'Integrity constraints'),
  ('DB05', 'DB', 5, 'Relational algebra: selection, projection, Cartesian product and joins'),
  ('DB06', 'DB', 6, 'Functional dependencies, normalization and normal forms'),
  ('DB07', 'DB', 7, 'Entity relationship model and ER diagrams'),
  ('DB08', 'DB', 8, 'SQL: joins and sub-queries'),
  ('DB09', 'DB', 9, 'SQL: grouping and aggregation'),
  ('DB10', 'DB', 10, 'Concurrency control'),
  ('DB11', 'DB', 11, 'Database backup and recovery'),
  ('DB12', 'DB', 12, 'Indexes'),
  ('DB13', 'DB', 13, 'NoSQL systems'),
  ('DS01', 'DS', 1, 'Abstract data types, complexity analysis and Big Oh notation'),
  ('DS02', 'DS', 2, 'Stacks (linked list and array implementations)'),
  ('DS03', 'DS', 3, 'Recursion, analyzing recursive algorithms, divide and conquer'),
  ('DS04', 'DS', 4, 'Sorting algorithms'),
  ('DS05', 'DS', 5, 'Queues, deques and priority queues'),
  ('DS06', 'DS', 6, 'Linked lists, their types and sorted linked lists'),
  ('DS07', 'DS', 7, 'Searching unsorted arrays and binary search'),
  ('DS08', 'DS', 8, 'Hashing and indexing: open addressing and chaining'),
  ('DS09', 'DS', 9, 'Trees, tree traversals and binary search trees'),
  ('DS10', 'DS', 10, 'Heaps, M-way trees and balanced trees'),
  ('DS11', 'DS', 11, 'Graphs: BFS, DFS, topological order, shortest path, matrix and list representations'),
  ('DS12', 'DS', 12, 'Memory management and garbage collection'),
  ('IS01', 'IS', 1, 'Information security foundations and security design principles'),
  ('IS02', 'IS', 2, 'Symmetric and asymmetric cryptography and encryption'),
  ('IS03', 'IS', 3, 'Hash functions, digital signatures and key management'),
  ('IS04', 'IS', 4, 'Authentication and access control'),
  ('IS05', 'IS', 5, 'Software security, vulnerabilities, protections and malware'),
  ('IS06', 'IS', 6, 'Database security'),
  ('IS07', 'IS', 7, 'Network security, firewalls and intrusion detection'),
  ('IS08', 'IS', 8, 'Security policies, policy enforcement and risk assessment'),
  ('IS09', 'IS', 9, 'Cybercrime, law, ethics, privacy and anonymity of data'),
  ('AI01', 'AI', 1, 'Introduction to AI and knowledge-based systems'),
  ('AI02', 'AI', 2, 'Reasoning and knowledge representation'),
  ('AI03', 'AI', 3, 'Uninformed search'),
  ('AI04', 'AI', 4, 'Informed search and heuristics'),
  ('AI05', 'AI', 5, 'Local search'),
  ('AI06', 'AI', 6, 'Game playing: min-max and alpha-beta pruning'),
  ('AI07', 'AI', 7, 'Case studies: General Problem Solver, Eliza, Student, Macsyma'),
  ('AI08', 'AI', 8, 'Learning from examples and artificial neural networks'),
  ('AI09', 'AI', 9, 'Natural language processing'),
  ('AI10', 'AI', 10, 'Recent trends and applications of AI algorithms (Python)'),
  ('CN01', 'CN', 1, 'Protocol architecture, networking basics and topologies'),
  ('CN02', 'CN', 2, 'Layered architecture'),
  ('CN03', 'CN', 3, 'Physical layer'),
  ('CN04', 'CN', 4, 'Data link layer, multiple access techniques and MAC addressing'),
  ('CN05', 'CN', 5, 'Circuit switching and packet switching'),
  ('CN06', 'CN', 6, 'LAN technologies and wireless networks'),
  ('CN07', 'CN', 7, 'Networking devices'),
  ('CN08', 'CN', 8, 'Network layer protocols, IPv4, IPv6 and IP addressing'),
  ('CN09', 'CN', 9, 'Subnetting and CIDR'),
  ('CN10', 'CN', 10, 'Routing protocols'),
  ('CN11', 'CN', 11, 'Transport layer: ports, sockets, connections, flow and congestion control'),
  ('CN12', 'CN', 12, 'Application layer protocols'),
  ('CN13', 'CN', 13, 'Latest trends in computer networks'),
  ('SE01', 'SE', 1, 'Nature of software and professional software development'),
  ('SE02', 'SE', 2, 'Software process structure and process models'),
  ('SE03', 'SE', 3, 'Agile development, agile process models and techniques'),
  ('SE04', 'SE', 4, 'Requirements engineering, functional and non-functional requirements'),
  ('SE05', 'SE', 5, 'Context, interaction, structural and behavioral models; model-driven engineering'),
  ('SE06', 'SE', 6, 'Architectural design'),
  ('SE07', 'SE', 7, 'Design and implementation, UML diagrams and design patterns'),
  ('SE08', 'SE', 8, 'Software testing and quality assurance'),
  ('SE09', 'SE', 9, 'Software evolution'),
  ('SE10', 'SE', 10, 'Project management and project planning'),
  ('SE11', 'SE', 11, 'Configuration management'),
  ('SE12', 'SE', 12, 'Software process improvement'),
  ('OS01', 'OS', 1, 'Operating system basics and system calls'),
  ('OS02', 'OS', 2, 'Process concept and inter-process communication'),
  ('OS03', 'OS', 3, 'Multithreaded programming, multithreading models and threading issues'),
  ('OS04', 'OS', 4, 'Process, thread and multiple-processor scheduling'),
  ('OS05', 'OS', 5, 'Synchronization, critical sections, hardware support and classic problems'),
  ('OS06', 'OS', 6, 'Deadlocks: detection and recovery'),
  ('OS07', 'OS', 7, 'Memory management, swapping and contiguous allocation'),
  ('OS08', 'OS', 8, 'Segmentation and paging'),
  ('OS09', 'OS', 9, 'Virtual memory, demand paging, thrashing and memory-mapped files'),
  ('OS10', 'OS', 10, 'File systems, directories and free-space management'),
  ('OS11', 'OS', 11, 'Disk structure, disk scheduling and swap-space management'),
  ('OS12', 'OS', 12, 'Protection, security and virtual machines'),
  ('AA01', 'AA', 1, 'Role of algorithms; nature and size of input'),
  ('AA02', 'AA', 2, 'Asymptotic notation: Big-O, little-o, Omega, Theta'),
  ('AA03', 'AA', 3, 'Recurrence relations'),
  ('AA04', 'AA', 4, 'Brute force approach'),
  ('AA05', 'AA', 5, 'Divide and conquer: merge sort and quick sort'),
  ('AA06', 'AA', 6, 'Greedy approach'),
  ('AA07', 'AA', 7, 'Dynamic programming and its elements'),
  ('AA08', 'AA', 8, 'Search trees, heaps and hashing'),
  ('AA09', 'AA', 9, 'Graph algorithms, shortest paths and sparse graphs'),
  ('AA10', 'AA', 10, 'String matching'),
  ('AA11', 'AA', 11, 'Introduction to complexity classes'),
  ('TA01', 'TA', 1, 'Language definitions, regular expressions and regular languages'),
  ('TA02', 'TA', 2, 'Finite automata'),
  ('TA03', 'TA', 3, 'Pumping lemma and non-regular languages'),
  ('TA04', 'TA', 4, 'CFGs, derivations, derivation trees and ambiguity'),
  ('TA05', 'TA', 5, 'Simplifying CFLs, normal forms, parsing and PDAs'),
  ('TA06', 'TA', 6, 'Decidability and context-sensitive languages'),
  ('TA07', 'TA', 7, 'Turing machines, Post machines, variations and the universal TM'),
  ('CA01', 'CA', 1, 'Performance and energy'),
  ('CA02', 'CA', 2, 'Instruction set architecture, formats, addressing modes, RISC vs CISC'),
  ('CA03', 'CA', 3, 'Computer arithmetic: integer and IEEE 754 floating point'),
  ('CA04', 'CA', 4, 'Single-cycle and multi-cycle datapath and control'),
  ('CA05', 'CA', 5, 'Pipelining, hazards, forwarding, stalls and branch prediction'),
  ('CA06', 'CA', 6, 'Memory hierarchy, cache organization, policies and performance'),
  ('CA07', 'CA', 7, 'Virtual memory, page tables and TLBs'),
  ('CA08', 'CA', 8, 'Instruction-level parallelism: superscalar and out-of-order execution'),
  ('CA09', 'CA', 9, 'Data- and thread-level parallelism: SIMD, GPUs, multicore and cache coherence'),
  ('CA10', 'CA', 10, 'I/O, buses and storage'),
  ('PDC01', 'PDC', 1, 'Synchronous/asynchronous computation and programming models'),
  ('PDC02', 'PDC', 2, 'Concurrency control and synchronization'),
  ('PDC03', 'PDC', 3, 'Parallel architectures, MIMD/SIMD and interconnection topologies'),
  ('PDC04', 'PDC', 4, 'GPU architecture and programming'),
  ('PDC05', 'PDC', 5, 'Memory hierarchies and memory consistency models'),
  ('PDC06', 'PDC', 6, 'Message passing (MPI) and multithreaded programming'),
  ('PDC07', 'PDC', 7, 'Parallel algorithms'),
  ('PDC08', 'PDC', 8, 'Performance analysis, scalability, load balancing and scheduling'),
  ('PDC09', 'PDC', 9, 'Fault tolerance, heterogeneity, power and storage systems'),
  ('PDC10', 'PDC', 10, 'Tools: CUDA, OpenMP, MPICH, Hadoop and cloud platforms'),
  ('WT01', 'WT', 1, 'Internet and web architecture, HTTP'),
  ('WT02', 'WT', 2, 'HTML5 and CSS3'),
  ('WT03', 'WT', 3, 'Responsive design'),
  ('WT04', 'WT', 4, 'JavaScript and the DOM'),
  ('WT05', 'WT', 5, 'Client-side frameworks'),
  ('WT06', 'WT', 6, 'Server-side programming (Node.js or PHP)'),
  ('WT07', 'WT', 7, 'RESTful services and APIs'),
  ('WT08', 'WT', 8, 'Database connectivity'),
  ('WT09', 'WT', 9, 'Sessions and authentication'),
  ('WT10', 'WT', 10, 'Web security basics'),
  ('WT11', 'WT', 11, 'Web hosting and deployment'),
  ('DBA01', 'DBA', 1, 'DBA roles, DBMS architecture and installation'),
  ('DBA02', 'DBA', 2, 'Storage structures'),
  ('DBA03', 'DBA', 3, 'User and privilege management'),
  ('DBA04', 'DBA', 4, 'Database security and auditing'),
  ('DBA05', 'DBA', 5, 'Backup and recovery strategies'),
  ('DBA06', 'DBA', 6, 'Monitoring and performance tuning'),
  ('DBA07', 'DBA', 7, 'Indexing and query optimization'),
  ('DBA08', 'DBA', 8, 'High availability and replication'),
  ('DBA09', 'DBA', 9, 'Data migration'),
  ('SNA01', 'SNA', 1, 'Role of a system administrator; installing Linux and Windows servers'),
  ('SNA02', 'SNA', 2, 'User and group management'),
  ('SNA03', 'SNA', 3, 'File systems and storage'),
  ('SNA04', 'SNA', 4, 'Process and service management'),
  ('SNA05', 'SNA', 5, 'Scripting for automation'),
  ('SNA06', 'SNA', 6, 'Network configuration and services (DNS, DHCP, web, mail)'),
  ('SNA07', 'SNA', 7, 'Directory services'),
  ('SNA08', 'SNA', 8, 'Monitoring and logging'),
  ('SNA09', 'SNA', 9, 'Backup and recovery'),
  ('SNA10', 'SNA', 10, 'Basic system hardening');

-- ================================================================ content loader (scripts/nsct-load.ts)
-- Adds or refreshes notes, questions and Part B scenarios from the content files. A note or question
-- that a teacher or the HOD has edited (updated_by set) is never overwritten.
-- Run by the server (secret key) or by the HOD's account; refused for everyone else.
create or replace function public.nsct_load(p jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare n_notes int := 0; n_items int := 0; n_sc int := 0; k text; v jsonb; q jsonb;
begin
  if auth.uid() is not null and not app.is_admin() then raise exception 'Only the HOD can load NSCT content' using errcode = '42501'; end if;
  perform set_config('app.nsct_loading', 'on', true);
  for q in select * from jsonb_array_elements(coalesce(p->'courses', '[]')) loop
    insert into public.nsct_courses (code, title, section, program, sort)
    values (q->>'code', q->>'title', q->>'section', q->>'program', (q->>'sort')::int)
    on conflict (code) do update set title = excluded.title, section = excluded.section, program = excluded.program, sort = excluded.sort;
  end loop;
  for q in select * from jsonb_array_elements(coalesce(p->'topics', '[]')) loop
    insert into public.nsct_topics (id, course_code, sort, title) values (q->>'id', q->>'course_code', (q->>'sort')::int, q->>'title')
    on conflict (id) do update set course_code = excluded.course_code, sort = excluded.sort, title = excluded.title;
  end loop;
  for k, v in select * from jsonb_each(coalesce(p->'notes', '{}')) loop
    insert into public.nsct_notes (topic_id, content) values (k, v)
      on conflict (topic_id) do update set content = excluded.content where public.nsct_notes.updated_by is null;
    n_notes := n_notes + 1;
  end loop;
  for q in select * from jsonb_array_elements(coalesce(p->'questions', '[]')) loop
    insert into public.nsct_items (id, topic_id, difficulty, skill, stem, code, option_a, option_b, option_c, option_d, answer, explanation)
    values (q->>'id', q->>'topic', (q->>'d')::smallint, q->>'skill', q->>'q', nullif(q->>'code', ''),
            q->'o'->>0, q->'o'->>1, q->'o'->>2, q->'o'->>3, q->>'a', q->>'why')
    on conflict (id) do update set topic_id = excluded.topic_id, difficulty = excluded.difficulty, skill = excluded.skill,
      stem = excluded.stem, code = excluded.code, option_a = excluded.option_a, option_b = excluded.option_b,
      option_c = excluded.option_c, option_d = excluded.option_d, answer = excluded.answer, explanation = excluded.explanation
      where public.nsct_items.updated_by is null;
    n_items := n_items + 1;
  end loop;
  for q in select * from jsonb_array_elements(coalesce(p->'scenarios', '[]')) loop
    insert into public.nsct_scenarios (id, area, title, teaser, problem, sort)
    values (q->>'id', q->>'area', q->>'title', q->>'teaser', q->>'problem', coalesce((q->>'sort')::int, 0))
    on conflict (id) do update set area = excluded.area, title = excluded.title, teaser = excluded.teaser, problem = excluded.problem, sort = excluded.sort;
    n_sc := n_sc + 1;
  end loop;
  perform set_config('app.nsct_loading', 'off', true);
  return jsonb_build_object('notes', n_notes, 'questions', n_items, 'scenarios', n_sc);
end $$;
revoke all on function public.nsct_load(jsonb) from public, anon;
grant execute on function public.nsct_load(jsonb) to authenticated, service_role;
