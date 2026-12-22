import { loadPast, loadBasics } from '@/lib/student/load.ts';
import { resultsByTerm, overall } from '@/lib/student/summary.ts';
import { PageTitle, Stat, Section, Empty } from '@/components/PortalShell.tsx';

export const metadata = { title: 'Results' };

export default async function Results() {
  const [{ grading, settings }, past] = await Promise.all([loadBasics(), loadPast()]);
  const terms = resultsByTerm(past, grading);
  const o = overall(past, grading);
  const required = Number(settings.degree_credit_hours) || null; // only shown if the department sets it
  return (
    <>
      <PageTitle kicker="Results" title="Term by term" />
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="CGPA" value={o.cgpa == null ? '-' : o.cgpa.toFixed(2)} />
        <Stat label="Credits earned" value={o.creditsEarned} hint={required ? `of ${required} needed for the degree` : `${o.creditHoursAttempted} credit hours attempted`} />
        <div className="card flex flex-col justify-between gap-3">
          <p className="text-sm font-semibold text-muted">Unofficial transcript</p>
          <a href="/student/results/transcript" className="btn-primary" download>Download PDF</a>
        </div>
      </div>

      {required && (
        <div className="card mt-4">
          <p className="mb-2 text-sm font-semibold">Credit progress: {o.creditsEarned} of {required}</p>
          <div className="h-3 rounded-full bg-sunk"><div className="h-full rounded-full bg-blue" style={{ width: `${Math.min(100, (o.creditsEarned / required) * 100)}%` }} /></div>
        </div>
      )}

      <Section title="Credit progress by term">
        {terms.length ? (
          <div className="card flex items-end gap-3 overflow-x-auto" role="img" aria-label={`Credits earned after each term: ${terms.map((t) => `${t.term} ${t.creditsEarned}`).join(', ')}`}>
            {terms.map((t) => (
              <div key={t.term} className="flex min-w-20 flex-1 flex-col items-center gap-1">
                <b className="tabular-nums">{t.creditsEarned}</b>
                <div className="w-full rounded-t-xl bg-blue" style={{ height: `${Math.max(8, (t.creditsEarned / Math.max(o.creditsEarned, 1)) * 140)}px` }} />
                <small className="text-center text-muted">{t.term}</small>
              </div>
            ))}
          </div>
        ) : <Empty>No results yet.</Empty>}
      </Section>

      {terms.slice().reverse().map((t) => (
        <Section key={t.term} title={t.term} action={<span className="text-sm text-muted">GPA <b className="text-ink">{t.gpa?.toFixed(2)}</b> · CGPA <b className="text-ink">{t.cgpa?.toFixed(2)}</b></span>}>
          <div className="card overflow-x-auto p-0">
            <table className="w-full min-w-[480px] text-sm">
              <thead className="text-left text-muted"><tr className="border-b border-line">
                <th className="px-5 py-3 font-semibold">Code</th><th className="px-3 py-3 font-semibold">Course</th>
                <th className="px-3 py-3 text-right font-semibold">Credits</th><th className="px-5 py-3 text-right font-semibold">Grade</th></tr></thead>
              <tbody className="divide-y divide-line">
                {t.courses.map((c) => (
                  <tr key={c.course_code}><td className="px-5 py-3 whitespace-nowrap text-muted">{c.course_code}</td><td className="px-3 py-3">{c.course.title}</td>
                    <td className="px-3 py-3 text-right tabular-nums">{c.course.credit_hours}</td><td className="px-5 py-3 text-right font-bold">{c.grade}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>
      ))}
    </>
  );
}
