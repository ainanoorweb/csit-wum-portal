'use client';
import { useActionState, useMemo, useState } from 'react';
import { saveMarks, type ActionState } from '@/lib/teacher/actions.ts';
import { marksSoFar, gradeFor, type GradeRow } from '@/lib/calc/index.ts';
import { SubmitButton } from '@/components/SubmitButton.tsx';
import type { Assessment, Mark, Student } from '@/lib/teacher/summary.ts';

export function Gradebook({ assessments, roster, marks, grading, locked }: { assessments: Assessment[]; roster: Student[]; marks: Mark[]; grading: GradeRow[]; locked: boolean }) {
  const [state, action] = useActionState<ActionState, FormData>(saveMarks, undefined);
  const [editing, setEditing] = useState<string>('');
  const saved = useMemo(() => new Map(marks.map((m) => [`${m.assessment_id}|${m.reg_no}`, m.obtained])), [marks]);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const a = assessments.find((x) => x.assessment_id === editing);

  const start = (id: string) => {
    setEditing(id);
    setDraft(Object.fromEntries(roster.map((s) => [s.reg_no, saved.get(`${id}|${s.reg_no}`)?.toString() ?? ''])));
  };
  const value = (id: string, reg: string): number | null => {
    if (id === editing) { const t = draft[reg]?.trim(); return t ? Number(t) : null; }
    return saved.get(`${id}|${reg}`) ?? null;
  };
  const bad = (reg: string) => {
    if (!a) return false;
    const t = draft[reg]?.trim();
    if (!t) return false;
    const n = Number(t);
    return !Number.isFinite(n) || n < 0 || n > a.total_marks;
  };
  const rows = roster.map((s) => {
    const so = marksSoFar(assessments.map((x) => ({ total_marks: x.total_marks, weightage: x.weightage, obtained: value(x.assessment_id, s.reg_no) })));
    return { ...s, percent: so.percent, grade: so.percent == null ? null : gradeFor(so.percent, grading).grade };
  });
  const order = [...grading].sort((x, y) => y.min_percent - x.min_percent).map((g) => g.grade);
  const dist = order.map((g) => ({ g, n: rows.filter((r) => r.grade === g).length }));
  const maxN = Math.max(1, ...dist.map((d) => d.n));
  const changes = a ? roster.filter((s) => (draft[s.reg_no]?.trim() ? Number(draft[s.reg_no]) : null) !== (saved.get(`${a.assessment_id}|${s.reg_no}`) ?? null)) : [];
  const changesExisting = a ? changes.filter((s) => saved.has(`${a.assessment_id}|${s.reg_no}`)).length : 0;
  const anyBad = roster.some((s) => bad(s.reg_no));

  return (
    <div className="grid gap-6">
      {!locked && (
        <div className="card flex flex-wrap items-end gap-3">
          <label className="field min-w-60 flex-1">
            <span className="label">Enter or change marks for</span>
            <select className="input" value={editing} onChange={(e) => (e.target.value ? start(e.target.value) : setEditing(''))}>
              <option value="">Choose an assessment…</option>
              {assessments.map((x) => <option key={x.assessment_id} value={x.assessment_id}>{x.title} ({x.type}, out of {x.total_marks}){x.status === 'scheduled' ? ' · not published' : ''}</option>)}
            </select>
          </label>
          {a && <button type="button" className="btn-ghost" onClick={() => setEditing('')}>Cancel</button>}
        </div>
      )}

      <form action={action} className="grid gap-4">
        {a && <>
          <input type="hidden" name="assessment_id" value={a.assessment_id} />
          <input type="hidden" name="rows" value={JSON.stringify(changes.map((s) => ({ reg_no: s.reg_no, obtained: draft[s.reg_no]?.trim() ? Number(draft[s.reg_no]) : null })))} />
        </>}
        <div className="card overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead className="text-left text-muted">
              <tr className="border-b border-line">
                <th className="sticky left-0 z-10 bg-white px-4 py-3 font-semibold">Student</th>
                {assessments.map((x) => (
                  <th key={x.assessment_id} className={`px-2 py-3 text-right font-semibold whitespace-nowrap ${x.assessment_id === editing ? 'bg-yellow-tint text-ink' : ''}`}>
                    <span className="block">{x.title}</span><small className="font-normal">/{x.total_marks} · {x.weightage}%</small>
                  </th>
                ))}
                <th className="px-3 py-3 text-right font-semibold">So far</th><th className="px-4 py-3 text-right font-semibold">Grade</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((r) => (
                <tr key={r.reg_no}>
                  <td className="sticky left-0 z-10 bg-white px-4 py-2"><b className="block whitespace-nowrap">{r.name}</b><small className="text-muted tabular-nums">{r.reg_no}</small></td>
                  {assessments.map((x) => x.assessment_id === editing ? (
                    <td key={x.assessment_id} className="bg-yellow-tint px-2 py-1.5 text-right">
                      <input inputMode="decimal" aria-label={`${r.name}, ${x.title}`} value={draft[r.reg_no] ?? ''}
                        onChange={(e) => setDraft((d) => ({ ...d, [r.reg_no]: e.target.value }))}
                        className={`h-10 w-20 rounded-lg border-2 bg-white px-2 text-right tabular-nums ${bad(r.reg_no) ? 'border-danger' : 'border-ink/20'}`} />
                    </td>
                  ) : (
                    <td key={x.assessment_id} className="px-2 py-2 text-right tabular-nums">{value(x.assessment_id, r.reg_no) ?? <span className="text-muted">–</span>}</td>
                  ))}
                  <td className="px-3 py-2 text-right font-semibold tabular-nums">{r.percent == null ? '–' : `${Math.round(r.percent * 10) / 10}%`}</td>
                  <td className="px-4 py-2 text-right font-bold">{r.grade ?? '–'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {a && (
          <div className="card grid gap-3">
            <p className="text-sm">{changes.length} change{changes.length === 1 ? '' : 's'}. Leave a box empty for no mark. Marks can&apos;t be more than {a.total_marks}.</p>
            {changesExisting > 0 && (
              <div className="field"><label className="label" htmlFor="reason">Reason for changing {changesExisting} saved mark{changesExisting === 1 ? '' : 's'}</label>
                <input id="reason" name="reason" className="input" maxLength={500} required placeholder="e.g. Rechecked question 3" /></div>
            )}
            {anyBad && <p className="alert-error">Some marks are not valid numbers between 0 and {a.total_marks} (shown in red).</p>}
            {state?.error && <p className="alert-error" role="alert">{state.error}</p>}
            {state?.ok && <p className="alert-ok" role="status">{state.ok}</p>}
            <SubmitButton busy="Saving…" disabled={anyBad || !changes.length}>Save marks for {a.title}</SubmitButton>
          </div>
        )}
        {!a && state?.ok && <p className="alert-ok" role="status">{state.ok}</p>}
      </form>

      <div className="card">
        <h2 className="font-bold">Grade distribution (marks so far)</h2>
        <div className="mt-4 flex h-40 items-end gap-2" role="img" aria-label={dist.map((d) => `${d.g}: ${d.n}`).join(', ')}>
          {dist.map((d) => (
            <div key={d.g} className="flex flex-1 flex-col items-center gap-1">
              <small className="font-semibold tabular-nums">{d.n}</small>
              <div className="w-full rounded-t-lg bg-blue" style={{ height: `${(d.n / maxN) * 100}px`, minHeight: d.n ? 6 : 2, opacity: d.n ? 1 : 0.25 }} />
              <small className="text-muted">{d.g}</small>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
