import Link from 'next/link';
import { requireRole } from '@/lib/auth/session.ts';
import { loadSyllabus, loadProgram, courseHref } from '@/lib/nsct/data.ts';
import { PageTitle } from '@/components/PortalShell.tsx';
import { EXAM, PART_A, PART_B, SKILLS, STUDY_PLAN, FAQ, RUBRIC } from '@/lib/nsct/facts.ts';

export const metadata = { title: 'NSCT exam guide' };

function Facts({ title, rows }: { title: string; rows: readonly (readonly [string, string])[] }) {
  return (
    <div className="card !p-0">
      <h2 className="border-b border-line px-5 py-4 text-lg font-bold">{title}</h2>
      <dl>{rows.map(([k, v]) => <div key={k} className="grid gap-1 border-b border-line px-5 py-3 last:border-0 sm:grid-cols-[11rem_1fr]"><dt className="text-sm font-semibold text-muted">{k}</dt><dd>{v}</dd></div>)}</dl>
    </div>
  );
}

export default async function Guide() {
  const me = await requireRole('student');
  const [{ courses, byCourse }, program] = await Promise.all([loadSyllabus(), loadProgram(me.regNo!)]);
  return (
    <>
      <PageTitle kicker="Exam guide" title="NSCT 2027 paper pattern">{EXAM.name}: one computer-based sitting of {EXAM.totalTime}. Dates: {EXAM.dateLabel}.</PageTitle>
      <p className="alert-ok mb-6">These facts are as reported from HEC&apos;s announcement. Always check the latest on {EXAM.officialSite} and with the department&apos;s NSCT focal person.</p>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Facts title="Part A · MCQs (2 hours)" rows={PART_A} />
        <div className="grid content-start gap-4">
          <Facts title="Part B · Prompt writing (30 minutes)" rows={PART_B} />
          <div className="card !p-0"><h2 className="border-b border-line px-5 py-4 text-lg font-bold">How Part B is marked</h2>
            <ul>{RUBRIC.map((r) => <li key={r.key} className="flex justify-between border-b border-line px-5 py-2.5 last:border-0"><span>{r.label}</span><b>{r.marks}</b></li>)}</ul></div>
        </div>
      </div>

      <section className="mt-10">
        <h2 className="mb-3 text-2xl font-bold">What Part A covers</h2>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {[{ t: 'Section I · Computing Core · 75%', d: 'Same for everyone. 10 courses with equal weight: expect 4 to 5 MCQs from each.', list: courses.filter((c) => c.section === 'core') },
            { t: `Section II · ${program} Domain Core · 25%`, d: 'From your degree. 3 courses with equal weight.', list: courses.filter((c) => c.section === 'domain' && c.program === program) }].map((g) => (
            <div key={g.t} className="card grid content-start gap-3">
              <h3 className="font-bold">{g.t}</h3><p className="text-sm text-muted">{g.d}</p>
              <ul className="grid gap-1">{g.list.map((c) => <li key={c.code}><Link href={courseHref(c.code)} className="flex justify-between rounded-lg px-2 py-1.5 text-sm hover:bg-raised"><span>{c.title}</span><span className="text-muted">{byCourse.get(c.code)?.length} topics</span></Link></li>)}</ul>
            </div>
          ))}
        </div>
        <h3 className="mb-3 mt-6 font-bold">The kind of thinking tested</h3>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{SKILLS.map((s) => <div key={s.key} className="card !p-5"><p className="font-display text-4xl">{s.share}%</p><p className="font-semibold">{s.label}</p><p className="text-sm text-muted">{s.what}</p></div>)}</div>
      </section>

      <section className="mt-10">
        <h2 className="mb-3 text-2xl font-bold">A simple study plan</h2>
        <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{STUDY_PLAN.map(([t, d], i) => <li key={t} className="card grid gap-1 !p-5"><span className="font-display text-3xl text-blue">{String(i + 1).padStart(2, '0')}</span><b>{t}</b><span className="text-sm text-muted">{d}</span></li>)}</ol>
      </section>

      <section className="mt-10">
        <h2 className="mb-3 text-2xl font-bold">Questions students ask</h2>
        <div className="grid gap-2">{FAQ.map(([q, a]) => <details key={q} className="card group !p-0"><summary className="flex cursor-pointer list-none items-center justify-between gap-3 p-4 font-semibold">{q}<span aria-hidden className="grid size-7 shrink-0 place-items-center rounded-full bg-sunk transition group-open:rotate-45">+</span></summary><p className="border-t border-line p-4 text-muted">{a}</p></details>)}</div>
      </section>
    </>
  );
}
