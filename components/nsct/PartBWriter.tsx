'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { RUBRIC } from '@/lib/nsct/facts.ts';
import { savePartB } from '@/lib/nsct/actions.ts';

const fmt = (s: number) => `${String(Math.floor(Math.max(0, s) / 60)).padStart(2, '0')}:${String(Math.max(0, s) % 60).padStart(2, '0')}`;
const TOTAL = 30 * 60;

// Write a prompt against a 30-minute timer, then check it against the 5 marking parts.
export function PartBWriter({ scenario }: { scenario: string }) {
  const key = `nsct-partb-${scenario}`;
  const [text, setText] = useState('');
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  const [stage, setStage] = useState<'write' | 'check' | 'saved'>('write');
  const [checks, setChecks] = useState<boolean[]>(() => RUBRIC.flatMap((r) => r.checks.map(() => false)));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const stoppedAt = useRef<number | null>(null);

  // keep a draft on this device only, so a refresh doesn't lose it
  useEffect(() => { const d = localStorage.getItem(key); if (d) setText(d); }, [key]);
  useEffect(() => { if (stage === 'write') localStorage.setItem(key, text); }, [key, text, stage]);
  useEffect(() => { if (!startedAt || stage !== 'write') return; const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, [startedAt, stage]);

  const used = startedAt ? Math.floor(((stoppedAt.current ?? now) - startedAt) / 1000) : 0;
  const left = TOTAL - used;
  const words = useMemo(() => (text.trim() ? text.trim().split(/\s+/).length : 0), [text]);
  useEffect(() => { if (startedAt && left <= 0 && stage === 'write') toCheck(); }); // eslint-disable-line react-hooks/exhaustive-deps

  function toCheck() { stoppedAt.current = Date.now(); setStage('check'); }
  // each part's marks are shared equally by its check points
  const score = useMemo(() => {
    let k = 0, total = 0;
    for (const r of RUBRIC) { const per = r.marks / r.checks.length; for (let j = 0; j < r.checks.length; j++) if (checks[k + j]) total += per; k += r.checks.length; }
    return Math.round(total);
  }, [checks]);

  async function save() {
    setBusy(true); setError(null);
    const r = await savePartB({ scenario, prompt: text, checks, selfScore: score, seconds: Math.min(used, 7200) });
    setBusy(false);
    if ('error' in r && r.error) { setError(r.error); return; }
    localStorage.removeItem(key); setStage('saved');
  }

  if (stage === 'saved') return <div className="card grid gap-3"><p className="alert-ok">Saved. Your self-check score: <b>{score} / 100</b>.</p><p className="text-sm text-muted">Compare your prompt with the worked example on the Part B page, then try another scenario. Ask a teacher to read one of your prompts too.</p></div>;

  if (stage === 'check') {
    let k = 0;
    return (
      <div className="grid gap-4">
        <div className="card"><p className="text-sm text-muted">Time used: {fmt(used)} · {words} words {words < 300 ? '(shorter than the usual 300–600)' : words > 600 ? '(longer than the usual 300–600)' : ''}</p>
          <pre className="mt-3 max-h-64 overflow-auto whitespace-pre-wrap rounded-2xl bg-raised p-4 font-sans text-sm">{text}</pre></div>
        <div className="card grid gap-5">
          <h2 className="text-lg font-bold">Check your prompt honestly</h2>
          {RUBRIC.map((r) => (
            <fieldset key={r.key} className="grid gap-2">
              <legend className="mb-1 flex w-full justify-between font-semibold"><span>{r.label}</span><span className="text-muted">{r.marks} marks</span></legend>
              {r.checks.map((c) => { const idx = k++; return (
                <label key={idx} className="flex cursor-pointer items-start gap-3 rounded-xl border border-line p-3 text-sm hover:bg-raised">
                  <input type="checkbox" className="mt-0.5 size-5 accent-[var(--color-blue)]" checked={checks[idx]} onChange={(e) => setChecks((xs) => xs.map((x, j) => (j === idx ? e.target.checked : x)))} />
                  <span>{c}</span></label>); })}
            </fieldset>
          ))}
          <p className="text-lg">Self-check score: <b className="font-display text-3xl">{score}</b> / 100</p>
          <p className="text-xs text-muted">This is a guide only. The real test is marked by HEC.</p>
          {error && <p className="alert-error">{error}</p>}
          <div className="flex flex-wrap gap-2"><button className="btn-primary" disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save attempt'}</button>
            <button className="btn-ghost" onClick={() => { stoppedAt.current = null; setStage('write'); }}>Back to writing</button></div>
        </div>
      </div>
    );
  }

  return (
    <div className="card grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className={`rounded-full px-4 py-1.5 font-display text-2xl tabular-nums ${startedAt && left < 300 ? 'bg-danger text-white' : 'bg-ink text-white'}`}>{fmt(startedAt ? left : TOTAL)}</span>
        <span className="text-sm text-muted">{words} words · aim for 300–600</span>
      </div>
      {!startedAt && <p className="rounded-2xl bg-yellow-tint p-3 text-sm">The timer starts when you start typing. No internet or AI tools in the real test, so don't use them here either.</p>}
      <label className="field"><span className="label">Your prompt for an AI assistant</span>
        <textarea className="input min-h-[22rem] py-3 leading-relaxed" value={text} maxLength={12000}
          onChange={(e) => { if (!startedAt) setStartedAt(Date.now()); setText(e.target.value); }}
          placeholder={'Role: You are …\nContext: …\nTask: …\nConstraints: …\nOutput: …'} /></label>
      <div className="flex flex-wrap gap-2"><button className="btn-primary" disabled={!text.trim()} onClick={toCheck}>I'm done: check my prompt</button></div>
    </div>
  );
}
