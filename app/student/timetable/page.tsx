import { loadBasics, loadCourses, loadTimetable, DAYS, weekdayOf, niceDate, hm } from '@/lib/student/load.ts';
import { PageTitle, Section, Empty } from '@/components/PortalShell.tsx';

export const metadata = { title: 'Timetable' };

export default async function Timetable() {
  const [{ today, term }, slots, { courses }] = await Promise.all([loadBasics(), loadTimetable(), loadCourses()]);
  const todayName = weekdayOf(today);
  // Final exam date sheet = each course's Final assessment date (times and rooms are not in the data yet)
  const finals = courses.flatMap((c) => c.items.filter((i) => i.type === 'Final').map((i) => ({ ...i, course: c.section.course.title, code: c.section.course_code })))
    .sort((a, b) => a.due_date.localeCompare(b.due_date));

  return (
    <>
      <PageTitle kicker={term} title="Timetable" />
      <div className="grid gap-3 md:grid-cols-5">
        {DAYS.map((d) => {
          const list = slots.filter((s) => s.day === d);
          const isToday = d === todayName;
          return (
            <section key={d} aria-current={isToday ? 'date' : undefined}
              className={`rounded-3xl p-3 ${isToday ? 'bg-blue text-white shadow-lg ring-4 ring-yellow' : 'bg-white/60'}`}>
              <h2 className="mb-2 flex items-center justify-between px-1 font-bold">{d}{isToday && <span className="rounded-full bg-yellow px-2 py-0.5 text-xs text-ink">Today</span>}</h2>
              {list.length ? (
                <ul className="grid gap-2">
                  {list.map((s) => (
                    <li key={s.section_id + s.start_time} className={`rounded-2xl p-3 text-sm ${isToday ? 'bg-white/15' : 'bg-white'}`}>
                      <b className="block tabular-nums">{hm(s.start_time)}–{hm(s.end_time)}</b>
                      <span className="block font-semibold">{s.section.course.title}</span>
                      <small className={isToday ? 'text-white/80' : 'text-muted'}>Room {s.room} · {s.section.teacher.name}</small>
                    </li>
                  ))}
                </ul>
              ) : <p className={`px-1 text-sm ${isToday ? 'text-white/80' : 'text-muted'}`}>No classes</p>}
            </section>
          );
        })}
      </div>

      <Section title="Final exam date sheet">
        {finals.length ? (
          <div className="card overflow-x-auto p-0">
            <table className="w-full min-w-[480px] text-sm">
              <thead className="text-left text-muted"><tr className="border-b border-line">
                <th className="px-5 py-3 font-semibold">Date</th><th className="px-3 py-3 font-semibold">Day</th><th className="px-5 py-3 font-semibold">Course</th></tr></thead>
              <tbody className="divide-y divide-line">
                {finals.map((f) => (
                  <tr key={f.assessment_id}><td className="px-5 py-3 font-semibold whitespace-nowrap">{niceDate(f.due_date)}</td>
                    <td className="px-3 py-3">{weekdayOf(f.due_date)}</td><td className="px-5 py-3">{f.course} <small className="text-muted">({f.code})</small></td></tr>
                ))}
              </tbody>
            </table>
            <p className="border-t border-line px-5 py-3 text-xs text-muted">Paper times and rooms will appear here when the department adds them.</p>
          </div>
        ) : <Empty>The date sheet has not been published yet.</Empty>}
      </Section>
    </>
  );
}
