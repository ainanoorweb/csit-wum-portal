'use server';
// HOD actions. Each checks the role here; the database checks again (row level security:
// only an admin may write these tables, and the triggers guard the approval flow).
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { loadBasics } from './load.ts';
import { checkRow } from '@/lib/import/workbook.ts';
import { createAdminClient, hasServiceKey } from '@/lib/supabase/admin.ts';

export type ActionState = { error?: string; ok?: string; secret?: string } | undefined;

const fields = (form: FormData) => Object.fromEntries([...form.entries()].filter(([, v]) => typeof v === 'string')) as Record<string, string>;
const dbError = (msg: string) => {
  if (/duplicate key|already exists/i.test(msg)) return 'That ID or email is already used.';
  if (/foreign key|violates.*references|is not present/i.test(msg)) return 'This links to something that does not exist (check the IDs), or other records still use it.';
  if (/row-level security|permission/i.test(msg)) return 'Only the HOD can do this.';
  const chk = /check constraint "\w+?_(\w+)_check"/.exec(msg);
  if (chk) return `The ${chk[1].replace(/_/g, ' ')} value is not allowed${chk[1] === 'semester' ? ' (it must be 1 to 8)' : ''}.`;
  return "Couldn't save. Please check the values and try again.";
};
const done = (ok: string): ActionState => { revalidatePath('/admin', 'layout'); return { ok }; };

// ---------------------------------------------------------------- approvals and requests
export async function decideSheet(_p: ActionState, form: FormData): Promise<ActionState> {
  const { supabase } = await loadBasics();
  const decision = String(form.get('decision'));
  const { error } = await supabase.rpc('decide_sheet', { p_section: String(form.get('section_id')), p_decision: decision, p_note: String(form.get('note') ?? '') || null });
  if (error) return { error: error.message };
  revalidatePath('/admin', 'layout');
  // the decision box disappears once the sheet is decided, so show the result on the page itself
  redirect(`/admin/approvals/${encodeURIComponent(String(form.get('section_id')))}?done=${decision}`);
}

export async function decideRequest(_p: ActionState, form: FormData): Promise<ActionState> {
  const { supabase, me } = await loadBasics();
  const status = String(form.get('status'));
  const reply = String(form.get('reply') ?? '').trim();
  if (!['approved', 'declined'].includes(status)) return { error: 'Choose approve or decline.' };
  if (status === 'declined' && reply.length < 3) return { error: 'Please give the student a reason when declining.' };
  if (reply.length > 1000) return { error: 'Please keep the reply under 1,000 characters.' };
  const { data, error } = await supabase.from('requests').update({ status, reply: reply || null, decided_by: me.userId, decided_at: new Date().toISOString() })
    .eq('id', Number(form.get('id'))).eq('status', 'pending').select('id');
  if (error) return { error: dbError(error.message) };
  if (!data?.length) return { error: 'This request was already decided.' };
  return done(status === 'approved' ? 'Approved.' : 'Declined.');
}

// ---------------------------------------------------------------- people and classes
const KEYS: Record<string, string> = { students: 'reg_no', teachers: 'employee_id', courses: 'course_code', sections: 'section_id' };

export async function saveRecord(_p: ActionState, form: FormData): Promise<ActionState> {
  const { supabase } = await loadBasics();
  const table = String(form.get('_table'));
  const mode = String(form.get('_mode'));
  if (!KEYS[table]) return { error: 'Unknown list.' };
  const input = fields(form);
  if (table === 'sections' && !input.marks_status) input.marks_status = 'draft';
  if (table === 'students' && !input.status) input.status = 'Active';
  const { values, problems } = checkRow(table, input);
  if (problems.length) return { error: problems.join('. ') + '.' };
  const key = KEYS[table];
  if (mode === 'edit') {
    const id = String(form.get('_id'));
    if (values[key] !== id) return { error: `The ${key.replace('_', ' ')} can't be changed. Add a new record instead.` };
    if (table === 'sections') delete values.marks_status; // only the approval flow changes this
    const { data, error } = await supabase.from(table).update(values).eq(key, id).select(key);
    if (error) return { error: dbError(error.message) };
    if (!data?.length) return { error: 'Not found. Reload the page.' };
    return done('Saved.');
  }
  const { error } = await supabase.from(table).insert(values);
  if (error) return { error: dbError(error.message) };
  return done(`Added ${values[key]}.`);
}

