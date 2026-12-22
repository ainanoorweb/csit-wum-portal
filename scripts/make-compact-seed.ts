// Writes the dummy data as a few compact SQL statements (same rows as seed.sql),
// for loading through tools that limit statement size. Output: supabase/seed-compact/*.sql
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { readWorkbook, SHEETS } from '../lib/import/workbook.ts';

const { data, problems } = await readWorkbook(readFileSync('data/Portal_Dummy_Data.xlsx'));
if (problems.length) throw new Error('workbook problems');
const lit = (v: unknown) => v == null ? 'null' : typeof v === 'number' ? String(v) : `'${String(v).replace(/'/g, "''")}'`;
const big = new Set(['attendance', 'marks', 'past_results']);
mkdirSync('supabase/seed-compact', { recursive: true });

const head = "select set_config('app.bulk_import', 'on', true);\n";
// 1: every small table as plain inserts
let small = head;
for (const def of SHEETS) {
  if (big.has(def.table)) continue;
  const cols = def.cols.map((c) => c.name);
  small += `insert into public.${def.table} (${cols.join(',')}) values\n${data[def.table].map((r) => `(${cols.map((c) => lit(r[c])).join(',')})`).join(',\n')};\n`;
}
writeFileSync('supabase/seed-compact/1_small.sql', small);

// 2: attendance — per class, one list of dates; per student, one string of P/A/L
const bySec = new Map<string, string[]>();
const byPair = new Map<string, Map<string, string>>();
for (const r of data.attendance) {
  const s = r.section_id as string, d = r.date as string;
  if (!bySec.has(s)) bySec.set(s, []);
  if (!bySec.get(s)!.includes(d)) bySec.get(s)!.push(d);
  const k = `${s}|${r.reg_no}`;
  if (!byPair.has(k)) byPair.set(k, new Map());
  byPair.get(k)!.set(d, r.status as string);
}
for (const v of bySec.values()) v.sort();
const pairs = [...byPair].map(([k, m]) => {
  const [s, reg] = k.split('|');
  const st = bySec.get(s)!.map((d) => m.get(d) ?? '-').join('');
  return `('${s}','${reg}','${st}')`;
});
writeFileSync('supabase/seed-compact/2_attendance.sql', head +
  `with d(s, dates) as (values ${[...bySec].map(([s, ds]) => `('${s}','${ds.join(',')}')`).join(',')}),
v(s, r, st) as (values ${pairs.join(',')})
insert into public.attendance (section_id, date, reg_no, status)
select v.s, x.dt, v.r, substr(v.st, x.i::int, 1)
from v join d using (s) cross join lateral unnest(string_to_array(d.dates, ',')::date[]) with ordinality x(dt, i)
where substr(v.st, x.i::int, 1) <> '-';\n`);

// 3: marks and past results, grouped
const remarks = data.marks.filter((r) => r.remarks != null);
const mByA = new Map<string, string[]>();
for (const r of data.marks) { if (!mByA.has(r.assessment_id as string)) mByA.set(r.assessment_id as string, []); mByA.get(r.assessment_id as string)!.push(`${r.reg_no}=${r.obtained}`); }
const pByS = new Map<string, string[]>();
for (const r of data.past_results) { const k = `${r.reg_no}|${r.term}`; if (!pByS.has(k)) pByS.set(k, []); pByS.get(k)!.push(`${r.course_code}=${r.grade}`); }
writeFileSync('supabase/seed-compact/3_marks_results.sql', head +
  `insert into public.marks (assessment_id, reg_no, obtained)
select a, split_part(x, '=', 1), split_part(x, '=', 2)::numeric
from (values ${[...mByA].map(([a, xs]) => `('${a}','${xs.join(',')}')`).join(',')}) v(a, l) cross join lateral unnest(string_to_array(l, ',')) x;
${remarks.map((r) => `update public.marks set remarks = ${lit(r.remarks)} where assessment_id = ${lit(r.assessment_id)} and reg_no = ${lit(r.reg_no)};`).join('\n')}
insert into public.past_results (reg_no, term, course_code, grade)
select split_part(k, '|', 1), split_part(k, '|', 2), split_part(x, '=', 1), split_part(x, '=', 2)
from (values ${[...pByS].map(([k, xs]) => `('${k}','${xs.join(',')}')`).join(',')}) v(k, l) cross join lateral unnest(string_to_array(l, ',')) x;\n`);
console.log('remarks', remarks.length);
