'use client';
import { useActionState } from 'react';
import { sendAlerts, type ActionState } from '@/lib/extras/actions.ts';
import { SubmitButton } from '@/components/SubmitButton.tsx';

export function SendAlerts({ disabled, count }: { disabled: boolean; count: number }) {
  const [state, run] = useActionState<ActionState, FormData>(sendAlerts, undefined);
  return (
    <form action={run} onSubmit={(e) => { if (!confirm(`Send ${count} email${count === 1 ? '' : 's'} now?`)) e.preventDefault(); }} className="grid gap-2">
      {state?.error && <p className="alert-error" role="alert">{state.error}</p>}
      {state?.ok && <p className="alert-ok" role="status">{state.ok}</p>}
      <SubmitButton busy="Sending…" disabled={disabled} className="btn-primary justify-self-start">Send waiting alerts now</SubmitButton>
    </form>
  );
}
