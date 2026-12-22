import Link from 'next/link';
import { loadBasics, loadClasses } from '@/lib/teacher/load.ts';
import { attentionReasons, weightCheck } from '@/lib/teacher/summary.ts';
import { PageTitle, Stat, Notice, Section, Empty, Badge } from '@/components/PortalShell.tsx';
import { DAYS, weekdayOf, niceDate, hm } from '@/lib/dates.ts';

export const metadata = { title: 'Teacher dashboard' };

const SHEET = { draft: 'grey', returned: 'red', submitted: 'yellow', approved: 'green' } as const;

export default async function TeacherHome({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const [{ me, supabase }, { classes, settings, today }] = await Promise.all([loadBasics(), loadClasses()]);
  const { count: advisees } = await supabase.from('students').select('*', { count: 'exact', head: true }).eq('advisor_id', me.employeeId!);
  const day = weekdayOf(today);
  const slots = classes.flatMap((c) => c.slots.map((s) => ({ ...s, c })));
  const todays = slots.filter((s) => s.day === day).sort((a, b) => a.start_time.localeCompare(b.start_time));
  const attention = classes.flatMap((c) => c.rows.map((r) => ({ r, c, reasons: attentionReasons(r, settings) }))).filter((x) => x.reasons.length);

  return (
    <>
      <Notice show={!!sp.password_changed}>Your password has been changed.</Notice>
      <PageTitle kicker={`${day}, ${niceDate(today)}`} title={`Welcome, ${me.name}`} />
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="Your classes" value={classes.length} hint={`${classes.reduce((s, c) => s + c.roster.length, 0)} students in all`} />
        <Stat label="Need attention" value={attention.length} hint="Low attendance or marks" />
        <Stat label="Your advisees" value={advisees ?? 0} />
      </div>

      <div className="mt-10 grid gap-8 lg:grid-cols-2 [&>section]:mt-0">
        <Section title="Today">
          {todays.length ? (
            <ul className="grid gap-2">
              {todays.map((s) => {
                const saved = s.c.dates.includes(today);
                return (
                  <li key={s.section_id + s.start_time} className="card flex flex-wrap items-center gap-4 p-4">
                    <span className="w-20 font-display text-2xl tabular-nums">{hm(s.start_time)}</span>
                    <span className="min-w-0 flex-1"><b className="block">{s.c.course.title}</b><small className="text-muted">{s.c.class_name} · Room {s.room}</small></span>
                    {saved ? <Badge tone="green">Attendance saved</Badge>
                      : <Link className="btn-primary px-4 py-2 text-sm" href={`/teacher/attendance?class=${encodeURIComponent(s.section_id)}&date=${today}`}>Mark attendance</Link>}
                  </li>
                );
              })}
            </ul>
          ) : <Empty>No classes today.</Empty>}
        </Section>

        <Section title="Marks sheets">
          <ul className="grid gap-2">
            {classes.map((c) => {
              const w = weightCheck(c.assessments);
              return (
                <li key={c.section_id} className="card flex flex-wrap items-center justify-between gap-3 p-4">
                  <span><b className="block">{c.course.title}</b><small className="text-muted">{c.class_name} · weights {w.total}%{w.ok ? '' : ' (not 100%)'}</small></span>
                  <span className="flex items-center gap-2"><Badge tone={SHEET[c.marks_status as keyof typeof SHEET] ?? 'grey'}>{c.marks_status[0].toUpperCase() + c.marks_status.slice(1)}</Badge>
                    <Link className="text-sm font-semibold text-blue-hover hover:underline" href={`/teacher/gradebook?class=${encodeURIComponent(c.section_id)}`}>Gradebook</Link></span>
                </li>
              );
            })}
          </ul>
        </Section>
      </div>

      <Section title="This week">
        <div className="grid gap-3 md:grid-cols-5">
          {DAYS.map((d) => {
            const list = slots.filter((s) => s.day === d).sort((a, b) => a.start_time.localeCompare(b.start_time));
            const on = d === day;
            return (
              <div key={d} className={`rounded-3xl p-3 ${on ? 'bg-blue text-white ring-4 ring-yellow' : 'bg-white/60'}`}>
                <h3 className="mb-2 px-1 font-bold">{d}</h3>
                {list.length ? list.map((s) => (
                  <div key={s.section_id + s.start_time} className={`mb-2 rounded-2xl p-3 text-sm ${on ? 'bg-white/15' : 'bg-white'}`}>
                    <b className="block tabular-nums">{hm(s.start_time)}–{hm(s.end_time)}</b>
                    <span className="block font-semibold">{s.c.course.title}</span>
                    <small className={on ? 'text-white/80' : 'text-muted'}>{s.c.class_name} · Room {s.room}</small>
                  </div>
                )) : <p className={`px-1 text-sm ${on ? 'text-white/80' : 'text-muted'}`}>No classes</p>}
              </div>
            );
          })}
        </div>
      </Section>

      <Section title="Students who need attention" action={<Link className="text-sm font-semibold text-blue-hover hover:underline" href="/teacher/attention">See all</Link>}>
        {attention.length ? (
          <ul className="card divide-y divide-line p-0">
            {attention.slice(0, 5).map(({ r, c, reasons }) => (
              <li key={c.section_id + r.reg_no} className="px-5 py-3">
                <b>{r.name}</b> <small className="text-muted">{r.reg_no} · {c.course.title} {c.class_name}</small>
                <p className="text-sm text-danger">{reasons.join(' ')}</p>
              </li>
            ))}
          </ul>
        ) : <Empty>Everyone is above the minimums.</Empty>}
      </Section>
    </>
  );
}
