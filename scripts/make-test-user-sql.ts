// Makes SQL that creates the three test accounts directly in Supabase Auth, for when the
// Admin API can't be reached. Passwords are random, written ONLY to test-accounts.local.md
// (git-ignored); the SQL carries bcrypt hashes, never the passwords.
import { randomBytes, randomUUID } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import bcrypt from 'bcryptjs';

const pw = (): string => { const p = randomBytes(12).toString('base64url'); return /\d/.test(p) && /[A-Za-z]/.test(p) ? p : pw(); };
const accounts = [
  { role: 'student', email: 'bscs-f24-001@example.edu', who: 'Ayesha Khan (BSCS-F24-001)', reg: "'BSCS-F24-001'", emp: 'null' },
  { role: 'teacher', email: 'sana.mahmood@example.edu', who: 'Dr. Sana Mahmood (T-01)', reg: 'null', emp: "'T-01'" },
  { role: 'admin', email: (process.env.TEST_ADMIN_EMAIL ?? 'hod@example.edu').toLowerCase(), who: 'Test HOD / Admin', reg: 'null', emp: 'null' },
].map((a) => ({ ...a, id: randomUUID(), password: pw() }));

const sql = accounts.map((a) => `
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
  created_at, updated_at, confirmation_token, email_change, email_change_token_new, recovery_token)
values ('00000000-0000-0000-0000-000000000000', '${a.id}', 'authenticated', 'authenticated', '${a.email}', '${bcrypt.hashSync(a.password, 10)}', now(),
  '{"provider":"email","providers":["email"],"portal_invited":true}', '{}', now(), now(), '', '', '', '');
insert into auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
values (gen_random_uuid(), '${a.id}', '${a.id}', 'email', jsonb_build_object('sub', '${a.id}', 'email', '${a.email}', 'email_verified', true), now(), now(), now());
insert into public.profiles (user_id, role, reg_no, employee_id) values ('${a.id}', '${a.role}', ${a.reg}, ${a.emp});`).join('\n');

writeFileSync('test-users.local.sql', `begin;${sql}\ncommit;\n`);
writeFileSync('test-accounts.local.md', ['# Test accounts (LOCAL ONLY, never commit or share)', '',
  `Supabase project: csit-wum-portal (zmopyrmaumsctxebrqsq). Created ${new Date().toISOString()}.`, '',
  '| Role | Who | Email | Password |', '|---|---|---|---|',
  ...accounts.map((a) => `| ${a.role} | ${a.who} | ${a.email} | \`${a.password}\` |`)].join('\n') + '\n', { mode: 0o600 });
console.log('ok');
