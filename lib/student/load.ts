// Loads everything the student pages need for the signed-in student, in one place.
// Every query goes through row level security, so only this student's rows come back.
import 'server-only';
import { cache } from 'react';
import { createClient } from '@/lib/supabase/server.ts';
import { today as todayOf, type GradeRow, type Settings } from '@/lib/calc/index.ts';
import { requireRole } from '@/lib/auth/session.ts';
import { summariseCourse, type SectionRow, type AssessmentRow, type MarkRow, type AttendanceRow, type AverageRow, type PastRow } from './summary.ts';

export const loadBasics = cache(async () => {
  const me = await requireRole('student');
  const supabase = await createClient();
  const [{ data: st }, { data: gr }] = await Promise.all([
    supabase.from('settings').select('key, value'),
    supabase.from('grading').select('grade, min_percent, max_percent, points'),
  ]);
  const settings: Settings = Object.fromEntries((st ?? []).map((r) => [r.key, r.value]));
  const grading: GradeRow[] = (gr ?? []).map((g) => ({ grade: g.grade, min_percent: Number(g.min_percent), points: Number(g.points), max_percent: Number(g.max_percent) } as GradeRow));
  return { me, supabase, settings, grading, today: todayOf(settings), term: String(settings.current_term ?? '') };
});

export const loadCourses = cache(async () => {
  const { me, supabase, settings, grading, today, term } = await loadBasics();
  const { data: secs, error } = await supabase.from('sections')
    .select('section_id, course_code, class_name, term, planned_classes, marks_status, course:courses(title, credit_hours), teacher:teachers(employee_id, name, email, designation, office, office_hours)')
    .eq('term', term).order('section_id');
  if (error) throw error;
  const sections = (secs ?? []) as unknown as SectionRow[];
  const ids = sections.map((s) => s.section_id);
  const [{ data: asm }, { data: mk }, { data: att }, ...avgs] = await Promise.all([
    supabase.from('assessments').select('assessment_id, section_id, type, title, total_marks, weightage, due_date, status').in('section_id', ids),
    supabase.from('marks').select('assessment_id, obtained, remarks').eq('reg_no', me.regNo!),
    supabase.from('attendance').select('section_id, date, status').eq('reg_no', me.regNo!).in('section_id', ids),
    ...ids.map((id) => supabase.rpc('class_averages', { p_section: id })),
  ]);
  const marks = new Map(((mk ?? []) as MarkRow[]).map((m) => [m.assessment_id, m]));
  const averages = new Map(avgs.flatMap((r) => (r.data ?? []) as AverageRow[]).map((a) => [a.assessment_id, a]));
  const courses = sections.map((s) => summariseCourse(s, (asm ?? []) as AssessmentRow[], marks, (att ?? []) as AttendanceRow[], averages, settings, grading, today));
  return { courses, settings, grading, today, term };
});

export const loadPast = cache(async () => {
  const { me, supabase } = await loadBasics();
  const { data } = await supabase.from('past_results').select('term, course_code, grade, course:courses(title, credit_hours)').eq('reg_no', me.regNo!);
  return (data ?? []) as unknown as PastRow[];
});

export const loadTimetable = cache(async () => {
  const { supabase, term } = await loadBasics();
  const { data } = await supabase.from('timetable')
    .select('section_id, day, start_time, end_time, room, section:sections!inner(term, class_name, course_code, course:courses(title), teacher:teachers(name))')
    .eq('section.term', term).order('start_time');
  return (data ?? []) as unknown as {
    section_id: string; day: string; start_time: string; end_time: string; room: string;
    section: { class_name: string; course_code: string; course: { title: string }; teacher: { name: string } };
  }[];
});

export const loadNotices = cache(async (limit?: number) => {
  const { supabase } = await loadBasics();
  let q = supabase.from('announcements').select('id, date, title, message, section_id, posted_by, section:sections(course:courses(title))').order('date', { ascending: false });
  if (limit) q = q.limit(limit);
  const { data } = await q;
  return (data ?? []) as unknown as { id: string; date: string; title: string; message: string; section_id: string | null; posted_by: string; section: { course: { title: string } } | null }[];
});

export const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'] as const;
export function weekdayOf(isoDate: string) {
  return new Date(`${isoDate}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' });
}
export function niceDate(isoDate: string, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }) {
  return new Date(`${isoDate}T12:00:00Z`).toLocaleDateString('en-GB', { ...opts, timeZone: 'UTC' });
}
export const hm = (t: string) => t.slice(0, 5);
