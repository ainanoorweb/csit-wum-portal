'use client';
import { useActionState, useEffect, useRef } from 'react';
import { useFormStatus } from 'react-dom';
import { decideProposal, addMilestone, reviewMilestone, type ActionState } from '@/lib/extras/actions.ts';
import { SubmitButton } from '@/components/SubmitButton.tsx';

const Msg = ({ s }: { s: ActionState }) => <>{s?.error && <p className="alert-error" role="alert">{s.error}</p>}{s?.ok && <p className="alert-ok" role="status">{s.ok}</p>}</>;

// Approve / Return: the pressed button sets a hidden field, so the server always gets the choice.
function Decide({ action, idName, id }: { action: (p: ActionState, f: FormData) => Promise<ActionState>; idName: string; id: number }) {
  const [state, run] = useActionState<ActionState, FormData>(action, undefined);
  const decision = useRef<HTMLInputElement>(null);
  if (state?.ok) return <Msg s={state} />;
  return (
    <form action={run} className="grid gap-2">
      <input type="hidden" name={idName} value={id} />
      <input type="hidden" name="decision" ref={decision} defaultValue="approved" />
      <label className="field"><span className="label">Note to the group <span className="font-normal text-muted">(needed when returning)</span></span>
        <textarea name="note" className="input min-h-16 py-2" maxLength={1000} /></label>
      <Msg s={state} />
      <Buttons set={(v) => { if (decision.current) decision.current.value = v; }} />
    </form>
  );
}
function Buttons({ set }: { set: (v: string) => void }) {
  const { pending } = useFormStatus();
  return (
    <div className="flex flex-wrap gap-2">
      <button type="submit" disabled={pending} onClick={() => set('approved')} className="btn-primary">Approve</button>
      <button type="submit" disabled={pending} onClick={() => set('returned')} className="btn-ghost text-danger">Return with note</button>
    </div>
  );
}

export const DecideProposal = ({ groupId }: { groupId: number }) => <Decide action={decideProposal} idName="group_id" id={groupId} />;
export const ReviewMilestone = ({ milestoneId }: { milestoneId: number }) => <Decide action={reviewMilestone} idName="milestone_id" id={milestoneId} />;

export function AddMilestone({ groupId }: { groupId: number }) {
  const [state, run] = useActionState<ActionState, FormData>(addMilestone, undefined);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state?.ok) form.current?.reset(); }, [state]);
  return (
    <form ref={form} action={run} className="grid gap-3 sm:grid-cols-3">
      <input type="hidden" name="group_id" value={groupId} />
      <label className="field sm:col-span-2"><span className="label">Title</span><input name="title" className="input" required maxLength={120} placeholder="e.g. Literature review" /></label>
      <label className="field"><span className="label">Due date</span><input name="due_date" type="date" className="input" required /></label>
      <div className="grid gap-2 sm:col-span-3"><Msg s={state} /><SubmitButton busy="Adding…" className="btn-primary justify-self-start">Add milestone</SubmitButton></div>
    </form>
  );
}
