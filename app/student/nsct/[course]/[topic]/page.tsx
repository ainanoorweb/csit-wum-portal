import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireRole } from '@/lib/auth/session.ts';
import { createClient } from '@/lib/supabase/server.ts';
import { loadSyllabus, loadProgress, courseHref, topicHref, pct } from '@/lib/nsct/data.ts';
import { startPractice } from '@/lib/nsct/actions.ts';
import { NoteView } from '@/components/nsct/NoteView.tsx';
import { ReadToggle } from '@/components/nsct/ReadToggle.tsx';
import type { Note } from '@/lib/nsct/facts.ts';

export async function generateMetadata({ params }: { params: Promise<{ topic: string }> }) {
  const { topic } = await params;
  const { topic: find } = await loadSyllabus();
  return { title: find(topic.toUpperCase())?.title ?? 'NSCT topic' };
}

export default async function TopicPage({ params }: { params: Promise<{ course: string; topic: string }> }) {
  await requireRole('student');
  const { course, topic } = await params;
  const supabase = await createClient();
  const [{ courses, byCourse }, { byTopic, read }, { data: n }] = await Promise.all([
    loadSyllabus(), loadProgress(), supabase.from('nsct_notes').select('content').eq('topic_id', topic.toUpperCase()).maybeSingle()]);
  const c = courses.find((x) => x.code === course.toUpperCase());
  const list = c ? byCourse.get(c.code) ?? [] : [];
  const idx = list.findIndex((t) => t.id === topic.toUpperCase());
  if (!c || idx < 0) notFound();
  const t = list[idx], prev = list[idx - 1], next = list[idx + 1];
  const note = n?.content as Note | undefined;
  const tp = byTopic.get(t.id);
  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-[14rem_minmax(0,1fr)]">
      <aside className="order-2 grid content-start gap-1 lg:sticky lg:top-4 lg:order-1">
        <Link href={courseHref(c.code)} className="mb-1 text-xs font-bold uppercase tracking-wider text-muted hover:text-ink">{c.title}</Link>
        {list.map((x) => (
          <Link key={x.id} href={topicHref(x)} aria-current={x.id === t.id ? 'page' : undefined}
            className={`flex gap-2 rounded-xl px-3 py-1.5 text-sm ${x.id === t.id ? 'bg-ink text-white' : 'hover:bg-white'}`}>
            <span className={`tabular-nums ${x.id === t.id ? 'text-yellow' : 'text-muted'}`}>{String(x.sort).padStart(2, '0')}</span><span>{x.title}</span>
            {read.has(x.id) && <span className="ml-auto text-ok">✓</span>}</Link>
        ))}
      </aside>
      <div className="order-1 min-w-0 lg:order-2">
        <nav className="mb-3 text-sm text-muted"><Link href="/student/nsct/syllabus" className="hover:underline">Syllabus</Link> / <Link href={courseHref(c.code)} className="hover:underline">{c.title}</Link></nav>
        <header className="mb-6 rounded-[2rem] bg-ink p-6 text-white sm:p-8">
          <p className="mb-2 text-xs font-bold uppercase tracking-wider text-yellow">{c.title} · topic {String(t.sort).padStart(2, '0')} of {list.length}</p>
          <h1 className="font-display text-[clamp(2rem,5vw,3.4rem)] uppercase leading-[0.95]">{t.title}</h1>
          <p className="mt-3 text-sm text-white/70">{tp?.bank ?? 0} practice questions{tp?.answered ? ` · you: ${pct(tp.right, tp.answered)}% right in ${tp.answered}` : ''}</p>
        </header>
        {note ? <NoteView note={note} /> : <p className="rounded-2xl border border-dashed border-ink/20 bg-white/50 px-5 py-6 text-center text-muted">The note for this topic is being written. You can still practise its questions.</p>}
        <section className="mt-8 flex flex-col gap-4 rounded-[2rem] bg-blue p-6 text-white sm:flex-row sm:items-center sm:justify-between">
          <div><p className="text-xl font-bold">Ready to test yourself?</p><p className="text-sm text-white/80">8 questions on this topic. Each answer is explained.</p></div>
          <div className="flex flex-wrap gap-2">
            <ReadToggle topicId={t.id} read={read.has(t.id)} />
            <form action={startPractice}><input type="hidden" name="scope" value={t.id} /><input type="hidden" name="size" value="8" />
              <button className="btn-primary" disabled={!tp?.bank}>Practise this topic →</button></form>
          </div>
        </section>
        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          {prev ? <Link href={topicHref(prev)} className="card !p-4 hover:-translate-y-0.5"><span className="text-xs text-muted">← Previous</span><b className="block">{prev.title}</b></Link> : <span />}
          {next && <Link href={topicHref(next)} className="card !p-4 text-right hover:-translate-y-0.5"><span className="text-xs text-muted">Next →</span><b className="block">{next.title}</b></Link>}
        </div>
      </div>
    </div>
  );
}
