import Link from 'next/link';
import { requireRole } from '@/lib/auth/session.ts';
import { createClient } from '@/lib/supabase/server.ts';
import { loadSyllabus, loadProgress, loadProgram, myCourses, sum, pct, needsRevision, topicHref } from '@/lib/nsct/data.ts';
import { startPractice } from '@/lib/nsct/actions.ts';
import { PageTitle } from '@/components/PortalShell.tsx';
import { MOCK } from '@/lib/nsct/facts.ts';

export const metadata = { title: 'NSCT practice' };

export default async function PracticeHome({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const me = await requireRole('student');
  const { error } = await searchParams;
  const supabase = await createClient();
  const [{ courses, byCourse, topics }, { byTopic }, program, { data: recent }] = await Promise.all([
    loadSyllabus(), loadProgress(), loadProgram(me.regNo!),
    supabase.from('nsct_sessions').select('id, course_code, topic_id, size, started_at, finished_at, nsct_session_items(correct)').eq('kind', 'practice').order('started_at', { ascending: false }).limit(8),
  ]);
  const mine = myCourses(courses, program);
  const weak = topics.filter((t) => needsRevision(byTopic.get(t.id))).slice(0, 6);
  const nameOf = (s: { course_code: string | null; topic_id: string | null }) =>
    s.topic_id ? topics.find((t) => t.id === s.topic_id)?.title : courses.find((c) => c.code === s.course_code)?.title;

  const CourseRow = ({ code, title }: { code: string; title: string }) => {
    const p = sum((byCourse.get(code) ?? []).map((t) => byTopic.get(t.id)));
    return (
      <form action={startPractice} className="flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-white p-3 transition hover:border-ink/30">
        <input type="hidden" name="scope" value={code} />
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-ink text-[11px] font-bold text-yellow">{code}</span>
        <span className="min-w-0 flex-1"><b className="block text-sm leading-tight">{title}</b>
          <span className="text-xs text-muted">{p.bank} MCQs{p.answered ? ` · ${pct(p.right, p.answered)}% right` : ''}</span></span>
        <span className="flex gap-1.5">
          <button name="size" value="10" className="btn-primary !min-h-9 !px-4 text-sm" disabled={!p.bank}>10</button>
          <button name="size" value="20" className="btn-ghost !min-h-9 !px-4 text-sm" disabled={!p.bank}>20</button>
        </span>
      </form>
    );
  };

  return (
    <>
      <PageTitle kicker="Practice" title="Choose your practice">Pick a course and 10 or 20 questions. No timer: you see the answer and the reason after each one. Two right in a row make it harder, two wrong make it easier.</PageTitle>
      {error && <p className="alert-error mb-6">{error}</p>}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="grid content-start gap-6">
          <section><h2 className="mb-3 text-lg font-bold">Section I · Computing Core</h2><div className="grid gap-2 xl:grid-cols-2">{mine.core.map((c) => <CourseRow key={c.code} {...c} />)}</div></section>
          <section><h2 className="mb-3 text-lg font-bold">Section II · {program} Domain Core</h2><div className="grid gap-2 xl:grid-cols-2">{mine.domain.map((c) => <CourseRow key={c.code} {...c} />)}</div></section>
          <p className="text-sm text-muted">To practise one topic, open it from the <Link href="/student/nsct/syllabus" className="font-semibold text-blue hover:underline">syllabus</Link> and press <b>Practise this topic</b>.</p>
        </div>
        <aside className="grid min-w-0 content-start gap-4">
          <div className="rounded-[2rem] bg-ink p-6 text-white">
            <p className="text-xs font-bold uppercase tracking-wider text-yellow">Full mock</p>
            <p className="mt-1 font-display text-4xl uppercase leading-none">{MOCK.questions} questions<br />2 hours</p>
            <p className="mt-3 text-sm text-white/70">{MOCK.core} core and {MOCK.domain} from your degree, like Part A. It ends by itself when time is up.</p>
            <Link href="/student/nsct/mock" className="btn-primary mt-4">Go to mock test</Link>
          </div>
          {weak.length > 0 && (
            <div className="card grid gap-2">
              <p className="font-bold">Topics to revise</p>
              {weak.map((t) => <Link key={t.id} href={topicHref(t)} className="text-sm text-danger hover:underline">{t.title}</Link>)}
            </div>
          )}
          <div className="card grid gap-2">
            <p className="font-bold">Recent sets</p>
            {(recent ?? []).length ? (recent ?? []).map((s) => {
              const items = (s.nsct_session_items ?? []) as { correct: boolean | null }[];
              const right = items.filter((x) => x.correct).length, done = items.filter((x) => x.correct !== null).length;
              return (
                <Link key={s.id} href={`/student/nsct/practice/${s.id}`} className="flex justify-between gap-2 rounded-xl px-2 py-1.5 text-sm hover:bg-raised">
                  <span className="min-w-0 line-clamp-1 [overflow-wrap:anywhere]">{nameOf(s)}</span><b className="shrink-0 tabular-nums">{s.finished_at ? `${right}/${done}` : 'carry on'}</b></Link>
              );
            }) : <p className="text-sm text-muted">None yet.</p>}
          </div>
        </aside>
      </div>
    </>
  );
}
