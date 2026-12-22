# CS & IT Department Portal (csit-wum-portal)

Student, teacher and HOD portal for the Institute of CS & IT, The Women University Multan.
Separate project from the public website. **All data in `data/` is dummy data.**

Status: **Phase 1 (database) done.** Login and pages come in later phases.

## What is here

| Path | What it is |
|---|---|
| `supabase/migrations/` | Every database change, in order: tables, security rules (RLS), cross-table rules and audit log |
| `supabase/seed.sql` | Dummy data as SQL, generated from the workbook (`npm run db:seed-sql`) |
| `scripts/seed.ts` | Loads a workbook straight into the database (`npm run db:seed`) |
| `lib/import/workbook.ts` | Reads and checks the workbook; reports sheet, row and problem |
| `lib/calc/` | Attendance, forecast, marks, grade, GPA, CGPA, planner, "today" |
| `tests/` | Calculation, data and permission tests |

## Set up the database on Supabase

1. Create a project at supabase.com (free plan is fine).
2. In the project, open **SQL Editor** and run each file in `supabase/migrations/` in name order.
3. Then run `supabase/seed.sql` to load the dummy data.
4. Copy `.env.example` to `.env.local` and fill in the keys from **Project Settings -> API**.
   `.env.local` is ignored by git. Never paste keys in chat or code.

## Run the tests (local PostgreSQL 16)

```bash
npm install
npm test
```

Tests rebuild a local database (`TEST_DATABASE_URL`, default `postgres://postgres@localhost:54329/portal_test`)
with a small stand-in for Supabase's auth schema (`supabase/tests/local_shim.sql`, local only).
