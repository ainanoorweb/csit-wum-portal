# CS & IT Department Portal (csit-wum-portal)

Student, teacher and HOD portal for the Institute of CS & IT, The Women University Multan.
Separate project from the public website. **All data in `data/` is dummy data.**

Status: **Phase 2 (login) done.** Student, teacher and HOD pages come in Phases 3 to 5.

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

Login rules: 5 wrong passwords in 15 minutes locks that email for 15 minutes. Password reset is by
email, and the answer is the same whether or not the email has an account. Signed-out visitors are
sent to the login page, and each role can open only its own area (checked on the server and in the database).

The dummy emails end in `example.edu`, so reset emails to them can't actually be received.
To test password reset, set `TEST_ADMIN_EMAIL` in `.env.local` to an inbox you own before `npm run users:create`.

## Run the tests (local PostgreSQL 16)

```bash
npm install
npm test
```

Tests rebuild a local database (`TEST_DATABASE_URL`, default `postgres://postgres@localhost:54329/portal_test`)
with a small stand-in for Supabase's auth schema (`supabase/tests/local_shim.sql`, local only).
