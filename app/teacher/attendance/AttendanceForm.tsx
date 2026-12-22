'use client';
import { useActionState, useState } from 'react';
import { useRouter } from 'next/navigation';
import { saveAttendance, type ActionState } from '@/lib/teacher/actions.ts';
import { SubmitButton } from '@/components/SubmitButton.tsx';

type S = 'P' | 'A' | 'L';
const LABEL: Record<S, string> = { P: 'Present', A: 'Absent', L: 'Leave' };
const ON: Record<S, string> = { P: 'bg-ok text-white border-ok', A: 'bg-danger text-white border-danger', L: 'bg-yellow text-ink border-ink' };

export function AttendanceForm({ sectionId, title, date, today, isSaved, isClassDay, students }: {
  sectionId: string; title: string; date: string; today: string; isSaved: boolean; isClassDay: boolean;
  students: { reg_no: string; name: string; status: S }[];
}) {
  const router = useRouter();
  const [state, action] = useActionState<ActionState, FormData>(saveAttendance, undefined);
  const [marks, setMarks] = useState<Record<string, S>>(() => Object.fromEntries(students.map((s) => [s.reg_no, s.status])));
  const changed = students.filter((s) => marks[s.reg_no] !== s.status).length;
  const count = (k: S) => Object.values(marks).filter((v) => v === k).length;
  const set = (reg: string, v: S) => setMarks((m) => ({ ...m, [reg]: m[reg] === v ? 'P' : v }));

  return (
    <form action={action} className="card grid gap-4 p-0">
      <input type="hidden" name="section_id" value={sectionId} />
      <input type="hidden" name="rows" value={JSON.stringify(students.map((s) => ({ reg_no: s.reg_no, status: marks[s.reg_no] })))} />
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-line px-5 pt-5 pb-4">
        <div><h2 className="font-bold">{title}</h2>
          <p className="text-sm text-muted">{isSaved ? 'Already saved. Changes need a reason.' : 'Not saved yet.'}{!isClassDay && ' This is not one of the class days in the timetable.'}</p></div>
        <label className="text-sm font-semibold">Date
          <input type="date" name="date" defaultValue={date} max={today} className="input mt-1 h-11"
            onChange={(e) => e.target.value && router.push(`/teacher/attendance?class=${encodeURIComponent(sectionId)}&date=${e.target.value}`)} />
        </label>
      </div>
      <p className="px-5 text-sm" aria-live="polite"><b className="text-ok">{count('P')} present</b> · <b className="text-danger">{count('A')} absent</b> · <b>{count('L')} leave</b></p>
      <ul className="divide-y divide-line">
        {students.map((s) => (
          <li key={s.reg_no} className="flex flex-wrap items-center justify-between gap-3 px-5 py-2.5">
            <span className="min-w-0"><b className="block">{s.name}</b><small className="text-muted tabular-nums">{s.reg_no}</small></span>
            <span className="flex gap-1.5" role="group" aria-label={`${s.name}: ${LABEL[marks[s.reg_no]]}`}>
              {(['P', 'A', 'L'] as S[]).map((k) => (
                <button key={k} type="button" aria-pressed={marks[s.reg_no] === k} title={LABEL[k]}
                  onClick={() => (k === 'P' ? setMarks((m) => ({ ...m, [s.reg_no]: 'P' })) : set(s.reg_no, k))}
                  className={`size-11 rounded-xl border-2 font-bold transition ${marks[s.reg_no] === k ? ON[k] : 'border-ink/15 bg-white text-muted hover:border-ink/40'}`}>{k}</button>
              ))}
            </span>
          </li>
        ))}
      </ul>
      <div className="grid gap-3 border-t border-line px-5 pt-4 pb-5">
        {isSaved && (
          <div className="field">
            <label className="label" htmlFor="reason">Reason for the change {changed ? `(${changed} changed)` : ''}</label>
            <input id="reason" name="reason" className="input" maxLength={500} required={changed > 0} placeholder="e.g. Student was marked absent by mistake" />
          </div>
        )}
        {state?.error && <p className="alert-error" role="alert">{state.error}</p>}
        {state?.ok && <p className="alert-ok" role="status">{state.ok}</p>}
        <SubmitButton busy="Saving…">{isSaved ? 'Save changes' : 'Save attendance'}</SubmitButton>
      </div>
    </form>
  );
}
