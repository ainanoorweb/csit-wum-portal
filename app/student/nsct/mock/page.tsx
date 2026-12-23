import Link from 'next/link';
import { requireRole } from '@/lib/auth/session.ts';
import { createClient } from '@/lib/supabase/server.ts';
import { loadProgram } from '@/lib/nsct/data.ts';
import { startMock } from '@/lib/nsct/actions.ts';
import { PageTitle } from '@/components/PortalShell.tsx';
import { MOCK } from '@/lib/nsct/facts.ts';

export const metadata = { title: 'NSCT mock test' };

export default async function MockHome({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const me = await requireRole('student');
  const { error } = await searchParams;
  const supabase = await createClient();
  const [program, { data: mocks }] = await Promise.all([loadProgram(me.regNo!),
    supabase.from('nsct_sessions').select('id, started_at, ends_at, finished_at, size, nsct_session_items(correct)').eq('kind', 'mock').order('started_at', { ascending: false }).limit(20)]);
  const now = Date.now();
  const running = (mocks ?? []).find((m) => !m.finished_at && new Date(m.ends_at!).getTime() > now);
  return (
    <>
      <PageTitle kicker="Mock test" title="Full NSCT mock">Built like Part A: {MOCK.questions} questions in 2 hours, {MOCK.core} from the 10 core courses and {MOCK.domain} from your {program} courses. Answers are shown only at the end.</PageTitle>
      {error && <p className="alert-error mb-6">{error}</p>}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <section className="card grid gap-4">
          <h2 className="text-lg font-bold">Before you start</h2>
          <ul className="grid gap-2 text-sm">
            {['Find a quiet place and 2 hours. The clock keeps running if you close the page.',
              'No calculator, no internet, no notes: practise like the real test.',
              'There is no negative marking, so answer every question.',
              'You can move between questions and mark some for review.',
              'When time is up, the mock ends by itself and is marked.',
              'Your result shows your score by section, course and kind of question, with every answer explained.'].map((t) => <li key={t} className="flex gap-3"><span className="text-blue">●</span>{t}</li>)}
          </ul>
          <form action={startMock}>
            <button className="btn-primary">{running ? 'Carry on with my mock' : 'Start the 2-hour mock'}</button>
          </form>
        </section>
        <section className="card grid content-start gap-2">
          <h2 className="text-lg font-bold">Your mocks</h2>
          {(mocks ?? []).length ? (mocks ?? []).map((m) => {
            const items = (m.nsct_session_items ?? []) as { correct: boolean | null }[];
            const right = items.filter((x) => x.correct).length;
            const live = !m.finished_at && new Date(m.ends_at!).getTime() > now;
            return (
              <Link key={m.id} href={`/student/nsct/mock/${m.id}`} className="flex items-center justify-between gap-2 rounded-xl px-2 py-2 text-sm hover:bg-raised">
                <span>{new Date(m.started_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Karachi' })}</span>
                <b className="tabular-nums">{live ? 'in progress' : `${right}/${m.size} · ${Math.round((right / Math.max(1, m.size)) * 100)}%`}</b>
              </Link>
            );
          }) : <p className="text-sm text-muted">No mocks yet.</p>}
        </section>
      </div>
    </>
  );
}
