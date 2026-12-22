// Gradebook Excel file: write it, and read it back with strict checks. No database here,
// so the checks are tested directly.
import ExcelJS from 'exceljs';
import type { Assessment, Mark, Student } from './summary.ts';

export const MAX_MARKS_FILE_BYTES = 1024 * 1024; // 1 MB
const ID_IN_HEADER = /^\s*(AS-\d+)\b/;

export async function writeMarksSheet(title: string, roster: Student[], assessments: Assessment[], marks: Mark[]) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Marks');
  ws.addRow([title]).font = { bold: true, size: 13 };
  ws.addRow(['Fill in marks and upload this file on the Gradebook page. Keep the first two columns and the header row as they are.']).font = { italic: true, color: { argb: 'FF4B4F5A' } };
  const header = ws.addRow(['Reg No', 'Name', ...assessments.map((a) => `${a.assessment_id} ${a.title} (out of ${a.total_marks})`)]);
  header.font = { bold: true };
  for (const s of roster) {
    ws.addRow([s.reg_no, s.name, ...assessments.map((a) => marks.find((m) => m.assessment_id === a.assessment_id && m.reg_no === s.reg_no)?.obtained ?? null)]);
  }
  ws.columns.forEach((c, i) => { c.width = i === 0 ? 16 : i === 1 ? 26 : 20; });
  ws.views = [{ state: 'frozen', xSplit: 2, ySplit: 3 }];
  return Buffer.from(await wb.xlsx.writeBuffer());
}

export type SheetProblem = { row: number; problem: string };
export type MarksChange = { assessment_id: string; reg_no: string; obtained: number };

// Returns the marks that differ from what is saved. Empty cells mean "leave as it is".
export async function readMarksSheet(buf: Buffer, roster: Student[], assessments: Assessment[], marks: Mark[]) {
  const problems: SheetProblem[] = [];
  const changes: MarksChange[] = [];
  if (buf.length > MAX_MARKS_FILE_BYTES) return { problems: [{ row: 0, problem: 'The file is bigger than 1 MB.' }], changes };
  const wb = new ExcelJS.Workbook();
  try { await wb.xlsx.load(buf as unknown as ArrayBuffer); } catch { return { problems: [{ row: 0, problem: "This isn't an Excel (.xlsx) file." }], changes }; }
  const ws = wb.worksheets[0];
  if (!ws) return { problems: [{ row: 0, problem: 'The file has no sheet.' }], changes };

  let headerRow = 0;
  ws.eachRow((row, n) => { if (!headerRow && String(row.getCell(1).text).trim().toLowerCase() === 'reg no') headerRow = n; });
  if (!headerRow) return { problems: [{ row: 0, problem: 'Couldn\'t find the header row starting with "Reg No".' }], changes };
  if (ws.rowCount > headerRow + 500) return { problems: [{ row: 0, problem: 'The file has too many rows.' }], changes };

  const cols: { col: number; a: Assessment }[] = [];
  ws.getRow(headerRow).eachCell((cell, col) => {
    if (col < 3) return;
    const m = ID_IN_HEADER.exec(cell.text);
    if (!m) return;
    const a = assessments.find((x) => x.assessment_id === m[1]);
    if (a) cols.push({ col, a }); else problems.push({ row: headerRow, problem: `${m[1]} is not an assessment of this class.` });
  });
  if (!cols.length) problems.push({ row: headerRow, problem: 'No assessment columns found.' });

  const seen = new Set<string>();
  for (let n = headerRow + 1; n <= ws.rowCount; n++) {
    const row = ws.getRow(n);
    const reg = row.getCell(1).text.trim();
    if (!reg) continue;
    if (!roster.some((s) => s.reg_no === reg)) { problems.push({ row: n, problem: `${reg} is not in this class.` }); continue; }
    if (seen.has(reg)) { problems.push({ row: n, problem: `${reg} appears twice.` }); continue; }
    seen.add(reg);
    for (const { col, a } of cols) {
      const cell = row.getCell(col);
      const raw = cell.value;
      if (raw === null || raw === undefined || (typeof raw === 'string' && !raw.trim())) continue;
      const v = typeof raw === 'number' ? raw : typeof raw === 'object' && raw && 'result' in raw ? Number((raw as { result: unknown }).result) : Number(String(raw).trim());
      if (!Number.isFinite(v) || v < 0) { problems.push({ row: n, problem: `${reg}, ${a.title}: "${cell.text}" is not a mark.` }); continue; }
      if (v > a.total_marks) { problems.push({ row: n, problem: `${reg}, ${a.title}: ${v} is more than the total of ${a.total_marks}.` }); continue; }
      const old = marks.find((m) => m.assessment_id === a.assessment_id && m.reg_no === reg)?.obtained;
      if (old !== v) changes.push({ assessment_id: a.assessment_id, reg_no: reg, obtained: Math.round(v * 100) / 100 });
    }
  }
  return { problems, changes };
}
