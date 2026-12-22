-- Portal tables. One table per workbook sheet (same column names, lower case),
-- plus profiles, submissions, requests and audit_log.
-- Rules that need another table (marks <= total_marks, locked sheets) live in 0300_rules.

create schema if not exists app; -- private helpers, not exposed through the API

-- ---------------------------------------------------------------- settings and grading
create table public.settings (
  key   text primary key,
  value text
);

create table public.grading (
  grade       text primary key,
  min_percent numeric(5,2) not null check (min_percent between 0 and 100),
  max_percent numeric(5,2) not null check (max_percent between 0 and 100),
  points      numeric(3,2) not null check (points between 0 and 4),
  check (min_percent <= max_percent),
  unique (min_percent)
);

-- ---------------------------------------------------------------- people
create table public.teachers (
  employee_id  text primary key,
  name         text not null,
  email        text not null unique,
  designation  text not null,
  office_hours text,
  office       text
);

create table public.students (
  reg_no     text primary key,
  name       text not null,
  email      text not null unique,
  program    text not null check (program in ('BSCS', 'BSIT')),
  batch      text not null,
  semester   smallint not null check (semester between 1 and 8),
  section    text not null,
  advisor_id text not null references public.teachers (employee_id),
  status     text not null default 'Active' check (status in ('Active', 'Frozen', 'Dropped', 'Graduated'))
);
create index on public.students (advisor_id);

-- login user -> role and the student / teacher record it belongs to
create table public.profiles (
  user_id     uuid primary key references auth.users (id) on delete cascade,
  role        text not null check (role in ('student', 'teacher', 'admin')),
  reg_no      text unique references public.students (reg_no),
  employee_id text unique references public.teachers (employee_id),
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  check (
    (role = 'student' and reg_no is not null and employee_id is null) or
    (role = 'teacher' and employee_id is not null and reg_no is null) or
    (role = 'admin' and reg_no is null)
  )
);

-- ---------------------------------------------------------------- courses and classes
create table public.courses (
  course_code  text primary key,
  title        text not null,
  credit_hours smallint not null check (credit_hours between 0 and 6),
  semester     smallint not null check (semester between 1 and 8),
  prerequisite text references public.courses (course_code)
);

create table public.sections (
  section_id      text primary key,
  course_code     text not null references public.courses (course_code),
  class_name      text not null,
  teacher_id      text not null references public.teachers (employee_id),
  term            text not null,
  planned_classes smallint not null check (planned_classes > 0),
  -- draft -> submitted -> approved (locked), or submitted -> returned -> submitted
  marks_status    text not null default 'draft' check (marks_status in ('draft', 'submitted', 'approved', 'returned'))
);
create index on public.sections (teacher_id);

create table public.enrolments (
  reg_no     text not null references public.students (reg_no),
  section_id text not null references public.sections (section_id) on delete cascade,
  primary key (reg_no, section_id)
);
create index on public.enrolments (section_id);

create table public.timetable (
  id         bigint generated always as identity primary key,
  section_id text not null references public.sections (section_id) on delete cascade,
  day        text not null check (day in ('Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday')),
  start_time time not null,
  end_time   time not null,
  room       text not null,
  check (start_time < end_time),
  unique (section_id, day, start_time)
);

-- ---------------------------------------------------------------- attendance and marks
create table public.attendance (
  section_id text not null,
  date       date not null,
  reg_no     text not null,
  status     text not null check (status in ('P', 'A', 'L')),
  marked_by  uuid,
  updated_at timestamptz not null default now(),
  primary key (section_id, date, reg_no), -- one record per student per class per date
  foreign key (reg_no, section_id) references public.enrolments (reg_no, section_id) on delete cascade
);
create index on public.attendance (reg_no);

create table public.assessments (
  assessment_id text primary key,
  section_id    text not null references public.sections (section_id) on delete cascade,
  type          text not null check (type in ('Quiz', 'Assignment', 'Mid', 'Final', 'Lab')),
  title         text not null,
  total_marks   numeric(6,2) not null check (total_marks > 0),
  weightage     numeric(5,2) not null check (weightage > 0 and weightage <= 100),
  due_date      date not null,
  status        text not null default 'scheduled' check (status in ('scheduled', 'open', 'graded'))
);
create index on public.assessments (section_id);

create table public.marks (
  assessment_id text not null references public.assessments (assessment_id) on delete cascade,
  reg_no        text not null references public.students (reg_no),
  obtained      numeric(6,2) not null check (obtained >= 0), -- <= total_marks: trigger in 0300
  remarks       text,
  updated_at    timestamptz not null default now(),
  primary key (assessment_id, reg_no)
);
create index on public.marks (reg_no);

create table public.past_results (
  reg_no      text not null references public.students (reg_no),
  term        text not null,
  course_code text not null references public.courses (course_code),
  grade       text not null references public.grading (grade),
  primary key (reg_no, term, course_code)
);

create table public.fees (
  challan_no text primary key,
  reg_no     text not null references public.students (reg_no),
  term       text not null,
  amount     numeric(10,2) not null check (amount >= 0),
  due_date   date not null,
  status     text not null check (status in ('Paid', 'Unpaid'))
);
create index on public.fees (reg_no);

create table public.materials (
  id         bigint generated always as identity primary key,
  section_id text not null references public.sections (section_id) on delete cascade,
  week       smallint not null check (week between 1 and 20),
  title      text not null,
  type       text not null check (type in ('Slides', 'PDF', 'Video', 'Link')),
  link       text,
  file_path  text -- private storage path (Phase 6)
);
create index on public.materials (section_id);

create table public.announcements (
  id         text primary key,
  date       date not null,
  title      text not null,
  message    text not null,
  section_id text references public.sections (section_id) on delete cascade, -- empty = everyone
  posted_by  text not null -- 'Admin' or an employee_id
);

create table public.nsct_questions (
  id          text primary key,
  topic       text not null,
  question    text not null,
  option_a    text not null,
  option_b    text not null,
  option_c    text not null,
  option_d    text not null,
  answer      char(1) not null check (answer in ('A', 'B', 'C', 'D')),
  explanation text
);

-- ---------------------------------------------------------------- portal-only tables
create table public.submissions (
  id            bigint generated always as identity primary key,
  assessment_id text not null references public.assessments (assessment_id) on delete cascade,
  reg_no        text not null references public.students (reg_no),
  file_path     text not null,
  file_name     text not null,
  file_size     integer not null check (file_size > 0 and file_size <= 10485760), -- 10 MB
  submitted_at  timestamptz not null default now(),
  unique (assessment_id, reg_no) -- replacing a file updates this row
);

create table public.requests (
  id          bigint generated always as identity primary key,
  reg_no      text not null references public.students (reg_no),
  type        text not null check (type in ('leave', 'certificate', 'complaint', 'recheck')),
  section_id  text references public.sections (section_id),
  details     text not null check (length(details) between 3 and 2000),
  status      text not null default 'pending' check (status in ('pending', 'approved', 'declined')),
  reply       text,
  decided_by  uuid,
  created_at  timestamptz not null default now(),
  decided_at  timestamptz
);
create index on public.requests (reg_no);

create table public.audit_log (
  id         bigint generated always as identity primary key,
  at         timestamptz not null default now(),
  user_id    uuid,
  table_name text not null,
  record     jsonb not null, -- the row's key
  old_value  jsonb,
  new_value  jsonb,
  reason     text
);
create index on public.audit_log (table_name, at desc);
