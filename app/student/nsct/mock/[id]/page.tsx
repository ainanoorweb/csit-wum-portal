import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireRole } from '@/lib/auth/session.ts';
import { createClient } from '@/lib/supabase/server.ts';
import { loadSyllabus, pct, topicHref } from '@/lib/nsct/data.ts';
import { MockRunner } from '@/components/nsct/MockRunner.tsx';
import { Meter, toneFor } from '@/components/nsct/Meter.tsx';
import { Rich } from '@/components/nsct/Rich.tsx';
import { PageTitle } from '@/components/PortalShell.tsx';
import { SKILLS, skillLabel, LEVELS } from '@/lib/nsct/facts.ts';
import type { PublicItem } from '@/lib/nsct/actions.ts';

export const metadata = { title: 'NSCT mock' };

type Row = { pos: number; item_id: string; course_code: string; section: string; topic_id: string; topic: string; skill: string; difficulty: number;
  stem: string; code: string | null; a: string; b: string; c: string; d: string; choice: string | null; answer: string; correct: boolean; explanation: string };

function Breakdown({ title, rows }: { title: string; rows: [string, number, number][] }) {
  return (
    <div className="card grid content-start gap-3">
      <h3 className="font-bold">{title}</h3>
      {rows.map(([label, right, total]) => (
        <div key={label} className="grid gap-1">
          <div className="flex justify-between gap-2 text-sm"><span>{label}</span><b className="tabular-nums">{right}/{total} · {pct(right, total)}%</b></div>
          <Meter value={pct(right, total)} tone={toneFor(pct(right, total), total)} label={label} />
        </div>
      ))}
    </div>
  );
}

export default async function MockPage({ params }: { params: Promise<{ id: string }> }) {
  await requireRole('student');
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient();
  const [{ data: paper, error }, { courses, topics }] = await Promise.all([supabase.rpc('nsct_mock_paper', { p_session: id }), loadSyllabus()]);
  if (error || !paper) notFound();
  const topicNames = Object.fromEntries(topics.map((t) => [t.id, t.title]));
  const p = paper as { ends_at: string; now: string; finished: boolean; items: (PublicItem & { choice: string | null })[] };

  if (!p.finished) return (
    <>
      <h1 className="sr-only">Mock test</h1>
      <MockRunner session={id} items={p.items} endsAt={p.ends_at} serverNow={p.now} topics={topicNames} />
    </>
  );

  const { data } = await supabase.rpc('nsct_mock_result', { p_session: id });
  const rows = (data ?? []) as Row[];
  const right = rows.filter((r) => r.correct).length;
  const group = (key: (r: Row) => string, order: string[]) => order.map((k) => {
    const g = rows.filter((r) => key(r) === k); return [k, g.filter((r) => r.correct).length, g.length] as [string, number, number];
  }).filter(([, , n]) => n);
  const courseTitle = (code: string) => courses.find((c) => c.code === code)?.title ?? code;
  const bySection = group((r) => (r.section === 'core' ? 'Section I · Core' : 'Section II · Domain'), ['Section I · Core', 'Section II · Domain']);
  const byCourse = group((r) => courseTitle(r.course_code), courses.map((c) => c.title));
  const bySkill = group((r) => skillLabel(r.skill), SKILLS.map((s) => s.label));
  const wrongTopics = [...new Set(rows.filter((r) => !r.correct).map((r) => r.topic_id))].slice(0, 10);
  const score = pct(right, rows.length);
  return (
    <>
      <PageTitle kicker="Mock result" title={`${score}%`}>{right} of {rows.length} right. {rows.filter((r) => !r.choice).length} left blank.</PageTitle>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Breakdown title="By section" rows={bySection} />
        <Breakdown title="By kind of question" rows={bySkill} />
        <div className="card grid content-start gap-2">
          <h3 className="font-bold">Revise these topics</h3>
          {wrongTopics.length ? wrongTopics.map((t) => { const tp = topics.find((x) => x.id === t)!; return <Link key={t} href={topicHref(tp)} className="text-sm text-blue hover:underline">{tp.title}</Link>; }) : <p className="text-sm text-muted">Nothing wrong. Excellent!</p>}
        </div>
      </div>
      <div className="mt-4"><Breakdown title="By course" rows={byCourse} /></div>
      <section className="mt-10">
        <h2 className="mb-3 text-xl font-bold">Every question, with the answer</h2>
        <div className="grid gap-2">
          {rows.map((r) => (
            <details key={r.pos} className="card group !p-0">
              <summary className="flex cursor-pointer list-none items-start gap-3 p-4">
                <span className={`grid size-8 shrink-0 place-items-center rounded-lg text-xs font-bold ${r.correct ? 'bg-ok text-white' : r.choice ? 'bg-danger text-white' : 'bg-sunk'}`}>{r.pos}</span>
                <span className="min-w-0 flex-1 text-sm"><span className="line-clamp-2"><Rich text={r.stem} /></span>
                  <span className="text-xs text-muted">{courseTitle(r.course_code)} · {r.topic} · {LEVELS[r.difficulty]} · {skillLabel(r.skill)}</span></span>
              </summary>
              <div className="grid gap-2 border-t border-line p-4 text-sm">
                <p className="whitespace-pre-line font-semibold"><Rich text={r.stem} /></p>
                {r.code && <pre className="overflow-x-auto rounded-xl bg-navy px-3 py-2 font-mono text-xs text-white"><code>{r.code}</code></pre>}
                {(['A', 'B', 'C', 'D'] as const).map((l) => (
                  <p key={l} className={`rounded-xl px-3 py-2 ${l === r.answer ? 'bg-ok-tint font-semibold' : l === r.choice ? 'bg-danger-tint' : 'bg-raised'}`}>
                    <b>{l}.</b> <Rich text={r[l.toLowerCase() as 'a']} />{l === r.answer ? ' ✓' : l === r.choice ? ' (your answer)' : ''}</p>
                ))}
                <p className="mt-1 leading-relaxed"><b>Why: </b><Rich text={r.explanation} /></p>
              </div>
            </details>
          ))}
        </div>
      </section>
      <div className="mt-6 flex gap-2"><Link href="/student/nsct/mock" className="btn-primary">Back to mocks</Link><Link href="/student/nsct/progress" className="btn-ghost">My progress</Link></div>
    </>
  );
}
