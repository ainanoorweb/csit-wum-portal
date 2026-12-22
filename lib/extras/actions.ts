'use server';
// NSCT practice, teacher evaluation, project hub (supervisor and HOD) and email alerts.
// Every rule is also checked in the database; these only give plain messages.
import { revalidatePath } from 'next/cache';
import { getMe } from '@/lib/auth/session.ts';
import { createClient } from '@/lib/supabase/server.ts';
import { collectAlerts } from '@/lib/alerts/collect.ts';
import { sendEmail, emailReady } from '@/lib/alerts/send.ts';

export type ActionState = { error?: string; ok?: string } | undefined;
const clean = (msg: string) => msg.replace(/^.*?ERROR:\s*/, '').split('\n')[0];
async function as(role: 'student' | 'teacher' | 'admin') {
  const me = await getMe();
  if (!me || me.role !== role) throw new Error('Not allowed');
  return { me, supabase: await createClient() };
}

// ---------------------------------------------------------------- NSCT
export async function answerNsct(questionId: string, choice: string) {
  const { supabase } = await as('student');
  const { data, error } = await supabase.rpc('nsct_answer', { p_question: String(questionId), p_choice: String(choice) });
  if (error || !data?.[0]) return { error: error ? clean(error.message) : 'Could not check the answer.' };
  return data[0] as { correct: boolean; answer: string; explanation: string | null };
}

// ---------------------------------------------------------------- evaluation
export async function submitEvaluation(_p: ActionState, form: FormData): Promise<ActionState> {
  const { supabase } = await as('student');
  const scores = [1, 2, 3, 4, 5].map((i) => Number(form.get(`q${i}`)));
  if (scores.some((s) => !(s >= 1 && s <= 5))) return { error: 'Please answer every question.' };
  const comment = String(form.get('comment') ?? '').trim().slice(0, 1000);
  const { error } = await supabase.rpc('submit_evaluation', { p_section: String(form.get('section_id') ?? ''), p_scores: scores, p_comment: comment || null });
  if (error) return { error: clean(error.message) };
  revalidatePath('/student/evaluation');
  return { ok: 'Thank you. Your answers were saved without your name.' };
}

// ---------------------------------------------------------------- project hub: supervisor
export async function decideProposal(_p: ActionState, form: FormData): Promise<ActionState> {
  const { supabase } = await as('teacher');
  const decision = String(form.get('decision') ?? '');
  const { error } = await supabase.rpc('fyp_decide_proposal', { p_group: Number(form.get('group_id')), p_decision: decision, p_note: String(form.get('note') ?? '') });
  if (error) return { error: clean(error.message) };
  revalidatePath('/teacher/project');
  return { ok: decision === 'approved' ? 'Proposal approved.' : 'Returned to the group with your note.' };
}

export async function addMilestone(_p: ActionState, form: FormData): Promise<ActionState> {
  const { supabase } = await as('teacher');
  const title = String(form.get('title') ?? '').trim(), due = String(form.get('due_date') ?? '');
  if (title.length < 2 || title.length > 120) return { error: 'Give the milestone a title (up to 120 characters).' };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(due)) return { error: 'Choose a due date.' };
  const { error } = await supabase.rpc('fyp_add_milestone', { p_group: Number(form.get('group_id')), p_title: title, p_due: due });
  if (error) return { error: clean(error.message) };
  revalidatePath('/teacher/project');
  return { ok: 'Milestone added.' };
}

export async function reviewMilestone(_p: ActionState, form: FormData): Promise<ActionState> {
  const { supabase } = await as('teacher');
  const decision = String(form.get('decision') ?? '');
  const { error } = await supabase.rpc('fyp_review_milestone', { p_milestone: Number(form.get('milestone_id')), p_decision: decision, p_note: String(form.get('note') ?? '') });
  if (error) return { error: clean(error.message) };
  revalidatePath('/teacher/project');
  return { ok: decision === 'approved' ? 'Approved.' : 'Returned with your note.' };
}

