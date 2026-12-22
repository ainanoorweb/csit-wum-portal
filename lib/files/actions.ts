'use server';
// Uploads go straight from the browser to private storage (hosting limits server requests to a few MB):
//   1. start…  checks who may upload what, and returns a one-time upload link for a path chosen here
//   2. the browser sends the file to that link (the bucket itself refuses files over 10 MB or of other types)
//   3. finish… checks the stored file's real type and size, then records it; a bad file is deleted
// Storage rules in the database check the same things again, so calling these by hand gains nothing.
import { revalidatePath } from 'next/cache';
import { getMe } from '@/lib/auth/session.ts';
import { createClient } from '@/lib/supabase/server.ts';
import { BUCKET, MAX_FILE_BYTES, FILE_TYPES, extOf, fileProblem, looksLike, cleanName, materialType } from './rules.ts';

type Supa = Awaited<ReturnType<typeof createClient>>;
export type StartResult = { error: string } | { path: string; token: string };
export type FinishResult = { error?: string; ok?: string };

const ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
// the path must be exactly <folder><uuid>.<ext of the file name>
const pathOk = (path: string, folder: string, name: string) => {
  if (!path.startsWith(folder)) return false;
  const [id, ext, ...rest] = path.slice(folder.length).split('.');
  return !rest.length && ID_RE.test(id) && ext === extOf(name) && !!FILE_TYPES[ext];
};

async function uploadLink(supabase: Supa, folder: string, name: string): Promise<StartResult> {
  const path = `${folder}${crypto.randomUUID()}.${extOf(name)}`;
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUploadUrl(path);
  if (error || !data) return { error: 'You are not allowed to upload here.' };
  return { path, token: data.token };
}

// Reads the first bytes of the stored file to check its real type and its size.
async function inspect(supabase: Supa, path: string, name: string): Promise<{ error: string } | { size: number }> {
  const { data } = await supabase.storage.from(BUCKET).createSignedUrl(path, 60);
  if (!data) return { error: 'The upload was not found. Please try again.' };
  const res = await fetch(data.signedUrl, { headers: { Range: 'bytes=0-15' }, cache: 'no-store' });
  if (!res.ok) return { error: 'The upload was not found. Please try again.' };
  const head = new Uint8Array(await res.arrayBuffer()).slice(0, 16);
  const size = Number(res.headers.get('content-range')?.split('/')[1] ?? res.headers.get('content-length'));
  if (!(size > 0) || size > MAX_FILE_BYTES) return { error: 'The file must be between 1 byte and 10 MB.' };
  if (!looksLike(extOf(name), head)) return { error: `This is not a real .${extOf(name)} file. Please upload the original file.` };
  return { size };
}

const drop = (supabase: Supa, path: string) => supabase.storage.from(BUCKET).remove([path]);

// ---------------------------------------------------------------- student: assignment work
async function studentAssignment(assessmentId: string) {
  const me = await getMe();
  if (!me || me.role !== 'student' || !me.regNo) return { error: 'Please sign in as a student.' } as const;
  const supabase = await createClient();
  const [{ data: a }, { data: today }] = await Promise.all([
    supabase.from('assessments').select('assessment_id, section_id, type, status, due_date').eq('assessment_id', assessmentId).maybeSingle(),
    supabase.from('settings').select('value').eq('key', 'demo_today').maybeSingle(),
  ]);
  if (!a) return { error: 'Assignment not found.' } as const;
  const now = today?.value || new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' });
  if (a.type !== 'Assignment' || a.status !== 'open' || now > a.due_date) return { error: 'This assignment is not open for uploads.' } as const;
  return { supabase, folder: `sub/${a.section_id}/${a.assessment_id}/${me.regNo}/`, regNo: me.regNo };
}

export async function startSubmission(assessmentId: string, name: string, size: number): Promise<StartResult> {
  const problem = fileProblem(String(name), Number(size));
  if (problem) return { error: problem };
  const s = await studentAssignment(String(assessmentId));
  if ('error' in s) return { error: s.error! };
  return uploadLink(s.supabase, s.folder, String(name));
}

export async function finishSubmission(assessmentId: string, path: string, name: string): Promise<FinishResult> {
  const s = await studentAssignment(String(assessmentId));
  if ('error' in s) return { error: s.error };
  const { supabase, folder, regNo } = s;
  name = cleanName(String(name));
  if (!pathOk(String(path), folder, name)) return { error: 'Upload not recognised. Please try again.' };
  const check = await inspect(supabase, path, name);
  if ('error' in check) { await drop(supabase, path); return check; }

  const { data: old } = await supabase.from('submissions').select('file_path').eq('assessment_id', assessmentId).eq('reg_no', regNo).maybeSingle();
  const { error } = await supabase.from('submissions').upsert(
    { assessment_id: assessmentId, reg_no: regNo, file_path: path, file_name: name, file_size: check.size },
    { onConflict: 'assessment_id,reg_no' });
  if (error) { await drop(supabase, path); return { error: /not open/i.test(error.message) ? 'This assignment is not open for uploads.' : 'Could not save your submission. Please try again.' }; }
  if (old?.file_path && old.file_path !== path) await drop(supabase, old.file_path); // the replaced file
  revalidatePath('/student', 'layout');
  return { ok: old ? 'Your file was replaced.' : 'Submitted.' };
}

