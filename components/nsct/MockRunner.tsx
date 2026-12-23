'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { saveMockAnswer, finishMock, type PublicItem } from '@/lib/nsct/actions.ts';
import { Question } from './Question.tsx';

type Item = PublicItem & { choice: string | null };
const fmt = (ms: number) => { const s = Math.max(0, Math.floor(ms / 1000)); return `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };

// A timed mock. Every choice is saved on the server straight away; the server refuses answers after
// the time is up, so the timer here is only a display (it uses the server's clock to start from).
export function MockRunner({ session, items: start, endsAt, serverNow, topics }: {
  session: string; items: Item[]; endsAt: string; serverNow: string; topics: Record<string, string>;
}) {
  const router = useRouter();
  const [items, setItems] = useState(start);
  const [i, setI] = useState(() => Math.max(0, start.findIndex((x) => !x.choice)));
  const [flags, setFlags] = useState<Set<number>>(new Set());
  const [left, setLeft] = useState(() => new Date(endsAt).getTime() - new Date(serverNow).getTime());
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [ending, setEnding] = useState(false);
  const offset = useRef(Date.now() - new Date(serverNow).getTime());
  const answered = useMemo(() => items.filter((x) => x.choice).length, [items]);

  const end = useCallback(async () => {
    setEnding(true);
    const r = await finishMock(session);
    if ('error' in r && r.error && !/ended/.test(r.error)) { setError(r.error); setEnding(false); return; }
    router.refresh();
  }, [session, router]);

  useEffect(() => {
    const t = setInterval(() => {
      const ms = new Date(endsAt).getTime() - (Date.now() - offset.current);
      setLeft(ms);
      if (ms <= 0) { clearInterval(t); end(); }
    }, 1000);
    return () => clearInterval(t);
  }, [endsAt, end]);

  async function pick(l: string) {
    const q = items[i]; const before = q.choice; const choice = before === l ? null : l;
    setItems((xs) => xs.map((x, k) => (k === i ? { ...x, choice } : x)));
    const r = await saveMockAnswer(session, q.id, choice);
    if ('error' in r && r.error) { setError(r.error); setItems((xs) => xs.map((x, k) => (k === i ? { ...x, choice: before } : x))); if (/ended/.test(r.error)) end(); }
    else setError(null);
  }
  const q = items[i];
  const low = left < 5 * 60 * 1000;

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_18rem] lg:items-start">
      <div className="grid gap-4">
        <div className={`sticky top-2 z-10 flex items-center justify-between gap-3 rounded-2xl px-4 py-3 shadow-sm ${low ? 'bg-danger text-white' : 'bg-ink text-white'}`}>
          <span className="text-sm font-semibold">Question {i + 1} of {items.length}</span>
          <span className="font-display text-2xl tabular-nums" aria-live="off" aria-label="Time left">{fmt(left)}</span>
        </div>
        <div className="card">
          <Question q={q} picked={q.choice} onPick={pick} disabled={ending} topic={topics[q.topic_id]} />
          <p className="mt-3 text-xs text-muted">Tap your choice again to clear it. Answers save straight away.</p>
          {error && <p className="alert-error mt-3">{error}</p>}
          <div className="mt-5 flex flex-wrap gap-2">
            <button className="btn-ghost" disabled={i === 0} onClick={() => setI(i - 1)}>← Previous</button>
            <button className="btn-ghost" onClick={() => setFlags((f) => { const n = new Set(f); if (n.has(i)) n.delete(i); else n.add(i); return n; })}>
              {flags.has(i) ? '★ Marked for review' : '☆ Mark for review'}</button>
            {i < items.length - 1 && <button className="btn-primary" onClick={() => setI(i + 1)}>Next →</button>}
          </div>
        </div>
      </div>
      <aside className="card grid gap-4 lg:sticky lg:top-2">
        <p className="text-sm"><b>{answered}</b> of {items.length} answered{flags.size ? <>, <b>{flags.size}</b> marked</> : null}</p>
        <div className="grid grid-cols-10 gap-1.5 lg:grid-cols-6">
          {items.map((x, k) => (
            <button key={x.id} onClick={() => setI(k)} aria-label={`Question ${k + 1}${x.choice ? ', answered' : ''}`}
              className={`relative grid aspect-square place-items-center rounded-lg text-xs font-semibold transition ${k === i ? 'ring-2 ring-blue ring-offset-1' : ''} ${x.choice ? 'bg-blue text-white' : 'bg-sunk'}`}>
              {k + 1}{flags.has(k) && <span className="absolute -right-0.5 -top-0.5 size-2 rounded-full bg-yellow-lo" />}
            </button>
          ))}
        </div>
        {!confirm
          ? <button className="btn-primary" disabled={ending} onClick={() => setConfirm(true)}>Finish mock</button>
          : <div className="grid gap-2 rounded-2xl bg-yellow-tint p-3 text-sm">
              <p>{items.length - answered ? <>You have <b>{items.length - answered}</b> unanswered. There is no negative marking, so a guess can only help.</> : 'All answered.'} Finish now?</p>
              <div className="flex gap-2"><button className="btn-primary" disabled={ending} onClick={end}>{ending ? 'Marking…' : 'Yes, finish'}</button><button className="btn-ghost" onClick={() => setConfirm(false)}>Keep going</button></div>
            </div>}
      </aside>
    </div>
  );
}
