import { loadBasics } from '@/lib/student/load.ts';
import { PageTitle, Section, Empty } from '@/components/PortalShell.tsx';
import { Practice } from './Practice.tsx';

export const metadata = { title: 'NSCT practice' };

export default async function Nsct() {
  const { supabase, me } = await loadBasics();
  // answers and explanations are not readable here; each answer is checked on the server
  const [{ data: qs }, { data: past }] = await Promise.all([
    supabase.from('nsct_questions').select('id, topic, question, option_a, option_b, option_c, option_d').order('id'),
    supabase.from('nsct_answers').select('question_id, correct').eq('reg_no', me.regNo!),
  ]);
  const questions = qs ?? [];
  const topicOf = new Map(questions.map((q) => [q.id, q.topic]));
  const byTopic = new Map<string, { right: number; total: number }>();
  for (const a of past ?? []) {
    const t = topicOf.get(a.question_id) ?? 'Other';
    const e = byTopic.get(t) ?? { right: 0, total: 0 };
    e.total++; if (a.correct) e.right++;
    byTopic.set(t, e);
  }
  return (
    <>
      <PageTitle kicker="NSCT practice" title="Practice questions">One question at a time. You see the right answer and why after each one, then your score by topic.</PageTitle>
      {questions.length ? <Practice questions={questions} /> : <Empty>No practice questions yet.</Empty>}
      <Section title="All your practice so far">
        {byTopic.size ? (
          <ul className="card grid gap-2 sm:grid-cols-2">
            {[...byTopic].sort().map(([t, e]) => (
              <li key={t} className="flex items-center justify-between gap-3 text-sm"><span>{t}</span>
                <b className="tabular-nums">{e.right} / {e.total} <span className="font-normal text-muted">({Math.round((e.right / e.total) * 100)}%)</span></b></li>
            ))}
          </ul>
        ) : <Empty>You haven&apos;t practised yet.</Empty>}
      </Section>
    </>
  );
}
