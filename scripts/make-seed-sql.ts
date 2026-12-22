// Writes supabase/seed.sql from the workbook, for pasting into the Supabase SQL Editor
// when a direct database connection isn't available. Usage: npm run db:seed-sql
import { readFileSync, writeFileSync } from 'node:fs';
import { readWorkbook, SHEETS } from '../lib/import/workbook.ts';

const file = process.argv[2] ?? 'data/Portal_Dummy_Data.xlsx';
const { data, problems } = await readWorkbook(readFileSync(file));
if (problems.length) { console.error(problems.slice(0, 20)); process.exit(1); }

const lit = (v: unknown) => v == null ? 'null' : typeof v === 'number' ? String(v) : `'${String(v).replace(/'/g, "''")}'`;
const out = ['-- Generated from ' + file.split('/').pop() + ' by scripts/make-seed-sql.ts. DUMMY DATA.',
  'begin;', "select set_config('app.bulk_import', 'on', true);"];
for (const def of SHEETS) {
  const cols = def.cols.map((c) => c.name);
  const rows = data[def.table];
  for (let i = 0; i < rows.length; i += 500) {
    out.push(`insert into public.${def.table} (${cols.join(', ')}) values\n` +
      rows.slice(i, i + 500).map((r) => `(${cols.map((c) => lit(r[c])).join(', ')})`).join(',\n') + ';');
  }
}
out.push('commit;');
writeFileSync('supabase/seed.sql', out.join('\n') + '\n');
console.log('Wrote supabase/seed.sql');
