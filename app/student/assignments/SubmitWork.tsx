'use client';
import { useUpload, useFileRef, FileInput, Msg } from '@/components/FilePicker.tsx';
import { startSubmission, finishSubmission } from '@/lib/files/actions.ts';

export function SubmitWork({ assessmentId, replacing }: { assessmentId: string; replacing: boolean }) {
  const { busy, msg, upload } = useUpload();
  const ref = useFileRef();
  return (
    <form className="grid gap-2" onSubmit={async (e) => {
      e.preventDefault();
      const ok = await upload(ref.current?.files?.[0],
        (f) => startSubmission(assessmentId, f.name, f.size),
        (path, f) => finishSubmission(assessmentId, path, f.name));
      if (ok && ref.current) ref.current.value = '';
    }}>
      <div className="flex flex-wrap items-start gap-3">
        <FileInput inputRef={ref} required />
        <button type="submit" disabled={!!busy} className={replacing ? 'btn-ghost' : 'btn-primary'}>{busy ?? (replacing ? 'Replace file' : 'Submit')}</button>
      </div>
      <Msg m={msg} />
    </form>
  );
}
