'use client';
import { useActionState } from 'react';
import { setNewPassword, type FormState } from '@/lib/auth/actions.ts';
import { SubmitButton } from '@/components/SubmitButton.tsx';
import { MIN_PASSWORD } from '@/lib/auth/validate.ts';

export function ResetForm() {
  const [state, action] = useActionState<FormState, FormData>(setNewPassword, undefined);
  return (
    <form action={action} className="grid gap-5" noValidate>
      {state?.error && <p className="alert-error" role="alert">{state.error}</p>}
      <div className="field">
        <label className="label" htmlFor="password">New password</label>
        <input className="input" id="password" name="password" type="password" autoComplete="new-password" minLength={MIN_PASSWORD} required aria-describedby="pw-help" />
        <p id="pw-help" className="text-sm text-muted">At least {MIN_PASSWORD} characters, with a letter and a number.</p>
      </div>
      <div className="field">
        <label className="label" htmlFor="confirm">Type it again</label>
        <input className="input" id="confirm" name="confirm" type="password" autoComplete="new-password" required />
      </div>
      <SubmitButton busy="Saving…">Save new password</SubmitButton>
    </form>
  );
}
