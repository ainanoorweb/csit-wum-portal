import { EVAL_QUESTIONS, EVAL_MIN_RESPONSES } from '@/lib/extras/questions.ts';
import { Empty } from '@/components/PortalShell.tsx';

export type EvalRow = { section_id: string; responses: number; q1: number | null; q2: number | null; q3: number | null; q4: number | null; q5: number | null; comments: string[] | null };
type Cls = { section_id: string; title: string; class_name: string; teacher?: string; size: number };

const bar = (v: number | null) => v == null ? <span className="text-muted">-</span> : (
  <span className="flex items-center gap-2"><span className="h-2 w-20 overflow-hidden rounded-full bg-sunk sm:w-28"><span className="block h-full rounded-full bg-blue" style={{ width: `${(Number(v) / 5) * 100}%` }} /></span><b className="tabular-nums">{Number(v).toFixed(2)}</b></span>
);

export function EvalResults({ classes, rows }: { classes: Cls[]; rows: EvalRow[] }) {
  if (!classes.length) return <Empty>No classes this term.</Empty>;
  return (
    <ul className="grid gap-4">
      {classes.map((c) => {
        const r = rows.find((x) => x.section_id === c.section_id);
        const n = r?.responses ?? 0;
        return (
          <li key={c.section_id} className="card">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div><b className="text-lg">{c.title}</b><p className="text-sm text-muted">{c.class_name}{c.teacher ? ` · ${c.teacher}` : ''}</p></div>
              <span className="text-sm"><b className="tabular-nums">{n}</b> of {c.size} answered</span>
            </div>
            {n < EVAL_MIN_RESPONSES ? (
              <p className="mt-3 text-sm text-muted">Results show once at least {EVAL_MIN_RESPONSES} students have answered, so no one can be identified.</p>
            ) : (
              <>
                <dl className="mt-4 grid gap-2 text-sm">
                  {EVAL_QUESTIONS.map((q, i) => (
                    <div key={i} className="grid items-center gap-1 sm:grid-cols-[1fr_auto]"><dt>{q}</dt><dd>{bar(r![`q${i + 1}` as 'q1'])}</dd></div>
                  ))}
                </dl>
                <p className="mt-1 text-xs text-muted">Average out of 5 (5 = strongly agree).</p>
                {!!r!.comments?.length && (
                  <details className="mt-3"><summary className="cursor-pointer text-sm font-semibold">Comments ({r!.comments.length})</summary>
                    <ul className="mt-2 grid gap-2 text-sm">{r!.comments.map((t, i) => <li key={i} className="rounded-xl bg-raised px-3 py-2">{t}</li>)}</ul></details>
                )}
              </>
            )}
          </li>
        );
      })}
    </ul>
  );
}
