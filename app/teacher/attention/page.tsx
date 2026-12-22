import { loadClasses } from '@/lib/teacher/load.ts';
import { attentionReasons, LOW_MARKS_PERCENT } from '@/lib/teacher/summary.ts';
import { PageTitle, Section, Empty } from '@/components/PortalShell.tsx';
import { fmt } from '@/lib/calc/index.ts';

export const metadata = { title: 'Needs attention' };

export default async function Attention() {
  const { classes, settings } = await loadClasses();
  const min = Number(settings.min_attendance_percent);
  return (
    <>
      <PageTitle kicker="Needs attention" title="Students to follow up">
        Students below {min}% attendance or below {LOW_MARKS_PERCENT}% marks so far, in your classes.
      </PageTitle>
      {classes.map((c) => {
        const list = c.rows.map((r) => ({ r, reasons: attentionReasons(r, settings) })).filter((x) => x.reasons.length)
          .sort((a, b) => (a.r.attendance.percent ?? 100) - (b.r.attendance.percent ?? 100));
        return (
          <Section key={c.section_id} title={`${c.course.title} · ${c.class_name}`} action={<span className="text-sm text-muted">{list.length} of {c.roster.length}</span>}>
            {list.length ? (
              <ul className="grid gap-3 md:grid-cols-2">
                {list.map(({ r, reasons }) => (
                  <li key={r.reg_no} className="card p-5">
                    <div className="flex items-start justify-between gap-3">
                      <span><b className="block">{r.name}</b><small className="text-muted tabular-nums">{r.reg_no}</small></span>
                      <span className="text-right text-sm tabular-nums"><span className="block">Attendance <b className={r.attendance.percent != null && r.attendance.percent < min ? 'text-danger' : ''}>{fmt.pct(r.attendance.percent)}</b></span>
                        <span className="block">Marks <b className={r.marks.percent != null && r.marks.percent < LOW_MARKS_PERCENT ? 'text-danger' : ''}>{fmt.pct(r.marks.percent)}</b></span></span>
                    </div>
                    <ul className="mt-3 grid gap-1 text-sm">{reasons.map((x) => <li key={x} className="rounded-xl bg-danger-tint px-3 py-2 text-danger">{x}</li>)}</ul>
                  </li>
                ))}
              </ul>
            ) : <Empty>Nobody in this class is below the minimums.</Empty>}
          </Section>
        );
      })}
    </>
  );
}
