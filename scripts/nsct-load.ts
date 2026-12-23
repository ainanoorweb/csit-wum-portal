// Loads the NSCT notes, questions and Part B scenarios from content/nsct/ into the database.
// A note or question that a teacher or the HOD has edited in the portal is never overwritten.
//
//   npm run nsct:load            live project (needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local)
//   npm run nsct:load -- --local the local test database (TEST_DATABASE_URL)
//   npm run nsct:load -- --check only check the files
import { readFileSync, existsSync } from 'node:fs';
import pg from 'pg';
import { createClient } from '@supabase/supabase-js';
import { readContent, checkContent } from '../lib/nsct/content.ts';

function env() {
  if (!existsSync('.env.local')) return;
  for (const line of readFileSync('.env.local', 'utf8').split('\n')) {
    const m = line.match(/^([A-Z_]+)=(.*)$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].trim();
  }
}

export async function loadLocal(url: string) {
  const content = readContent();
  const c = new pg.Client({ connectionString: url });
  await c.connect();
  try {
    const out = [];
    for (const x of content.courses) out.push((await c.query('select public.nsct_load($1) r', [{ notes: x.notes, questions: x.questions }])).rows[0].r);
    out.push((await c.query('select public.nsct_load($1) r', [{ scenarios: content.scenarios }])).rows[0].r);
    return out;
  } finally { await c.end(); }
}

async function main() {
  env();
  const content = readContent();
  const problems = checkContent(content);
  const q = content.courses.reduce((n, c) => n + c.questions.length, 0), n = content.courses.reduce((k, c) => k + Object.keys(c.notes).length, 0);
  console.log(`${content.courses.length} course files, ${n} notes, ${q} questions, ${content.scenarios.length} scenarios.`);
  if (problems.length) { console.error(problems.slice(0, 50).join('\n')); console.error(`${problems.length} problem(s): nothing loaded.`); process.exit(1); }
  if (process.argv.includes('--check')) return console.log('Content is fine.');
  if (process.argv.includes('--local')) {
    const r = await loadLocal(process.env.TEST_DATABASE_URL ?? 'postgres://postgres@localhost:54329/portal_test');
    return console.log('Loaded into the local database:', r.length, 'batches');
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, secret = process.env.SUPABASE_SERVICE_ROLE_KEY, anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !(secret || anon)) throw new Error('Set NEXT_PUBLIC_SUPABASE_URL and a key in .env.local');
  const sb = createClient(url, (secret || anon)!, { auth: { persistSession: false, autoRefreshToken: false } });
  if (!secret) {
    // no secret key: sign in as the HOD (NSCT_HOD_EMAIL / NSCT_HOD_PASSWORD, or the admin row of
    // test-accounts.local.md). The password is never printed.
    let email = process.env.NSCT_HOD_EMAIL, password = process.env.NSCT_HOD_PASSWORD;
    if ((!email || !password) && existsSync('test-accounts.local.md')) {
      const row = readFileSync('test-accounts.local.md', 'utf8').split('\n').find((l) => l.startsWith('| admin ') && l.includes('`'));
      if (row) { const c = row.split('|').map((x) => x.trim()); email = c[3]; password = c[4].replace(/`/g, ''); }
    }
    if (!email || !password) throw new Error('Set SUPABASE_SERVICE_ROLE_KEY, or NSCT_HOD_EMAIL and NSCT_HOD_PASSWORD');
    const { error } = await sb.auth.signInWithPassword({ email, password });
    if (error) throw new Error(`HOD sign-in failed: ${error.message}`);
  }
  const { syllabus } = content;
  const courses = syllabus.courses.map((c, i) => ({ ...c, sort: i + 1 }));
  const topics = Object.entries(syllabus.topics).flatMap(([code, ts]) => ts.map((t, i) => ({ id: t.id, course_code: code, sort: i + 1, title: t.title })));
  { const { data, error } = await sb.rpc('nsct_load', { p: { courses, topics } }); if (error) throw new Error(`syllabus: ${error.message}`); void data; }
  console.log(`syllabus: ${courses.length} courses, ${topics.length} topics`);
  for (const x of content.courses) {
    const { data, error } = await sb.rpc('nsct_load', { p: { notes: x.notes, questions: x.questions } });
    if (error) throw new Error(`${x.course}: ${error.message}`);
    console.log(x.course, data);
  }
  const { data, error } = await sb.rpc('nsct_load', { p: { scenarios: content.scenarios } });
  if (error) throw new Error(`scenarios: ${error.message}`);
  console.log('scenarios', data);
}

if (process.argv[1]?.endsWith('nsct-load.ts')) main().catch((e) => { console.error(e.message); process.exit(1); });
