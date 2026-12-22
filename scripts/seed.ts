// Loads data/Portal_Dummy_Data.xlsx into the database.
// Needs DATABASE_URL in .env.local (Supabase: Project Settings -> Database -> connection string).
// Usage: npm run db:seed            (refuses to run if the database already has students)
//        npm run db:seed -- --force (replace everything)
import 'dotenv/config';
import { config } from 'dotenv';
import { readFileSync } from 'node:fs';
import pg from 'pg';
import { readWorkbook, saveWorkbook } from '../lib/import/workbook.ts';

config({ path: '.env.local', override: true });

const file = process.argv.find((a) => a.endsWith('.xlsx')) ?? 'data/Portal_Dummy_Data.xlsx';
const url = process.env.DATABASE_URL;
if (!url) { console.error('DATABASE_URL is not set. Put it in .env.local (never in code).'); process.exit(1); }

const { data, problems, counts } = await readWorkbook(readFileSync(file));
if (problems.length) {
  console.error(`The workbook has ${problems.length} problem(s). Nothing was saved.`);
  for (const p of problems.slice(0, 50)) console.error(`  ${p.sheet} row ${p.row}: ${p.problem}`);
  process.exit(1);
}
console.log('Workbook OK:', counts);

const client = new pg.Client({ connectionString: url });
await client.connect();
const { rows } = await client.query('select count(*)::int n from public.students');
if (rows[0].n > 0 && !process.argv.includes('--force')) {
  console.error(`The database already has ${rows[0].n} students. Run with --force to replace all portal data.`);
  await client.end(); process.exit(1);
}
await saveWorkbook(client, data);
console.log('Saved. All sheets loaded in one transaction.');
await client.end();
