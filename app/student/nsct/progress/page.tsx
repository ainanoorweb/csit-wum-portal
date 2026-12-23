import Link from 'next/link';
import { requireRole } from '@/lib/auth/session.ts';
import { createClient } from '@/lib/supabase/server.ts';
import { loadSyllabus, loadProgress, loadProgram, myCourses, sum, pct, needsRevision, topicHref, courseHref } from '@/lib/nsct/data.ts';
import { PageTitle, Empty } from '@/components/PortalShell.tsx';
import { Meter, toneFor } from '@/components/nsct/Meter.tsx';

export const metadata = { title: 'My NSCT progress' };

export default async function Progress() {
  const me = await requireRole('student');
  const supabase = await createClient();
  const [{ courses, byCourse, topics }, { byTopic, read }, program, { data: mocks }] = await Promise.all([
    loadSyllabus(), loadProgress(), loadProgram(me.regNo!),
    supabase.from('nsct_sessions').select('id, started_at, size, nsct_session_items(correct)').eq('kind', 'mock').not('finished_at', 'is', null).order('started_at', { ascending: false }).limit(5),
  ]);
  const mine = myCourses(courses, program);
  const all = sum([...mine.core, ...mine.domain].flatMap((c) => (byCourse.get(c.code) ?? []).map((t) => byTopic.get(t.id))));
  const weak = topics.filter((t) => needsRevision(byTopic.get(t.id)));
  const completeTopics = topics.filter((t) => { const p = byTopic.get(t.id); return p && p.bank > 0 && p.distinctRight >= p.bank; }).length;
  return (
    <>
      <PageTitle kicker="My progress" title="Where you stand">Accuracy counts every answer. A question counts as done once you get it right. A topic needs revision after 3 or more answers with under 60% right.</PageTitle>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[[String(all.answered), 'answers'], [all.answered ? `${pct(all.right, all.answered)}%` : '–', 'accuracy'], [`${all.distinctRight}/${all.bank}`, 'questions done'], [`${read.size}`, 'topics read'], ].map(([v, l]) => (
          <div key={l} className="card !p-5"><p className="font-display text-4xl">{v}</p><p className="text-sm text-muted">{l}</p></div>))}
      </div>
      <p className="mt-2 text-sm text-muted">{completeTopics} topic{completeTopics === 1 ? '' : 's'} complete (every question right).</p>

      <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <section className="grid content-start gap-3">
          <h2 className="text-xl font-bold">By course</h2>
          {[...mine.core, ...mine.domain].map((c) => {
            const ts = byCourse.get(c.code) ?? [];
            const p = sum(ts.map((t) => byTopic.get(t.id)));
            const a = pct(p.right, p.answered);
            return (
              <details key={c.code} className="card group !p-0">
                <summary className="grid cursor-pointer list-none gap-2 p-4">
                  <div className="flex items-center justify-between gap-2"><b>{c.title}</b><span className="text-sm tabular-nums">{p.answered ? `${a}% · ${p.answered} answers` : 'not started'}</span></div>
                  <Meter value={p.answered ? a : 0} tone={toneFor(a, p.answered)} label={c.title} />
                </summary>
                <ul className="grid gap-1 border-t border-line p-3">
                  {ts.map((t) => { const tp = byTopic.get(t.id); const ta = pct(tp?.right ?? 0, tp?.answered ?? 0); return (
                    <li key={t.id}><Link href={topicHref(t)} className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-raised">
                      <span className={needsRevision(tp) ? 'text-danger' : ''}>{read.has(t.id) ? '✓ ' : ''}{t.title}</span>
                      <span className="shrink-0 tabular-nums text-muted">{tp?.answered ? `${ta}% (${tp.answered})` : '–'}</span></Link></li>); })}
                  <li className="px-2 pt-1"><Link href={courseHref(c.code)} className="text-sm font-semibold text-blue hover:underline">Course page →</Link></li>
                </ul>
              </details>
            );
          })}
        </section>
        <aside className="grid content-start gap-4">
          <div className="card grid gap-2">
            <h2 className="font-bold">Needs revision</h2>
            {weak.length ? weak.map((t) => <Link key={t.id} href={topicHref(t)} className="text-sm text-danger hover:underline">{t.title}</Link>) : <p className="text-sm text-muted">Nothing flagged yet.</p>}
          </div>
          <div className="card grid gap-2">
            <h2 className="font-bold">Recent mocks</h2>
            {(mocks ?? []).length ? (mocks ?? []).map((m) => { const r = ((m.nsct_session_items ?? []) as { correct: boolean | null }[]).filter((x) => x.correct).length; return (
              <Link key={m.id} href={`/student/nsct/mock/${m.id}`} className="flex justify-between text-sm hover:underline">
                <span>{new Date(m.started_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'Asia/Karachi' })}</span><b>{pct(r, m.size)}%</b></Link>); })
              : <Empty>No mocks yet.</Empty>}
          </div>
        </aside>
      </div>
    </>
  );
}