// ---------------------------------------------------------------- project hub: HOD
const REG = /^[A-Z]{2,6}-[A-Z]\d{2}-\d{3}$/;
export async function createGroup(_p: ActionState, form: FormData): Promise<ActionState> {
  const { supabase } = await as('admin');
  const title = String(form.get('title') ?? '').trim(), supervisor = String(form.get('supervisor_id') ?? '');
  const members = [...new Set(String(form.get('members') ?? '').toUpperCase().split(/[\s,;]+/).filter(Boolean))];
  if (title.length < 2 || title.length > 200) return { error: 'Give a working title (up to 200 characters).' };
  if (!supervisor) return { error: 'Choose a supervisor.' };
  if (!members.length || members.length > 4) return { error: 'Add 1 to 4 students, by registration number.' };
  const bad = members.filter((m) => !REG.test(m));
  if (bad.length) return { error: `These are not registration numbers: ${bad.join(', ')}` };
  const { data: found } = await supabase.from('students').select('reg_no').in('reg_no', members);
  const missing = members.filter((m) => !found?.some((f) => f.reg_no === m));
  if (missing.length) return { error: `Not found: ${missing.join(', ')}` };
  const { data: taken } = await supabase.from('fyp_members').select('reg_no').in('reg_no', members);
  if (taken?.length) return { error: `Already in a group: ${taken.map((t) => t.reg_no).join(', ')}` };
  const { data: term } = await supabase.from('settings').select('value').eq('key', 'current_term').maybeSingle();
  const { data: g, error } = await supabase.from('fyp_groups').insert({ title, supervisor_id: supervisor, term: term?.value ?? '' }).select('id').single();
  if (error || !g) return { error: "Couldn't create the group." };
  const { error: e2 } = await supabase.from('fyp_members').insert(members.map((reg_no) => ({ group_id: g.id, reg_no })));
  if (e2) { await supabase.from('fyp_groups').delete().eq('id', g.id); return { error: "Couldn't add the members." }; }
  revalidatePath('/admin/projects');
  return { ok: `Group created with ${members.length} student${members.length === 1 ? '' : 's'}.` };
}

export async function updateGroup(_p: ActionState, form: FormData): Promise<ActionState> {
  const { supabase } = await as('admin');
  const id = Number(form.get('group_id')), what = String(form.get('what') ?? '');
  let res;
  if (what === 'complete' || what === 'reopen') {
    res = await supabase.from('fyp_groups').update({ status: what === 'complete' ? 'completed' : 'active' }).eq('id', id).select('id');
  } else if (what === 'supervisor') {
    res = await supabase.from('fyp_groups').update({ supervisor_id: String(form.get('supervisor_id') ?? '') || null }).eq('id', id).select('id');
  } else if (what === 'remove') {
    res = await supabase.from('fyp_members').delete().eq('group_id', id).eq('reg_no', String(form.get('reg_no') ?? '')).select('reg_no');
  } else if (what === 'add') {
    const reg = String(form.get('reg_no') ?? '').trim().toUpperCase();
    if (!REG.test(reg)) return { error: 'Enter a registration number.' };
    res = await supabase.from('fyp_members').insert({ group_id: id, reg_no: reg }).select('reg_no');
    if (res.error) return { error: /unique|duplicate/i.test(res.error.message) ? `${reg} is already in a group.` : `${reg} was not found.` };
  } else return { error: 'Unknown change.' };
  if (res.error || !res.data?.length) return { error: "Couldn't save the change." };
  revalidatePath('/admin/projects');
  return { ok: 'Saved.' };
}

// ---------------------------------------------------------------- email alerts
export async function sendAlerts(_p: ActionState): Promise<ActionState> {
  const { supabase } = await as('admin');
  if (!emailReady()) return { error: 'Email is not set up yet: add RESEND_API_KEY and ALERT_FROM on the server. Nothing was sent.' };
  const { alerts } = await collectAlerts(supabase);
  const out = { sent: 0, test: 0, failed: 0 };
  for (const a of alerts.filter((x) => !x.sent)) {
    const r = await sendEmail(a.email, a.subject, a.text);
    if (r === 'sent') { out.sent++; await supabase.from('alert_log').insert({ kind: a.kind, reg_no: a.reg_no, ref: a.ref }); }
    else if (r === 'test-address') out.test++;
    else out.failed++;
  }
  revalidatePath('/admin/alerts');
  return { ok: `Sent ${out.sent}. Skipped ${out.test} test address${out.test === 1 ? '' : 'es'}. Failed ${out.failed}.` };
}
