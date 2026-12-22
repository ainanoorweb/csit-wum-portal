'use client';
import { useActionState, useState } from 'react';
import { submitSheet, type ActionState } from '@/lib/teacher/actions.ts';
import { importMarks } from '@/lib/teacher/import.ts';
import { SubmitButton } from '@/components/SubmitButton.tsx';

export function SubmitSheet({ sectionId, ready }: { sectionId: string; ready: boolean }) {
  const [state, action] = useActionState<ActionState, FormData>(submitSheet, undefined);
  const [sure, setSure] = useState(false);
  return (
    <form action={action} className="grid gap-3">
      <input type="hidden" name="section_id" value={sectionId} />
      {!ready && <p className="text-sm text-danger">Fix the items marked ✗ first.</p>}
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={sure} onChange={(e) => setSure(e.target.checked)} className="mt-1 size-4 accent-blue" disabled={!ready} />
        I have checked the marks. After submitting I can&apos;t change them unless the HOD returns the sheet.</label>
      {state?.error && <p className="alert-error" role="alert">{state.error}</p>}
      {state?.ok && <p className="alert-ok" role="status">{state.ok}</p>}
      <SubmitButton busy="Submitting…" disabled={!ready || !sure} className="btn-primary">Submit marks for approval</SubmitButton>
    </form>
  );
}

export function ImportMarks({ sectionId }: { sectionId: string }) {
  const [state, action] = useActionState<ActionState, FormData>(importMarks, undefined);
  return (
    <form action={action} className="grid gap-2">
      <input type="hidden" name="section_id" value={sectionId} />
      <label className="label" htmlFor="file">Upload marks from Excel</label>
      <input id="file" name="file" type="file" required accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="text-sm file:mr-3 file:rounded-full file:border-0 file:bg-sunk file:px-3 file:py-1.5 file:font-semibold" />
      <small className="text-muted">Use the downloaded file. Empty cells are left as they are. Up to 1 MB.</small>
      {state?.error && <p className="alert-error whitespace-pre-line" role="alert">{state.error}</p>}
      {state?.ok && <p className="alert-ok" role="status">{state.ok}</p>}
      <SubmitButton busy="Checking…" className="btn-ghost">Upload and save</SubmitButton>
    </form>
  );
}
