# CS & IT Department Portal (csit-wum-portal)

Student, teacher and HOD portal for the Institute of CS & IT, The Women University Multan.
Separate project from the public website. **All data in `data/` is dummy data.**

Status: **Phase 7 (extra features) done.** Phase 8 is the final check.

**Phase 7:**
- *NSCT practice* (students): one question at a time, the answer and explanation after each, then a
  score by topic and a history. Answers can't be read in advance: `nsct_answer()` checks each one.
- *Final year project hub*: the HOD forms groups and picks a supervisor (`/admin/projects`). Members
  send the proposal (with an optional file) and upload milestone work; the supervisor approves or
  returns with a note and adds milestones (`/teacher/project`). When the HOD marks a project completed it
  goes to the archive, which everyone signed in can read (title, abstract, supervisor, member names).
- *Anonymous teacher evaluation*: 5 questions (1 to 5) and an optional comment, once per class.
  Who answered and what they answered are stored apart with nothing linking them, and results show
  only once 5 or more students have answered (teachers see their own classes, the HOD sees all).
- *Email alerts*: low attendance (at most once a week per class) and assignments due within 2 days
  that are not uploaded. The HOD sees and sends them at `/admin/alerts`; a daily run is set in
  `vercel.json`. Needs on the server: `RESEND_API_KEY` and `ALERT_FROM` (a sender on your own domain,
  from resend.com), and for the daily run also `SUPABASE_SERVICE_ROLE_KEY` and `CRON_SECRET`
  (16+ random characters). Test addresses such as example.edu are never emailed.

**Files** (Phase 6): students upload assignment work and can replace it until the deadline; teachers see
who submitted, download each file, and upload course materials. Files live in the private storage
bucket `portal-files` (10 MB limit; PDF, DOCX, PPTX, XLSX, ZIP, JPG, PNG only). The browser sends a file
straight to storage through a one-time upload link, because hosting limits server requests to a few MB.
The server then checks the file's first bytes and deletes it if it is not really that type. Files open
only through links that work for 60 seconds, made for someone the storage rules allow: the student
herself, the class teacher or the HOD. Workbook imports keep uploaded materials.

HOD pages (`/admin/...`): overview (attendance and marks by class, students below the minimum, sheets
waiting), approvals (approve and lock, or return with a note), requests (approve or decline with a
reply), people and classes (add and edit students, teachers, courses, classes and enrolments; turn
login accounts off and on; create logins), import data (check, preview counts, then save everything or
nothing; every problem with its sheet and row; blank template download) and the audit log.

**Creating login accounts from the portal** needs the Supabase secret key on the server, as
`SUPABASE_SERVICE_ROLE_KEY` in `.env.local` (or the hosting settings). It never goes to the browser.
Without it the page says so, and accounts can be made in the Supabase dashboard
(Authentication -> Users), with `{"portal_invited": true}` in the user's app metadata and a row in
`profiles`.

**Import** goes through `import_workbook()`, one database transaction that only the HOD can run. Rows
in the file are added or updated and rows missing from the file are removed, but login accounts,
requests and submitted files are kept: if the file would remove a student, teacher, class or
assessment one of them still needs, nothing is saved and the page says which.

Teacher pages (`/teacher/...`): dashboard (week timetable, today's classes with attendance still to
mark, marks sheet status, students who need attention), mark attendance (everyone present, tap A or L,
save once; a saved date needs a reason), gradebook (live % and grade, grade distribution, Excel download
and upload, change log, submit for approval), assessments (add, edit, publish, delete, weight check,
submissions list), needs attention (below the attendance minimum or below 55% so far, with the reason),
advisees (CGPA, credits, attendance in every course) and materials and notices for their own classes.
Saving goes through `save_attendance()` and `save_marks()` (all or nothing, run as the teacher so
row level security applies). File upload comes in Phase 6.

Student pages (`/student/...`): dashboard, my courses (marks with class average, teacher, weekly
materials), timetable with today highlighted and the final exam date sheet, attendance with
"can miss / must attend" forecasts, assignments (upload comes in Phase 6), GPA planner, results with
CGPA, credit progress and an unofficial transcript PDF, fees, requests, and notices. Every query runs
as the signed-in student through row level security. Class averages come from
`class_averages()`, which only returns averages of 3 or more marks for a class you are in.

