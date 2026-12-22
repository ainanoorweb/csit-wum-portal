// Reads the portal workbook, skips empty rows, checks every row and reports
// problems as { sheet, row, problem }. Used by the seed script now and by the
// HOD "Import data" page later.
import ExcelJS from 'exceljs';

export type Row = Record<string, unknown>;
export type Problem = { sheet: string; row: number; problem: string };

type Kind = 'text' | 'int' | 'num' | 'date' | 'time';
type Col = { name: string; kind: Kind; required: boolean; oneOf?: string[] };
type Sheet = { sheet: string; table: string; cols: Col[]; key: string[] };

const c = (name: string, kind: Kind = 'text', required = true, oneOf?: string[]): Col => ({ name, kind, required, oneOf });

// Sheet order matters: later sheets use IDs from earlier ones.
export const SHEETS: Sheet[] = [
  { sheet: 'Settings', table: 'settings', key: ['key'], cols: [c('key'), c('value', 'text', false)] },
  { sheet: 'Grading', table: 'grading', key: ['grade'], cols: [c('min_percent', 'num'), c('max_percent', 'num'), c('grade'), c('points', 'num')] },
  { sheet: 'Teachers', table: 'teachers', key: ['employee_id'], cols: [c('employee_id'), c('name'), c('email'), c('designation'), c('office_hours', 'text', false), c('office', 'text', false)] },
  { sheet: 'Students', table: 'students', key: ['reg_no'], cols: [c('reg_no'), c('name'), c('email'), c('program', 'text', true, ['BSCS', 'BSIT']), c('batch'), c('semester', 'int'), c('section'), c('advisor_id'), c('status', 'text', true, ['Active', 'Frozen', 'Dropped', 'Graduated'])] },
  { sheet: 'Courses', table: 'courses', key: ['course_code'], cols: [c('course_code'), c('title'), c('credit_hours', 'int'), c('semester', 'int'), c('prerequisite', 'text', false)] },
  { sheet: 'Sections', table: 'sections', key: ['section_id'], cols: [c('section_id'), c('course_code'), c('class_name'), c('teacher_id'), c('term'), c('planned_classes', 'int'), c('marks_status', 'text', true, ['draft', 'submitted', 'approved', 'returned'])] },
  { sheet: 'Enrolments', table: 'enrolments', key: ['reg_no', 'section_id'], cols: [c('reg_no'), c('section_id')] },
  { sheet: 'Timetable', table: 'timetable', key: ['section_id', 'day', 'start_time'], cols: [c('section_id'), c('day', 'text', true, ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday']), c('start_time', 'time'), c('end_time', 'time'), c('room')] },
  { sheet: 'Attendance', table: 'attendance', key: ['section_id', 'date', 'reg_no'], cols: [c('section_id'), c('date', 'date'), c('reg_no'), c('status', 'text', true, ['P', 'A', 'L'])] },
  { sheet: 'Assessments', table: 'assessments', key: ['assessment_id'], cols: [c('assessment_id'), c('section_id'), c('type', 'text', true, ['Quiz', 'Assignment', 'Mid', 'Final', 'Lab']), c('title'), c('total_marks', 'num'), c('weightage', 'num'), c('due_date', 'date'), c('status', 'text', true, ['scheduled', 'open', 'graded'])] },
  { sheet: 'Marks', table: 'marks', key: ['assessment_id', 'reg_no'], cols: [c('assessment_id'), c('reg_no'), c('obtained', 'num'), c('remarks', 'text', false)] },
  { sheet: 'Past_Results', table: 'past_results', key: ['reg_no', 'term', 'course_code'], cols: [c('reg_no'), c('term'), c('course_code'), c('grade')] },
  { sheet: 'Fees', table: 'fees', key: ['challan_no'], cols: [c('reg_no'), c('term'), c('challan_no'), c('amount', 'num'), c('due_date', 'date'), c('status', 'text', true, ['Paid', 'Unpaid'])] },
  { sheet: 'Materials', table: 'materials', key: [], cols: [c('section_id'), c('week', 'int'), c('title'), c('type', 'text', true, ['Slides', 'PDF', 'Video', 'Link', 'File']), c('link', 'text', false)] },
  { sheet: 'Announcements', table: 'announcements', key: ['id'], cols: [c('id'), c('date', 'date'), c('title'), c('message'), c('section_id', 'text', false), c('posted_by')] },
  { sheet: 'NSCT_Questions', table: 'nsct_questions', key: ['id'], cols: [c('id'), c('topic'), c('question'), c('option_a'), c('option_b'), c('option_c'), c('option_d'), c('answer', 'text', true, ['A', 'B', 'C', 'D']), c('explanation', 'text', false)] },
];

export const MAX_IMPORT_BYTES = 5 * 1024 * 1024;

const pad = (n: number) => String(n).padStart(2, '0');

function cellValue(v: ExcelJS.CellValue): unknown {
  if (v == null) return null;
  if (v instanceof Date) return v;
  if (typeof v === 'object') {
    if ('result' in v) return cellValue((v as ExcelJS.CellFormulaValue).result as ExcelJS.CellValue);
    if ('richText' in v) return (v as ExcelJS.CellRichTextValue).richText.map((t) => t.text).join('');
    if ('text' in v) return (v as ExcelJS.CellHyperlinkValue).text;
    return null;
  }
  return v;
}

function convert(raw: unknown, col: Col): { value: unknown; error?: string } {
  if (raw == null || (typeof raw === 'string' && raw.trim() === '')) {
    return col.required ? { value: null, error: `${col.name} is empty` } : { value: null };
  }
  switch (col.kind) {
    case 'text': {
      const s = (raw instanceof Date ? raw.toISOString().slice(0, 10) : String(raw)).trim();
      if (col.oneOf && !col.oneOf.includes(s)) return { value: s, error: `${col.name} "${s}" must be one of ${col.oneOf.join(', ')}` };
      return { value: s };
    }
    case 'int':
    case 'num': {
      const n = typeof raw === 'number' ? raw : Number(String(raw).trim());
      if (!Number.isFinite(n)) return { value: null, error: `${col.name} "${raw}" is not a number` };
      if (col.kind === 'int' && !Number.isInteger(n)) return { value: null, error: `${col.name} "${raw}" must be a whole number` };
      return { value: n };
    }
    case 'date': {
      if (raw instanceof Date) return { value: `${raw.getUTCFullYear()}-${pad(raw.getUTCMonth() + 1)}-${pad(raw.getUTCDate())}` };
      const s = String(raw).trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || Number.isNaN(Date.parse(s))) return { value: null, error: `${col.name} "${s}" must be YYYY-MM-DD` };
      return { value: s };
    }
    case 'time': {
      if (raw instanceof Date) return { value: `${pad(raw.getUTCHours())}:${pad(raw.getUTCMinutes())}` };
      if (typeof raw === 'number' && raw >= 0 && raw < 1) {
        const m = Math.round(raw * 24 * 60);
        return { value: `${pad(Math.floor(m / 60))}:${pad(m % 60)}` };
      }
      const s = String(raw).trim();
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(s)) return { value: null, error: `${col.name} "${s}" must be 24-hour HH:MM` };
      return { value: s };
    }
  }
}

export type Parsed = { data: Record<string, Row[]>; problems: Problem[]; counts: Record<string, number> };

export async function readWorkbook(buf: ArrayBuffer | Buffer): Promise<Parsed> {
  const wb = new ExcelJS.Workbook();
  const problems: Problem[] = [];
  const data: Record<string, Row[]> = {};
  const counts: Record<string, number> = {};
  try {
    await wb.xlsx.load(buf as ArrayBuffer);
  } catch {
    return { data, counts, problems: [{ sheet: '-', row: 0, problem: 'The file is not a readable .xlsx workbook' }] };
  }

  for (const def of SHEETS) {
    const ws = wb.getWorksheet(def.sheet);
    data[def.table] = [];
    if (!ws) { problems.push({ sheet: def.sheet, row: 0, problem: 'Sheet is missing' }); continue; }

    const header = (ws.getRow(1).values as ExcelJS.CellValue[]).slice(1).map((v) => String(cellValue(v) ?? '').trim().toLowerCase());
    const idx: Record<string, number> = {};
    for (const col of def.cols) {
      const i = header.indexOf(col.name);
      if (i < 0) problems.push({ sheet: def.sheet, row: 1, problem: `Column "${col.name}" is missing from the header row` });
      idx[col.name] = i + 1;
    }
    if (def.cols.some((col) => idx[col.name] === 0)) continue;

    const seen = new Map<string, number>();
    for (let r = 2; r <= ws.rowCount; r++) {
      const row = ws.getRow(r);
      const raws = def.cols.map((col) => cellValue(row.getCell(idx[col.name]).value));
      if (raws.every((v) => v == null || (typeof v === 'string' && v.trim() === ''))) continue; // ignore empty rows

      const out: Row = {};
      def.cols.forEach((col, i) => {
        const { value, error } = convert(raws[i], col);
        out[col.name] = value;
        if (error) problems.push({ sheet: def.sheet, row: r, problem: error });
      });
      if (def.key.length) {
        const k = def.key.map((n) => out[n]).join('|');
        if (seen.has(k)) problems.push({ sheet: def.sheet, row: r, problem: `Duplicate of row ${seen.get(k)} (${def.key.join(' + ')} must be unique)` });
        else seen.set(k, r);
      }
      out.__row = r;
      data[def.table].push(out);
    }
    counts[def.sheet] = data[def.table].length;
  }

  checkLinks(data, problems); // always, so the HOD sees every problem in one go
  return { data, problems, counts };
}

// Cross-sheet checks, so the HOD sees the sheet and row instead of a database error.
function checkLinks(d: Record<string, Row[]>, problems: Problem[]) {
  const set = (t: string, k: string) => new Set(d[t].map((r) => r[k] as string));
  const teachers = set('teachers', 'employee_id');
  const students = set('students', 'reg_no');
  const courses = set('courses', 'course_code');
  const sections = set('sections', 'section_id');
  const grades = set('grading', 'grade');
  const enrol = new Set(d.enrolments.map((r) => `${r.reg_no}|${r.section_id}`));
  const asm = new Map(d.assessments.map((r) => [r.assessment_id as string, r]));
  const p = (sheet: string, r: Row, problem: string) => problems.push({ sheet, row: r.__row as number, problem });
  const need = (sheet: string, r: Row, col: string, pool: Set<string>, from: string) => {
    if (r[col] != null && !pool.has(r[col] as string)) p(sheet, r, `${col} "${r[col]}" is not in ${from}`);
  };

  d.grading.forEach((r) => { if ((r.min_percent as number) > (r.max_percent as number)) p('Grading', r, 'min_percent is more than max_percent'); });
  d.students.forEach((r) => {
    need('Students', r, 'advisor_id', teachers, 'Teachers');
    if ((r.semester as number) < 1 || (r.semester as number) > 8) p('Students', r, 'semester must be 1 to 8');
  });
  d.courses.forEach((r) => need('Courses', r, 'prerequisite', courses, 'Courses'));
  d.sections.forEach((r) => {
    need('Sections', r, 'course_code', courses, 'Courses');
    need('Sections', r, 'teacher_id', teachers, 'Teachers');
    if ((r.planned_classes as number) <= 0) p('Sections', r, 'planned_classes must be more than 0');
  });
  d.enrolments.forEach((r) => { need('Enrolments', r, 'reg_no', students, 'Students'); need('Enrolments', r, 'section_id', sections, 'Sections'); });
  d.timetable.forEach((r) => {
    need('Timetable', r, 'section_id', sections, 'Sections');
    if ((r.start_time as string) >= (r.end_time as string)) p('Timetable', r, 'end_time must be after start_time');
  });
  d.attendance.forEach((r) => { if (!enrol.has(`${r.reg_no}|${r.section_id}`)) p('Attendance', r, `${r.reg_no} is not enrolled in ${r.section_id}`); });
  d.assessments.forEach((r) => {
    need('Assessments', r, 'section_id', sections, 'Sections');
    if ((r.total_marks as number) <= 0) p('Assessments', r, 'total_marks must be more than 0');
    if ((r.weightage as number) <= 0 || (r.weightage as number) > 100) p('Assessments', r, 'weightage must be between 0 and 100');
  });
  d.marks.forEach((r) => {
    const a = asm.get(r.assessment_id as string);
    if (!a) return p('Marks', r, `assessment_id "${r.assessment_id}" is not in Assessments`);
    if (!enrol.has(`${r.reg_no}|${a.section_id}`)) p('Marks', r, `${r.reg_no} is not enrolled in ${a.section_id}`);
    if ((r.obtained as number) < 0) p('Marks', r, 'obtained can\'t be negative');
    if ((r.obtained as number) > (a.total_marks as number)) p('Marks', r, `obtained ${r.obtained} is more than total_marks ${a.total_marks}`);
  });
  d.past_results.forEach((r) => {
    need('Past_Results', r, 'reg_no', students, 'Students');
    need('Past_Results', r, 'course_code', courses, 'Courses');
    need('Past_Results', r, 'grade', grades, 'Grading');
  });
  d.fees.forEach((r) => { need('Fees', r, 'reg_no', students, 'Students'); if ((r.amount as number) < 0) p('Fees', r, 'amount can\'t be negative'); });
  d.materials.forEach((r) => need('Materials', r, 'section_id', sections, 'Sections'));
  d.announcements.forEach((r) => {
    need('Announcements', r, 'section_id', sections, 'Sections');
    if (r.posted_by !== 'Admin') need('Announcements', r, 'posted_by', teachers, 'Teachers (or "Admin")');
  });
}

// Inserts everything in one transaction: all or nothing.
// NOTE: this replaces all workbook tables, and the cascade also clears tables that
// link to them (profiles, submissions, requests). Used for the first seed only;
// the HOD import page (Phase 5) will merge instead of wiping.
export async function saveWorkbook(client: { query: (q: string, v?: unknown[]) => Promise<unknown> }, data: Record<string, Row[]>) {
  await client.query('begin');
  try {
    await client.query("select set_config('app.bulk_import', 'on', true)");
    const order = [...SHEETS].reverse().map((s) => s.table);
    await client.query(`truncate ${order.map((t) => `public.${t}`).join(', ')} cascade`);
    for (const def of SHEETS) {
      const rows = data[def.table];
      const cols = def.cols.map((col) => col.name);
      for (let i = 0; i < rows.length; i += 500) {
        const chunk = rows.slice(i, i + 500);
        const values: unknown[] = [];
        const tuples = chunk.map((r) => `(${cols.map((col) => { values.push(r[col]); return `$${values.length}`; }).join(',')})`);
        await client.query(`insert into public.${def.table} (${cols.join(',')}) values ${tuples.join(',')}`, values);
      }
    }
    await client.query('commit');
  } catch (e) {
    await client.query('rollback');
    throw e;
  }
}

// What the HOD import sends to import_workbook(): every sheet, only its real columns
// (no __row), in the same order as SHEETS.
export function toImportPayload(data: Record<string, Row[]>) {
  return Object.fromEntries(SHEETS.map((def) => [
    def.table,
    (data[def.table] ?? []).map((r) => Object.fromEntries(def.cols.map((col) => [col.name, r[col.name] ?? null]))),
  ]));
}

// Checks one row typed into a HOD form with the same rules as the workbook import.
// Returns the converted values, or the problems in plain words.
export function checkRow(table: string, input: Record<string, unknown>) {
  const def = SHEETS.find((s) => s.table === table);
  if (!def) throw new Error(`Unknown table ${table}`);
  const values: Row = {};
  const problems: string[] = [];
  for (const col of def.cols) {
    const raw = input[col.name];
    const { value, error } = convert(typeof raw === 'string' ? raw.trim() : raw, col);
    values[col.name] = value;
    if (error) problems.push(error.replace(/_/g, ' '));
  }
  return { values, problems };
}