// ---------------------------------------------------------------- teacher: course materials
async function teacherClass(sectionId: string) {
  const me = await getMe();
  if (!me || me.role !== 'teacher' || !me.employeeId) return { error: 'Please sign in as a teacher.' } as const;
  const supabase = await createClient();
  const { data } = await supabase.from('sections').select('section_id').eq('section_id', sectionId).eq('teacher_id', me.employeeId).maybeSingle();
  if (!data) return { error: 'You can only add materials to your own classes.' } as const;
  return { supabase, folder: `mat/${sectionId}/` };
}

export async function startMaterial(sectionId: string, name: string, size: number): Promise<StartResult> {
  const problem = fileProblem(String(name), Number(size));
  if (problem) return { error: problem };
  const t = await teacherClass(String(sectionId));
  if ('error' in t) return { error: t.error! };
  return uploadLink(t.supabase, t.folder, String(name));
}

export async function finishMaterial(sectionId: string, path: string, name: string, week: number, title: string): Promise<FinishResult> {
  const t = await teacherClass(String(sectionId));
  if ('error' in t) return { error: t.error };
  const { supabase, folder } = t;
  name = cleanName(String(name));
  title = String(title ?? '').trim();
  if (!pathOk(String(path), folder, name)) return { error: 'Upload not recognised. Please try again.' };
  const fail = async (error: string) => { await drop(supabase, path); return { error }; };
  if (!(Number.isInteger(week) && week >= 1 && week <= 20)) return fail('Week must be 1 to 20.');
  if (title.length < 2 || title.length > 120) return fail('Give a topic or title (up to 120 characters).');
  const check = await inspect(supabase, path, name);
  if ('error' in check) return fail(check.error);
  const { error } = await supabase.from('materials').insert({ section_id: sectionId, week, title, type: materialType(extOf(name)), file_path: path });
  if (error) return fail('Could not save the material. Please try again.');
  revalidatePath('/teacher/notices');
  return { ok: 'Uploaded.' };
}

// ---------------------------------------------------------------- project groups: proposal and milestone files
async function groupMember(groupId: number) {
  const me = await getMe();
  if (!me || me.role !== 'student') return { error: 'Please sign in as a student.' } as const;
  const supabase = await createClient();
  const { data } = await supabase.from('fyp_groups').select('id, status').eq('id', groupId).maybeSingle(); // RLS: only members (and supervisor) see it
  if (!data) return { error: 'You are not in this project group.' } as const;
  if (data.status !== 'active') return { error: 'This project is closed.' } as const;
  return { supabase, folder: `fyp/${groupId}/` };
}

export async function startGroupFile(groupId: number, name: string, size: number): Promise<StartResult> {
  const problem = fileProblem(String(name), Number(size));
  if (problem) return { error: problem };
  const g = await groupMember(Number(groupId));
  if ('error' in g) return { error: g.error! };
  return uploadLink(g.supabase, g.folder, String(name));
}

const fypError = (msg: string) => msg.replace(/^.*?ERROR:\s*/, '').split('\n')[0];

// proposal: path is optional (no new file keeps the old one)
export async function sendProposal(groupId: number, title: string, abstract: string, path: string | null, name: string | null): Promise<FinishResult> {
  const g = await groupMember(Number(groupId));
  if ('error' in g) return { error: g.error };
  const { supabase, folder } = g;
  let fileName: string | null = null;
  if (path) {
    fileName = cleanName(String(name ?? 'proposal'));
    if (!pathOk(String(path), folder, fileName)) return { error: 'Upload not recognised. Please try again.' };
    const check = await inspect(supabase, path, fileName);
    if ('error' in check) { await drop(supabase, path); return check; }
  }
  const { data: old } = await supabase.from('fyp_groups').select('proposal_file').eq('id', groupId).maybeSingle();
  const { error } = await supabase.rpc('fyp_submit_proposal', { p_group: Number(groupId), p_title: String(title ?? ''), p_abstract: String(abstract ?? ''), p_file: path || null, p_file_name: fileName });
  if (error) { if (path) await drop(supabase, path); return { error: fypError(error.message) }; }
  if (path && old?.proposal_file && old.proposal_file !== path) await drop(supabase, old.proposal_file);
  revalidatePath('/student/project');
  return { ok: 'Proposal sent to your supervisor.' };
}

export async function sendMilestone(groupId: number, milestoneId: number, path: string, name: string): Promise<FinishResult> {
  const g = await groupMember(Number(groupId));
  if ('error' in g) return { error: g.error };
  const { supabase, folder } = g;
  name = cleanName(String(name));
  if (!pathOk(String(path), folder, name)) return { error: 'Upload not recognised. Please try again.' };
  const check = await inspect(supabase, path, name);
  if ('error' in check) { await drop(supabase, path); return check; }
  const { data: old } = await supabase.from('fyp_milestones').select('file_path').eq('id', milestoneId).maybeSingle();
  const { error } = await supabase.rpc('fyp_submit_milestone', { p_milestone: Number(milestoneId), p_file: path, p_file_name: name });
  if (error) { await drop(supabase, path); return { error: fypError(error.message) }; }
  if (old?.file_path && old.file_path !== path) await drop(supabase, old.file_path);
  revalidatePath('/student/project');
  return { ok: 'Submitted to your supervisor.' };
}
