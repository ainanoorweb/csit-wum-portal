// Pure helpers for the teacher pages (no database), so they can be tested with the dummy data.
import { attendance, forecast, marksSoFar, gradeFor, type AttendanceStatus, type GradeRow, type Settings } from '@/lib/calc/index.ts';

export type Assessment = { assessment_id: string; section_id: string; type: string; title: string; total_marks: number; weightage: number; due_date: string; status: string };
export type Mark = { assessment_id: string; reg_no: string; obtained: number; remarks: string | null };
export type Att = { section_id: string; date: string; reg_no: string; status: AttendanceStatus };
export type Student = { reg_no: string; name: string };

export const LOW_MARKS_PERCENT = 55; // prompt section 7: "below 55% so far"

export function studentRow(reg: Student, sectionId: string, plannedClasses: number, assessments: Assessment[], marks: Mark[], att: Att[], settings: Settings, grading: GradeRow[], today: string) {
  const mine = att.filter((a) => a.section_id === sectionId && a.reg_no === reg.reg_no && a.date <= today);
  const a = attendance(mine.map((m) => m.status), settings);
  const f = forecast(a.present, a.held, plannedClasses, settings);
  const items = assessments.filter((x) => x.section_id === sectionId).map((x) => {
    const m = marks.find((k) => k.assessment_id === x.assessment_id && k.reg_no === reg.reg_no);
    return { total_marks: Number(x.total_marks), weightage: Number(x.weightage), obtained: m ? Number(m.obtained) : null };
  });
  const so = marksSoFar(items);
  return { ...reg, attendance: a, forecast: f, marks: so, grade: so.percent == null ? null : gradeFor(so.percent, grading) };
}

export type StudentRow = ReturnType<typeof studentRow>;

// Reasons a student needs attention in one class (empty = fine)
export function attentionReasons(r: StudentRow, settings: Settings) {
  const min = Number(settings.min_attendance_percent);
  const out: string[] = [];
  if (r.attendance.percent != null && r.attendance.percent < min) {
    out.push(`Attendance ${round1(r.attendance.percent)}% (below ${min}%). ${r.forecast.message}.`);
  }
  if (r.marks.percent != null && r.marks.percent < LOW_MARKS_PERCENT) {
    out.push(`Marks so far ${round1(r.marks.percent)}% (below ${LOW_MARKS_PERCENT}%).`);
  }
  return out;
}

export function distribution(rows: StudentRow[], grading: GradeRow[]) {
  const order = [...grading].sort((a, b) => b.min_percent - a.min_percent).map((g) => g.grade);
  const counts = Object.fromEntries(order.map((g) => [g, 0]));
  for (const r of rows) if (r.grade) counts[r.grade.grade] = (counts[r.grade.grade] ?? 0) + 1;
  return order.map((g) => ({ grade: g, count: counts[g] }));
}

export function weightCheck(assessments: Assessment[]) {
  const total = Math.round(assessments.reduce((s, a) => s + Number(a.weightage), 0) * 100) / 100;
  return { total, ok: total === 100 };
}

const round1 = (n: number) => Math.round(n * 10) / 10;
