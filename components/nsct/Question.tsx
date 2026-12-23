import { Rich } from './Rich.tsx';
import { LEVELS, skillLabel } from '@/lib/nsct/facts.ts';
import type { PublicItem } from '@/lib/nsct/actions.ts';

export const LETTERS = ['A', 'B', 'C', 'D'] as const;
const optOf = (q: PublicItem, l: string) => q[l.toLowerCase() as 'a' | 'b' | 'c' | 'd'];

// the question, its code and 4 options; after an answer, the right and wrong options are coloured
export function Question({ q, picked, onPick, answer, disabled, topic }: {
  q: PublicItem; picked: string | null; onPick: (l: string) => void; answer?: string | null; disabled?: boolean; topic?: string;
}) {
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-1.5 text-xs">
        {topic && <span className="rounded-full bg-blue-tint px-2.5 py-0.5 font-semibold text-blue-deep">{topic}</span>}
        <span className="rounded-full bg-sunk px-2.5 py-0.5 font-semibold text-muted">{LEVELS[q.difficulty]}</span>
        <span className="rounded-full bg-sunk px-2.5 py-0.5 font-semibold text-muted">{skillLabel(q.skill)}</span>
      </div>
      <p className="whitespace-pre-line text-lg font-semibold leading-snug"><Rich text={q.stem} /></p>
      {q.code && <pre className="overflow-x-auto rounded-2xl bg-navy px-4 py-3 font-mono text-[13px] leading-relaxed text-white"><code>{q.code}</code></pre>}
      <div className="grid gap-2" role="radiogroup" aria-label="Options">
        {LETTERS.map((l) => {
          const isPicked = picked === l, isRight = answer === l, isWrong = !!answer && isPicked && !isRight;
          const cls = isRight ? 'border-ok bg-ok-tint' : isWrong ? 'border-danger bg-danger-tint' : isPicked ? 'border-blue bg-blue-tint' : 'border-ink/12 bg-white hover:border-ink/35';
          return (
            <button key={l} type="button" role="radio" aria-checked={isPicked} disabled={disabled} onClick={() => onPick(l)}
              className={`flex min-h-12 items-start gap-3 rounded-2xl border-2 px-4 py-3 text-left transition active:scale-[0.99] disabled:cursor-default ${cls}`}>
              <span className={`grid size-7 shrink-0 place-items-center rounded-full text-sm font-bold ${isRight ? 'bg-ok text-white' : isWrong ? 'bg-danger text-white' : isPicked ? 'bg-blue text-white' : 'bg-sunk'}`}>{l}</span>
              <span className="pt-0.5"><Rich text={optOf(q, l)} /></span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
