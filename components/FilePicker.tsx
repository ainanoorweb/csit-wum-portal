'use client';
// One upload flow for students and teachers: check the file here, get an upload link, send, then let the server check it.
import { useState, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { ACCEPT, ALLOWED_TEXT, fileProblem } from '@/lib/files/rules.ts';
import { sendFile } from '@/lib/files/browser.ts';
import type { StartResult, FinishResult } from '@/lib/files/actions.ts';

export function useUpload() {
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<FinishResult>({});
  const router = useRouter();
  async function upload(file: File | undefined, start: (f: File) => Promise<StartResult>, finish: (path: string, f: File) => Promise<FinishResult>) {
    setMsg({});
    if (!file) { setMsg({ error: 'Choose a file first.' }); return false; }
    const problem = fileProblem(file.name, file.size);
    if (problem) { setMsg({ error: problem }); return false; }
    try {
      setBusy('Uploading…');
      const s = await start(file);
      if ('error' in s) { setMsg({ error: s.error }); return false; }
      const err = await sendFile(s.path, s.token, file);
      if (err) { setMsg({ error: err }); return false; }
      setBusy('Checking the file…');
      const r = await finish(s.path, file);
      setMsg(r);
      if (r.ok) router.refresh();
      return !!r.ok;
    } catch {
      setMsg({ error: 'Something went wrong. Please try again.' });
      return false;
    } finally { setBusy(null); }
  }
  return { busy, msg, upload };
}

export function FileInput({ inputRef, name = 'file', required }: { inputRef: React.RefObject<HTMLInputElement | null>; name?: string; required?: boolean }) {
  return (
    <span className="grid gap-1">
      <input ref={inputRef} type="file" name={name} aria-label="Choose a file" accept={ACCEPT} required={required}
        className="block w-full max-w-full text-sm file:mr-3 file:rounded-full file:border-0 file:bg-surface file:px-4 file:py-2 file:font-semibold" />
      <small className="text-muted">{ALLOWED_TEXT}</small>
    </span>
  );
}

export const Msg = ({ m }: { m: FinishResult }) => <>{m.error && <p className="alert-error" role="alert">{m.error}</p>}{m.ok && <p className="alert-ok" role="status">{m.ok}</p>}</>;

export const useFileRef = () => useRef<HTMLInputElement>(null);
