'use client';
import { useActionState, useRef } from 'react';
import { useFormStatus } from 'react-dom';
import { decideRequest, type ActionState } from '@/lib/admin/actions.ts';

// Which button was pressed goes in a hidden field, so the server action always receives it.
function Buttons({ set }: { set: (v: string) => void }) {
  const { pending } = useFormStatus();
  return (
    <div className="flex flex-wrap gap-2">
      <button type="submit" disabled={pending} onClick={() => set('approved')} className="btn-primary">Approve</button>
      <button type="submit" disabled={pending} onClick={() => set('declined')} className="btn-ghost text-danger">Decline</button>
    </div>
  );
}

export function DecideRequest({ id }: { id: number }) {
  const [state, action] = useActionState<ActionState, FormData>(decideRequest, undefined);
  const status = useRef<HTMLInputElement>(null);
  return (
    <form action={action} className="grid gap-3">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="status" ref={status} defaultValue="approved" />
      <label className="field"><span className="label">Reply to the student <span className="font-normal text-muted">(needed when declining)</span></span>
        <textarea name="reply" className="input min-h-20 py-3" maxLength={1000} /></label>
      {state?.error && <p className="alert-error" role="alert">{state.error}</p>}
      {state?.ok && <p className="alert-ok" role="status">{state.ok}</p>}
      <Buttons set={(v) => { if (status.current) status.current.value = v; }} />
    </form>
  );
}
