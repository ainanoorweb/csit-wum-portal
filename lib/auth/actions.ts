'use server';
// Login, logout, forgot password and set new password. All run on the server.
import { redirect } from 'next/navigation';
import { headers } from 'next/headers';
import { createClient } from '@/lib/supabase/server.ts';
import { createAdminClient } from '@/lib/supabase/admin.ts';
import { HOME, canOpen, safeNext, type Role } from './roles.ts';
import { validateEmail, validateNewPassword, lockedMessage } from './validate.ts';

export type FormState = { error?: string; ok?: string; email?: string } | undefined;

const UNREACHABLE = "Can't reach the login service right now. Please try again in a minute.";

export async function signIn(_prev: FormState, form: FormData): Promise<FormState> {
  const email = String(form.get('email') ?? '').trim().toLowerCase();
  const password = String(form.get('password') ?? '');
  const next = safeNext(form.get('next'), '');
  const emailError = validateEmail(email);
  if (emailError) return { error: emailError, email };
  if (!password) return { error: 'Enter your password.', email };

  let admin, supabase;
  try { admin = createAdminClient(); supabase = await createClient(); }
  catch { return { error: 'The portal is not set up yet (missing Supabase keys).', email }; }

  const { data: lockedFor, error: lockErr } = await admin.rpc('login_locked_seconds', { p_email: email });
  if (lockErr) return { error: UNREACHABLE, email };
  if (lockedFor > 0) return { error: lockedMessage(lockedFor), email };

  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error || !data.user) {
    if (error && (error.status === undefined || error.status >= 500)) return { error: UNREACHABLE, email };
    const { data: nowLocked } = await admin.rpc('login_failed', { p_email: email });
    return { error: nowLocked > 0 ? lockedMessage(nowLocked) : 'Email or password is incorrect.', email };
  }
  await admin.rpc('login_succeeded', { p_email: email });

  const { data: profile } = await supabase.from('profiles').select('role, active').eq('user_id', data.user.id).maybeSingle();
  if (!profile || !profile.active) {
    await supabase.auth.signOut();
    return { error: 'This account is not active. Please contact the department office.', email };
  }
  const role = profile.role as Role;
  redirect(next && canOpen(next, role) ? next : HOME[role]);
}

async function siteUrl() {
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, '');
  const h = await headers();
  return `${h.get('x-forwarded-proto') ?? 'http'}://${h.get('host')}`;
}

export async function requestReset(_prev: FormState, form: FormData): Promise<FormState> {
  const email = String(form.get('email') ?? '').trim().toLowerCase();
  const emailError = validateEmail(email);
  if (emailError) return { error: emailError, email };
  try {
    const supabase = await createClient();
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${await siteUrl()}/auth/callback?next=/reset-password`,
    });
    if (error && (error.status === undefined || error.status >= 500)) return { error: UNREACHABLE, email };
    if (error?.status === 429) return { error: 'Too many reset emails. Please wait a while and try again.', email };
  } catch {
    return { error: UNREACHABLE, email };
  }
  // Same answer whether or not the email has an account, so nobody can test which emails exist.
  return { ok: 'If that email has a portal account, a reset link is on its way. Check your inbox and spam folder.' };
}

export async function setNewPassword(_prev: FormState, form: FormData): Promise<FormState> {
  const password = String(form.get('password') ?? '');
  const confirm = String(form.get('confirm') ?? '');
  const problem = validateNewPassword(password, confirm);
  if (problem) return { error: problem };

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: 'This reset link has expired. Please ask for a new one.' };
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { error: error.code === 'same_password' ? 'Choose a password different from your old one.' : error.message };

  await supabase.auth.signOut({ scope: 'others' }); // sign out every other device
  const { data: p } = await supabase.from('profiles').select('role').eq('user_id', user.id).maybeSingle();
  redirect(p ? `${HOME[p.role as Role]}?password_changed=1` : '/login');
}