**Supabase project:** `csit-wum-portal` (ref `zmopyrmaumsctxebrqsq`, region Mumbai `ap-south-1`).
All migrations in `supabase/migrations/` are applied and the dummy data is loaded (checked table by
table against the workbook). Test accounts exist for Ayesha Khan (student), Dr. Sana Mahmood (teacher)
and a test HOD; their passwords are only in `test-accounts.local.md` on the machine that created them.

## What is here

| Path | What it is |
|---|---|
| `supabase/migrations/` | Every database change, in order: tables, security rules (RLS), cross-table rules and audit log |
| `supabase/seed.sql` | Dummy data as SQL, generated from the workbook (`npm run db:seed-sql`) |
| `scripts/seed.ts` | Loads a workbook straight into the database (`npm run db:seed`) |
| `lib/import/workbook.ts` | Reads and checks the workbook; reports sheet, row and problem |
| `lib/calc/` | Attendance, forecast, marks, grade, GPA, CGPA, planner, "today" |
| `app/` | Next.js pages: login, password reset, role dashboards |
| `lib/auth/` | Login, lockout, role checks |
| `scripts/create-test-users.ts` | Creates the three test accounts |
| `tests/` | Calculation, data, permission and login tests |

## Set up the database on Supabase

1. Create a project at supabase.com (free plan is fine).
2. In the project, open **SQL Editor** and run each file in `supabase/migrations/` in name order.
3. Then run `supabase/seed.sql` to load the dummy data.
4. Copy `.env.example` to `.env.local` and fill in the keys from **Project Settings -> API**.
   `.env.local` is ignored by git. Never paste keys in chat or code.

## Set up login (Phase 2)

1. Run `supabase/migrations/20261222000400_login_lockout.sql` in the SQL Editor too.
2. In Supabase **Authentication -> Sign In / Providers**, turn **off** "Allow new users to sign up"
   (only the admin creates accounts) and set the minimum password length to 8.
3. In **Authentication -> URL Configuration**, set the Site URL to the portal's address and add
   `<portal address>/auth/callback` to the Redirect URLs (password reset links land there).
4. Fill `.env.local` from `.env.example`, then:

```bash
npm run users:create   # test student, teacher and HOD; passwords go to test-accounts.local.md (git-ignored)
npm run dev            # http://localhost:3000
```

Login rules: 5 wrong passwords in 15 minutes locks that email for 15 minutes (fixed in the database;
the login page needs only the publishable key). Note: anyone can still call Supabase's sign-in API
directly, which skips this counter; Supabase's own per-IP rate limits apply there. A stricter lock at
the Auth level needs Supabase's "password verification" hook, which is on paid plans.
Sign-up is closed twice: turn it off in the dashboard, and the database also refuses any login user
the admin didn't create (`app_metadata.portal_invited`). Password reset is by
email, and the answer is the same whether or not the email has an account. Signed-out visitors are
sent to the login page, and each role can open only its own area (checked on the server and in the database).

The dummy emails end in `example.edu`, so reset emails to them can't actually be received.
To test password reset, set `TEST_ADMIN_EMAIL` in `.env.local` to an inbox you own before `npm run users:create`.

### Still to do in the Supabase dashboard (one-time)

- **Authentication -> Sign In / Providers:** turn off "Allow new users to sign up" (the database already blocks it).
- **Authentication -> URL Configuration:** set the Site URL and add `<portal address>/auth/callback` once the portal is deployed.
- **Leaked password protection** (advisor warning) is a dashboard setting; it is only offered on paid plans.
- The advisor also lists `login_failed` / `login_locked_seconds` as callable without signing in, and
  `app.login_attempts` as having no policies. Both are on purpose: the login page must call the first two
  before anyone is signed in, and the counter table must not be readable by anyone.
  The Phase 7 functions (`nsct_answer`, `fyp_*`, `submit_evaluation`, `evaluation_results`) are listed
  for the same reason, and `evaluation_answers` has no policy on purpose: nobody may read single answers.
  `import_workbook()` is listed too: it checks inside that the caller is the HOD before doing anything.
  `class_averages()` and `advisee_attendance()` are also listed: they check inside who is asking and
  return only averages or counts, never another student's records.

`npm run check:live` signs in as each test account and checks what each can see and change (16 checks).

## Run the tests (local PostgreSQL 16)

```bash
npm install
npm test
```

Tests rebuild a local database (`TEST_DATABASE_URL`, default `postgres://postgres@localhost:54329/portal_test`)
with a small stand-in for Supabase's auth schema (`supabase/tests/local_shim.sql`, local only).
