import { loadCourses, niceDate } from '@/lib/student/load.ts';
import { PageTitle } from '@/components/PortalShell.tsx';
import { AttendanceBar } from '@/components/student/AttendanceBar.tsx';

export const metadata = { title: 'Attendance' };

const TONE = { cannot: 'alert-error', safe: 'alert-ok', 'can-miss': 'alert-ok' } as const;

export default async function Attendance() {
  const { courses, settings, term } = await loadCourses();
  const min = Number(settings.min_attendance_percent);
  const leaveCounts = String(settings.leave_counts_as_present ?? '').toLowerCase() === 'yes';
  return (
    <>
      <PageTitle kicker={term} title="Attendance">
        Minimum {min}%. Leave {leaveCounts ? 'counts' : 'does not count'} as present.
      </PageTitle>
      <ul className="grid gap-4 lg:grid-cols-2">
        {courses.map((c) => {
          const a = c.attendance, f = a.forecast;
          const tone = f.kind === 'can-miss' && f.canMiss === 0 ? 'alert-error' : TONE[f.kind];
          return (
            <li key={c.section.section_id} className="card grid gap-4">
              <AttendanceBar label={c.section.course.title} percent={a.percent} min={min} />
              <p className="text-sm text-muted">Present {a.present} of {a.held} classes held · {f.left} of {f.planned} planned classes left</p>
              <p className={tone}><b>{f.message}.</b>{f.kind === 'can-miss' && f.canMiss > 0 ? ` You need to attend ${f.needed} more to stay at ${min}%.` : ''}</p>
              <details className="text-sm">
                <summary className="cursor-pointer font-semibold">Dates missed ({a.missed.length}){a.leave.length ? ` and on leave (${a.leave.length})` : ''}</summary>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {a.missed.map((d) => <span key={d} className="rounded-full bg-danger-tint px-2.5 py-0.5 text-danger">{niceDate(d, { day: 'numeric', month: 'short' })}</span>)}
                  {a.leave.map((d) => <span key={d} className="rounded-full bg-yellow-tint px-2.5 py-0.5">{niceDate(d, { day: 'numeric', month: 'short' })} · leave</span>)}
                  {!a.missed.length && !a.leave.length && <span className="text-muted">None</span>}
                </div>
              </details>
            </li>
          );
        })}
      </ul>
    </>
  );
}
