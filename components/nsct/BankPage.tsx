// The NSCT question bank for teachers and the HOD, plus class readiness by course.
import Link from 'next/link';
import { createClient } from '@/lib/supabase/server.ts';
import { loadSyllabus, pct } from '@/lib/nsct/data.ts';
import { PageTitle, Section, Empty, Badge } from '@/components/PortalShell.tsx';
import { Meter, toneFor } from './Meter.tsx';
import { Rich } from './Rich.tsx';
import { ItemForm, type BankItem } from './ItemForm.tsx';
import { LEVELS, skillLabel } from '@/lib/nsct/facts.ts';

export async function BankPage({ base, course, topic }: { base: string; course?: string; topic?: string }) {
  const supabase = await createClient();
  const { courses, byCourse } = await loadSyllabus();
  const c = courses.find((x) => x.code === (course ?? '').toUpperCase()) ?? courses[0];
  const topics = byCourse.get(c.code) ?? [];
  const t = topics.find((x) => x.id === (topic ?? '').toUpperCase());
  const ids = t ? [t.id] : topics.map((x) => x.id);
  const [{ data: items }, { data: ready }] = await Promise.all([
    supabase.from('nsct_items').select('id, topic_id, difficulty, skill, stem, code, option_a, option_b, option_c, option_d, answer, explanation, status, updated_by').in('topic_id', ids).order('id'),
    supabase.rpc('nsct_readiness'),
  ]);
  const list = (items ?? []) as BankItem[];
  const rows = (ready ?? []) as { program: string; course_code: string; students: number; answered: number; right_answers: number }[];
  const opt = (it: BankItem, l: string) => it[`option_${l.toLowerCase()}` as 'option_a'];
  return (
    <>
      <PageTitle kicker="NSCT" title="Question bank">Check, correct and add NSCT practice questions. Students never see the answer until they have answered. A question you edit is never overwritten by the content loader.</PageTitle>

      <Section title="Class readiness (no names)">
        {rows.length ? (
          <div className="card grid gap-3 sm:grid-cols-2">
            {rows.sort((a, b) => pct(a.right_answers, a.answered) - pct(b.right_answers, b.answered)).map((r) => {
              const p = pct(r.right_answers, r.answered);
              return (
                <div key={r.program + r.course_code} className="grid gap-1">
                  <div className="flex justify-between gap-2 text-sm"><span>{courses.find((x) => x.code === r.course_code)?.title} <span className="text-muted">({r.program})</span></span><b className="tabular-nums">{p}%</b></div>
                  <Meter value={p} tone={toneFor(p, r.answered)} label={r.course_code} />
                  <p className="text-xs text-muted">{r.students} student{r.students === 1 ? '' : 's'} · {r.answered} answers</p>
                </div>
              );
            })}
          </div>
        ) : <Empty>No practice by your students yet.</Empty>}
      </Section>

      <Section title="Questions">
        <form className="card mb-4 grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end" action={base}>
          <label className="field"><span className="label">Course</span>
            <select name="course" className="input" defaultValue={c.code}>{courses.map((x) => <option key={x.code} value={x.code}>{x.title}{x.program ? ` (${x.program})` : ''}</option>)}</select></label>
          <label className="field"><span className="label">Topic</span>
            <select name="topic" className="input" defaultValue={t?.id ?? ''}><option value="">All topics</option>{topics.map((x) => <option key={x.id} value={x.id}>{x.sort}. {x.title}</option>)}</select></label>
          <button className="btn-primary">Show</button>
        </form>
        <p className="mb-3 text-sm text-muted">{list.length} question{list.length === 1 ? '' : 's'} · {list.filter((x) => x.status === 'retired').length} retired. Change the course, then press Show to pick its topics.</p>
        <details className="card mb-4 !p-0">
          <summary className="cursor-pointer list-none p-4 font-semibold text-blue">+ Add a question</summary>
          <div className="border-t border-line p-4"><ItemForm topics={topics} defaultTopic={t?.id} /></div>
        </details>
        <div className="grid gap-2">
          {list.map((it) => (
            <details key={it.id} className="card group !p-0">
              <summary className="flex cursor-pointer list-none items-start gap-3 p-4">
                <span className="shrink-0 rounded-lg bg-sunk px-2 py-1 font-mono text-xs">{it.id}</span>
                <span className="min-w-0 flex-1 text-sm"><span className="line-clamp-2"><Rich text={it.stem} /></span>
                  <span className="mt-1 flex flex-wrap gap-1"><Badge>{LEVELS[it.difficulty]}</Badge><Badge tone="blue">{skillLabel(it.skill)}</Badge>
                    {it.status === 'retired' && <Badge tone="red">retired</Badge>}{it.updated_by && <Badge tone="yellow">edited by {it.updated_by}</Badge>}</span></span>
              </summary>
              <div className="grid gap-4 border-t border-line p-4">
                <ul className="grid gap-1 text-sm">{['A', 'B', 'C', 'D'].map((l) => <li key={l} className={l === it.answer ? 'font-semibold text-ok' : ''}>{l}. <Rich text={opt(it, l)} />{l === it.answer ? ' ✓' : ''}</li>)}</ul>
                <p className="text-sm"><b>Why: </b><Rich text={it.explanation} /></p>
                <details><summary className="cursor-pointer text-sm font-semibold text-blue">Edit this question</summary><div className="mt-3"><ItemForm item={it} topics={topics} /></div></details>
              </div>
            </details>
          ))}
          {!list.length && <Empty>No questions here yet. <Link href={base} className="text-blue">Start again</Link></Empty>}
        </div>
      </Section>
    </>
  );
}
