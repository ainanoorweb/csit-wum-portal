'use server';
// HOD workbook import. The file is read and checked on the server (size, type, every cell,
// links between sheets). "Check" only reports; "Save" checks the same file again and then
// saves everything in one database transaction (import_workbook), or nothing.
import { revalidatePath } from 'next/cache';
import { loadBasics } from './load.ts';
import { readWorkbook, toImportPayload, MAX_IMPORT_BYTES, SHEETS, type Problem } from '@/lib/import/workbook.ts';

export type ImportState = {
  stage: 'checked' | 'saved' | 'failed';
  problems?: Problem[];
  rows?: { sheet: string; now: number; file: number }[];
  error?: string;
} | undefined;

async function read(form: FormData) {
  const file = form.get('file');
  if (!(file instanceof File) || !file.size) return { error: 'Choose the workbook file.' } as const;
  if (file.size > MAX_IMPORT_BYTES) return { error: 'The file is bigger than 5 MB.' } as const;
  if (!file.name.toLowerCase().endsWith('.xlsx')) return { error: 'Upload an .xlsx workbook.' } as const;
  return { parsed: await readWorkbook(Buffer.from(await file.arrayBuffer())) } as const;
}

export async function checkImport(_p: ImportState, form: FormData): Promise<ImportState> {
  const { supabase } = await loadBasics();
  const r = await read(form);
  if ('error' in r) return { stage: 'failed', error: r.error };
  const { parsed } = r;
  if (parsed.problems.length) return { stage: 'failed', problems: parsed.problems.slice(0, 200) };
  const now = await Promise.all(SHEETS.map((s) => supabase.from(s.table).select('*', { count: 'exact', head: true })));
  return { stage: 'checked', rows: SHEETS.map((s, i) => ({ sheet: s.sheet, now: now[i].count ?? 0, file: parsed.data[s.table]?.length ?? 0 })) };
}

export async function saveImport(_p: ImportState, form: FormData): Promise<ImportState> {
  const { supabase } = await loadBasics();
  const r = await read(form);
  if ('error' in r) return { stage: 'failed', error: r.error };
  if (r.parsed.problems.length) return { stage: 'failed', problems: r.parsed.problems.slice(0, 200) };
  const { data, error } = await supabase.rpc('import_workbook', { p_data: toImportPayload(r.parsed.data) });
  if (error) return { stage: 'failed', error: error.message.startsWith('Nothing was saved') ? error.message : `Nothing was saved: ${error.message}` };
  revalidatePath('/', 'layout');
  const counts = data as Record<string, number>;
  return { stage: 'saved', rows: SHEETS.map((s) => ({ sheet: s.sheet, now: counts[s.table] ?? 0, file: r.parsed.data[s.table]?.length ?? 0 })) };
}
