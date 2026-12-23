import Link from 'next/link';
import { requireRole } from '@/lib/auth/session.ts';
import { loadSyllabus, loadProgress, loadProgram, courseHref, topicHref } from '@/lib/nsct/data.ts';
import { PageTitle } from '@/components/PortalShell.tsx';

export const metadata = { title: 'NSCT syllabus' };

// every course and topic; the student's own degree first. Other degree's courses can still be opened.
export default async function Syllabus() {
  const me = await requireRole('student');
  const [{ courses, byCourse }, { read }, program] = await Promise.all([loadSyllabus(), loadProgress(), loadProgram(me.regNo!)]);
  const groups = [
    { title: 'Section I · Computing Core (75%)', list: courses.filter((c) => c.section === 'core') },
    { title: `Section II · ${program ?? ''} Domain Core (25%)`, list: courses.filter((c) => c.section === 'domain' && c.program === program) },
    { title: 'Other degree (for interest)', list: courses.filter((c) => c.section === 'domain' && c.program !== program) },
  ];
  return (
    <>
      <PageTitle kicker="Syllabus & notes" title="Every topic">The HEC NSCT 2027 topics for your courses. Each topic has a short note and its own practice set.</PageTitle>
      {groups.filter((g) => g.list.length).map((g) => (
        <section key={g.title} className="mt-8 first:mt-0">
          <h2 className="mb-3 text-xl font-bold">{g.title}</h2>
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {g.list.map((c) => {
              const ts = byCourse.get(c.code) ?? [];
              const done = ts.filter((t) => read.has(t.id)).length;
              return (
                <details key={c.code} className="card group !p-0" >
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-3 p-5">
                    <span><b className="block">{c.title}</b><span className="text-sm text-muted">{ts.length} topics · {done} read</span></span>
                    <span aria-hidden className="grid size-8 place-items-center rounded-full bg-sunk transition group-open:rotate-45">+</span>
                  </summary>
                  <ol className="grid gap-1 border-t border-line p-3">
                    {ts.map((t) => (
                      <li key={t.id}><Link href={topicHref(t)} className="flex items-center gap-3 rounded-xl px-2 py-2 text-sm hover:bg-raised">
                        <span className={`grid size-6 shrink-0 place-items-center rounded-full text-[11px] font-bold ${read.has(t.id) ? 'bg-ok text-white' : 'bg-sunk'}`}>{read.has(t.id) ? '✓' : t.sort}</span>{t.title}</Link></li>
                    ))}
                    <li className="px-2 pt-2"><Link href={courseHref(c.code)} className="text-sm font-semibold text-blue hover:underline">Open course page →</Link></li>
                  </ol>
                </details>
              );
            })}
          </div>
        </section>
      ))}
    </>
  );
}
