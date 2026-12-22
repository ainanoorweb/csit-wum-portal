// Creates (or resets) one test student, one test teacher and one test HOD in Supabase Auth,
// links each to their record, and writes the passwords to test-accounts.local.md
// (ignored by git). Passwords are random and never printed.
// Needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local.
import { config } from 'dotenv';
import { randomBytes } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';

config({ path: '.env.local' });
const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) { console.error('Add NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY to .env.local first.'); process.exit(1); }
const sb = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

const STUDENT = 'BSCS-F24-001', TEACHER = 'T-01';
const ADMIN_EMAIL = (process.env.TEST_ADMIN_EMAIL ?? 'hod@example.edu').toLowerCase();

const password = (): string => {
  const p = randomBytes(12).toString('base64url');
  return /\d/.test(p) && /[A-Za-z]/.test(p) ? p : password();
};

const { data: st, error: e1 } = await sb.from('students').select('email, name').eq('reg_no', STUDENT).single();
const { data: te, error: e2 } = await sb.from('teachers').select('email, name').eq('employee_id', TEACHER).single();
if (e1 || e2 || !st || !te) { console.error('Load the dummy data first (supabase/seed.sql).'); process.exit(1); }

const accounts = [
  { role: 'student', email: st.email.toLowerCase(), who: `${st.name} (${STUDENT})`, reg_no: STUDENT, employee_id: null },
  { role: 'teacher', email: te.email.toLowerCase(), who: `${te.name} (${TEACHER})`, reg_no: null, employee_id: TEACHER },
  { role: 'admin', email: ADMIN_EMAIL, who: 'Test HOD / Admin', reg_no: null, employee_id: null },
] as const;

async function findUser(email: string) {
  for (let page = 1; ; page++) {
    const { data, error } = await sb.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    const u = data.users.find((x) => x.email?.toLowerCase() === email);
    if (u || data.users.length < 200) return u ?? null;
  }
}

const lines = ['# Test accounts (LOCAL ONLY, never commit or share)', '',
  `Created ${new Date().toISOString()} for ${url}`, '', '| Role | Who | Email | Password |', '|---|---|---|---|'];

for (const a of accounts) {
  const pw = password();
  const existing = await findUser(a.email);
  const res = existing
    ? await sb.auth.admin.updateUserById(existing.id, { password: pw, email_confirm: true, app_metadata: { portal_invited: true } })
    : await sb.auth.admin.createUser({ email: a.email, password: pw, email_confirm: true, app_metadata: { portal_invited: true } });
  if (res.error || !res.data.user) { console.error(`Could not set up ${a.role}: ${res.error?.message}`); process.exit(1); }
  const { error } = await sb.from('profiles').upsert(
    { user_id: res.data.user.id, role: a.role, reg_no: a.reg_no, employee_id: a.employee_id, active: true }, { onConflict: 'user_id' });
  if (error) { console.error(`Could not link ${a.role}: ${error.message}`); process.exit(1); }
  lines.push(`| ${a.role} | ${a.who} | ${a.email} | \`${pw}\` |`);
  console.log(`${existing ? 'Reset' : 'Created'} ${a.role}: ${a.email}`);
}
writeFileSync('test-accounts.local.md', lines.join('\n') + '\n', { mode: 0o600 });
console.log('Passwords saved to test-accounts.local.md (git ignores this file).');
