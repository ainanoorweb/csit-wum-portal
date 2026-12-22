'use client';
import Link from 'next/link';
import { useActionState } from 'react';
import { signIn, type FormState } from '@/lib/auth/actions.ts';
import { SubmitButton } from '@/components/SubmitButton.tsx';

export function LoginForm({ next, notice }: { next?: string; notice?: string }) {
  const [state, action] = useActionState<FormState, FormData>(signIn, undefined);
  return (
    <form action={action} className="grid gap-5" noValidate>
      {notice && !state?.error && <p className="alert-ok" role="status">{notice}</p>}
      {state?.error && <p className="alert-error" role="alert">{state.error}</p>}
      <input type="hidden" name="next" value={next ?? ''} />
      <div className="field">
        <label className="label" htmlFor="email">University email</label>
        <input className="input" id="email" name="email" type="email" autoComplete="username" inputMode="email"
          required defaultValue={state?.email} aria-invalid={!!state?.error} />
      </div>
      <div className="field">
        <div className="flex items-baseline justify-between">
          <label className="label" htmlFor="password">Password</label>
          <Link href="/forgot-password" className="text-sm font-semibold text-blue-hover underline-offset-4 hover:underline">Forgot password?</Link>
        </div>
        <input className="input" id="password" name="password" type="password" autoComplete="current-password" required aria-invalid={!!state?.error} />
      </div>
      <SubmitButton busy="Signing in…">Sign in</SubmitButton>
    </form>
  );
}
