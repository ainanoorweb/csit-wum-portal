'use client';
import { useActionState, useEffect, useRef } from 'react';
import { createAssessment, updateAssessment, advanceAssessment, deleteAssessment, type ActionState } from '@/lib/teacher/actions.ts';
import { SubmitButton } from '@/components/SubmitButton.tsx';
import type { Assessment } from '@/lib/teacher/summary.ts';

export function AssessmentForm({ sectionId, a }: { sectionId: string; a?: Assessment }) {
  const [state, action] = useActionState<ActionState, FormData>(a ? updateAssessment : createAssessment, undefined);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state?.ok && !a) ref.current?.reset(); }, [state, a]);
  const id = a?.assessment_id ?? 'new';
  return (
    <form ref={ref} action={action} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
      <input type="hidden" name="section_id" value={sectionId} />
      {a && <input type="hidden" name="assessment_id" value={a.assessment_id} />}
      <label className="field lg:col-span-1"><span className="label">Type</span>
        <select name="type" className="input" defaultValue={a?.type ?? 'Quiz'} id={`type-${id}`}>{['Quiz', 'Assignment', 'Mid', 'Final', 'Lab'].map((t) => <option key={t}>{t}</option>)}</select></label>
      <label className="field lg:col-span-2"><span className="label">Title</span><input name="title" className="input" required maxLength={120} defaultValue={a?.title} placeholder="e.g. Quiz 4" /></label>
      <label className="field"><span className="label">Out of</span><input name="total_marks" type="number" min="0.5" max="1000" step="0.5" className="input" required defaultValue={a?.total_marks} /></label>
      <label className="field"><span className="label">Weight %</span><input name="weightage" type="number" min="0.5" max="100" step="0.5" className="input" required defaultValue={a?.weightage} /></label>
      <label className="field"><span className="label">Due date</span><input name="due_date" type="date" className="input" required defaultValue={a?.due_date} /></label>
      <div className="grid gap-2 sm:col-span-2 lg:col-span-6">
        {state?.error && <p className="alert-error" role="alert">{state.error}</p>}
        {state?.ok && <p className="alert-ok" role="status">{state.ok}</p>}
        <SubmitButton busy="Saving…" className="btn-primary justify-self-start">{a ? 'Save changes' : 'Add assessment'}</SubmitButton>
      </div>
    </form>
  );
}

export function AssessmentButtons({ a, hasMarks }: { a: Assessment; hasMarks: boolean }) {
  const [s1, advance] = useActionState<ActionState, FormData>(advanceAssessment, undefined);
  const [s2, remove] = useActionState<ActionState, FormData>(deleteAssessment, undefined);
  const msg = s1?.error ?? s2?.error;
  return (
    <div className="flex flex-col items-end gap-2">
      <div className="flex flex-wrap gap-2">
        {a.status !== 'graded' && (
          <form action={advance}><input type="hidden" name="assessment_id" value={a.assessment_id} /><input type="hidden" name="from" value={a.status} />
            <SubmitButton busy="…" className="btn-ghost px-4 py-2 text-sm">{a.status === 'scheduled' ? 'Publish' : 'Mark as graded'}</SubmitButton></form>
        )}
        {!hasMarks && (
          <form action={remove} onSubmit={(e) => { if (!confirm(`Delete "${a.title}"?`)) e.preventDefault(); }}>
            <input type="hidden" name="assessment_id" value={a.assessment_id} />
            <SubmitButton busy="…" className="btn-ghost px-4 py-2 text-sm text-danger">Delete</SubmitButton></form>
        )}
      </div>
      {msg && <p className="text-sm text-danger" role="alert">{msg}</p>}
    </div>
  );
}
