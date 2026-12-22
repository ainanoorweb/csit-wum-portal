'use client';
import { useActionState, useState } from 'react';
import { decideSheet, type ActionState } from '@/lib/admin/actions.ts';
import { SubmitButton } from '@/components/SubmitButton.tsx';

export function Decide({ sectionId }: { sectionId: string }) {
  const [state, action] = useActionState<ActionState, FormData>(decideSheet, undefined);
  const [decision, setDecision] = useState<'approved' | 'returned'>('approved');
  return (
    <form action={action} className="card grid gap-3 ring-4 ring-yellow">
      <h2 className="font-bold">Your decision</h2>
      <input type="hidden" name="section_id" value={sectionId} />
      <div className="flex flex-wrap gap-2">
        {([['approved', 'Approve and lock'], ['returned', 'Return to teacher']] as const).map(([v, l]) => (
          <label key={v} className={`cursor-pointer rounded-full border-2 px-4 py-2 text-sm font-semibold ${decision === v ? 'border-ink bg-yellow' : 'border-ink/15 bg-white'}`}>
            <input type="radio" name="decision" value={v} checked={decision === v} onChange={() => setDecision(v)} className="sr-only" />{l}
          </label>
        ))}
      </div>
      <label className="field"><span className="label">{decision === 'returned' ? 'What should the teacher fix?' : 'Note (optional)'}</span>
        <textarea name="note" className="input min-h-20 py-3" maxLength={500} required={decision === 'returned'} /></label>
      {decision === 'approved' && <p className="text-sm text-muted">Approved marks are final. Nobody can change them afterwards, including you.</p>}
      {state?.error && <p className="alert-error" role="alert">{state.error}</p>}
      {state?.ok && <p className="alert-ok" role="status">{state.ok}</p>}
      <SubmitButton busy="Saving…" className="btn-primary justify-self-start">{decision === 'approved' ? 'Approve' : 'Return'}</SubmitButton>
    </form>
  );
}
