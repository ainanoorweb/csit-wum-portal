import { loadCourses, loadBasics, niceDate } from '@/lib/student/load.ts';
import { PageTitle, Section, Badge, Empty } from '@/components/PortalShell.tsx';

export const metadata = { title: 'Assignments' };

export default async function Assignments() {
  const [{ courses, today }, { supabase, me }] = await Promise.all([loadCourses(), loadBasics()]);
  const { data: subs } = await supabase.from('submissions').select('assessment_id, file_name, submitted_at').eq('reg_no', me.regNo!);
  const submitted = new Map((subs ?? []).map((s) => [s.assessment_id, s]));
  const work = courses.flatMap((c) => c.items.filter((i) => i.type === 'Assignment').map((i) => ({ ...i, course: c.section.course.title })));
  const open = work.filter((w) => w.status === 'open' && w.due_date >= today).sort((a, b) => a.due_date.localeCompare(b.due_date));
  const later = work.filter((w) => w.status === 'scheduled').sort((a, b) => a.due_date.localeCompare(b.due_date));
  const done = work.filter((w) => !open.includes(w) && !later.includes(w)).sort((a, b) => b.due_date.localeCompare(a.due_date));
  const daysLeft = (d: string) => Math.round((Date.parse(d) - Date.parse(today)) / 86400000);

  const row = (w: (typeof work)[number], extra: React.ReactNode) => (
    <li key={w.assessment_id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
      <span className="min-w-0"><b className="block">{w.title}</b><small className="text-muted">{w.course} · {w.weightage}% · out of {w.total_marks}</small></span>
      <span className="flex items-center gap-2 text-sm">{extra}</span>
    </li>
  );

  return (
    <>
      <PageTitle kicker="Assignments" title="Your work">File upload opens soon. For now you can see what is due and what has been marked.</PageTitle>
      <Section title={`Open (${open.length})`}>
        {open.length ? <ul className="card divide-y divide-line p-0">{open.map((w) => {
          const s = submitted.get(w.assessment_id), d = daysLeft(w.due_date);
          return row(w, <>
            <span className="text-right"><b className="block">Due {niceDate(w.due_date, { day: 'numeric', month: 'short' })}</b>
              <small className={d <= 2 ? 'font-semibold text-danger' : 'text-muted'}>{d === 0 ? 'today' : `${d} day${d === 1 ? '' : 's'} left`}</small></span>
            {s ? <Badge tone="green">Submitted</Badge> : <Badge tone="yellow">Not submitted</Badge>}
          </>);
        })}</ul> : <Empty>No open assignments.</Empty>}
      </Section>
      <Section title="Coming later">
        {later.length ? <ul className="card divide-y divide-line p-0">{later.map((w) => row(w, <><span>Due {niceDate(w.due_date, { day: 'numeric', month: 'short' })}</span><Badge>Scheduled</Badge></>))}</ul> : <Empty>Nothing scheduled.</Empty>}
      </Section>
      <Section title="Past work">
        {done.length ? <ul className="card divide-y divide-line p-0">{done.map((w) => row(w, <>
          <span className="tabular-nums font-semibold">{w.obtained == null ? 'Not marked yet' : `${w.obtained} / ${w.total_marks}`}</span>
          {w.obtained != null ? <Badge tone="green">Marked</Badge> : <Badge>Closed</Badge>}
        </>))}</ul> : <Empty>No past assignments.</Empty>}
      </Section>
    </>
  );
}
