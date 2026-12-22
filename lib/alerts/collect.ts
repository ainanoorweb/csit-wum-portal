// Email alerts: who should hear about low attendance or a near deadline today.
// Works with any Supabase client that may read the whole term: the HOD's session or the server key.
import type { SupabaseClient } from '@supabase/supabase-js';
import { attendance, forecast, today as todayOf, type AttendanceStatus, type Settings } from '@/lib/calc/index.ts';
import { fetchAll } from '@/lib/supabase/fetch-all.ts';
import { addDays } from '@/lib/dates.ts';

export const DEADLINE_DAYS = 2; // remind when an assignment is due within this many days
export type Alert = { kind: 'low_attendance' | 'deadline'; reg_no: string; name: string; email: string; ref: string; subject: string; text: string };

// reserved test domains (example.edu, *.test, ...) are never emailed
export const isTestAddress = (email: string) => /@([a-z0-9-]+\.)*(example|test|invalid|localhost)(\.[a-z]+)?$/i.test(email.trim());

// Monday of the week, so a low-attendance alert goes out at most once a week per class
export function weekOf(date: string) {
  const d = new Date(`${date}T12:00:00Z`);
  return addDays(date, -((d.getUTCDay() + 6) % 7));
}

export async function collectAlerts(supabase: SupabaseClient) {
  const { data: st } = await supabase.from('settings').select('key, value');
  const settings: Settings = Object.fromEntries((st ?? []).map((r) => [r.key, r.value]));
  const today = todayOf(settings), term = String(settings.current_term ?? ''), min = Number(settings.min_attendance_percent);
  const dept = String(settings.department_name ?? 'The department');

  const { data: secs } = await supabase.from('sections').select('section_id, class_name, planned_classes, course:courses(title)').eq('term', term);
  const sections = (secs ?? []) as unknown as { section_id: string; class_name: string; planned_classes: number; course: { title: string } }[];
  const ids = sections.map((s) => s.section_id);
  const [enr, att, { data: asm }, { data: subs }] = await Promise.all([
    fetchAll((a, b) => supabase.from('enrolments').select('section_id, student:students(reg_no, name, email, status)').in('section_id', ids).order('section_id').order('reg_no').range(a, b)),
    fetchAll((a, b) => supabase.from('attendance').select('section_id, reg_no, status').in('section_id', ids).lte('date', today).order('section_id').order('date').order('reg_no').range(a, b)),
    supabase.from('assessments').select('assessment_id, section_id, title, due_date').in('section_id', ids).eq('type', 'Assignment').eq('status', 'open').gte('due_date', today).lte('due_date', addDays(today, DEADLINE_DAYS)),
    supabase.from('submissions').select('assessment_id, reg_no'),
  ]);
  const roster = (enr as unknown as { section_id: string; student: { reg_no: string; name: string; email: string; status: string } }[]).filter((e) => e.student?.status !== 'Inactive');
  const records = att as { section_id: string; reg_no: string; status: AttendanceStatus }[];
  const submitted = new Set((subs ?? []).map((s) => `${s.assessment_id}|${s.reg_no}`));
  const alerts: Alert[] = [];

  for (const s of sections) {
    for (const { student: p } of roster.filter((e) => e.section_id === s.section_id)) {
      const a = attendance(records.filter((r) => r.section_id === s.section_id && r.reg_no === p.reg_no).map((r) => r.status), settings);
      if (a.percent == null || a.percent >= min) continue;
      const f = forecast(a.present, a.held, s.planned_classes, settings);
      alerts.push({
        kind: 'low_attendance', reg_no: p.reg_no, name: p.name, email: p.email, ref: `${s.section_id}:${weekOf(today)}`,
        subject: `Attendance below ${min}% in ${s.course.title}`,
        text: `Dear ${p.name},\n\nYour attendance in ${s.course.title} (${s.class_name}) is ${Math.round(a.percent * 10) / 10}% (${a.present} of ${a.held} classes). The minimum is ${min}%.\n${f.message}.\n\nPlease speak to your teacher or advisor if you need help.\n\n${dept}\n(This is an automatic message from the portal.)`,
      });
    }
  }
  for (const a of asm ?? []) {
    const s = sections.find((x) => x.section_id === a.section_id)!;
    for (const { student: p } of roster.filter((e) => e.section_id === a.section_id)) {
      if (submitted.has(`${a.assessment_id}|${p.reg_no}`)) continue;
      const days = Math.round((Date.parse(a.due_date) - Date.parse(today)) / 86400000);
      alerts.push({
        kind: 'deadline', reg_no: p.reg_no, name: p.name, email: p.email, ref: a.assessment_id,
        subject: `${a.title} for ${s.course.title} is due ${days === 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`}`,
        text: `Dear ${p.name},\n\n${a.title} for ${s.course.title} is due on ${a.due_date} and you have not uploaded it yet. You can upload it in the portal under Assignments.\n\n${dept}\n(This is an automatic message from the portal.)`,
      });
    }
  }
  const { data: log } = await supabase.from('alert_log').select('kind, reg_no, ref');
  const sent = new Set((log ?? []).map((l) => `${l.kind}|${l.reg_no}|${l.ref}`));
  return { today, alerts: alerts.map((a) => ({ ...a, sent: sent.has(`${a.kind}|${a.reg_no}|${a.ref}`) })) };
}
