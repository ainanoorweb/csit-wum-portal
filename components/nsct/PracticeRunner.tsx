'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { nextQuestion, answerQuestion, type PublicItem } from '@/lib/nsct/actions.ts';
import { LEVELS } from '@/lib/nsct/facts.ts';
import { Question } from './Question.tsx';
import { Rich } from './Rich.tsx';

type Result = { correct: boolean; answer: string; explanation: string; level: number };

// One question at a time. The server picks the next question at the right level and checks every answer.
export function PracticeRunner({ session, size, done: doneAtStart, topics, backHref }: {
  session: string; size: number; done: number; topics: Record<string, string>; backHref: string;
}) {
  const router = useRouter();
  const [q, setQ] = useState<PublicItem | null | undefined>(undefined);
  const [picked, setPicked] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(doneAtStart);

  async function load() {
    setBusy(true); setError(null);
    const r = await nextQuestion(session);
    setBusy(false);
    if ('error' in r) { setError(r.error); return; }
    setQ(r.item); setPicked(null); setResult(null);
    if (!r.item) router.refresh();          // set finished: show the result page
  }
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function check() {
    if (!q || !picked) return;
    setBusy(true); setError(null);
    const r = await answerQuestion(session, q.id, picked);
    setBusy(false);
    if ('error' in r) { setError(r.error ?? 'Could not check the answer.'); return; }
    setResult(r); setDone((d) => d + 1);
  }

  if (q === undefined) return <div className="card grid gap-3" aria-busy><div className="skel h-5 w-1/3" /><div className="skel h-7 w-5/6" /><div className="skel h-12" /><div className="skel h-12" /><div className="skel h-12" /><div className="skel h-12" />{error && <p className="alert-error">{error}</p>}</div>;
  if (q === null) return <div className="card text-muted">Working out your score…</div>;

  const shown = Math.min(done + (result ? 0 : 1), size);
  return (
    <div className="grid gap-4 lg:max-w-3xl">
      <div className="flex items-center justify-between gap-3 text-sm">
        <span className="font-semibold">Question {shown} of {size}</span>
        <span className="text-muted">Level now: <b className="text-ink">{LEVELS[result?.level ?? q.difficulty]}</b></span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-sunk"><div className="h-full rounded-full bg-blue transition-all duration-500" style={{ width: `${(done / size) * 100}%` }} /></div>
      <div className="card">
        <Question q={q} picked={picked} onPick={(l) => !result && setPicked(l)} answer={result?.answer} disabled={!!result || busy} topic={topics[q.topic_id]} />
        {result && (
          <div className={`mt-5 rounded-2xl p-4 ${result.correct ? 'bg-ok-tint' : 'bg-danger-tint'}`} role="status">
            <p className={`font-bold ${result.correct ? 'text-ok' : 'text-danger'}`}>{result.correct ? 'Correct!' : `Not quite. The right answer is ${result.answer}.`}</p>
            <p className="mt-1 leading-relaxed"><Rich text={result.explanation} /></p>
          </div>
        )}
        {error && <p className="alert-error mt-4">{error}</p>}
        <div className="mt-5 flex flex-wrap gap-2">
          {!result
            ? <button className="btn-primary" disabled={!picked || busy} onClick={check}>{busy ? 'Checking…' : 'Check answer'}</button>
            : <button className="btn-primary" disabled={busy} onClick={load}>{done >= size ? 'See my score' : 'Next question'}</button>}
          <Link href={backHref} className="btn-ghost">Stop</Link>
        </div>
      </div>
      <p className="text-sm text-muted">Two right in a row bring harder questions; two wrong bring easier ones. Your answers save as you go.</p>
    </div>
  );
}
