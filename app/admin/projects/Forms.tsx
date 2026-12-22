'use client';
import { useActionState, useEffect, useRef } from 'react';
import { createGroup, updateGroup, type ActionState } from '@/lib/extras/actions.ts';
import { SubmitButton } from '@/components/SubmitButton.tsx';

type T = { employee_id: string; name: string };
const Msg = ({ s }: { s: ActionState }) => <>{s?.error && <p className="alert-error" role="alert">{s.error}</p>}{s?.ok && <p className="alert-ok" role="status">{s.ok}</p>}</>;

export function CreateGroup({ teachers }: { teachers: T[] }) {
  const [state, run] = useActionState<ActionState, FormData>(createGroup, undefined);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state?.ok) form.current?.reset(); }, [state]);
  return (
    <form ref={form} action={run} className="grid gap-3 sm:grid-cols-2">
      <label className="field"><span className="label">Working title</span><input name="title" className="input" required maxLength={200} /></label>
      <label className="field"><span className="label">Supervisor</span><select name="supervisor_id" className="input" required defaultValue=""><option value="" disabled>Choose…</option>{teachers.map((t) => <option key={t.employee_id} value={t.employee_id}>{t.name}</option>)}</select></label>
      <label className="field sm:col-span-2"><span className="label">Students <span className="font-normal text-muted">(1 to 4 registration numbers, separated by commas)</span></span>
        <input name="members" className="input" required placeholder="BSCS-F24-001, BSCS-F24-002" /></label>
      <div className="grid gap-2 sm:col-span-2"><Msg s={state} /><SubmitButton busy="Creating…" className="btn-primary justify-self-start">Create group</SubmitButton></div>
    </form>
  );
}

export function GroupChange({ groupId, what, label, regNo, title, teachers, current }: { groupId: number; what: 'complete' | 'reopen' | 'remove' | 'add' | 'supervisor'; label: string; regNo?: string; title?: string; teachers?: T[]; current?: string }) {
  const [state, run] = useActionState<ActionState, FormData>(updateGroup, undefined);
  const confirmText = what === 'complete' ? 'Mark this project completed? It moves to the archive and students can no longer upload.' : what === 'remove' ? `Remove ${regNo} from this group?` : null;
  return (
    <form action={run} onSubmit={(e) => { if (confirmText && !confirm(confirmText)) e.preventDefault(); }} className={what === 'add' || what === 'supervisor' ? 'grid gap-2' : 'inline-flex flex-col items-end gap-1'}>
      <input type="hidden" name="group_id" value={groupId} />
      <input type="hidden" name="what" value={what} />
      {regNo && <input type="hidden" name="reg_no" value={regNo} />}
      {what === 'add' && <label className="field"><span className="label">Registration number</span><input name="reg_no" className="input" required placeholder="BSCS-F24-003" /></label>}
      {what === 'supervisor' && <label className="field"><span className="label">Supervisor</span><select name="supervisor_id" className="input" defaultValue={current}>{teachers!.map((t) => <option key={t.employee_id} value={t.employee_id}>{t.name}</option>)}</select></label>}
      <SubmitButton busy="…" className={what === 'remove' ? 'grid size-6 place-items-center rounded-full text-muted hover:bg-danger-tint hover:text-danger' : what === 'complete' || what === 'reopen' ? 'btn-ghost' : 'btn-primary justify-self-start'}>
        {what === 'remove' ? <span aria-label={title}>{label}</span> : label}</SubmitButton>
      {state?.error && <span className="text-sm text-danger" role="alert">{state.error}</span>}
      {state?.ok && what !== 'remove' && <span className="text-sm text-ok" role="status">{state.ok}</span>}
    </form>
  );
}
