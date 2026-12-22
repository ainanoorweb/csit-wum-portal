import Link from 'next/link';
import { loadBasics, loadCourses, loadPast, loadTimetable, loadNotices, weekdayOf, niceDate, hm } from '@/lib/student/load.ts';
import { overall } from '@/lib/student/summary.ts';
import { PageTitle, Stat, Notice, Section, Empty, Badge } from '@/components/PortalShell.tsx';
import { AttendanceBar } from '@/components/student/AttendanceBar.tsx';

export const metadata = { title: 'Student dashboard' };

export default async function StudentHome({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const [{ me }, { courses, settings, grading, today }, past, slots, notices] = await Promise.all([
    loadBasics(), loadCourses(), loadPast(), loadTimetable(), loadNotices(3),
  ]);
  const min = Number(settings.min_attendance_percent);
  const o = overall(past, grading);
  const day = weekdayOf(today);
  const todays = slots.filter((s) => s.day === day);
  const deadlines = courses.flatMap((c) => c.items.filter((i) => i.due_date >= today && i.status !== 'graded').map((i) => ({ ...i, course: c.section.course.title })))
    .sort((a, b) => a.due_date.localeCompare(b.due_date)).slice(0, 5);
  const low = courses.filter((c) => c.attendance.percent != null && c.attendance.percent < min);

  return (
    <>
      <Notice show={!!sp.password_changed}>Your password has been changed.</Notice>
      <PageTitle kicker={`${day}, ${niceDate(today)}`} title={`Welcome, ${me.name.split(' ')[0]}`} />

      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="CGPA" value={o.cgpa == null ? '-' : o.cgpa.toFixed(2)} hint="All past terms, latest attempt of each course" />
        <Stat label="Credits earned" value={o.creditsEarned} />
        <Stat label="Courses this term" value={courses.length} hint={low.length ? `${low.length} below ${min}% attendance` : `All at or above ${min}% attendance`} />
      </div>

      <div className="mt-10 grid gap-8 lg:grid-cols-[1.1fr_1fr] [&>section]:mt-0">
        <Section title="Today's classes">
          {todays.length ? (
            <ul className="grid gap-2">
              {todays.map((s) => (
                <li key={s.section_id + s.start_time} className="card flex items-center gap-4 p-4">
                  <span className="w-24 shrink-0 font-display text-2xl tabular-nums">{hm(s.start_time)}</span>
                  <span className="min-w-0"><b className="block truncate">{s.section.course.title}</b>
                    <small className="text-muted">until {hm(s.end_time)} · Room {s.room} · {s.section.teacher.name}</small></span>
                </li>
              ))}
            </ul>
          ) : <Empty>No classes today.</Empty>}
        </Section>

        <Section title="Attendance" action={<Link className="text-sm font-semibold text-blue-hover hover:underline" href="/student/attendance">Details</Link>}>
          <div className="card grid gap-4">
            {courses.map((c) => <AttendanceBar key={c.section.section_id} label={c.section.course.title} percent={c.attendance.percent} min={min} />)}
            <p className="text-xs text-muted">The black line is the {min}% minimum.</p>
          </div>
        </Section>
      </div>

      <div className="mt-10 grid gap-8 lg:grid-cols-2 [&>section]:mt-0">
        <Section title="Upcoming deadlines" action={<Link className="text-sm font-semibold text-blue-hover hover:underline" href="/student/assignments">All work</Link>}>
          {deadlines.length ? (
            <ul className="card divide-y divide-line p-0">
              {deadlines.map((d) => (
                <li key={d.assessment_id} className="flex items-center justify-between gap-3 px-5 py-3">
                  <span className="min-w-0"><b className="block truncate">{d.title}</b><small className="text-muted">{d.course} · {d.weightage}%</small></span>
                  <span className="shrink-0 text-right text-sm"><b className="block">{niceDate(d.due_date, { day: 'numeric', month: 'short' })}</b>
                    {d.status === 'open' ? <Badge tone="yellow">Open</Badge> : <Badge>Scheduled</Badge>}</span>
                </li>
              ))}
            </ul>
          ) : <Empty>Nothing due.</Empty>}
        </Section>

        <Section title="Latest notices" action={<Link className="text-sm font-semibold text-blue-hover hover:underline" href="/student/notices">All notices</Link>}>
          {notices.length ? (
            <ul className="grid gap-2">
              {notices.map((n) => (
                <li key={n.id} className="card p-4">
                  <div className="flex items-center justify-between gap-2"><b>{n.title}</b><small className="shrink-0 text-muted">{niceDate(n.date, { day: 'numeric', month: 'short' })}</small></div>
                  <p className="mt-1 text-sm text-muted">{n.message}</p>
                  <div className="mt-2">{n.section ? <Badge tone="blue">{n.section.course.title}</Badge> : <Badge>Department</Badge>}</div>
                </li>
              ))}
            </ul>
          ) : <Empty>No notices.</Empty>}
        </Section>
      </div>
    </>
  );
}
