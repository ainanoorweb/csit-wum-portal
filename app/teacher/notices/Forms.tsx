'use client';
import { useActionState, useEffect, useRef } from 'react';
import { postNotice, addMaterial, deleteNotice, deleteMaterial, type ActionState } from '@/lib/teacher/actions.ts';
import { SubmitButton } from '@/components/SubmitButton.tsx';
import { useUpload, useFileRef, FileInput, Msg as FileMsg } from '@/components/FilePicker.tsx';
import { startMaterial, finishMaterial } from '@/lib/files/actions.ts';

function useResetOnOk(state: ActionState) {
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state?.ok) ref.current?.reset(); }, [state]);
  return ref;
}
const Msg = ({ s }: { s: ActionState }) => <>{s?.error && <p className="alert-error" role="alert">{s.error}</p>}{s?.ok && <p className="alert-ok" role="status">{s.ok}</p>}</>;

export function NoticeForm({ sectionId }: { sectionId: string }) {
  const [state, action] = useActionState<ActionState, FormData>(postNotice, undefined);
  const ref = useResetOnOk(state);
  return (
    <form ref={ref} action={action} className="grid gap-3">
      <input type="hidden" name="section_id" value={sectionId} />
      <label className="field"><span className="label">Title</span><input name="title" className="input" required maxLength={120} placeholder="e.g. Quiz moved to Monday" /></label>
      <label className="field"><span className="label">Message</span><textarea name="message" className="input min-h-24 py-3" required maxLength={2000} /></label>
      <Msg s={state} />
      <SubmitButton busy="Posting…" className="btn-primary justify-self-start">Post to class</SubmitButton>
    </form>
  );
}

export function MaterialForm({ sectionId }: { sectionId: string }) {
  const [state, action] = useActionState<ActionState, FormData>(addMaterial, undefined);
  const ref = useResetOnOk(state);
  const file = useFileRef();
  const { busy, msg, upload } = useUpload();
  // With a file: upload it (the type comes from the file). Without: save the topic and optional link.
  return (
    <form ref={ref} action={action} className="grid gap-3 sm:grid-cols-4" onSubmit={async (e) => {
      const f = file.current?.files?.[0];
      if (!f) return;
      e.preventDefault();
      const form = new FormData(e.currentTarget);
      const ok = await upload(f, (x) => startMaterial(sectionId, x.name, x.size),
        (path, x) => finishMaterial(sectionId, path, x.name, Number(form.get('week')), String(form.get('title') ?? '')));
      if (ok) ref.current?.reset();
    }}>
      <input type="hidden" name="section_id" value={sectionId} />
      <label className="field"><span className="label">Week</span><input name="week" type="number" min={1} max={20} className="input" required /></label>
      <label className="field sm:col-span-2"><span className="label">Topic</span><input name="title" className="input" required maxLength={120} /></label>
      <label className="field"><span className="label">Type</span><select name="type" className="input">{['Slides', 'PDF', 'Video', 'Link'].map((t) => <option key={t}>{t}</option>)}</select></label>
      <div className="field sm:col-span-4"><span className="label">File <span className="font-normal text-muted">(optional; the type is taken from the file)</span></span><FileInput inputRef={file} /></div>
      <label className="field sm:col-span-4"><span className="label">Or a link <span className="font-normal text-muted">(optional, https://)</span></span><input name="link" type="url" className="input" pattern="https://.*" placeholder="https://" /></label>
      <div className="grid gap-2 sm:col-span-4"><Msg s={state} /><FileMsg m={msg} />
        {busy ? <button type="button" disabled className="btn-primary justify-self-start">{busy}</button> : <SubmitButton busy="Adding…" className="btn-primary justify-self-start">Add material</SubmitButton>}</div>
    </form>
  );
}

export function DeleteButton({ kind, id, label }: { kind: 'notice' | 'material'; id: string; label: string }) {
  const [state, action] = useActionState<ActionState, FormData>(kind === 'notice' ? deleteNotice : deleteMaterial, undefined);
  return (
    <form action={action} onSubmit={(e) => { if (!confirm(`Delete "${label}"?`)) e.preventDefault(); }} className="inline">
      <input type="hidden" name="id" value={id} />
      <SubmitButton busy="…" className="text-sm font-semibold text-danger hover:underline">Delete</SubmitButton>
      {state?.error && <span className="ml-2 text-sm text-danger">{state.error}</span>}
    </form>
  );
}
