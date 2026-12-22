import Link from 'next/link';
import { notFound } from 'next/navigation';
import { loadDepartment, loadBasics } from '@/lib/admin/load.ts';
import { weightCheck, distribution } from '@/lib/teacher/summary.ts';
import { PageTitle, Section, Badge, Notice } from '@/components/PortalShell.tsx';
import { niceDate } from '@/lib/dates.ts';
import { Decide } from './Decide.tsx';

export const metadata = { title: 'Review marks sheet' };

export default async function Review({ params, searchParams }: { params: Promise<{ sectionId: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { sectionId } = await params;
  const { done } = await searchParams;
  const [{ classes, grading }, { supabase }] = await Promise.all([loadDepartment(), loadBasics()]);
  const c = classes.find((x) => x.section_id === decodeURIComponent(sectionId));
  if (!c) notFound();
  const w = weightCheck(c.assessments);
  const dist = distribution(c.rows, grading);
  const maxN = Math.max(1, ...dist.map((d) => d.count));
  const graded = c.assessments.filter((a) => a.status === 'graded');
  const missing = graded.reduce((n, a) => n + c.roster.filter((s) => !c.marks.some((m) => m.assessment_id === a.assessment_id && m.reg_no === s.reg_no)).length, 0);
  const { data: history } = await supabase.from('audit_log').select('id, at, old_value, new_value, reason').eq('table_name', 'sections').eq('record->>section_id', c.section_id).order('at', { ascending: false }).limit(10);
  const val = (a: string, reg: string) => c.marks.find((m) => m.assessment_id === a && m.reg_no === reg)?.obtained;

  return (
    <>
      <Link href="/admin/approvals" className="text-sm font-semibold text-blue-hover hover:underline">← All sheets</Link>
      <PageTitle kicker={`${c.class_name} · ${c.teacher.name}`} title={c.course.title}>
        Sheet <Badge tone={c.marks_status === 'submitted' ? 'yellow' : c.marks_status === 'approved' ? 'green' : c.marks_status === 'returned' ? 'red' : 'grey'}>{c.marks_status[0].toUpperCase() + c.marks_status.slice(1)}</Badge>
      </PageTitle>

      <Notice show={done === 'approved' && c.marks_status === 'approved'}>Approved. The marks are now final and locked.</Notice>
      <Notice show={done === 'returned' && c.marks_status === 'returned'}>Returned to the teacher with your note. They can edit the marks and submit again.</Notice>
      <div className="grid gap-4 md:grid-cols-3">
        <div className="card text-sm"><h2 className="mb-2 font-bold">Checks</h2>
          <p>{w.ok ? '✓' : '✗'} Weights add up to 100% ({w.total}%)</p>
          <p>{missing === 0 ? '✓' : '✗'} {missing === 0 ? 'No marks missing in graded work' : `${missing} marks missing in graded work`}</p>
          <p className="mt-2 text-muted">{c.assessments.length - graded.length} assessment(s) not graded yet.</p></div>
        <div className="card md:col-span-2"><h2 className="font-bold">Grade distribution (marks so far)</h2>
          <div className="mt-3 flex h-28 items-end gap-2" role="img" aria-label={dist.map((d) => `${d.grade}: ${d.count}`).join(', ')}>
            {dist.map((d) => <div key={d.grade} className="flex flex-1 flex-col items-center gap-1"><small className="tabular-nums">{d.count}</small>
              <div className="w-full rounded-t-lg bg-blue" style={{ height: `${(d.count / maxN) * 70}px`, minHeight: 2, opacity: d.count ? 1 : 0.25 }} /><small className="text-muted">{d.grade}</small></div>)}
          </div></div>
      </div>

      {c.marks_status === 'submitted' && <div className="mt-6"><Decide sectionId={c.section_id} /></div>}

      <Section title="Marks">
        <div className="card overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead className="text-left text-muted"><tr className="border-b border-line">
              <th className="sticky left-0 bg-white px-4 py-3 font-semibold">Student</th>
              {c.assessments.map((a) => <th key={a.assessment_id} className="px-2 py-3 text-right font-semibold whitespace-nowrap">{a.title}<small className="block font-normal">/{a.total_marks} · {a.weightage}%</small></th>)}
              <th className="px-3 py-3 text-right font-semibold">So far</th><th className="px-4 py-3 text-right font-semibold">Grade</th></tr></thead>
            <tbody className="divide-y divide-line">
              {c.rows.map((r) => (
                <tr key={r.reg_no}>
                  <td className="sticky left-0 bg-white px-4 py-2"><b className="block whitespace-nowrap">{r.name}</b><small className="text-muted">{r.reg_no}</small></td>
                  {c.assessments.map((a) => <td key={a.assessment_id} className="px-2 py-2 text-right tabular-nums">{val(a.assessment_id, r.reg_no) ?? <span className="text-muted">–</span>}</td>)}
                  <td className="px-3 py-2 text-right font-semibold tabular-nums">{r.marks.percent == null ? '–' : `${Math.round(r.marks.percent * 10) / 10}%`}</td>
                  <td className="px-4 py-2 text-right font-bold">{r.grade?.grade ?? '–'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      {!!history?.length && (
        <Section title="History">
          <ul className="card divide-y divide-line p-0 text-sm">
            {history.map((h) => (
              <li key={h.id} className="px-5 py-3">{niceDate(h.at.slice(0, 10))}: {(h.old_value as { marks_status?: string })?.marks_status} → <b>{(h.new_value as { marks_status?: string })?.marks_status}</b>{h.reason ? <span className="text-muted"> · “{h.reason}”</span> : ''}</li>
            ))}
          </ul>
        </Section>
      )}
    </>
  );
}
