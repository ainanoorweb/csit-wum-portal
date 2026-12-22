'use client';
import Link from 'next/link';
import { useActionState } from 'react';
import { requestReset, type FormState } from '@/lib/auth/actions.ts';
import { SubmitButton } from '@/components/SubmitButton.tsx';

export function ForgotForm() {
  const [state, action] = useActionState<FormState, FormData>(requestReset, undefined);
  if (state?.ok) return (
    <div className="grid gap-5">
      <p className="alert-ok" role="status">{state.ok}</p>
      <Link href="/login" className="btn-ghost">Back to sign in</Link>
    </div>
  );
  return (
    <form action={action} className="grid gap-5" noValidate>
      {state?.error && <p className="alert-error" role="alert">{state.error}</p>}
      <div className="field">
        <label className="label" htmlFor="email">University email</label>
        <input className="input" id="email" name="email" type="email" autoComplete="username" inputMode="email" required defaultValue={state?.email} />
      </div>
      <SubmitButton busy="Sending…">Send reset link</SubmitButton>
      <Link href="/login" className="text-center text-sm font-semibold text-blue-hover underline-offset-4 hover:underline">Back to sign in</Link>
    </form>
  );
}
