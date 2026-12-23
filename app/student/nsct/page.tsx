import Link from 'next/link';
import { requireRole } from '@/lib/auth/session.ts';
import { loadSyllabus, loadProgress, loadProgram, myCourses, sum, pct, courseHref } from '@/lib/nsct/data.ts';
import { EXAM, MOCK, SKILLS } from '@/lib/nsct/facts.ts';
import { Countdown } from '@/components/nsct/Countdown.tsx';
import { Meter, toneFor } from '@/components/nsct/Meter.tsx';
import type { Course } from '@/lib/nsct/facts.ts';
import type { TopicProgress } from '@/lib/nsct/data.ts';

export const metadata = { title: 'NSCT preparation' };

function CourseCard({ c, topics, p, readCount }: { c: Course; topics: number; p: TopicProgress; readCount: number }) {
  const acc = pct(p.right, p.answered);
  return (
    <Link href={courseHref(c.code)} className="card group grid gap-3 !p-5 hover:-translate-y-0.5">
      <div className="flex items-start justify-between gap-2">
        <h3 className="font-bold leading-tight group-hover:text-blue">{c.title}</h3>
        <span className="shrink-0 rounded-full bg-sunk px-2 py-0.5 text-[11px] font-bold">{c.code}</span>
      </div>
      <p className="text-xs text-muted">{topics} topics · {p.bank} MCQs · {readCount}/{topics} read</p>
      <Meter value={p.answered ? acc : 0} tone={toneFor(acc, p.answered)} label={`${c.title} accuracy`} />
      <p className="text-xs">{p.answered ? <><b>{acc}%</b> right in {p.answered} answers</> : <span className="text-muted">Not practised yet</span>}</p>
    </Link>
  );
}

