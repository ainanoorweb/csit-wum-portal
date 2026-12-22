import Link from 'next/link';
import { loadClasses, pick } from '@/lib/teacher/load.ts';
import { PageTitle, Empty } from '@/components/PortalShell.tsx';
import { ClassPicker } from '@/components/ClassPicker.tsx';
import { lastClassDay, niceDate, weekdayOf } from '@/lib/dates.ts';
import { AttendanceForm } from './AttendanceForm.tsx';

export const metadata = { title: 'Mark attendance' };

export default async function MarkAttendance({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { classes, today } = await loadClasses();
  if (!classes.length) return <><PageTitle kicker="Attendance" title="Mark attendance" /><Empty>You have no classes this term.</Empty></>;
  const c = pick(classes, sp.class);
  const days = c.slots.map((s) => s.day);
  const date = sp.date && /^\d{4}-\d{2}-\d{2}$/.test(sp.date) && sp.date <= today ? sp.date : lastClassDay(today, days);
  const saved = c.records.filter((r) => r.date === date);
  const initial = c.roster.map((s) => ({ ...s, status: saved.find((r) => r.reg_no === s.reg_no)?.status ?? 'P' as const }));
  const recent = c.dates.slice(-8).reverse();

  return (
    <>
      <PageTitle kicker="Attendance" title="Mark attendance">Everyone starts as present. Tap A for absent or L for leave, then save once.</PageTitle>
      <ClassPicker classes={classes} current={c.section_id} path="/teacher/attendance" />
      <div className="grid gap-6 lg:grid-cols-[1fr_16rem] lg:items-start">
        <AttendanceForm key={c.section_id + date} sectionId={c.section_id} title={`${c.course.title} · ${c.class_name}`}
          date={date} today={today} isSaved={saved.length > 0} isClassDay={days.includes(weekdayOf(date))} students={initial} />
        <aside className="card">
          <h2 className="font-bold">Saved dates</h2>
          <p className="mt-1 text-sm text-muted">{c.dates.length} of {c.planned_classes} planned classes</p>
          <ul className="mt-3 grid gap-1 text-sm">
            {recent.map((d) => (
              <li key={d}><Link className={`block rounded-xl px-3 py-1.5 hover:bg-surface ${d === date ? 'bg-yellow-tint font-semibold' : ''}`}
                href={`/teacher/attendance?class=${encodeURIComponent(c.section_id)}&date=${d}`}>{niceDate(d, { weekday: 'short', day: 'numeric', month: 'short' })}</Link></li>
            ))}
          </ul>
        </aside>
      </div>
    </>
  );
}
