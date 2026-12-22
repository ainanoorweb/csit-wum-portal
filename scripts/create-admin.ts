// Creates the HOD / admin login account for a real person (the first one; later admins can also
// be made here). The password is random and never shown: the HOD sets their own with
// "Forgot password?" on the login page, so a password never travels through chat or email text.
//
//   npm run admin:create -- hod@your-university.edu.pk
//
// Needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local.
import { config } from 'dotenv';
import { randomBytes } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

config({ path: '.env.local', quiet: true });
const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const email = (process.argv[2] ?? '').trim().toLowerCase();
if (!url || !key) { console.error('Add NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY to .env.local first.'); process.exit(1); }
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { console.error('Usage: npm run admin:create -- name@example.edu'); process.exit(1); }

const sb = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const { data, error } = await sb.auth.admin.createUser({
  email, password: randomBytes(24).toString('base64url'), email_confirm: true, app_metadata: { portal_invited: true },
});
if (error || !data.user) { console.error(`Could not create the account: ${error?.message}`); process.exit(1); }
const { error: pe } = await sb.from('profiles').insert({ user_id: data.user.id, role: 'admin' });
if (pe) {
  await sb.auth.admin.deleteUser(data.user.id);
  console.error(`Could not save the role, so the account was removed again: ${pe.message}`);
  process.exit(1);
}
console.log(`Admin account created for ${email}. They open the portal, choose "Forgot password?" and set their own password.`);
