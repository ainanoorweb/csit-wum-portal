import Link from 'next/link';
import { requireRole } from '@/lib/auth/session.ts';
import { createClient } from '@/lib/supabase/server.ts';
import { PageTitle, Empty } from '@/components/PortalShell.tsx';
import { RUBRIC } from '@/lib/nsct/facts.ts';
import { EXAMPLE_PROMPT, EXAMPLE_NOTES } from '@/lib/nsct/example.ts';
import { Rich } from '@/components/nsct/Rich.tsx';

export const metadata = { title: 'NSCT Part B practice' };

export default async function PartB() {
  await requireRole('student');
  const supabase = await createClient();
  const [{ data: scenarios }, { data: mine }] = await Promise.all([
    supabase.from('nsct_scenarios').select('id, area, title, teaser').order('sort'),
    supabase.from('nsct_partb').select('id, scenario_id, self_score, submitted_at').order('submitted_at', { ascending: false }).limit(10),
  ]);
  const title = (id: string) => scenarios?.find((s) => s.id === id)?.title ?? id;
  return (
    <>
      <PageTitle kicker="Part B" title="Prompt writing">You read a real-life problem and write one prompt for an AI assistant. You have 30 minutes. Only your prompt is marked, out of 100.</PageTitle>
      <section className="card grid gap-3">
        <h2 className="text-lg font-bold">What gets marks</h2>
        {RUBRIC.map((r) => (
          <div key={r.key} className="grid gap-1">
            <div className="flex justify-between text-sm"><b>{r.label}</b><span className="tabular-nums">{r.marks}</span></div>
            <div className="h-2.5 rounded-full bg-sunk"><div className="bar-grow h-full rounded-full bg-blue" style={{ width: `${r.marks * 4}%` }} /></div>
          </div>
        ))}
        <p className="text-sm text-muted">Long text or difficult English earns nothing extra. Clear thinking does.</p>
      </section>

      <section className="mt-10">
        <h2 className="mb-1 text-2xl font-bold">Choose a scenario</h2>
        <p className="mb-4 text-muted">The places are made up; the problems are the kind the real test uses. The marking points are the same for every scenario.</p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {(scenarios ?? []).map((s) => (
            <Link key={s.id} href={`/student/nsct/part-b/${s.id.toLowerCase()}`} className="card grid content-start gap-2 !p-5 hover:-translate-y-0.5">
              <span className="justify-self-start rounded-full bg-yellow-tint px-2.5 py-0.5 text-xs font-bold">{s.area}</span>
              <b className="text-lg leading-tight">{s.title}</b><span className="text-sm text-muted">{s.teaser}</span>
            </Link>
          ))}
        </div>
        {!scenarios?.length && <Empty>No scenarios yet.</Empty>}
      </section>

      <section className="mt-10 grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <details className="card group !p-0" >
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 p-5"><span><b className="block text-lg">A worked example</b><span className="text-sm text-muted">For the scenario “Streetlights that stay off”. Try it yourself first!</span></span><span aria-hidden className="grid size-8 place-items-center rounded-full bg-sunk transition group-open:rotate-45">+</span></summary>
          <div className="grid gap-4 border-t border-line p-5">
            <pre className="whitespace-pre-wrap rounded-2xl bg-raised p-4 font-sans text-sm leading-relaxed">{EXAMPLE_PROMPT}</pre>
            <div><p className="mb-2 font-bold">Why it scores well</p><ul className="grid gap-1.5 text-sm">{EXAMPLE_NOTES.map((n) => <li key={n} className="flex gap-2"><span className="text-ok">✓</span><span><Rich text={n} /></span></li>)}</ul></div>
          </div>
        </details>
        <aside className="card grid content-start gap-2">
          <h2 className="font-bold">Your attempts</h2>
          {(mine ?? []).length ? (mine ?? []).map((a) => (
            <div key={a.id} className="flex justify-between gap-2 text-sm"><span className="min-w-0 line-clamp-1 [overflow-wrap:anywhere]">{title(a.scenario_id)}</span><b className="shrink-0">{a.self_score ?? '–'}/100</b></div>
          )) : <p className="text-sm text-muted">None yet.</p>}
        </aside>
      </section>
    </>
  );
}
