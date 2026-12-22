'use server';
import { revalidatePath } from 'next/cache';
import { loadBasics } from './load.ts';

export type RequestState = { error?: string; ok?: string } | undefined;
const REQUEST_TYPES = ['leave', 'certificate', 'complaint', 'recheck'] as const;

export async function makeRequest(_prev: RequestState, form: FormData): Promise<RequestState> {
  const { supabase, me } = await loadBasics();
  const type = String(form.get('type') ?? '');
  const details = String(form.get('details') ?? '').trim();
  const section = String(form.get('section_id') ?? '') || null;
  if (!(REQUEST_TYPES as readonly string[]).includes(type)) return { error: 'Choose what the request is for.' };
  if (details.length < 10) return { error: 'Please explain your request in a few words (at least 10 characters).' };
  if (details.length > 2000) return { error: 'Please keep it under 2,000 characters.' };
  if (type === 'recheck' && !section) return { error: 'Choose the course you want rechecked.' };
  // reg_no comes from the session, never from the form; the database checks it again.
  const { error } = await supabase.from('requests').insert({ reg_no: me.regNo, type, details, section_id: section });
  if (error) return { error: "Couldn't send your request. Please try again." };
  revalidatePath('/student/requests');
  return { ok: 'Request sent. You will see the decision here.' };
}
