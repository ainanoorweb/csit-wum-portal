# CS & IT Department Portal (csit-wum-portal)

Student, teacher and HOD portal for the Institute of CS & IT, The Women University Multan.
It is a separate project from the public website.

**Status: complete (Phases 0–8).** All data in `data/` and on the current Supabase project is
**dummy data**. Before real use, follow [Going live with real data](#going-live-with-real-data).

Built with Next.js (App Router, TypeScript, Tailwind) and Supabase (database, login, file storage).
Every page works on a phone.

---

## What each person can do

**Students** (`/student`)
- Dashboard, my courses (marks with class average, weekly materials), timetable and exam date sheet.
- Attendance, with "you can miss N more" or "you must attend all the rest".
- Assignments: upload work (and replace it) until the deadline.
- GPA planner, results with CGPA, an unofficial transcript PDF, fees, requests and notices.
- **NSCT prep** (`/student/nsct`): exam countdown and paper pattern, the HEC NSCT 2027 syllabus for
  their degree (10 core + 3 BSCS or BSIT domain courses, 170 topics), a short note for each topic,
  adaptive topic and course practice, a timed 2-hour mock (60 MCQs), progress by course and topic, and
  Part B prompt-writing practice with a self-check list. Answers are checked in the database, never sent early.
- The final year project page, and an anonymous rating for each teacher.

**Teachers** (`/teacher`)
- Dashboard (today's classes, sheets to finish, students who need attention).
- Mark attendance (everyone present, tap A or L, save once).
- Gradebook: live percentage and grade, Excel download and upload, change log, submit for approval.
- Assessments (with student submissions to download), needs attention, advisees, materials and notices.
- Final year project groups they supervise; anonymous evaluation results for their own classes.
- NSCT question bank: check, correct, retire and add questions; NSCT readiness of their students by course (no names).

**HOD / admin** (`/admin`)
- Overview of every class, approvals (approve and lock a marks sheet, or return it with a note), requests.
- People and classes: add and edit students, teachers, courses, classes and enrolments; create logins
  and turn them off and on.
- Import a whole semester from Excel (checked first; everything is saved or nothing is).
- Final year project groups, evaluation results, email alerts and the audit log.
- NSCT question bank and readiness for all students.

## How it stays safe

- There is **no public sign-up**. Only the HOD creates accounts, and the database refuses any other.
- Every rule is checked in the database (row level security), not only by hiding buttons:
  a student can't read another student's data by changing a link, and a teacher can't open another
  teacher's class.
- Submitted and approved marks can't be changed, even by a direct request.
- 5 wrong passwords in 15 minutes lock that email for 15 minutes. Password reset is by email.
- Files are in private storage. They open only through links that last 60 seconds. Only PDF, DOCX,
  PPTX, XLSX, ZIP, JPG and PNG up to 10 MB are accepted, and the server checks that a file really is
  what its name says.
- Teacher ratings are stored with nothing linking them to the student, and results show only once
  5 or more students in a class have answered.
- The portal doesn't collect CNIC, home address or medical details.

---

## Set up from the beginning

You need: a Supabase account (supabase.com), a Vercel account (vercel.com) linked to this GitHub
repository, and Node.js 20 or newer on your computer.

### 1. Database (Supabase)

1. Create a Supabase project.
2. Open **SQL Editor** and run every file in `supabase/migrations/`, one by one, in name order.
3. For a demo, also run `supabase/seed.sql` (the dummy data). For real use, skip it and import
   your own workbook later (step 5).
4. In **Authentication -> Sign In / Providers**, turn **off** "Allow new users to sign up" and set the
   minimum password length to 8. (The database blocks sign-ups anyway; this is a second lock.)

### 2. Settings file

Copy `.env.example` to `.env.local` and fill it in. Each line says where the value comes from.
`.env.local` is ignored by git. **Never paste keys or passwords in chat, email or code.**

### 3. Put it online (Vercel)

1. In Vercel, add a new project from this GitHub repository. The defaults are right for Next.js.
2. Under **Environment Variables**, add the same names as in `.env.local`, except
   `DATABASE_URL` and `TEST_DATABASE_URL`. Those two are only for your own computer.
3. Deploy. Put the address Vercel gives you (or your own domain) in `NEXT_PUBLIC_SITE_URL` and redeploy.
4. In Supabase **Authentication -> URL Configuration**, set **Site URL** to that address and add
   `<address>/auth/callback` to **Redirect URLs** (password reset links land there).

### 4. The first HOD account

On your computer, with `.env.local` filled in:

```bash
npm install
```

```bash
npm run admin:create -- hod@your-university.edu.pk
```

The password is random and never shown. The HOD opens the portal, chooses **Forgot password?**
and sets their own. After that, the HOD creates every other account from **People and classes**.

### 5. Load the semester

The HOD opens **Import data**, downloads the blank template, fills it in and uploads it. The portal
lists every problem (sheet, row and what is wrong) before anything is saved.

---

## Going live with real data

The current Supabase project holds only dummy data and three test accounts. Before real use:

1. In the workbook's **Settings** sheet, leave `demo_today` **empty**. The dummy data sets it to
   2026-12-22, which makes the portal pretend that is today. Empty means the real date in Pakistan.
2. Import the real workbook. It replaces the dummy students, teachers and classes.
3. Delete the three test logins (listed in `test-accounts.local.md`) in Supabase
   **Authentication -> Users**.
4. Make a backup (below) and check that it opens.

## Every new semester

1. Make a backup first.
2. Mark finished final year projects as **completed** (they go to the archive).
3. Fill in the template for the new term (change `current_term`, `term_start` and `term_end` in
   Settings) and import it. Rows missing from the file are removed, but login accounts, requests and
   uploaded files are kept. If the file would remove something they still need, nothing is saved and
   the page says what.

## Backups

Make one at least every week during the semester, and always before an import.

```bash
npm run backup
```

- This saves every table to `backups/<date-time>/tables/`. It needs `DATABASE_URL` in `.env.local`
  (Supabase **Connect** -> connection string, with your database password).
- If `SUPABASE_SERVICE_ROLE_KEY` is also set, every uploaded file is saved to `backups/<date-time>/files/`.
- `backups/` is ignored by git, because it holds real student data. Keep copies somewhere safe and
  private, such as an encrypted drive. Don't use a public folder.
- Your Supabase plan may also keep its own backups. See **Database -> Backups** in the dashboard.

To restore after a mistake (for example a wrong import):

```bash
npm run restore -- backups/<folder>
```

It asks you to type `RESTORE`, then puts every table back exactly as it was in that backup, all in
one step. If anything goes wrong, nothing changes. Login accounts are not touched. If files were also
lost, upload the `files/` folder again in **Storage -> portal-files**, keeping the same folder paths.

## Email alerts (optional)

The portal can email students about low attendance (at most once a week per class) and assignments
due within 2 days that they haven't uploaded. The same alert is never sent twice.

1. Make an account at resend.com, add your university domain there, and create an API key.
2. Set `RESEND_API_KEY` and `ALERT_FROM` (for example `CS & IT Portal <portal@your-domain>`).
   The HOD can then preview and send alerts from **Email alerts**.
3. For the automatic daily run, also set `SUPABASE_SERVICE_ROLE_KEY` and `CRON_SECRET`
   (16 or more random characters). `vercel.json` runs it every day at 04:17 UTC (09:17 in Pakistan).

Test addresses such as `example.edu` are never emailed.

---

## NSCT content

Notes, questions and Part B scenarios live in `content/nsct/` (one JSON file per course, plus
`syllabus.json` and `scenarios.json`). All of it is original practice material written for the HEC
syllabus topics; there are no official NSCT past papers. To load new or changed content into the live
project:

```bash
npm run nsct:load -- --check   # check the files only
npm run nsct:load              # load (secret key, or the HOD account from NSCT_HOD_EMAIL / NSCT_HOD_PASSWORD)
```

A question or note a teacher or the HOD has edited in the portal is never overwritten by the loader.
Exam facts (dates, pattern, Part B marking) are in `lib/nsct/facts.ts`; update them if HEC changes anything.

## Tests and checks

```bash
npm test
```

This runs 127 tests on a local PostgreSQL 16 database. They cover calculations, the section 11
numbers, permissions, imports, files, the Phase 7 features, and backup and restore. Tests rebuild the
database at `TEST_DATABASE_URL` with a small stand-in for Supabase (`supabase/tests/local_shim.sql`,
local only).

```bash
npm run check:live
```

This signs in to the live project as the three test accounts and makes 16 checks of what each can
see and change. It needs the passwords in `test-accounts.local.md`, which is ignored by git.

### Supabase advisor notes

In **Advisors -> Security** some items are listed on purpose:
- `login_failed` and `login_locked_seconds` can be called before signing in, because the login page
  needs them.
- `app.login_attempts` and `evaluation_answers` have no policies, so nobody can read them directly.
- The other functions listed (`import_workbook`, `class_averages`, `advisee_attendance`,
  `nsct_answer`, `fyp_*`, `submit_evaluation`, `evaluation_results`) check inside who is asking.
  They return only what that person may see.
- **Leaked password protection** is a dashboard setting that is only offered on paid plans.

Under **Performance**, "multiple permissive policies" is expected: the HOD's rule and the normal rule
sit side by side. It doesn't matter at this size.

## Known limits

- Creating accounts from the portal and the daily alert run need `SUPABASE_SERVICE_ROLE_KEY` on the
  server.
- If someone closes the page in the middle of an upload, the unused file can stay in storage.
  It is private and harmless.
- There is no "download all submissions as one ZIP". Teachers download files one by one.
- Login lockout counts attempts made through the portal's login page. Supabase's own per-address
  limits apply to anything else.

## What is where

| Path | What it is |
|---|---|
| `app/` | Pages: login, password reset, `student/`, `teacher/`, `admin/`, file links, `api/alerts` |
| `components/` | Shared page parts (layout, file picker, project archive, evaluation results) |
| `lib/calc/` | Attendance, forecast, marks, grade, GPA, CGPA, planner, "today" |
| `lib/auth/` | Login, lockout, role checks |
| `lib/import/workbook.ts` | Reads and checks the Excel workbook |
| `lib/files/`, `lib/extras/`, `lib/alerts/` | Uploads, Phase 7 features, email alerts |
| `supabase/migrations/` | Every database change, in order: tables, security rules, functions |
| `supabase/seed.sql` | The dummy data as SQL |
| `scripts/` | `backup`, `restore`, `create-admin`, test accounts, live checks, local test database |
| `tests/` | All automatic tests |
| `data/` | Dummy data workbook and the blank template |
