// Loads a teacher's classes with everything the teacher pages need. All queries go through
// row level security, so only the teacher's own classes and students come back.
import 'server-only';
import { cache } from 'react';
import { createClient } from '@/lib/supabase/server.ts';
import { requireRole } from '@/lib/auth/session.ts';
import { today as todayOf, type GradeRow, type Settings } from '@/lib/calc/index.ts';
import { fetchAll } from '@/lib/supabase/fetch-all.ts';
import { studentRow, type Assessment, type Mark, type Att, type Student } from './summary.ts';

export const loadBasics = cache(async () => {
  const me = await requireRole('teacher');
  const supabase = await createClient();
  const [{ data: st }, { data: gr }] = await Promise.all([
    supabase.from('settings').select('key, value'),
    supabase.from('grading').select('grade, min_percent, points'),
  ]);
  const settings: Settings = Object.fromEntries((st ?? []).map((r) => [r.key, r.value]));
  const grading: GradeRow[] = (gr ?? []).map((g) => ({ grade: g.grade, min_percent: Number(g.min_percent), points: Number(g.points) }));
  return { me, supabase, settings, grading, today: todayOf(settings), term: String(settings.current_term ?? '') };
});

export type ClassData = Awaited<ReturnType<typeof loadClasses>>['classes'][number];

export const loadClasses = cache(async () => {
  const { me, supabase, settings, grading, today, term } = await loadBasics();
  const { data: secs, error } = await supabase.from('sections')
    .select('section_id, course_code, class_name, planned_classes, marks_status, course:courses(title, credit_hours)')
    .eq('teacher_id', me.employeeId!).eq('term', term).order('section_id');
  if (error) throw error;
  const sections = (secs ?? []) as unknown as { section_id: string; course_code: string; class_name: string; planned_classes: number; marks_status: string; course: { title: string; credit_hours: number } }[];
  const ids = sections.map((s) => s.section_id);
  if (!ids.length) return { classes: [], settings, grading, today, term };
  const [{ data: enr }, { data: asm }, att, { data: tt }] = await Promise.all([
    supabase.from('enrolments').select('section_id, student:students(reg_no, name)').in('section_id', ids),
    supabase.from('assessments').select('assessment_id, section_id, type, title, total_marks, weightage, due_date, status').in('section_id', ids).order('due_date'),
    fetchAll((a, b) => supabase.from('attendance').select('section_id, date, reg_no, status').in('section_id', ids).order('section_id').order('date').order('reg_no').range(a, b)),
    supabase.from('timetable').select('section_id, day, start_time, end_time, room').in('section_id', ids).order('start_time'),
  ]);
  const assessments = ((asm ?? []) as Assessment[]).map((a) => ({ ...a, total_marks: Number(a.total_marks), weightage: Number(a.weightage) }));
  const mk = await fetchAll((a, b) => supabase.from('marks').select('assessment_id, reg_no, obtained, remarks').in('assessment_id', assessments.map((x) => x.assessment_id)).order('assessment_id').order('reg_no').range(a, b));
  const marks = (mk as Mark[]).map((m) => ({ ...m, obtained: Number(m.obtained) }));
  const records = (att ?? []) as Att[];
  const classes = sections.map((s) => {
    const roster = ((enr ?? []) as unknown as { section_id: string; student: Student }[])
      .filter((e) => e.section_id === s.section_id).map((e) => e.student).sort((a, b) => a.reg_no.localeCompare(b.reg_no));
    const mine = assessments.filter((a) => a.section_id === s.section_id);
    const dates = [...new Set(records.filter((r) => r.section_id === s.section_id).map((r) => r.date))].sort();
    return {
      ...s,
      roster,
      assessments: mine,
      marks: marks.filter((m) => mine.some((a) => a.assessment_id === m.assessment_id)),
      dates,
      records: records.filter((r) => r.section_id === s.section_id),
      slots: ((tt ?? []) as { section_id: string; day: string; start_time: string; end_time: string; room: string }[]).filter((t) => t.section_id === s.section_id),
      rows: roster.map((st) => studentRow(st, s.section_id, s.planned_classes, mine, marks, records, settings, grading, today)),
    };
  });
  return { classes, settings, grading, today, term };
});

// The class picked with ?class=..., or the first class. Unknown ids fall back to the first class.
export function pick<T extends { section_id: string }>(classes: T[], wanted?: string) {
  return classes.find((c) => c.section_id === wanted) ?? classes[0];
}
