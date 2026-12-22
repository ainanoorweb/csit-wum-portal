// Signs in as each test account against the live Supabase project and checks what each can
// see and change. Reads passwords from test-accounts.local.md and never prints them.
import { config } from 'dotenv';
import { readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';

config({ path: '.env.local' });
const url = process.env.NEXT_PUBLIC_SUPABASE_URL!, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const rows = readFileSync('test-accounts.local.md', 'utf8').split('\n').filter((l) => l.startsWith('| ') && l.includes('`'));
const acct = Object.fromEntries(rows.map((l) => { const c = l.split('|').map((s) => s.trim()); return [c[1], { email: c[3], password: c[4].replace(/`/g, '') }]; }));
let fails = 0;
const net = (m?: string) => !!m && /fetch failed|ECONN|ENOTFOUND|network/i.test(m);
const refused = (e: { message?: string } | null | undefined) => !!e && !net(e.message);
const check = (name: string, ok: boolean, detail = '') => { if (net(detail)) ok = false; if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  (' + detail + ')' : ''}`); };
const client = () => createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

const anon = client();
const vis = await anon.from('students').select('reg_no');
check('signed-out visitor reads no students', refused(vis.error) || (vis.data?.length === 0), vis.error?.message ?? `${vis.data?.length} rows`);
const bad = await anon.auth.signInWithPassword({ email: acct.student.email, password: 'wrong-password-1' });
check('wrong password is refused', refused(bad.error), bad.error?.message);
const signup = await anon.auth.signUp({ email: 'someone-new@example.edu', password: 'Testing12345' });
check('public sign-up is turned off', refused(signup.error), signup.error?.message ?? 'sign-up succeeded');

// student
const s = client();
const si = await s.auth.signInWithPassword(acct.student);
check('student signs in', !si.error, si.error?.message);
const own = await s.from('marks').select('obtained').eq('reg_no', 'BSCS-F24-001');
const other = await s.from('marks').select('obtained').eq('reg_no', 'BSCS-F24-002');
check('student sees own marks', (own.data?.length ?? 0) > 0, `${own.data?.length} rows`);
check('student asking for BSCS-F24-002 marks gets nothing', (other.data?.length ?? -1) === 0, `${other.data?.length} rows`);
const fees = await s.from('fees').select('reg_no');
check('student sees only own fees', !fees.error && (fees.data?.length ?? 0) > 0 && fees.data!.every((r) => r.reg_no === 'BSCS-F24-001'), fees.error?.message ?? `${fees.data?.length} rows`);
const sUpd = await s.from('marks').update({ obtained: 10 }).eq('reg_no', 'BSCS-F24-001').select();
check('student cannot change marks', !sUpd.error ? sUpd.data?.length === 0 : refused(sUpd.error), sUpd.error?.message);

// teacher T-01
const t = client();
const ti = await t.auth.signInWithPassword(acct.teacher);
check('teacher signs in', !ti.error, ti.error?.message);
const secs = (await t.from('sections').select('section_id, teacher_id')).data ?? [];
check('teacher sees only own classes', secs.length > 0 && secs.every((r) => r.teacher_id === 'T-01'), secs.map((r) => r.section_id).join(','));
const tUpd = await t.from('marks').update({ obtained: 0 }).eq('assessment_id', 'AS-009').select(); // AS-009 is in CS312-CS5A (T-02)
check('T-01 changing marks in a T-02 class is refused', !tUpd.error && tUpd.data?.length === 0, tUpd.error?.message ?? `${tUpd.data?.length} rows changed`);
const tIns = await t.from('marks').insert({ assessment_id: 'AS-014', reg_no: 'BSCS-F24-001', obtained: 1 });
check('T-01 adding marks in a T-02 class is refused', refused(tIns.error), tIns.error?.message);
const locked = await t.from('sections').update({ marks_status: 'approved' }).eq('section_id', 'CS311-CS5A').select();
check('teacher cannot approve own sheet', refused(locked.error), locked.error?.message);

// HOD
const a = client();
const ai = await a.auth.signInWithPassword(acct.admin);
check('HOD signs in', !ai.error, ai.error?.message);
const count = async (tbl: string) => (await a.from(tbl).select('*', { count: 'exact', head: true })).count;
const c = { students: await count('students'), teachers: await count('teachers'), sections: await count('sections'), attendance: await count('attendance'), marks: await count('marks') };
check('HOD sees 30 / 5 / 10 / 3600 / 750', JSON.stringify(c) === JSON.stringify({ students: 30, teachers: 5, sections: 10, attendance: 3600, marks: 750 }), JSON.stringify(c));
const cn = await a.from('marks').update({ obtained: 0 }).eq('assessment_id', 'AS-057').select(); // submitted sheet
check('HOD cannot edit the submitted Computer Networks BSIT-5A sheet', refused(cn.error), cn.error?.message);

for (const x of [s, t, a]) await x.auth.signOut();
console.log(fails ? `\n${fails} check(s) failed` : '\nAll live checks passed');
process.exit(fails ? 1 : 0);
