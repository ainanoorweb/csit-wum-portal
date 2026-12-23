import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireRole } from '@/lib/auth/session.ts';
import { createClient } from '@/lib/supabase/server.ts';
import { loadSyllabus, topicHref, courseHref, pct } from '@/lib/nsct/data.ts';
import { startPractice } from '@/lib/nsct/actions.ts';
import { PracticeRunner } from '@/components/nsct/PracticeRunner.tsx';
import { PageTitle } from '@/components/PortalShell.tsx';

export const metadata = { title: 'NSCT practice set' };

export default async function PracticeSet({ params }: { params: Promise<{ id: string }> }) {
  await requireRole('student');
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient();
  // row level security: only the student's own sets come back
  const [{ data: s }, { courses, topics }] = await Promise.all([
    supabase.from('nsct_sessions').select('id, kind, course_code, topic_id, size, finished_at, nsct_session_items(pos, item_id, choice, correct)').eq('id', id).eq('kind', 'practice').maybeSingle(),
    loadSyllabus(),
  ]);
  if (!s) notFound();
  const topicNames = Object.fromEntries(topics.map((t) => [t.id, t.title]));
  const title = s.topic_id ? topicNames[s.topic_id] : courses.find((c) => c.code === s.course_code)?.title ?? 'Practice';
  const items = (s.nsct_session_items ?? []) as { pos: number; item_id: string; choice: string | null; correct: boolean | null }[];
  const answered = items.filter((x) => x.correct !== null);
  const back = s.topic_id ? topicHref(topics.find((t) => t.id === s.topic_id)!) : courseHref(s.course_code!);

  if (!s.finished_at) return (
    <>
      <PageTitle kicker="Practice" title={title} />
      <PracticeRunner session={s.id} size={s.size} done={answered.length} topics={topicNames} backHref={back} />
    </>
  );

  // finished: score and a review by topic
  const right = answered.filter((x) => x.correct).length;
  const score = pct(right, answered.length);
  return (
    <>
      <PageTitle kicker="Practice result" title={title} />
      <div className="card grid gap-5 lg:max-w-2xl">
        <div className="flex items-center gap-5">
          <div className={`grid size-28 shrink-0 place-items-center rounded-full border-8 ${score >= 75 ? 'border-ok' : score >= 50 ? 'border-yellow' : 'border-danger'}`}>
            <span className="font-display text-4xl">{score}%</span></div>
          <div><p className="text-2xl font-bold">{right} of {answered.length} right</p>
            <p className="text-muted">{score >= 75 ? 'Strong. Try 20 questions or a mock next.' : score >= 50 ? 'Getting there. Read the note again, then practise once more.' : 'Read the topic notes first, then try again.'}</p></div>
        </div>
        <div className="flex flex-wrap gap-1.5" aria-label="Your answers in order">
          {items.sort((a, b) => a.pos - b.pos).map((x) => <span key={x.pos} className={`grid size-8 place-items-center rounded-lg text-xs font-bold ${x.correct ? 'bg-ok text-white' : x.correct === false ? 'bg-danger text-white' : 'bg-sunk'}`}>{x.pos}</span>)}
        </div>
        <div className="flex flex-wrap gap-2">
          <form action={startPractice}><input type="hidden" name="scope" value={s.topic_id ?? s.course_code ?? ''} /><input type="hidden" name="size" value={s.size} /><button className="btn-primary">Practise again</button></form>
          <Link href={back} className="btn-ghost">{s.topic_id ? 'Read the note' : 'Course page'}</Link>
          <Link href="/student/nsct/progress" className="btn-ghost">My progress</Link>
        </div>
      </div>
    </>
  );
}
