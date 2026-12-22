import pg from 'pg';
import { resetLocal } from '../scripts/reset-local.ts';

export const URL = process.env.TEST_DATABASE_URL ?? 'postgres://postgres@localhost:54329/portal_test';
export const IDS = {
  student: '00000000-0000-4000-8000-000000000001', // BSCS-F24-001
  teacher1: '00000000-0000-4000-8000-000000000002', // T-01
  teacher2: '00000000-0000-4000-8000-000000000003', // T-02
  admin: '00000000-0000-4000-8000-000000000004',
};

export async function setupDb() {
  await resetLocal(URL);
  const c = new pg.Client({ connectionString: URL });
  await c.connect();
  await c.query(`insert into auth.users (id, email, raw_app_meta_data) select id, e, '{"portal_invited": true}' from unnest(array[$1,$2,$3,$4]::uuid[], array['s@test','t1@test','t2@test','a@test']) x(id, e)`,
    [IDS.student, IDS.teacher1, IDS.teacher2, IDS.admin]);
  await c.query(`insert into public.profiles (user_id, role, reg_no, employee_id) values
    ($1,'student','BSCS-F24-001',null),($2,'teacher',null,'T-01'),($3,'teacher',null,'T-02'),($4,'admin',null,null)`,
    [IDS.student, IDS.teacher1, IDS.teacher2, IDS.admin]);
  return c;
}

// Runs `fn` as a signed-in user, exactly like a request through the Supabase API (RLS applies).
// Everything is rolled back afterwards.
export async function as<T>(c: pg.Client, userId: string | null, fn: (q: (sql: string, v?: unknown[]) => Promise<any[]>) => Promise<T>) {
  await c.query('begin');
  try {
    await c.query(`set local role ${userId ? 'authenticated' : 'anon'}`);
    await c.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: userId ?? '' })]);
    return await fn(async (sql, v) => (await c.query(sql, v)).rows);
  } finally {
    await c.query('rollback');
  }
}
