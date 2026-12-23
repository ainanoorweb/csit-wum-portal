import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireRole } from '@/lib/auth/session.ts';
import { loadSyllabus, loadProgress, loadProgram, sum, pct, needsRevision, courseHref, topicHref } from '@/lib/nsct/data.ts';
import { startPractice } from '@/lib/nsct/actions.ts';
import { ReadToggle } from '@/components/nsct/ReadToggle.tsx';
import { Meter, toneFor } from '@/components/nsct/Meter.tsx';

export async function generateMetadata({ params }: { params: Promise<{ course: string }> }) {
  const { course } = await params;
  const { courses } = await loadSyllabus();
  return { title: courses.find((c) => c.code === course.toUpperCase())?.title ?? 'NSCT course' };
}

export default async function CoursePage({ params }: { params: Promise<{ course: string }> }) {
  const me = await requireRole('student');
  const { course } = await params;
  const [{ courses, byCourse }, { byTopic, read }, program] = await Promise.all([loadSyllabus(), loadProgress(), loadProgram(me.regNo!)]);
  const c = courses.find((x) => x.code === course.toUpperCase());
  if (!c) notFound();
  const topics = byCourse.get(c.code) ?? [];
  const p = sum(topics.map((t) => byTopic.get(t.id)));
  const readCount = topics.filter((t) => read.has(t.id)).length;
  const others = courses.filter((x) => x.code !== c.code && (x.section === 'core' || x.program === program));
  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_16rem]">
      <div className="min-w-0">
        <nav className="mb-3 text-sm text-muted"><Link href="/student/nsct/syllabus" className="hover:underline">Syllabus</Link> / {c.title}</nav>
        <section className="rounded-[2rem] bg-ink p-6 text-white sm:p-8">
          <p className="mb-2 text-xs font-bold uppercase tracking-wider text-yellow">{c.section === 'core' ? 'Section I · Computing Core' : `Section II · ${c.program} Domain Core`}</p>
          <h1 className="font-display text-[clamp(2.2rem,6vw,4rem)] uppercase leading-[0.92]">{c.title}</h1>
          <div className="mt-6 grid grid-cols-3 gap-2 text-center">
            {[[c.section === 'core' ? '7.5%' : '≈8.3%', 'of Part A'], [String(topics.length), 'topics'], [c.section === 'core' ? '4–5' : '4–6', 'MCQs to expect']].map(([v, l]) => (
              <div key={l} className="rounded-2xl bg-white/10 p-3"><p className="font-display text-3xl">{v}</p><p className="text-xs text-white/70">{l}</p></div>
            ))}
          </div>
        </section>

        <section className="card mt-6 grid gap-3 sm:grid-cols-2 sm:items-center">
          <div className="grid gap-2">
            <p className="text-sm"><b>{readCount}</b> of {topics.length} topics read</p>
            <Meter value={(readCount / Math.max(1, topics.length)) * 100} tone="blue" label="Topics read" />
            <p className="text-sm">{p.answered ? <><b>{pct(p.right, p.answered)}%</b> right in {p.answered} answers</> : <span className="text-muted">No practice yet</span>}</p>
            <Meter value={pct(p.right, p.answered)} tone={toneFor(pct(p.right, p.answered), p.answered)} label="Accuracy" />
          </div>
          <form action={startPractice} className="grid gap-2 rounded-2xl bg-yellow-tint p-4">
            <input type="hidden" name="scope" value={c.code} />
            <p className="font-semibold">Practise the whole course</p>
            <div className="flex gap-2">
              <button name="size" value="10" className="btn-primary flex-1">10 questions</button>
              <button name="size" value="20" className="btn-ghost flex-1">20</button>
            </div>
            <p className="text-xs text-muted">{p.bank} questions in the bank · no timer</p>
          </form>
        </section>

        <h2 className="mb-3 mt-8 text-xl font-bold">Topics</h2>
        <ol className="grid gap-2">
          {topics.map((t) => {
            const tp = byTopic.get(t.id);
            return (
              <li key={t.id} className="card flex flex-wrap items-center gap-3 !p-4">
                <ReadToggle topicId={t.id} read={read.has(t.id)} compact />
                <span className="w-6 text-sm font-bold text-muted tabular-nums">{String(t.sort).padStart(2, '0')}</span>
                <Link href={topicHref(t)} className="min-w-0 flex-1 font-semibold hover:text-blue">{t.title}
                  {needsRevision(tp) && <span className="ml-2 rounded-full bg-danger-tint px-2 py-0.5 text-[11px] font-bold text-danger">revise</span>}</Link>
                <span className="text-xs text-muted">{tp?.answered ? `${pct(tp.right, tp.answered)}% · ` : ''}{tp?.bank ?? 0} MCQs</span>
                <div className="flex gap-1.5">
                  <Link href={topicHref(t)} className="btn-ghost !min-h-9 !px-4 text-sm">Read</Link>
                  <form action={startPractice}><input type="hidden" name="scope" value={t.id} /><input type="hidden" name="size" value="8" />
                    <button className="btn !min-h-9 border-2 border-ink bg-ink !px-4 text-sm text-white hover:bg-blue-deep" disabled={!tp?.bank}>Practise</button></form>
                </div>
              </li>
            );
          })}
        </ol>
      </div>
      <aside className="grid content-start gap-2 lg:sticky lg:top-4">
        <p className="text-xs font-bold uppercase tracking-wider text-muted">Your other courses</p>
        {others.map((x) => <Link key={x.code} href={courseHref(x.code)} className="rounded-xl px-3 py-2 text-sm hover:bg-white">{x.title}</Link>)}
      </aside>
    </div>
  );
}
