'use server';
// Server actions for the teacher pages. Each one checks the role here, and the database checks
// again (row level security + the save_* functions), so a hidden button is never the only lock.
import { revalidatePath } from 'next/cache';
import { BUCKET } from '@/lib/files/rules.ts';
import { loadBasics } from './load.ts';

export type ActionState = { error?: string; ok?: string } | undefined;

const friendly = (msg: string) => {
  if (/needs a reason/i.test(msg)) return 'This date was already saved. Please give a reason for the change.';
  if (/future/i.test(msg)) return "Attendance can't be marked for a future date.";
  if (/own classes|row-level security|permission/i.test(msg)) return 'You can only change your own classes.';
  if (/sheet .* is (submitted|approved)/i.test(msg)) return 'This marks sheet has been submitted, so it is locked. Ask the HOD to return it if something must change.';
  if (/more than total/i.test(msg)) return msg.replace(/^.*?Marks/, 'Marks');
  if (/doesn't match/i.test(msg)) return 'The class list changed. Please reload the page and try again.';
  return "Couldn't save. Please try again.";
};

export async function saveAttendance(_p: ActionState, form: FormData): Promise<ActionState> {
  const { supabase, today } = await loadBasics();
  const section = String(form.get('section_id') ?? '');
  const date = String(form.get('date') ?? '');
  const reason = String(form.get('reason') ?? '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { error: 'Choose a date.' };
  if (date > today) return { error: "Attendance can't be marked for a future date." };
  let rows: { reg_no: string; status: string }[];
  try { rows = JSON.parse(String(form.get('rows') ?? '[]')); } catch { return { error: 'Something went wrong. Please reload the page.' }; }
  if (!Array.isArray(rows) || !rows.length || rows.some((r) => typeof r?.reg_no !== 'string' || !['P', 'A', 'L'].includes(r?.status))) {
    return { error: 'Something went wrong. Please reload the page.' };
  }
  if (reason.length > 500) return { error: 'Please keep the reason under 500 characters.' };
  const { data, error } = await supabase.rpc('save_attendance', { p_section: section, p_date: date, p_rows: rows, p_reason: reason || null });
  if (error) return { error: friendly(error.message) };
  revalidatePath('/teacher', 'layout');
  return { ok: data === 0 ? 'Nothing changed.' : `Attendance saved for ${niceShort(date)}.` };
}

export async function saveMarks(_p: ActionState, form: FormData): Promise<ActionState> {
  const { supabase } = await loadBasics();
  const assessment = String(form.get('assessment_id') ?? '');
  const reason = String(form.get('reason') ?? '').trim();
  let rows: { reg_no: string; obtained: number | null }[];
  try { rows = JSON.parse(String(form.get('rows') ?? '[]')); } catch { return { error: 'Something went wrong. Please reload the page.' }; }
  if (!Array.isArray(rows) || rows.some((r) => typeof r?.reg_no !== 'string' || !(r.obtained === null || (typeof r.obtained === 'number' && Number.isFinite(r.obtained) && r.obtained >= 0)))) {
    return { error: 'Marks must be numbers of 0 or more. Leave a box empty for no mark.' };
  }
  if (reason.length > 500) return { error: 'Please keep the reason under 500 characters.' };
  const { data, error } = await supabase.rpc('save_marks', { p_assessment: assessment, p_rows: rows, p_reason: reason || null });
  if (error) return { error: friendly(error.message) };
  revalidatePath('/teacher', 'layout');
  return { ok: data === 0 ? 'Nothing changed.' : `Saved ${data} mark${data === 1 ? '' : 's'}.` };
}

export async function submitSheet(_p: ActionState, form: FormData): Promise<ActionState> {
  const { supabase } = await loadBasics();
  const section = String(form.get('section_id') ?? '');
  const { data, error } = await supabase.from('sections').update({ marks_status: 'submitted' }).eq('section_id', section).select('section_id');
  if (error || !data?.length) return { error: error ? friendly(error.message) : 'You can only submit your own classes.' };
  revalidatePath('/teacher', 'layout');
  return { ok: 'Sent to the HOD for approval. Marks are now locked.' };
}

// ---------------------------------------------------------------- assessments
const TYPES = ['Quiz', 'Assignment', 'Mid', 'Final', 'Lab'];
function readAssessment(form: FormData) {
  const v = {
    type: String(form.get('type') ?? ''), title: String(form.get('title') ?? '').trim(),
    total_marks: Number(form.get('total_marks')), weightage: Number(form.get('weightage')), due_date: String(form.get('due_date') ?? ''),
  };
  if (!TYPES.includes(v.type)) return { error: 'Choose a type.' };
  if (v.title.length < 2 || v.title.length > 120) return { error: 'Give a title (up to 120 characters).' };
  if (!(v.total_marks > 0 && v.total_marks <= 1000)) return { error: 'Total marks must be more than 0.' };
  if (!(v.weightage > 0 && v.weightage <= 100)) return { error: 'Weight must be between 0 and 100%.' };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v.due_date)) return { error: 'Choose a due date.' };
  return { v };
}

export async function createAssessment(_p: ActionState, form: FormData): Promise<ActionState> {
  const { supabase } = await loadBasics();
  const r = readAssessment(form);
  if ('error' in r) return { error: r.error };
  const { error } = await supabase.from('assessments').insert({ ...r.v, section_id: String(form.get('section_id') ?? ''), status: 'scheduled' });
  if (error) return { error: friendly(error.message) };
  revalidatePath('/teacher', 'layout');
  return { ok: `Added "${r.v.title}".` };
}

