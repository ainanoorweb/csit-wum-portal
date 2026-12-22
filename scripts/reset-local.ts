// LOCAL TESTS ONLY: rebuilds a plain PostgreSQL database with the Supabase shim,
// all migrations and the dummy data. Uses TEST_DATABASE_URL.
import { readFileSync, readdirSync } from 'node:fs';
import pg from 'pg';
import { readWorkbook, saveWorkbook } from '../lib/import/workbook.ts';

export async function resetLocal(url = process.env.TEST_DATABASE_URL ?? 'postgres://postgres@localhost:54329/portal_test') {
  const admin = new pg.Client({ connectionString: url.replace(/\/[^/]+$/, '/postgres') });
  await admin.connect();
  const db = url.split('/').pop()!;
  await admin.query(`drop database if exists ${db} with (force)`);
  await admin.query(`create database ${db}`);
  await admin.end();

  const c = new pg.Client({ connectionString: url });
  await c.connect();
  await c.query(readFileSync('supabase/tests/local_shim.sql', 'utf8'));
  for (const f of readdirSync('supabase/migrations').sort()) await c.query(readFileSync(`supabase/migrations/${f}`, 'utf8'));
  const { data, problems } = await readWorkbook(readFileSync('data/Portal_Dummy_Data.xlsx'));
  if (problems.length) throw new Error(JSON.stringify(problems.slice(0, 5)));
  await saveWorkbook(c, data);
  await c.end();
}

if (import.meta.url === `file://${process.argv[1]}`) {
  await resetLocal();
  console.log('Local test database ready.');
}
