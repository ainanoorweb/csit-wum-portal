import { loadBasics } from '@/lib/teacher/load.ts';
import { PageTitle, Empty, Badge } from '@/components/PortalShell.tsx';
import { attendance, cgpa, fmt, type AttendanceStatus } from '@/lib/calc/index.ts';

export const metadata = { title: 'Advisees' };

export default async function Advisees() {
  const { me, supabase, settings, grading } = await loadBasics();
  const [{ data: studs }, { data: past }, { data: att }] = await Promise.all([
    supabase.from('students').select('reg_no, name, program, semester, section, status').eq('advisor_id', me.employeeId!).order('reg_no'),
    supabase.from('past_results').select('reg_no, term, course_code, grade, course:courses(credit_hours)'),
    supabase.rpc('advisee_attendance'),
  ]);
  const min = Number(settings.min_attendance_percent);
  const rows = (studs ?? []).map((s) => {
    const results = ((past ?? []) as unknown as { reg_no: string; term: string; course_code: string; grade: string; course: { credit_hours: number } }[])
      .filter((p) => p.reg_no === s.reg_no).map((p) => ({ term: p.term, course_code: p.course_code, grade: p.grade, credit_hours: Number(p.course.credit_hours) }));
    const c = cgpa(results, grading);
    const courses = ((att ?? []) as { reg_no: string; section_id: string; course_title: string; present: number; absent: number; on_leave: number }[])
      .filter((a) => a.reg_no === s.reg_no)
      .map((a) => {
        const statuses = [...Array(a.present).fill('P'), ...Array(a.absent).fill('A'), ...Array(a.on_leave).fill('L')] as AttendanceStatus[];
        return { title: a.course_title, ...attendance(statuses, settings) };
      }).sort((a, b) => (a.percent ?? 100) - (b.percent ?? 100));
    return { ...s, cgpa: c.cgpa, credits: c.creditsEarned, courses, low: courses.filter((x) => x.percent != null && x.percent < min).length };
  });

  return (
    <>
      <PageTitle kicker="Advisees" title="Your advisees">CGPA and credits from past terms, and attendance in every course this term (lowest first).</PageTitle>
      {rows.length ? (
        <ul className="grid gap-4 lg:grid-cols-2">
          {rows.map((r) => (
            <li key={r.reg_no} className="card">
              <div className="flex items-start justify-between gap-3">
                <div><b className="text-lg">{r.name}</b> {r.status !== 'Active' && <Badge tone="red">{r.status}</Badge>}
                  <p className="text-sm text-muted tabular-nums">{r.reg_no} · {r.program} semester {r.semester}{r.section}</p></div>
                <div className="text-right"><span className="block font-display text-3xl">{r.cgpa?.toFixed(2) ?? '-'}</span><small className="text-muted">CGPA · {r.credits} credits</small></div>
              </div>
              <ul className="mt-4 grid gap-1.5 text-sm">
                {r.courses.map((x) => (
                  <li key={x.title} className="flex items-center justify-between gap-3">
                    <span className="truncate">{x.title}</span>
                    <b className={`tabular-nums ${x.percent != null && x.percent < min ? 'text-danger' : ''}`}>{fmt.pct(x.percent)} <small className="font-normal text-muted">({x.present}/{x.held})</small></b>
                  </li>
                ))}
              </ul>
              {r.low > 0 && <p className="mt-3 text-sm font-semibold text-danger">Below {min}% in {r.low} course{r.low === 1 ? '' : 's'}.</p>}
            </li>
          ))}
        </ul>
      ) : <Empty>You have no advisees.</Empty>}
    </>
  );
}
