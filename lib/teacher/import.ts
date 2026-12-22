'use server';
import { revalidatePath } from 'next/cache';
import { loadClasses, loadBasics } from './load.ts';
import { readMarksSheet, MAX_MARKS_FILE_BYTES } from './marks-sheet.ts';
import type { ActionState } from './actions.ts';

// Checked on the server: size, type, every cell. Nothing is saved if any problem is found.
export async function importMarks(_p: ActionState, form: FormData): Promise<ActionState> {
  const [{ supabase }, { classes }] = await Promise.all([loadBasics(), loadClasses()]);
  const c = classes.find((x) => x.section_id === String(form.get('section_id') ?? ''));
  if (!c) return { error: 'You can only change your own classes.' };
  if (c.marks_status === 'submitted' || c.marks_status === 'approved') return { error: 'This marks sheet is locked.' };
  const file = form.get('file');
  if (!(file instanceof File) || !file.size) return { error: 'Choose a file.' };
  if (file.size > MAX_MARKS_FILE_BYTES) return { error: 'The file is bigger than 1 MB.' };
  if (!file.name.toLowerCase().endsWith('.xlsx')) return { error: 'Upload an .xlsx file.' };
  const { problems, changes } = await readMarksSheet(Buffer.from(await file.arrayBuffer()), c.roster, c.assessments, c.marks);
  if (problems.length) {
    return { error: `Nothing was saved. Please fix ${problems.length === 1 ? 'this' : 'these'}:\n` + problems.slice(0, 10).map((p) => `• ${p.row ? `Row ${p.row}: ` : ''}${p.problem}`).join('\n') + (problems.length > 10 ? `\n…and ${problems.length - 10} more` : '') };
  }
  if (!changes.length) return { ok: 'No changes found in the file.' };
  let saved = 0;
  for (const id of [...new Set(changes.map((x) => x.assessment_id))]) {
    const rows = changes.filter((x) => x.assessment_id === id).map(({ reg_no, obtained }) => ({ reg_no, obtained }));
    const { data, error } = await supabase.rpc('save_marks', { p_assessment: id, p_rows: rows, p_reason: 'Imported from Excel' });
    if (error) return { error: `Saved ${saved} marks, then stopped: ${error.message}` };
    saved += Number(data);
  }
  revalidatePath('/teacher', 'layout');
  return { ok: `Saved ${saved} mark${saved === 1 ? '' : 's'} from the file.` };
}