export async function updateAssessment(_p: ActionState, form: FormData): Promise<ActionState> {
  const { supabase } = await loadBasics();
  const r = readAssessment(form);
  if ('error' in r) return { error: r.error };
  const id = String(form.get('assessment_id') ?? '');
  // total can't go below a mark already given (the database checks this too, on each mark)
  const { data: top } = await supabase.from('marks').select('obtained').eq('assessment_id', id).order('obtained', { ascending: false }).limit(1);
  if (top?.length && Number(top[0].obtained) > r.v.total_marks) return { error: `A student already has ${top[0].obtained} marks, so the total can't be lower than that.` };
  const { data, error } = await supabase.from('assessments').update(r.v).eq('assessment_id', id).select('assessment_id');
  if (error || !data?.length) return { error: error ? friendly(error.message) : 'You can only change your own classes.' };
  revalidatePath('/teacher', 'layout');
  return { ok: 'Saved.' };
}

const NEXT = { scheduled: 'open', open: 'graded' } as Record<string, string>;
export async function advanceAssessment(_p: ActionState, form: FormData): Promise<ActionState> {
  const { supabase } = await loadBasics();
  const id = String(form.get('assessment_id') ?? '');
  const from = String(form.get('from') ?? '');
  if (!NEXT[from]) return { error: 'This assessment is already marked.' };
  const { data, error } = await supabase.from('assessments').update({ status: NEXT[from] }).eq('assessment_id', id).eq('status', from).select('assessment_id');
  if (error || !data?.length) return { error: error ? friendly(error.message) : 'Please reload the page and try again.' };
  revalidatePath('/teacher', 'layout');
  return { ok: NEXT[from] === 'open' ? 'Published. Students can now see it as open.' : 'Marked as graded.' };
}

export async function deleteAssessment(_p: ActionState, form: FormData): Promise<ActionState> {
  const { supabase } = await loadBasics();
  const id = String(form.get('assessment_id') ?? '');
  const { count } = await supabase.from('marks').select('*', { count: 'exact', head: true }).eq('assessment_id', id);
  if (count) return { error: 'This assessment already has marks, so it can\'t be deleted.' };
  const { count: files } = await supabase.from('submissions').select('*', { count: 'exact', head: true }).eq('assessment_id', id);
  if (files) return { error: 'Students have uploaded work for this assessment, so it can\'t be deleted.' };
  const { data, error } = await supabase.from('assessments').delete().eq('assessment_id', id).select('assessment_id');
  if (error || !data?.length) return { error: error ? friendly(error.message) : 'You can only change your own classes.' };
  revalidatePath('/teacher', 'layout');
  return { ok: 'Deleted.' };
}

// ---------------------------------------------------------------- notices and materials
export async function postNotice(_p: ActionState, form: FormData): Promise<ActionState> {
  const { supabase, me, today } = await loadBasics();
  const title = String(form.get('title') ?? '').trim(), message = String(form.get('message') ?? '').trim();
  if (title.length < 2 || title.length > 120) return { error: 'Give a title (up to 120 characters).' };
  if (message.length < 2 || message.length > 2000) return { error: 'Write a message (up to 2,000 characters).' };
  // posted_by comes from the session, never the form; the database checks it again
  const { error } = await supabase.from('announcements').insert({ date: today, title, message, section_id: String(form.get('section_id') ?? ''), posted_by: me.employeeId });
  if (error) return { error: friendly(error.message) };
  revalidatePath('/teacher/notices');
  return { ok: 'Posted to the class.' };
}

export async function deleteNotice(_p: ActionState, form: FormData): Promise<ActionState> {
  const { supabase } = await loadBasics();
  const { data, error } = await supabase.from('announcements').delete().eq('id', String(form.get('id') ?? '')).select('id');
  if (error || !data?.length) return { error: 'You can only delete your own notices.' };
  revalidatePath('/teacher/notices');
  return { ok: 'Deleted.' };
}

const MTYPES = ['Slides', 'PDF', 'Video', 'Link'];
export async function addMaterial(_p: ActionState, form: FormData): Promise<ActionState> {
  const { supabase } = await loadBasics();
  const week = Number(form.get('week')), title = String(form.get('title') ?? '').trim(), type = String(form.get('type') ?? '');
  const link = String(form.get('link') ?? '').trim();
  if (!(Number.isInteger(week) && week >= 1 && week <= 20)) return { error: 'Week must be 1 to 20.' };
  if (title.length < 2 || title.length > 120) return { error: 'Give a topic or title (up to 120 characters).' };
  if (!MTYPES.includes(type)) return { error: 'Choose a type.' };
  if (link && !/^https:\/\/[^\s]+$/i.test(link)) return { error: 'Links must start with https://' };
  const { error } = await supabase.from('materials').insert({ section_id: String(form.get('section_id') ?? ''), week, title, type, link: link || null });
  if (error) return { error: friendly(error.message) };
  revalidatePath('/teacher/notices');
  return { ok: 'Added.' };
}

export async function deleteMaterial(_p: ActionState, form: FormData): Promise<ActionState> {
  const { supabase } = await loadBasics();
  const { data, error } = await supabase.from('materials').delete().eq('id', Number(form.get('id'))).select('id, file_path');
  if (error || !data?.length) return { error: 'You can only delete materials in your own classes.' };
  if (data[0].file_path) await supabase.storage.from(BUCKET).remove([data[0].file_path]);
  revalidatePath('/teacher/notices');
  return { ok: 'Deleted.' };
}

function niceShort(d: string) {
  return new Date(`${d}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
}
