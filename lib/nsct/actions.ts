'use server';
// NSCT preparation: every rule (who may answer, what the right answer is, the mock's time limit)
// is enforced in the database functions; these only pass the request on and give plain messages.
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { getMe } from '@/lib/auth/session.ts';
import { createClient } from '@/lib/supabase/server.ts';

const clean = (msg: string) => msg.replace(/^.*?ERROR:\s*/, '').split('\n')[0];
async function student() {
  const me = await getMe();
  if (!me || me.role !== 'student') throw new Error('Not allowed');
  return { me, supabase: await createClient() };
}
async function staff() {
  const me = await getMe();
  if (!me || (me.role !== 'teacher' && me.role !== 'admin')) throw new Error('Not allowed');
  return { me, supabase: await createClient() };
}
const uuid = (s: unknown) => { const v = String(s ?? ''); if (!/^[0-9a-f-]{36}$/i.test(v)) throw new Error('Bad id'); return v; };

export type PublicItem = { pos: number; id: string; topic_id: string; difficulty: number; skill: string; stem: string; code: string | null; a: string; b: string; c: string; d: string };

// ---------------------------------------------------------------- practice
export async function startPractice(form: FormData) {
  const { supabase } = await student();
  const scope = String(form.get('scope') ?? '').toUpperCase().slice(0, 20);
  const size = Number(form.get('size') ?? 10);
  const { data, error } = await supabase.rpc('nsct_practice_start', { p_scope: scope, p_size: size });
  if (error || !data) redirect(`/student/nsct/practice?error=${encodeURIComponent(error ? clean(error.message) : 'Could not start')}`);
  redirect(`/student/nsct/practice/${data}`);
}

export async function nextQuestion(session: string): Promise<{ item: PublicItem | null } | { error: string }> {
  const { supabase } = await student();
  const { data, error } = await supabase.rpc('nsct_practice_next', { p_session: uuid(session) });
  if (error) return { error: clean(error.message) };
  return { item: (data as PublicItem | null) ?? null };
}

export async function answerQuestion(session: string, item: string, choice: string) {
  const { supabase } = await student();
  const { data, error } = await supabase.rpc('nsct_practice_answer', { p_session: uuid(session), p_item: String(item).slice(0, 40), p_choice: String(choice) });
  if (error || !data) return { error: error ? clean(error.message) : 'Could not check the answer.' };
  return data as { correct: boolean; answer: string; explanation: string; level: number };
}

// ---------------------------------------------------------------- mock
export async function startMock() {
  const { supabase } = await student();
  const { data, error } = await supabase.rpc('nsct_mock_start');
  if (error || !data) redirect(`/student/nsct/mock?error=${encodeURIComponent(error ? clean(error.message) : 'Could not start')}`);
  redirect(`/student/nsct/mock/${data}`);
}

export async function saveMockAnswer(session: string, item: string, choice: string | null) {
  const { supabase } = await student();
  const { error } = await supabase.rpc('nsct_mock_save', { p_session: uuid(session), p_item: String(item).slice(0, 40), p_choice: choice });
  return error ? { error: clean(error.message) } : { ok: true };
}

export async function finishMock(session: string) {
  const { supabase } = await student();
  const { error } = await supabase.rpc('nsct_mock_finish', { p_session: uuid(session) });
  if (error) return { error: clean(error.message) };
  revalidatePath(`/student/nsct/mock/${session}`);
  return { ok: true };
}

// ---------------------------------------------------------------- topics read
export async function setRead(topicId: string, read: boolean) {
  const { me, supabase } = await student();
  const id = String(topicId).toUpperCase().slice(0, 20);
  const { error } = read
    ? await supabase.from('nsct_reads').upsert({ reg_no: me.regNo!, topic_id: id }, { onConflict: 'reg_no,topic_id', ignoreDuplicates: true })
    : await supabase.from('nsct_reads').delete().eq('topic_id', id);
  if (error) return { error: clean(error.message) };
  revalidatePath('/student/nsct', 'layout');
  return { ok: true };
}

// ---------------------------------------------------------------- Part B
export async function savePartB(input: { scenario: string; prompt: string; checks: boolean[]; selfScore: number; seconds: number }) {
  const { me, supabase } = await student();
  const prompt = String(input.prompt ?? '').trim();
  if (!prompt) return { error: 'Write your prompt first.' };
  if (prompt.length > 12000) return { error: 'Your prompt is too long.' };
  const { error } = await supabase.from('nsct_partb').insert({
    reg_no: me.regNo!, scenario_id: String(input.scenario).slice(0, 20), prompt,
    checks: (input.checks ?? []).slice(0, 20).map(Boolean),
    self_score: Math.max(0, Math.min(100, Math.round(Number(input.selfScore) || 0))),
    seconds_used: Math.max(0, Math.min(7200, Math.round(Number(input.seconds) || 0))),
  });
  if (error) return { error: clean(error.message) };
  revalidatePath('/student/nsct/part-b');
  return { ok: true };
}

// ---------------------------------------------------------------- question bank (teachers and the HOD)
export type ItemState = { error?: string; ok?: string } | undefined;
export async function saveItem(_p: ItemState, form: FormData): Promise<ItemState> {
  const { supabase } = await staff();
  const f = (k: string) => String(form.get(k) ?? '').trim();
  const row = {
    topic_id: f('topic_id').toUpperCase(), difficulty: Number(f('difficulty')), skill: f('skill'),
    stem: f('stem'), code: f('code') || null,
    option_a: f('option_a'), option_b: f('option_b'), option_c: f('option_c'), option_d: f('option_d'),
    answer: f('answer').toUpperCase(), explanation: f('explanation'),
    status: f('status') === 'retired' ? 'retired' : 'active',
  };
  if (!row.stem || !row.option_a || !row.option_b || !row.option_c || !row.option_d || !row.explanation) return { error: 'Fill in the question, all 4 options and the explanation.' };
  if (!['A', 'B', 'C', 'D'].includes(row.answer)) return { error: 'Choose the right answer.' };
  const id = f('id');
  const { error } = id
    ? await supabase.from('nsct_items').update(row).eq('id', id)
    : await supabase.from('nsct_items').insert(row);
  if (error) return { error: clean(error.message) };
  revalidatePath('/teacher/nsct');
  revalidatePath('/admin/nsct');
  return { ok: id ? 'Question saved.' : 'Question added.' };
}