export async function enrol(_p: ActionState, form: FormData): Promise<ActionState> {
  const { supabase } = await loadBasics();
  const reg = String(form.get('reg_no') ?? ''), sec = String(form.get('section_id') ?? '');
  if (!reg) return { error: 'Choose a student.' };
  const { error } = await supabase.from('enrolments').insert({ reg_no: reg, section_id: sec });
  if (error) return { error: /duplicate/.test(error.message) ? 'Already in this class.' : dbError(error.message) };
  return done(`Added ${reg} to the class.`);
}

export async function unenrol(_p: ActionState, form: FormData): Promise<ActionState> {
  const { supabase } = await loadBasics();
  const reg = String(form.get('reg_no')), sec = String(form.get('section_id'));
  // removing an enrolment would also delete attendance, so only allow it before any records exist
  const [{ count: att }, { data: asm }] = await Promise.all([
    supabase.from('attendance').select('*', { count: 'exact', head: true }).eq('section_id', sec).eq('reg_no', reg),
    supabase.from('assessments').select('assessment_id').eq('section_id', sec),
  ]);
  const { count: mk } = await supabase.from('marks').select('*', { count: 'exact', head: true }).eq('reg_no', reg).in('assessment_id', (asm ?? []).map((a) => a.assessment_id));
  if (att || mk) return { error: `${reg} already has attendance or marks in this class, so they can't be removed. Change their status to Dropped instead.` };
  const { error } = await supabase.from('enrolments').delete().eq('reg_no', reg).eq('section_id', sec);
  if (error) return { error: dbError(error.message) };
  return done(`Removed ${reg} from the class.`);
}

// ---------------------------------------------------------------- login accounts
export async function setLoginActive(_p: ActionState, form: FormData): Promise<ActionState> {
  const { supabase, me } = await loadBasics();
  const id = String(form.get('user_id')), active = form.get('active') === 'true';
  if (id === me.userId) return { error: "You can't turn off your own account." };
  const { data, error } = await supabase.from('profiles').update({ active }).eq('user_id', id).select('user_id');
  if (error || !data?.length) return { error: error ? dbError(error.message) : 'Not found.' };
  return done(active ? 'Account turned on.' : 'Account turned off. They can no longer see anything.');
}

export async function createLogin(_p: ActionState, form: FormData): Promise<ActionState> {
  const { supabase } = await loadBasics();
  if (!hasServiceKey()) return { error: 'Creating accounts needs the Supabase secret key on the server (SUPABASE_SERVICE_ROLE_KEY). See the README.' };
  const role = String(form.get('role')), link = String(form.get('link') ?? '').trim();
  if (!['student', 'teacher', 'admin'].includes(role)) return { error: 'Choose a role.' };
  let email = String(form.get('email') ?? '').trim().toLowerCase();
  if (role === 'student' || role === 'teacher') {
    const t = role === 'student' ? 'students' : 'teachers', k = role === 'student' ? 'reg_no' : 'employee_id';
    const { data } = await supabase.from(t).select('email').eq(k, link).maybeSingle();
    if (!data) return { error: `${link || 'That ID'} is not in the ${t} list. Add them first.` };
    email = data.email.toLowerCase();
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: 'Enter a valid email.' };
  const password = tempPassword();
  const admin = createAdminClient();
  const { data: made, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, app_metadata: { portal_invited: true } });
  if (error || !made.user) return { error: /registered|exists/i.test(error?.message ?? '') ? 'An account with this email already exists.' : `Couldn't create the account: ${error?.message}` };
  const { error: pe } = await supabase.from('profiles').insert({
    user_id: made.user.id, role, reg_no: role === 'student' ? link : null, employee_id: role === 'teacher' ? link : null, active: true,
  });
  if (pe) { await admin.auth.admin.deleteUser(made.user.id); return { error: dbError(pe.message) }; }
  revalidatePath('/admin/people');
  return { ok: `Account created for ${email}. Give them this one-time password and ask them to change it (Forgot password works too):`, secret: password };
}

function tempPassword() {
  const abc = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.getRandomValues(new Uint8Array(14));
  const s = [...bytes].map((b) => abc[b % abc.length]).join('');
  return /\d/.test(s) && /[a-z]/i.test(s) ? s : s.slice(0, 12) + 'a7';
}
