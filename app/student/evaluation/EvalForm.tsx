'use client';
import { useActionState } from 'react';
import { submitEvaluation, type ActionState } from '@/lib/extras/actions.ts';
import { EVAL_QUESTIONS, EVAL_SCALE } from '@/lib/extras/questions.ts';
import { SubmitButton } from '@/components/SubmitButton.tsx';

export function EvalForm({ sectionId }: { sectionId: string }) {
  const [state, action] = useActionState<ActionState, FormData>(submitEvaluation, undefined);
  if (state?.ok) return <p className="alert-ok" role="status">{state.ok}</p>;
  return (
    <form action={action} className="grid gap-5">
      <input type="hidden" name="section_id" value={sectionId} />
      {EVAL_QUESTIONS.map((q, i) => (
        <fieldset key={i} className="grid gap-2">
          <legend className="mb-1 font-semibold">{i + 1}. {q}</legend>
          <div className="grid grid-cols-5 gap-1 sm:gap-2">
            {EVAL_SCALE.map((label, k) => (
              <label key={k} className="flex cursor-pointer flex-col items-center gap-1 rounded-xl border border-line px-1 py-2 text-center text-[11px] leading-tight has-[:checked]:border-blue has-[:checked]:bg-blue-tint sm:text-xs">
                <input type="radio" name={`q${i + 1}`} value={k + 1} required />{label}
              </label>
            ))}
          </div>
        </fieldset>
      ))}
      <label className="field"><span className="label">Anything else? <span className="font-normal text-muted">(optional; don&apos;t write your name)</span></span>
        <textarea name="comment" className="input min-h-20 py-3" maxLength={1000} /></label>
      {state?.error && <p className="alert-error" role="alert">{state.error}</p>}
      <SubmitButton busy="Saving…" className="btn-primary justify-self-start">Send anonymously</SubmitButton>
    </form>
  );
}