export default async function NsctHome() {
  const me = await requireRole('student');
  const [{ courses, byCourse }, { byTopic, read }, program] = await Promise.all([loadSyllabus(), loadProgress(), loadProgram(me.regNo!)]);
  const mine = myCourses(courses, program);
  const stat = (c: Course) => sum((byCourse.get(c.code) ?? []).map((t) => byTopic.get(t.id)));
  const reads = (c: Course) => (byCourse.get(c.code) ?? []).filter((t) => read.has(t.id)).length;
  const all = sum([...mine.core, ...mine.domain].map(stat));
  const topicCount = [...mine.core, ...mine.domain].reduce((n, c) => n + (byCourse.get(c.code)?.length ?? 0), 0);
  return (
    <>
      <section className="relative overflow-hidden rounded-[2rem] bg-ink p-6 text-white sm:p-10">
        <div aria-hidden className="absolute -right-24 -top-24 size-72 rounded-full bg-blue/40 blur-3xl" />
        <div aria-hidden className="absolute -bottom-24 left-1/3 size-64 rounded-full bg-yellow/20 blur-3xl" />
        <div className="relative grid gap-8 lg:grid-cols-[1fr_auto] lg:items-end">
          <div>
            <p className="mb-3 inline-block rounded-full bg-yellow px-3 py-1 text-xs font-bold uppercase tracking-wider text-ink">NSCT 2027 · {program ?? 'Your degree'}</p>
            <h1 className="font-display text-[clamp(2.6rem,7vw,5rem)] uppercase leading-[0.9]">Get ready for<br />the NSCT</h1>
            <p className="mt-4 max-w-xl text-white/75">Read short notes on every syllabus topic, practise MCQs that adapt to you, take timed mocks and practise the Part B prompt. Everything saves to your account.</p>
            <div className="mt-6 flex flex-wrap gap-2">
              <Link href="/student/nsct/practice" className="btn-primary">Start practice</Link>
              <Link href="/student/nsct/mock" className="btn border-2 border-white/25 text-white hover:border-white/60">Full mock test</Link>
            </div>
          </div>
          <div>
            <p className="mb-2 text-xs uppercase tracking-wider text-white/60">Exam: {EXAM.dateLabel}</p>
            <Countdown to={EXAM.date} />
          </div>
        </div>
      </section>

      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[[`${mine.core.length + mine.domain.length}`, 'courses for you'], [`${topicCount}`, 'syllabus topics'], [`${all.answered}`, 'answers so far'], [all.answered ? `${pct(all.right, all.answered)}%` : '–', 'accuracy']].map(([v, l]) => (
          <div key={l} className="card !p-5"><p className="font-display text-4xl">{v}</p><p className="text-sm text-muted">{l}</p></div>
        ))}
      </div>

      <section className="mt-10">
        <h2 className="mb-1 text-2xl font-bold">What is in the paper</h2>
        <p className="mb-4 text-muted">One sitting of 2 hours 30 minutes. <Link href="/student/nsct/guide" className="font-semibold text-blue underline-offset-2 hover:underline">Full exam guide →</Link></p>
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-[2fr_1fr]">
          <div className="card grid gap-4">
            <div className="flex items-baseline justify-between"><h3 className="text-lg font-bold">Part A · MCQs</h3><span className="text-sm text-muted">2 hours · 50–70 questions</span></div>
            <div className="flex h-12 overflow-hidden rounded-2xl text-sm font-bold">
              <div className="flex items-center bg-blue px-4 text-white" style={{ width: '75%' }}>Section I · Core · 75%</div>
              <div className="flex items-center bg-yellow px-3" style={{ width: '25%' }}>II · 25%</div>
            </div>
            <p className="text-sm text-muted">10 core courses, equal weight (about 4–5 MCQs each), plus the 3 domain courses of your degree. 4 options, no negative marking, no calculator.</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {SKILLS.map((s) => <div key={s.key} className="rounded-2xl bg-raised p-3"><p className="font-display text-2xl">{s.share}%</p><p className="text-sm font-semibold">{s.label}</p><p className="text-xs text-muted">{s.what}</p></div>)}
            </div>
          </div>
          <div className="card grid content-start gap-3 bg-[linear-gradient(160deg,var(--color-yellow-tint),#fff)]">
            <div className="flex items-baseline justify-between"><h3 className="text-lg font-bold">Part B · Prompt</h3><span className="text-sm text-muted">30 min</span></div>
            <p className="text-sm">Read a real-life problem and write one prompt for an AI assistant. Marked out of 100 on 5 parts. No internet, no AI.</p>
            <Link href="/student/nsct/part-b" className="btn-ghost justify-self-start">Practise Part B</Link>
          </div>
        </div>
      </section>

      <section className="mt-10">
        <h2 className="mb-4 text-2xl font-bold">How to prepare</h2>
        <ol className="grid gap-3 sm:grid-cols-3">
          {[['Read', 'Open a course and read its topic notes. Tick each one when done.', '/student/nsct/syllabus'],
            ['Practise', 'Practise a topic or a whole course. The level follows you.', '/student/nsct/practice'],
            ['Mock', `${MOCK.questions} questions in 2 hours, like Part A. See your weak spots.`, '/student/nsct/mock']].map(([t, d, h], i) => (
            <li key={t}><Link href={h} className="card grid h-full gap-2 hover:-translate-y-0.5"><span className="grid size-9 place-items-center rounded-full bg-ink font-bold text-yellow">{i + 1}</span><b className="text-lg">{t}</b><span className="text-sm text-muted">{d}</span></Link></li>
          ))}
        </ol>
      </section>

      <section className="mt-10">
        <div className="mb-4 flex items-baseline justify-between gap-3"><h2 className="text-2xl font-bold">Section I · Computing Core</h2><span className="text-sm text-muted">75% · everyone</span></div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{mine.core.map((c) => <CourseCard key={c.code} c={c} topics={byCourse.get(c.code)?.length ?? 0} p={stat(c)} readCount={reads(c)} />)}</div>
      </section>
      <section className="mt-10">
        <div className="mb-4 flex items-baseline justify-between gap-3"><h2 className="text-2xl font-bold">Section II · Domain Core ({program})</h2><span className="text-sm text-muted">25% · your degree</span></div>
        {mine.domain.length
          ? <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{mine.domain.map((c) => <CourseCard key={c.code} c={c} topics={byCourse.get(c.code)?.length ?? 0} p={stat(c)} readCount={reads(c)} />)}</div>
          : <p className="text-muted">No domain courses are set up for your programme.</p>}
      </section>
    </>
  );
}
