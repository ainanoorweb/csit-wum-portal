import { loadClasses, loadBasics, pick } from '@/lib/teacher/load.ts';
import { weightCheck } from '@/lib/teacher/summary.ts';
import { PageTitle, Section, Empty, Badge } from '@/components/PortalShell.tsx';
import { ClassPicker } from '@/components/ClassPicker.tsx';
import { niceDate } from '@/lib/dates.ts';
import { Gradebook } from './Gradebook.tsx';
import { SubmitSheet, ImportMarks } from './SheetActions.tsx';

export const metadata = { title: 'Gradebook' };

const SHEET = { draft: 'grey', returned: 'red', submitted: 'yellow', approved: 'green' } as const;

export default async function GradebookPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const [{ classes, grading }, { supabase, me }] = await Promise.all([loadClasses(), loadBasics()]);
  if (!classes.length) return <><PageTitle kicker="Gradebook" title="Gradebook" /><Empty>You have no classes this term.</Empty></>;
  const c = pick(classes, sp.class);
  const locked = c.marks_status === 'submitted' || c.marks_status === 'approved';
  const w = weightCheck(c.assessments);
  const graded = c.assessments.filter((a) => a.status === 'graded');
  const missing = graded.reduce((n, a) => n + c.roster.filter((s) => !c.marks.some((m) => m.assessment_id === a.assessment_id && m.reg_no === s.reg_no)).length, 0);

  // change log for this class's marks, newest first (row level security: own classes only)
  const { data: log } = await supabase.from('audit_log').select('id, at, user_id, record, old_value, new_value, reason')
    .eq('table_name', 'marks').in('record->>assessment_id', c.assessments.map((a) => a.assessment_id))
    .order('at', { ascending: false }).limit(30);
  const nameOf = (reg: string) => c.roster.find((s) => s.reg_no === reg)?.name ?? reg;
  const titleOf = (id: string) => c.assessments.find((a) => a.assessment_id === id)?.title ?? id;

  return (
    <>
      <PageTitle kicker="Gradebook" title={c.course.title}>
        {c.class_name} · {c.roster.length} students · sheet <Badge tone={SHEET[c.marks_status as keyof typeof SHEET] ?? 'grey'}>{c.marks_status[0].toUpperCase() + c.marks_status.slice(1)}</Badge>
      </PageTitle>
      <ClassPicker classes={classes} current={c.section_id} path="/teacher/gradebook" />
      {!w.ok && <p className="alert-error mb-4">The weights of this class add up to {w.total}%, not 100%. Fix them on the Assessments page.</p>}
      {c.marks_status === 'returned' && <p className="alert-error mb-4">The HOD returned this sheet. Make the changes and submit it again.</p>}
      {locked && <p className="alert-ok mb-4">This sheet is {c.marks_status}. Marks are locked{c.marks_status === 'submitted' ? ' until the HOD approves or returns it' : ''}.</p>}

      <Gradebook key={c.section_id} assessments={c.assessments} roster={c.roster} marks={c.marks} grading={grading} locked={locked} />

      <div className="mt-8 grid gap-4 md:grid-cols-3">
        <div className="card flex flex-col gap-3">
          <h2 className="font-bold">Excel</h2>
          <a className="btn-ghost" href={`/teacher/gradebook/export?class=${encodeURIComponent(c.section_id)}`}>Download marks (.xlsx)</a>
          {!locked && <ImportMarks sectionId={c.section_id} />}
        </div>
        <div className="card md:col-span-2">
          <h2 className="font-bold">Submit for approval</h2>
          <p className="mt-1 text-sm text-muted">When every mark is in, send the sheet to the HOD. After that it is locked.</p>
          <ul className="mt-3 grid gap-1 text-sm">
            <li>{w.ok ? '✓' : '✗'} Weights add up to 100% (now {w.total}%)</li>
            <li>{missing === 0 ? '✓' : '✗'} {missing === 0 ? 'Every graded assessment has a mark for every student' : `${missing} marks missing in graded assessments`}</li>
          </ul>
          <div className="mt-4">{locked ? <Badge tone="yellow">Already {c.marks_status}</Badge> : <SubmitSheet sectionId={c.section_id} ready={w.ok && missing === 0} />}</div>
        </div>
      </div>

      <Section title="Change log">
        {log?.length ? (
          <div className="card overflow-x-auto p-0">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="text-left text-muted"><tr className="border-b border-line">
                <th className="px-5 py-3 font-semibold">When</th><th className="px-3 py-3 font-semibold">Student</th><th className="px-3 py-3 font-semibold">Assessment</th>
                <th className="px-3 py-3 font-semibold">Change</th><th className="px-3 py-3 font-semibold">By</th><th className="px-5 py-3 font-semibold">Reason</th></tr></thead>
              <tbody className="divide-y divide-line">
                {log.map((l) => {
                  const rec = l.record as { assessment_id: string; reg_no: string };
                  const o = (l.old_value as { obtained?: number } | null)?.obtained, n = (l.new_value as { obtained?: number } | null)?.obtained;
                  return (
                    <tr key={l.id}>
                      <td className="px-5 py-2.5 whitespace-nowrap">{niceDate(l.at.slice(0, 10), { day: 'numeric', month: 'short' })} {new Date(l.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Karachi' })}</td>
                      <td className="px-3 py-2.5">{nameOf(rec.reg_no)}</td>
                      <td className="px-3 py-2.5">{titleOf(rec.assessment_id)}</td>
                      <td className="px-3 py-2.5 tabular-nums whitespace-nowrap">{o ?? '–'} → <b>{n ?? 'removed'}</b></td>
                      <td className="px-3 py-2.5">{l.user_id === me.userId ? 'You' : 'HOD'}</td>
                      <td className="px-5 py-2.5 text-muted">{l.reason ?? ''}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : <Empty>No changes yet. Every change to a mark will be listed here.</Empty>}
      </Section>
    </>
  );
}
