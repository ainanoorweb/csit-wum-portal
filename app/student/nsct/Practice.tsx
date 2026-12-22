'use client';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { answerNsct } from '@/lib/extras/actions.ts';

type Q = { id: string; topic: string; question: string; option_a: string; option_b: string; option_c: string; option_d: string };
type Result = { correct: boolean; answer: string; explanation: string | null };

export function Practice({ questions }: { questions: Q[] }) {
  const router = useRouter();
  const [topic, setTopic] = useState('All topics');
  const [started, setStarted] = useState(false);
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [score, setScore] = useState<Record<string, { right: number; total: number }>>({});
  const topics = useMemo(() => ['All topics', ...new Set(questions.map((q) => q.topic))], [questions]);
  const list = useMemo(() => questions.filter((q) => topic === 'All topics' || q.topic === topic), [questions, topic]);
  const q = list[i];

  async function check() {
    if (!picked || !q) return;
    setBusy(true); setError(null);
    const r = await answerNsct(q.id, picked);
    setBusy(false);
    if ('error' in r) { setError(r.error ?? 'Could not check the answer.'); return; }
    setResult(r);
    setScore((s) => ({ ...s, [q.topic]: { right: (s[q.topic]?.right ?? 0) + (r.correct ? 1 : 0), total: (s[q.topic]?.total ?? 0) + 1 } }));
  }
  const next = () => { setI(i + 1); setPicked(null); setResult(null); if (i + 1 >= list.length) router.refresh(); };
  const restart = () => { setStarted(false); setI(0); setPicked(null); setResult(null); setScore({}); };

  if (!started) return (
    <div className="card grid gap-4 sm:max-w-xl">
      <label className="field"><span className="label">Topic</span>
        <select className="input" value={topic} onChange={(e) => setTopic(e.target.value)}>{topics.map((t) => <option key={t}>{t}</option>)}</select></label>
      <p className="text-sm text-muted">{list.length} question{list.length === 1 ? '' : 's'}.</p>
      <button className="btn-primary justify-self-start" onClick={() => setStarted(true)}>Start</button>
    </div>
  );

  if (!q) {
    const rows = Object.entries(score);
    const right = rows.reduce((n, [, e]) => n + e.right, 0), total = rows.reduce((n, [, e]) => n + e.total, 0);
    return (
      <div className="card grid gap-4 sm:max-w-xl">
        <h2 className="text-xl font-bold">Your score: {right} / {total}</h2>
        <ul className="grid gap-2">{rows.map(([t, e]) => (
          <li key={t} className="flex justify-between gap-3 text-sm"><span>{t}</span><b className={e.right / e.total < 0.5 ? 'text-danger' : ''}>{e.right} / {e.total}</b></li>
        ))}</ul>
        {rows.some(([, e]) => e.right / e.total < 0.5) && <p className="text-sm text-muted">Topics in red need more practice.</p>}
        <button className="btn-primary justify-self-start" onClick={restart}>Practise again</button>
      </div>
    );
  }

  const opts = [['A', q.option_a], ['B', q.option_b], ['C', q.option_c], ['D', q.option_d]] as const;
  return (
    <div className="card grid gap-4 sm:max-w-2xl">
      <p className="text-sm text-muted">Question {i + 1} of {list.length} · {q.topic}</p>
      <h2 className="text-lg font-bold">{q.question}</h2>
      <fieldset className="grid gap-2" disabled={!!result || busy}>
        <legend className="sr-only">Choose an answer</legend>
        {opts.map(([k, text]) => {
          const tone = result ? (k === result.answer ? 'border-ok bg-ok-tint' : k === picked ? 'border-danger bg-danger-tint' : 'border-line') : picked === k ? 'border-blue bg-blue-tint' : 'border-line';
          return (
            <label key={k} className={`flex cursor-pointer items-start gap-3 rounded-2xl border-2 px-4 py-3 ${tone}`}>
              <input type="radio" name="choice" value={k} checked={picked === k} onChange={() => setPicked(k)} className="mt-1" />
              <span><b>{k}.</b> {text}</span>
            </label>
          );
        })}
      </fieldset>
      {error && <p className="alert-error" role="alert">{error}</p>}
      {result && (
        <div className={result.correct ? 'alert-ok' : 'alert-error'} role="status">
          <b>{result.correct ? 'Right.' : `Not quite. The answer is ${result.answer}.`}</b> {result.explanation}
        </div>
      )}
      {result
        ? <button className="btn-primary justify-self-start" onClick={next}>{i + 1 < list.length ? 'Next question' : 'See my score'}</button>
        : <button className="btn-primary justify-self-start" onClick={check} disabled={!picked || busy}>{busy ? 'Checking…' : 'Check answer'}</button>}
    </div>
  );
}
