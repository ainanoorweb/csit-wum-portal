// HOD data. The HOD may read everything (row level security: admin), so this loads the whole
// current term once per request and the pages pick what they need.
import 'server-only';
import { cache } from 'react';
import { createClient } from '@/lib/supabase/server.ts';
import { requireRole } from '@/lib/auth/session.ts';
import { fetchAll } from '@/lib/supabase/fetch-all.ts';
import { today as todayOf, type GradeRow, type Settings } from '@/lib/calc/index.ts';
import { studentRow, type Assessment, type Mark, type Att, type Student } from '@/lib/teacher/summary.ts';

export const loadBasics = cache(async () => {
  const me = await requireRole('admin');
  const supabase = await createClient();
  const [{ data: st }, { data: gr }] = await Promise.all([
    supabase.from('settings').select('key, value'),
    supabase.from('grading').select('grade, min_percent, points'),
  ]);
  const settings: Settings = Object.fromEntries((st ?? []).map((r) => [r.key, r.value]));
  const grading: GradeRow[] = (gr ?? []).map((g) => ({ grade: g.grade, min_percent: Number(g.min_percent), points: Number(g.points) }));
  return { me, supabase, settings, grading, today: todayOf(settings), term: String(settings.current_term ?? '') };
});

export type DeptClass = Awaited<ReturnType<typeof loadDepartment>>['classes'][number];

export const loadDepartment = cache(async () => {
  const { supabase, settings, grading, today, term } = await loadBasics();
  const { data: secs, error } = await supabase.from('sections')
    .select('section_id, course_code, class_name, teacher_id, planned_classes, marks_status, course:courses(title, credit_hours), teacher:teachers(name)')
    .eq('term', term).order('section_id');
  if (error) throw error;
  const sections = (secs ?? []) as unknown as { section_id: string; course_code: string; class_name: string; teacher_id: string; planned_classes: number; marks_status: string; course: { title: string; credit_hours: number }; teacher: { name: string } }[];
  const ids = sections.map((s) => s.section_id);
  const [enr, asm, att, mk] = await Promise.all([
    fetchAll((a, b) => supabase.from('enrolments').select('section_id, student:students(reg_no, name)').in('section_id', ids).order('section_id').order('reg_no').range(a, b)),
    fetchAll((a, b) => supabase.from('assessments').select('assessment_id, section_id, type, title, total_marks, weightage, due_date, status').in('section_id', ids).order('due_date').order('assessment_id').range(a, b)),
    fetchAll((a, b) => supabase.from('attendance').select('section_id, date, reg_no, status').in('section_id', ids).order('section_id').order('date').order('reg_no').range(a, b)),
    fetchAll((a, b) => supabase.from('marks').select('assessment_id, reg_no, obtained, remarks').order('assessment_id').order('reg_no').range(a, b)),
  ]);
  const assessments = (asm as Assessment[]).map((a) => ({ ...a, total_marks: Number(a.total_marks), weightage: Number(a.weightage) }));
  const marks = (mk as Mark[]).map((m) => ({ ...m, obtained: Number(m.obtained) }));
  const records = att as Att[];
  const classes = sections.map((s) => {
    const roster = (enr as unknown as { section_id: string; student: Student }[]).filter((e) => e.section_id === s.section_id).map((e) => e.student);
    const mine = assessments.filter((a) => a.section_id === s.section_id);
    const rows = roster.map((st) => studentRow(st, s.section_id, s.planned_classes, mine, marks, records, settings, grading, today));
    return { ...s, roster, assessments: mine, marks: marks.filter((m) => mine.some((a) => a.assessment_id === m.assessment_id)), rows };
  });
  return { classes, settings, grading, today, term, counts: { attendance: records.length, marks: marks.length } };
});
