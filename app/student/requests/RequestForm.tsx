'use client';
import { useActionState, useState, useEffect, useRef } from 'react';
import { makeRequest, type RequestState } from '@/lib/student/requests.ts';
import { SubmitButton } from '@/components/SubmitButton.tsx';

const LABEL = { leave: 'Leave', certificate: 'Certificate', complaint: 'Complaint', recheck: 'Result recheck' } as const;
const HELP = {
  leave: 'Dates and reason, e.g. "Leave from 5 to 7 January for a family wedding."',
  certificate: 'Which certificate and why, e.g. "Enrolment certificate for a scholarship."',
  complaint: 'What happened and when.',
  recheck: 'Which assessment, and why you think it should be rechecked.',
} as const;

export function RequestForm({ courses }: { courses: { id: string; title: string }[] }) {
  const [state, action] = useActionState<RequestState, FormData>(makeRequest, undefined);
  const [type, setType] = useState<keyof typeof LABEL>('leave');
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state?.ok) formRef.current?.reset(); }, [state]);
  return (
    <form ref={formRef} action={action} className="card grid gap-4">
      {state?.error && <p className="alert-error" role="alert">{state.error}</p>}
      {state?.ok && <p className="alert-ok" role="status">{state.ok}</p>}
      <fieldset>
        <legend className="label mb-2">What is it for?</legend>
        <div className="flex flex-wrap gap-2">
          {(Object.keys(LABEL) as (keyof typeof LABEL)[]).map((k) => (
            <label key={k} className={`cursor-pointer rounded-full border-2 px-4 py-2 text-sm font-semibold ${type === k ? 'border-ink bg-yellow' : 'border-ink/15 bg-white'}`}>
              <input type="radio" name="type" value={k} checked={type === k} onChange={() => setType(k)} className="sr-only" />{LABEL[k]}
            </label>
          ))}
        </div>
      </fieldset>
      {(type === 'recheck' || type === 'leave') && (
        <div className="field">
          <label className="label" htmlFor="section_id">Course {type === 'leave' && <span className="font-normal text-muted">(optional)</span>}</label>
          <select id="section_id" name="section_id" className="input" required={type === 'recheck'} defaultValue="">
            <option value="">{type === 'leave' ? 'All classes' : 'Choose a course'}</option>
            {courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
          </select>
        </div>
      )}
      <div className="field">
        <label className="label" htmlFor="details">Details</label>
        <textarea id="details" name="details" className="input min-h-28 py-3" maxLength={2000} required placeholder={HELP[type]} />
      </div>
      <SubmitButton busy="Sending…">Send request</SubmitButton>
    </form>
  );
}
